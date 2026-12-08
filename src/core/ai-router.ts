/**
 * ai-router.ts — UNIVERSAL ROUTER v7
 * --------------------------------------------------------------------------
 * ✅ LOCAL-FIRST when no keys: installed local model ready → wahi answer dega
 * ✅ FREE CLOUD fallback: dynamic models, referrer attribution, no hardcode
 * ✅ Adapter by ID + hostname · double-safety fallback models
 * ✅ Live activity telemetry · streaming · abort · sanitized errors
 */
import { loadApiKey, getAllSavedProviders } from './crypto';
import {
  PROVIDER_REGISTRY,
  detectProviderFromApiKey,
  resolveProvider,
  displayNameFor,
} from './providers';
import {
  beginActivity, pushStep, updateStep, setSource, endActivity, isTracing,
} from './ai-activity';
import { freeChatStream, looksAdvanced, FREE_TIP, FREE_PROVIDER_ID, FREE_LABEL } from './free-ai';
import { isLocalReady, streamChat as localStream, getLocalState } from './local-ai';

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface RouterResponse {
  text: string;
  provider: string;
  model: string;
  mode?: 'cloud' | 'free' | 'local';
  notice?: string;
}

export type TokenHandler = (piece: string, full: string) => void;

/* ══════════ RATE LIMITER ══════════ */
const rateLimitMap: Record<string, { count: number; resetAt: number }> = {};
const RATE_LIMIT_MAX = 20;
const RATE_LIMIT_WINDOW = 60000;

function checkRateLimit(providerId: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap[providerId];
  if (!entry || now > entry.resetAt) {
    rateLimitMap[providerId] = { count: 1, resetAt: now + RATE_LIMIT_WINDOW };
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX) return false;
  entry.count++;
  return true;
}

/* ══════════ URL RESOLUTION ══════════ */
export function resolveBaseUrl(providerId: string, apiKey?: string): string | null {
  const resolved = resolveProvider(providerId);
  if (resolved) return resolved.baseUrl;
  if (providerId === 'auto' && apiKey) {
    const detected = detectProviderFromApiKey(apiKey);
    if (detected) return detected.baseUrl;
  }
  return null;
}

function trimSlash(u: string): string { return u.replace(/\/+$/, ''); }

function candidateBases(base: string): string[] {
  const clean = trimSlash(base);
  const out: string[] = [clean];
  const push = (s: string): void => { if (s && !out.includes(s)) out.push(s); };
  if (/\/v\d+(\/openai)?$/i.test(clean) || /\/openai$/i.test(clean)) {
    push(clean.replace(/\/v\d+(\/openai)?$/i, ''));
    push(clean.replace(/\/openai$/i, ''));
  } else {
    push(clean + '/v1');
    push(clean + '/openai/v1');
  }
  return out;
}

function hostOf(u: string): string {
  try { return new URL(u.includes('://') ? u : 'https://' + u).hostname.toLowerCase(); }
  catch { return ''; }
}

/* ══════════ ADAPTERS ══════════ */
type Wire = 'openai' | 'anthropic' | 'gemini' | 'cohere';

interface Adapter {
  wire: Wire;
  listUrls?: (base: string, key: string) => string[];
  listHeaders: (key: string) => Record<string, string>;
  fallbackModels: string[];
}

const bearer = (key: string): Record<string, string> => ({
  Authorization: `Bearer ${key}`,
  Accept: 'application/json',
});

const GENERIC: Adapter = { wire: 'openai', listHeaders: bearer, fallbackModels: [] };

const ADAPTERS: Record<string, Adapter> = {
  gemini: {
    wire: 'gemini',
    listHeaders: bearer,
    listUrls: (_b, key) => [
      `https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${encodeURIComponent(key)}`,
      `https://generativelanguage.googleapis.com/v1/models?pageSize=200&key=${encodeURIComponent(key)}`,
    ],
    fallbackModels: [
      'gemini-2.0-flash', 'gemini-2.0-flash-lite', 'gemini-1.5-flash',
      'gemini-1.5-flash-8b', 'gemini-1.5-pro', 'gemini-pro',
    ],
  },
  anthropic: {
    wire: 'anthropic',
    listHeaders: (key) => ({
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
      Accept: 'application/json',
    }),
    fallbackModels: [
      'claude-sonnet-4-20250514', 'claude-3-7-sonnet-20250219',
      'claude-3-5-sonnet-20241022', 'claude-3-5-haiku-20241022',
      'claude-3-opus-20240229',
    ],
  },
  cohere: {
    wire: 'cohere',
    listHeaders: bearer,
    listUrls: () => ['https://api.cohere.ai/v2/models?page_size=200'],
    fallbackModels: ['command-r-plus', 'command-r', 'command-a-03-2025'],
  },
  openrouter: {
    wire: 'openai', listHeaders: bearer,
    listUrls: () => ['https://openrouter.ai/api/v1/models'],
    fallbackModels: ['meta-llama/llama-3.3-70b-instruct', 'google/gemini-2.0-flash-001'],
  },
  groq: {
    wire: 'openai', listHeaders: bearer,
    fallbackModels: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'gemma2-9b-it'],
  },
  xai: { wire: 'openai', listHeaders: bearer, fallbackModels: ['grok-4', 'grok-3', 'grok-2-latest'] },
  openai: {
    wire: 'openai', listHeaders: bearer,
    fallbackModels: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'o4-mini'],
  },
  deepseek: { wire: 'openai', listHeaders: bearer, fallbackModels: ['deepseek-chat', 'deepseek-reasoner'] },
  mistral: {
    wire: 'openai', listHeaders: bearer,
    fallbackModels: ['mistral-large-latest', 'mistral-small-latest', 'open-mistral-nemo'],
  },
  nvidia: {
    wire: 'openai', listHeaders: bearer,
    fallbackModels: ['meta/llama-3.1-8b-instruct', 'nvidia/llama-3.1-nemotron-70b-instruct'],
  },
  perplexity: { wire: 'openai', listHeaders: bearer, fallbackModels: ['sonar', 'sonar-pro'] },
  cerebras: { wire: 'openai', listHeaders: bearer, fallbackModels: ['llama3.1-8b', 'llama-3.3-70b'] },
  sambanova: {
    wire: 'openai', listHeaders: bearer,
    fallbackModels: ['Meta-Llama-3.1-8B-Instruct', 'Meta-Llama-3.3-70B-Instruct'],
  },
  together: {
    wire: 'openai', listHeaders: bearer,
    fallbackModels: ['meta-llama/Llama-3.3-70B-Instruct-Turbo', 'Qwen/Qwen2.5-7B-Instruct-Turbo'],
  },
  fireworks: {
    wire: 'openai', listHeaders: bearer,
    fallbackModels: ['accounts/fireworks/models/llama-v3p1-8b-instruct'],
  },
  ai21: { wire: 'openai', listHeaders: bearer, fallbackModels: ['jamba-1.5-mini', 'jamba-1.5-large'] },
  novita: {
    wire: 'openai', listHeaders: bearer,
    fallbackModels: ['meta-llama/llama-3.1-8b-instruct', 'qwen/qwen-2.5-7b-instruct'],
  },
  hyperbolic: {
    wire: 'openai', listHeaders: bearer,
    fallbackModels: ['meta-llama/Meta-Llama-3.1-8B-Instruct', 'Qwen/Qwen2.5-7B-Instruct'],
  },
};

const HOST_ADAPTERS: Array<{ re: RegExp; id: string }> = [
  { re: /generativelanguage\.googleapis\.com$/i, id: 'gemini' },
  { re: /(^|\.)ai\.google\.dev$/i, id: 'gemini' },
  { re: /anthropic\.com$/i, id: 'anthropic' },
  { re: /cohere\.(ai|com)$/i, id: 'cohere' },
  { re: /openrouter\.ai$/i, id: 'openrouter' },
  { re: /groq\.com$/i, id: 'groq' },
  { re: /(^|\.)x\.ai$/i, id: 'xai' },
  { re: /openai\.com$/i, id: 'openai' },
  { re: /deepseek\.com$/i, id: 'deepseek' },
  { re: /mistral\.ai$/i, id: 'mistral' },
  { re: /nvidia\.com$/i, id: 'nvidia' },
  { re: /perplexity\.ai$/i, id: 'perplexity' },
  { re: /cerebras\.(ai|net)$/i, id: 'cerebras' },
  { re: /sambanova\.(ai|cloud)$/i, id: 'sambanova' },
  { re: /together\.(xyz|ai)$/i, id: 'together' },
  { re: /fireworks\.ai$/i, id: 'fireworks' },
  { re: /ai21\.com$/i, id: 'ai21' },
  { re: /novita\.ai$/i, id: 'novita' },
  { re: /hyperbolic\.(xyz|ai)$/i, id: 'hyperbolic' },
];

function adapterFor(pid: string, baseUrl?: string | null): Adapter {
  const direct = ADAPTERS[pid];
  if (direct) return direct;
  const bare = pid.replace(/^custom_/, '').toLowerCase();
  if (ADAPTERS[bare]) return ADAPTERS[bare];
  for (const k of Object.keys(ADAPTERS)) {
    if (bare === k || bare.startsWith(k)) return ADAPTERS[k];
  }
  const host = hostOf(baseUrl ?? '');
  if (host) for (const h of HOST_ADAPTERS) if (h.re.test(host)) return ADAPTERS[h.id];
  return GENERIC;
}

/* ══════════ CACHES + TRACE ══════════ */
const modelCache: Record<string, string> = {};
const modelListCache: Record<string, { list: string[]; at: number }> = {};
const MODEL_LIST_TTL = 300000;

interface Trace {
  pid: string; label: string; keyPresent: boolean; baseUrl: string | null;
  wire: Wire; adapterMatched: boolean; tried: string[];
  modelsFound: number; usedFallback: boolean; at: number;
}
const traces: Record<string, Trace> = {};

const MODEL_BLACKLIST = [
  /prompt-guard/i, /guardrail/i, /embedding/i, /whisper/i,
  /tts/i, /dall-e/i, /imagen/i, /image/i, /audio/i, /moderation/i,
  /text-embedding/i, /rerank/i, /translate/i, /safety/i,
  /classifier/i, /tokenize/i, /detoxify/i, /aqa/i,
  /speech/i, /transcribe/i, /synthesize/i, /realtime/i, /computer-use/i,
];

function isChatModel(id: string): boolean {
  return !MODEL_BLACKLIST.some(p => p.test(id));
}

/* ══════════ LANGUAGE ══════════ */
function detectUserLanguage(messages: ChatMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role !== 'user') continue;
    const text = messages[i].content.replace(/\[LANGUAGE:\s*\w+\]\s*/gi, '').trim();
    if (!text) continue;
    const len = text.length;
    const counts: Record<string, number> = {
      Arabic: (text.match(/[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length,
      Hindi: (text.match(/[\u0900-\u097F\uA8E0-\uA8FF]/g) || []).length,
      Chinese: (text.match(/[\u4E00-\u9FFF\u3400-\u4DBF]/g) || []).length,
      Japanese: (text.match(/[\u3040-\u309F\u30A0-\u30FF]/g) || []).length,
      Korean: (text.match(/[\uAC00-\uD7AF\u1100-\u11FF]/g) || []).length,
      English: (text.match(/[a-zA-Z]/g) || []).length,
    };
    let best = 'English', bestC = 0;
    for (const [lang, c] of Object.entries(counts)) {
      if (c > len * 0.25 && c > bestC) { best = lang; bestC = c; }
    }
    return best;
  }
  return 'English';
}

function buildMessages(messages: ChatMessage[]): ChatMessage[] {
  const lang = detectUserLanguage(messages);
  const system = `CRITICAL INSTRUCTION: You MUST respond ONLY in ${lang}. This is NON-NEGOTIABLE. Never switch language unless the user explicitly writes in that language. You are Asuum AI assistant. Be concise and accurate.`;
  const tagged = messages.map((msg, idx) => {
    if (msg.role === 'user' && idx === messages.length - 1) {
      return { ...msg, content: `[LANGUAGE:${lang}] ${msg.content.replace(/\[LANGUAGE:\s*\w+\]\s*/gi, '')}` };
    }
    return msg;
  });
  return [{ role: 'system', content: system }, ...tagged];
}

/* ══════════ MODEL PARSER ══════════ */
function extractModelIds(data: unknown): string[] {
  const ids: string[] = [];
  function search(obj: unknown, depth: number): void {
    if (depth > 5 || !obj) return;
    if (Array.isArray(obj)) { obj.forEach(i => search(i, depth + 1)); return; }
    if (typeof obj !== 'object') return;
    const rec = obj as Record<string, unknown>;
    const methods = rec['supportedGenerationMethods'];
    if (Array.isArray(methods) && methods.length) {
      if (!methods.some(m => typeof m === 'string' && /generateContent/i.test(m))) return;
    }
    const endpoints = rec['endpoints'];
    if (Array.isArray(endpoints) && endpoints.length) {
      if (!endpoints.some(m => typeof m === 'string' && /chat/i.test(m))) return;
    }
    for (const field of ['id', 'name', 'model', 'modelId', 'model_id']) {
      const v = rec[field];
      if (typeof v !== 'string') continue;
      const val = v.replace(/^models\//, '').replace(/^model\//, '').replace(/^tunedModels\//, '').trim();
      if (val.length > 2 && !ids.includes(val)) ids.push(val);
    }
    Object.values(rec).forEach(v => search(v, depth + 1));
  }
  search(data, 0);
  return [...new Set(ids)]
    .filter(id => !id.includes('://') && !id.includes(' ') && id.length <= 120 && isChatModel(id))
    .sort((a, b) => {
      const score = (s: string): number => {
        if (/flash|instant|haiku|mini|lite/i.test(s)) return 0;
        if (/chat|instruct|sonnet/i.test(s)) return 1;
        if (/pro|opus|large|70b|405b/i.test(s)) return 2;
        return 3;
      };
      return score(a) - score(b);
    });
}

/* ══════════ FETCH MODELS ══════════ */
async function getJSON(url: string, headers: Record<string, string>, ms = 15000): Promise<unknown | null> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), ms);
  try {
    const res = await fetch(url, { headers, signal: ac.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; }
  finally { clearTimeout(timer); }
}

export async function fetchModelsForProvider(providerId: string): Promise<string[]> {
  let apiKey: string | null = null;
  try { apiKey = await loadApiKey(providerId); } catch { apiKey = null; }

  const baseUrl = resolveBaseUrl(providerId, apiKey ?? undefined);
  const ad = adapterFor(providerId, baseUrl);

  const tr: Trace = {
    pid: providerId, label: displayNameFor(providerId),
    keyPresent: !!apiKey, baseUrl, wire: ad.wire,
    adapterMatched: ad !== GENERIC,
    tried: [], modelsFound: 0, usedFallback: false, at: Date.now(),
  };
  traces[providerId] = tr;

  if (!apiKey) return [];

  const cacheKey = providerId + ':' + apiKey.slice(0, 8);
  const cached = modelListCache[cacheKey];
  if (cached && Date.now() - cached.at < MODEL_LIST_TTL) {
    tr.modelsFound = cached.list.length;
    if (isTracing()) {
      const s = pushStep('discover', 'Model list (cached)', `${cached.list.length} chat models`, { provider: providerId });
      updateStep(s, 'ok');
    }
    return cached.list;
  }

  const save = (list: string[], fb: boolean): string[] => {
    tr.modelsFound = list.length;
    tr.usedFallback = fb;
    if (list.length) modelListCache[cacheKey] = { list, at: Date.now() };
    return list;
  };

  if (baseUrl) {
    for (const base of candidateBases(baseUrl)) {
      const url = trimSlash(base) + '/models';
      tr.tried.push(url);
      const step = isTracing() ? pushStep('discover', 'Fetching model list', hostOf(url), { provider: providerId }) : '';
      const data = await getJSON(url, ad.listHeaders(apiKey));
      if (data) {
        const models = extractModelIds(data);
        if (models.length) { updateStep(step, 'ok', `${models.length} chat models`); return save(models, false); }
        updateStep(step, 'skip', 'no chat models in reply');
      } else updateStep(step, 'fail', 'no response');
    }
  }

  if (ad.listUrls) {
    for (const url of ad.listUrls(baseUrl ?? '', apiKey)) {
      tr.tried.push(url.split('?')[0]);
      const step = isTracing() ? pushStep('discover', 'Native model list', hostOf(url), { provider: providerId }) : '';
      const hdrs = /[?&]key=/.test(url) ? { Accept: 'application/json' } : ad.listHeaders(apiKey);
      const data = await getJSON(url, hdrs);
      if (data) {
        const models = extractModelIds(data);
        if (models.length) { updateStep(step, 'ok', `${models.length} chat models`); return save(models, false); }
        updateStep(step, 'skip', 'empty');
      } else updateStep(step, 'fail', 'no response');
    }
  }

  if (ad.fallbackModels.length && isTracing()) {
    const s = pushStep('info', 'Using known model catalogue', `${ad.fallbackModels.length} models`, { provider: providerId });
    updateStep(s, 'ok');
  }
  return save([...ad.fallbackModels], true);
}

/* ══════════ ERRORS ══════════ */
function httpError(model: string, status: number): Error {
  if (status === 400) return new Error(`${model}: Bad request`);
  if (status === 401) return new Error(`${model}: Invalid API key`);
  if (status === 402) return new Error(`${model}: Insufficient balance`);
  if (status === 403) return new Error(`${model}: Access denied`);
  if (status === 404) return new Error(`${model}: Model or endpoint not found`);
  if (status === 413) return new Error(`${model}: Message too long`);
  if (status === 429) return new Error(`${model}: Rate limit exceeded`);
  if (status >= 500) return new Error(`${model}: Provider server error (${status})`);
  return new Error(`${model}: Request failed (${status})`);
}

/* ══════════ SSE ══════════ */
async function readSSE(
  body: ReadableStream<Uint8Array>,
  pick: (j: unknown) => string,
  onToken?: TokenHandler
): Promise<string> {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = '', full = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop() ?? '';
    for (const line of lines) {
      const t = line.trim();
      if (!t || t.startsWith(':') || t.startsWith('event:')) continue;
      if (!t.startsWith('data:')) continue;
      const payload = t.slice(5).trim();
      if (payload === '[DONE]') return full;
      try {
        const piece = pick(JSON.parse(payload));
        if (piece) { full += piece; if (onToken) onToken(piece, full); }
      } catch { /* skip */ }
    }
  }
  return full;
}

function linkSignal(ac: AbortController, external?: AbortSignal): void {
  if (!external) return;
  if (external.aborted) ac.abort();
  else external.addEventListener('abort', () => ac.abort(), { once: true });
}

/* ══════════ WIRE: OPENAI ══════════ */
interface OAChunk {
  choices?: Array<{ delta?: { content?: string | null }; message?: { content?: string | null }; text?: string | null }>;
}

async function chatOpenAI(
  baseUrl: string, model: string, apiKey: string, messages: ChatMessage[],
  onToken?: TokenHandler, external?: AbortSignal
): Promise<string> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 90000);
  linkSignal(ac, external);
  try {
    const res = await fetch(trimSlash(baseUrl) + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}`, Accept: 'text/event-stream' },
      body: JSON.stringify({ model, messages: buildMessages(messages), max_tokens: 2048, temperature: 0.7, stream: true }),
      signal: ac.signal,
    });
    if (!res.ok) throw httpError(model, res.status);
    const ctype = res.headers.get('content-type') || '';
    if (!res.body || ctype.includes('application/json')) {
      const d = await res.json() as OAChunk;
      const text = d.choices?.[0]?.message?.content ?? d.choices?.[0]?.text ?? '';
      if (text && onToken) onToken(text, text);
      return text;
    }
    return await readSSE(res.body, (j) => {
      const c = j as OAChunk;
      return c.choices?.[0]?.delta?.content ?? c.choices?.[0]?.message?.content ?? c.choices?.[0]?.text ?? '';
    }, onToken);
  } finally { clearTimeout(timer); }
}

/* ══════════ WIRE: ANTHROPIC ══════════ */
interface AntChunk { type?: string; delta?: { text?: string | null }; content?: Array<{ text?: string | null }> }

async function chatAnthropic(
  baseUrl: string, model: string, apiKey: string, messages: ChatMessage[],
  onToken?: TokenHandler, external?: AbortSignal
): Promise<string> {
  const built = buildMessages(messages);
  const sys = built.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
  const turns = built.filter(m => m.role !== 'system').map(m => ({ role: m.role, content: m.content }));
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 90000);
  linkSignal(ac, external);
  try {
    const root = trimSlash(baseUrl || 'https://api.anthropic.com').replace(/\/v1$/, '');
    const res = await fetch(root + '/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json', 'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify({ model, system: sys, messages: turns, max_tokens: 2048, temperature: 0.7, stream: true }),
      signal: ac.signal,
    });
    if (!res.ok) throw httpError(model, res.status);
    const ctype = res.headers.get('content-type') || '';
    if (!res.body || ctype.includes('application/json')) {
      const d = await res.json() as AntChunk;
      const text = (d.content ?? []).map(c => c.text ?? '').join('');
      if (text && onToken) onToken(text, text);
      return text;
    }
    return await readSSE(res.body, (j) => {
      const c = j as AntChunk;
      return c.type === 'content_block_delta' ? (c.delta?.text ?? '') : '';
    }, onToken);
  } finally { clearTimeout(timer); }
}

/* ══════════ WIRE: GEMINI NATIVE ══════════ */
interface GemChunk { candidates?: Array<{ content?: { parts?: Array<{ text?: string | null }> } }> }

async function chatGeminiNative(
  model: string, apiKey: string, messages: ChatMessage[],
  onToken?: TokenHandler, external?: AbortSignal
): Promise<string> {
  const built = buildMessages(messages);
  const sys = built.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
  const contents = built.filter(m => m.role !== 'system').map(m => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 90000);
  linkSignal(ac, external);
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
      body: JSON.stringify({
        contents,
        systemInstruction: { parts: [{ text: sys }] },
        generationConfig: { maxOutputTokens: 2048, temperature: 0.7 },
      }),
      signal: ac.signal,
    });
    if (!res.ok) throw httpError(model, res.status);
    if (!res.body) {
      const d = await res.json() as GemChunk;
      const text = (d.candidates?.[0]?.content?.parts ?? []).map(p => p.text ?? '').join('');
      if (text && onToken) onToken(text, text);
      return text;
    }
    return await readSSE(res.body, (j) => {
      const c = j as GemChunk;
      return (c.candidates?.[0]?.content?.parts ?? []).map(p => p.text ?? '').join('');
    }, onToken);
  } finally { clearTimeout(timer); }
}

/* ══════════ WIRE: COHERE ══════════ */
interface CoChunk {
  type?: string;
  delta?: { message?: { content?: { text?: string | null } } };
  message?: { content?: Array<{ text?: string | null }> };
}

async function chatCohere(
  baseUrl: string, model: string, apiKey: string, messages: ChatMessage[],
  onToken?: TokenHandler, external?: AbortSignal
): Promise<string> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 90000);
  linkSignal(ac, external);
  try {
    const root = trimSlash(baseUrl || 'https://api.cohere.ai').replace(/\/v2$/, '');
    const res = await fetch(root + '/v2/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}`, Accept: 'text/event-stream' },
      body: JSON.stringify({ model, messages: buildMessages(messages), max_tokens: 2048, temperature: 0.7, stream: true }),
      signal: ac.signal,
    });
    if (!res.ok) throw httpError(model, res.status);
    const ctype = res.headers.get('content-type') || '';
    if (!res.body || ctype.includes('application/json')) {
      const d = await res.json() as CoChunk;
      const text = (d.message?.content ?? []).map(c => c.text ?? '').join('');
      if (text && onToken) onToken(text, text);
      return text;
    }
    return await readSSE(res.body, (j) => {
      const c = j as CoChunk;
      return c.type === 'content-delta' ? (c.delta?.message?.content?.text ?? '') : '';
    }, onToken);
  } finally { clearTimeout(timer); }
}

/* ══════════ DISPATCH ══════════ */
async function tryChatStream(
  baseUrl: string, model: string, apiKey: string, messages: ChatMessage[],
  providerId: string, onToken?: TokenHandler, externalSignal?: AbortSignal
): Promise<string> {
  if (!checkRateLimit(providerId)) throw new Error('Rate limit exceeded. Please wait a moment.');
  const ad = adapterFor(providerId, baseUrl);

  if (ad.wire === 'anthropic') return chatAnthropic(baseUrl, model, apiKey, messages, onToken, externalSignal);
  if (ad.wire === 'cohere') return chatCohere(baseUrl, model, apiKey, messages, onToken, externalSignal);

  if (ad.wire === 'gemini') {
    if (baseUrl) {
      try { return await chatOpenAI(baseUrl, model, apiKey, messages, onToken, externalSignal); }
      catch (e) {
        if (externalSignal?.aborted) throw e;
        if (isTracing()) {
          const s = pushStep('warn', 'OpenAI-compatible path failed', 'switching to Gemini native', { provider: providerId, model });
          updateStep(s, 'skip');
        }
      }
    }
    return chatGeminiNative(model, apiKey, messages, onToken, externalSignal);
  }

  return chatOpenAI(baseUrl, model, apiKey, messages, onToken, externalSignal);
}

/* ══════════ LOCAL RUNNER ══════════ */
async function runLocal(
  messages: ChatMessage[], onToken: TokenHandler, signal?: AbortSignal
): Promise<RouterResponse> {
  const st = getLocalState();
  const name = st.modelId || 'Local model';
  const step = pushStep('provider', 'On-device model', `${name} · ${st.engine ?? 'local'}`);
  setSource(name, st.engine ?? 'local', 'local');
  if (signal) signal.addEventListener('abort', () => { /* local-ai apna stop handle karta hai */ }, { once: true });
  try {
    const text = await localStream(buildMessages(messages), onToken, { maxTokens: 1024, temperature: 0.7 });
    updateStep(step, text ? 'ok' : 'fail', text ? `${text.length} chars` : 'empty');
    return { text, provider: 'local', model: name, mode: 'local' };
  } catch (e) {
    updateStep(step, 'fail', e instanceof Error ? e.message : 'local engine error');
    throw e;
  }
}

/* ══════════ ROUTE — STREAMING ══════════ */
export async function routeChatRequestStream(
  messages: ChatMessage[],
  onToken: TokenHandler,
  preferredProvider?: string,
  preferredModel?: string,
  signal?: AbortSignal
): Promise<RouterResponse> {
  beginActivity();
  const rootStep = pushStep('route', 'Preparing your answer', 'reading your message');

  const selectedId = preferredProvider || (() => {
    try { return localStorage.getItem('asuum_selected_provider') || 'auto'; } catch { return 'auto'; }
  })();
  const selectedModel = preferredModel || (() => {
    try { return localStorage.getItem('asuum_selected_model') || 'auto'; } catch { return 'auto'; }
  })();

  let saved: string[] = [];
  try { saved = await getAllSavedProviders(); } catch { saved = []; }

  const langStep = pushStep('info', 'Language detected', detectUserLanguage(messages));
  updateStep(langStep, 'ok');

  const localReady = (() => { try { return isLocalReady(); } catch { return false; } })();
  updateStep(rootStep, 'ok',
    saved.length ? `${saved.length} provider${saved.length > 1 ? 's' : ''} connected`
      : localReady ? 'no keys — on-device model ready'
        : 'no keys — free mode');

  /* ── NO KEYS: local first, phir free cloud ── */
  const wantFree = selectedId === FREE_PROVIDER_ID || saved.length === 0;
  if (wantFree) {
    if (localReady && selectedId !== FREE_PROVIDER_ID) {
      try {
        const r = await runLocal(messages, onToken, signal);
        endActivity(true);
        return r;
      } catch {
        const w = pushStep('warn', 'On-device model failed', 'trying free cloud');
        updateStep(w, 'skip');
      }
    }
    try {
      const r = await freeChatStream(messages, onToken, signal);
      const done = pushStep('stream', 'Answer ready', `${r.text.length} chars`, { provider: FREE_PROVIDER_ID, model: r.model });
      updateStep(done, 'ok');
      endActivity(true);
      return {
        text: r.text, provider: FREE_PROVIDER_ID, model: r.model, mode: 'free',
        notice: looksAdvanced(messages) ? FREE_TIP : undefined,
      };
    } catch (e) {
      endActivity(false);
      throw e;
    }
  }

  const attempt = async (pid: string, limit: number): Promise<RouterResponse> => {
    const label = displayNameFor(pid);
    const pStep = pushStep('provider', label, 'connecting', { provider: pid });

    let apiKey: string | null = null;
    try { apiKey = await loadApiKey(pid); } catch { apiKey = null; }
    if (!apiKey) {
      updateStep(pStep, 'fail', 'key not readable on this device');
      throw new Error('No key found for ' + label);
    }

    const aStep = pushStep('auth', 'Decrypting key on device', 'AES-GCM · local only', { provider: pid });
    updateStep(aStep, 'ok', 'key unlocked');

    const baseUrl = resolveBaseUrl(pid, apiKey);
    const ad = adapterFor(pid, baseUrl);
    const wStep = pushStep('endpoint', 'Endpoint resolved', baseUrl ? hostOf(baseUrl) : 'native API', { provider: pid });
    updateStep(wStep, baseUrl || ad.listUrls ? 'ok' : 'fail', `wire: ${ad.wire}`);

    if (!baseUrl && ad.wire === 'openai' && !ad.listUrls && !ad.fallbackModels.length) {
      updateStep(pStep, 'fail', 'no base URL');
      throw new Error(label + ' [' + pid + ']: No base URL. Reconnect in Model Hub.');
    }

    const cacheKey = pid + ':' + apiKey.slice(0, 8);
    const bases = baseUrl ? candidateBases(baseUrl) : [''];

    const pinned = selectedModel !== 'auto' ? selectedModel : modelCache[cacheKey];
    if (pinned) {
      for (const base of bases) {
        const mStep = pushStep('model', pinned, base ? hostOf(base) : 'native', { provider: pid, model: pinned });
        try {
          const text = await tryChatStream(base, pinned, apiKey, messages, pid, onToken, signal);
          if (text) {
            modelCache[cacheKey] = pinned;
            updateStep(mStep, 'ok', `${text.length} chars`);
            updateStep(pStep, 'ok', 'answered');
            setSource(label, pinned, 'cloud');
            return { text, provider: pid, model: pinned, mode: 'cloud' };
          }
          updateStep(mStep, 'skip', 'empty reply');
        } catch (e) {
          if (signal?.aborted) { updateStep(mStep, 'skip', 'stopped'); throw e; }
          delete modelCache[cacheKey];
          updateStep(mStep, 'fail', e instanceof Error ? e.message : 'failed');
        }
      }
    }

    let models = await fetchModelsForProvider(pid);
    if (!models.length && ad.fallbackModels.length) models = [...ad.fallbackModels];
    if (!models.length) {
      updateStep(pStep, 'fail', 'no chat models');
      throw new Error(
        label + ' [' + pid + ']: No chat models found. ' +
        (baseUrl ? 'Endpoint: ' + hostOf(baseUrl) + '. ' : 'No base URL set. ') +
        'Run asuumDebug("' + pid + '") in console, or re-connect the key.'
      );
    }

    const pickStep = pushStep('info', 'Trying chat models', `${Math.min(limit, models.length)} of ${models.length}`, { provider: pid });
    updateStep(pickStep, 'ok');

    let lastErr = 'All chat models failed';
    for (const model of models.slice(0, limit)) {
      for (const base of bases) {
        const mStep = pushStep('model', model, base ? hostOf(base) : 'native', { provider: pid, model });
        try {
          const text = await tryChatStream(base, model, apiKey, messages, pid, onToken, signal);
          if (text) {
            modelCache[cacheKey] = model;
            updateStep(mStep, 'ok', `${text.length} chars`);
            updateStep(pStep, 'ok', 'answered');
            setSource(label, model, 'cloud');
            return { text, provider: pid, model, mode: 'cloud' };
          }
          updateStep(mStep, 'skip', 'empty reply');
        } catch (e) {
          if (signal?.aborted) { updateStep(mStep, 'skip', 'stopped'); throw e; }
          lastErr = e instanceof Error ? e.message : 'Unknown error';
          updateStep(mStep, 'fail', lastErr);
        }
      }
    }
    updateStep(pStep, 'fail', lastErr);
    throw new Error(label + ': ' + lastErr);
  };

  const rescue = async (): Promise<RouterResponse> => {
    if (localReady) {
      try {
        const r = await runLocal(messages, onToken, signal);
        endActivity(true);
        return { ...r, notice: FREE_TIP };
      } catch { /* fall through */ }
    }
    const r = await freeChatStream(messages, onToken, signal);
    endActivity(true);
    return { text: r.text, provider: FREE_PROVIDER_ID, model: r.model, mode: 'free', notice: FREE_TIP };
  };

  if (selectedId !== 'auto') {
    if (!saved.includes(selectedId)) {
      endActivity(false);
      throw new Error('Provider "' + displayNameFor(selectedId) + '" not connected. Add it in Model Hub.');
    }
    try {
      const r = await attempt(selectedId, 10);
      endActivity(true);
      return r;
    } catch (e) {
      if (signal?.aborted) { endActivity(false); throw e; }
      const w = pushStep('warn', 'Selected provider failed', localReady ? 'trying on-device model' : 'trying free cloud');
      updateStep(w, 'skip');
      try { return await rescue(); }
      catch (e2) { endActivity(false); throw e2 instanceof Error ? e2 : e; }
    }
  }

  const errors: string[] = [];
  for (const pid of saved) {
    try {
      const r = await attempt(pid, 5);
      endActivity(true);
      return r;
    } catch (e) {
      if (signal?.aborted) { endActivity(false); throw e; }
      errors.push(e instanceof Error ? e.message : pid + ': Failed');
    }
  }

  const w = pushStep('warn', 'All connected providers failed', localReady ? 'trying on-device model' : 'trying free cloud');
  updateStep(w, 'skip');
  try { return await rescue(); }
  catch {
    endActivity(false);
    throw new Error('All providers failed: ' + errors.join(' | '));
  }
}

/* ══════════ ROUTE — NON-STREAMING ══════════ */
export async function routeChatRequest(
  messages: ChatMessage[],
  preferredProvider?: string,
  preferredModel?: string
): Promise<RouterResponse> {
  let out = '';
  return routeChatRequestStream(
    messages, (_p, full) => { out = full; }, preferredProvider, preferredModel
  ).then(r => ({ ...r, text: r.text || out }));
}

export function getAvailableProviders(): string[] {
  return Object.keys(PROVIDER_REGISTRY);
}

/* ══════════ DEBUG ══════════ */
export async function debugProvider(pid: string): Promise<void> {
  const models = await fetchModelsForProvider(pid);
  const tr = traces[pid];
  console.log('── Asuum debug:', pid, '──');
  console.log('label       :', tr?.label);
  console.log('wire        :', tr?.wire);
  console.log('adapter hit :', tr?.adapterMatched);
  console.log('key present :', tr?.keyPresent);
  console.log('base URL    :', tr?.baseUrl);
  console.log('endpoints   :', tr?.tried);
  console.log('models      :', models.length, models.slice(0, 8));
  console.log('fallback?   :', tr?.usedFallback);
}

export async function debugAll(): Promise<void> {
  let ids: string[] = [];
  try { ids = await getAllSavedProviders(); } catch { ids = []; }
  console.log('── Connected providers ──');
  console.table(ids.map(id => ({
    id,
    label: displayNameFor(id),
    baseUrl: resolveBaseUrl(id) ?? '(none)',
    wire: adapterFor(id, resolveBaseUrl(id)).wire,
    adapter: adapterFor(id, resolveBaseUrl(id)) !== GENERIC,
  })));
  let sel = 'auto';
  try { sel = localStorage.getItem('asuum_selected_provider') || 'auto'; } catch { /* ignore */ }
  console.log('selected provider:', sel);
  console.log('local ready:', (() => { try { return isLocalReady(); } catch { return false; } })());
  console.log('free mode id:', FREE_PROVIDER_ID, '·', FREE_LABEL);
}

declare global {
  interface Window {
    asuumDebug?: (pid: string) => Promise<void>;
    asuumDebugAll?: () => Promise<void>;
  }
}
if (typeof window !== 'undefined') {
  window.asuumDebug = debugProvider;
  window.asuumDebugAll = debugAll;
}

export { detectProviderFromApiKey, PROVIDER_REGISTRY } from './providers';