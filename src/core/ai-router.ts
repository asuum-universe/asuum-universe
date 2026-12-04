/**
 * ai-router.ts — UNIVERSE ROUTER (streaming + any provider)
 * ✅ Koi bhi OpenAI-compatible provider — zero hardcoding
 * ✅ STREAMING ON → first token ~300ms, perceived speed 10x
 * ✅ resolveBaseUrl: provider-ID first → key kabhi galat endpoint pe nahi jayegi
 * ✅ Timeout + abort support
 * ✅ Sanitized errors (no key leaks) · per-provider rate limit
 * ✅ Backward compatible: routeChatRequest() same signature
 */
import { loadApiKey, getAllSavedProviders } from './crypto';
import {
  PROVIDER_REGISTRY,
  detectProviderFromApiKey,
  resolveProvider,
  displayNameFor,
} from './providers';

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface RouterResponse {
  text: string;
  provider: string;
  model: string;
}

export type TokenHandler = (piece: string, full: string) => void;

/* ══════════════════════════════════════════════════════════
   RATE LIMITER
   ══════════════════════════════════════════════════════════ */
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

/* ══════════════════════════════════════════════════════════
   URL RESOLUTION — UNIVERSE, ID-first (key-leak fix)
   ══════════════════════════════════════════════════════════ */
export function resolveBaseUrl(providerId: string, apiKey?: string): string | null {
  /* 1. Provider ID se resolve — registry ya uska apna custom config */
  const resolved = resolveProvider(providerId);
  if (resolved) return resolved.baseUrl;

  /* 2. Sirf 'auto' mode mein key-prefix detection allowed */
  if (providerId === 'auto' && apiKey) {
    const detected = detectProviderFromApiKey(apiKey);
    if (detected) return detected.baseUrl;
  }

  /* ❌ Purana "full scan" HATA DIYA — wo kisi bhi custom URL pe
     key bhej deta tha. Ab kabhi nahi hoga. */
  return null;
}

/** Kuch providers /v1 use karte hain, kuch nahi. Dono try karo. */
function candidateBases(base: string): string[] {
  const clean = base.replace(/\/+$/, '');
  const out = [clean];
  if (!/\/v\d+(\/openai)?$/i.test(clean) && !/\/openai$/i.test(clean)) {
    out.push(clean + '/v1');
  }
  return out;
}

/* ══════════════════════════════════════════════════════════
   MODEL CACHE + FILTER
   ══════════════════════════════════════════════════════════ */
const modelCache: Record<string, string> = {};
const modelListCache: Record<string, { list: string[]; at: number }> = {};
const MODEL_LIST_TTL = 300000;

const MODEL_BLACKLIST = [
  /prompt-guard/i, /guardrail/i, /embedding/i, /whisper/i,
  /tts/i, /dall-e/i, /image/i, /audio/i, /moderation/i,
  /text-embedding/i, /rerank/i, /translate/i, /safety/i,
  /classifier/i, /tokenize/i, /detoxify/i,
  /speech/i, /transcribe/i, /synthesize/i, /realtime/i,
];

function isChatModel(id: string): boolean {
  return !MODEL_BLACKLIST.some(p => p.test(id));
}

/* ══════════════════════════════════════════════════════════
   LANGUAGE DETECTION
   ══════════════════════════════════════════════════════════ */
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

/* ══════════════════════════════════════════════════════════
   MODEL PARSER
   ══════════════════════════════════════════════════════════ */
function extractModelIds(data: unknown): string[] {
  const ids: string[] = [];
  function search(obj: unknown, depth: number): void {
    if (depth > 4 || !obj) return;
    if (Array.isArray(obj)) { obj.forEach(item => search(item, depth + 1)); return; }
    if (typeof obj === 'object') {
      const rec = obj as Record<string, unknown>;
      for (const field of ['id', 'name', 'model', 'modelId', 'model_id']) {
        const v = rec[field];
        if (typeof v === 'string' && v.length > 2) {
          const val = v.replace(/^models\//, '').replace(/^model\//, '');
          if (val.length > 2 && !ids.includes(val)) ids.push(val);
        }
      }
      Object.values(rec).forEach(v => search(v, depth + 1));
    }
  }
  search(data, 0);

  return [...new Set(ids)]
    .filter(id => !id.includes('://') && !id.includes(' ') && id.length <= 100 && isChatModel(id))
    .sort((a, b) => {
      const score = (s: string): number => {
        if (/chat|instruct|instant|flash/i.test(s)) return 0;
        if (/mini|small|8b|7b|9b/i.test(s)) return 1;
        if (/70b|405b|pro/i.test(s)) return 2;
        return 3;
      };
      return score(a) - score(b);
    });
}

/* ══════════════════════════════════════════════════════════
   FETCH MODELS — tries base and base+/v1
   ══════════════════════════════════════════════════════════ */
export async function fetchModelsForProvider(providerId: string): Promise<string[]> {
  let apiKey: string | null = null;
  try { apiKey = await loadApiKey(providerId); } catch { return []; }
  if (!apiKey) return [];

  const baseUrl = resolveBaseUrl(providerId, apiKey);
  if (!baseUrl) return [];

  const cacheKey = providerId + ':' + apiKey.slice(0, 8);
  const cached = modelListCache[cacheKey];
  if (cached && Date.now() - cached.at < MODEL_LIST_TTL) return cached.list;

  for (const base of candidateBases(baseUrl)) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 15000);
    try {
      const res = await fetch(base + '/models', {
        headers: { Authorization: 'Bearer ' + apiKey, Accept: 'application/json' },
        signal: ac.signal,
      });
      if (!res.ok) continue;
      const models = extractModelIds(await res.json());
      if (models.length) {
        modelListCache[cacheKey] = { list: models, at: Date.now() };
        return models;
      }
    } catch { /* try next candidate */ }
    finally { clearTimeout(timer); }
  }
  return [];
}

/* ══════════════════════════════════════════════════════════
   SANITIZED ERRORS
   ══════════════════════════════════════════════════════════ */
function httpError(model: string, status: number): Error {
  if (status === 401) return new Error(`${model}: Invalid API key`);
  if (status === 402) return new Error(`${model}: Insufficient balance`);
  if (status === 403) return new Error(`${model}: Access denied`);
  if (status === 404) return new Error(`${model}: Model or endpoint not found`);
  if (status === 429) return new Error(`${model}: Rate limit exceeded`);
  if (status >= 500) return new Error(`${model}: Provider server error (${status})`);
  return new Error(`${model}: Request failed (${status})`);
}

/* ══════════════════════════════════════════════════════════
   STREAMING CHAT — SSE parser + JSON fallback
   ══════════════════════════════════════════════════════════ */
interface StreamChunk {
  choices?: Array<{ delta?: { content?: string | null }; message?: { content?: string | null } }>;
}

async function tryChatStream(
  baseUrl: string,
  model: string,
  apiKey: string,
  messages: ChatMessage[],
  providerId: string,
  onToken?: TokenHandler,
  externalSignal?: AbortSignal
): Promise<string> {
  if (!checkRateLimit(providerId)) throw new Error('Rate limit exceeded. Please wait a moment.');

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 90000);
  if (externalSignal) {
    if (externalSignal.aborted) ac.abort();
    else externalSignal.addEventListener('abort', () => ac.abort(), { once: true });
  }

  try {
    const res = await fetch(baseUrl + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + apiKey,
        Accept: 'text/event-stream',
      },
      body: JSON.stringify({
        model,
        messages: buildMessages(messages),
        max_tokens: 2048,
        temperature: 0.7,
        stream: true,
      }),
      signal: ac.signal,
    });

    if (!res.ok) throw httpError(model, res.status);

    const ctype = res.headers.get('content-type') || '';

    /* Provider stream support nahi karta → normal JSON parse */
    if (!res.body || ctype.includes('application/json')) {
      const data = await res.json() as StreamChunk;
      const text = data.choices?.[0]?.message?.content ?? '';
      if (text && onToken) onToken(text, text);
      return text;
    }

    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    let full = '';

    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() ?? '';

      for (const line of lines) {
        const t = line.trim();
        if (!t || t.startsWith(':')) continue;
        if (!t.startsWith('data:')) continue;
        const payload = t.slice(5).trim();
        if (payload === '[DONE]') return full;
        try {
          const j = JSON.parse(payload) as StreamChunk;
          const piece = j.choices?.[0]?.delta?.content
            ?? j.choices?.[0]?.message?.content
            ?? '';
          if (piece) {
            full += piece;
            if (onToken) onToken(piece, full);
          }
        } catch { /* malformed SSE line — skip */ }
      }
    }
    return full;
  } finally {
    clearTimeout(timer);
  }
}

/* ══════════════════════════════════════════════════════════
   ROUTE — STREAMING (naya, recommended)
   ══════════════════════════════════════════════════════════ */
export async function routeChatRequestStream(
  messages: ChatMessage[],
  onToken: TokenHandler,
  preferredProvider?: string,
  preferredModel?: string,
  signal?: AbortSignal
): Promise<RouterResponse> {
  const selectedId = preferredProvider || (() => {
    try { return localStorage.getItem('asuum_selected_provider') || 'auto'; } catch { return 'auto'; }
  })();
  const selectedModel = preferredModel || (() => {
    try { return localStorage.getItem('asuum_selected_model') || 'auto'; } catch { return 'auto'; }
  })();

  let saved: string[] = [];
  try { saved = await getAllSavedProviders(); } catch { saved = []; }
  if (!saved.length) throw new Error('No API keys found. Add a key in Model Hub.');

  const attempt = async (pid: string, limit: number): Promise<RouterResponse> => {
    let apiKey: string | null = null;
    try { apiKey = await loadApiKey(pid); } catch { throw new Error('Failed to load key for ' + displayNameFor(pid)); }
    if (!apiKey) throw new Error('No key found for ' + displayNameFor(pid));

    const baseUrl = resolveBaseUrl(pid, apiKey);
    if (!baseUrl) throw new Error(displayNameFor(pid) + ': No base URL. Reconnect in Model Hub.');

    const cacheKey = pid + ':' + apiKey.slice(0, 8);
    const bases = candidateBases(baseUrl);

    const pinned = selectedModel !== 'auto' ? selectedModel : modelCache[cacheKey];
    if (pinned) {
      for (const base of bases) {
        try {
          const text = await tryChatStream(base, pinned, apiKey, messages, pid, onToken, signal);
          if (text) {
            modelCache[cacheKey] = pinned;
            return { text, provider: pid, model: pinned };
          }
        } catch (e) {
          if (signal?.aborted) throw e;
          delete modelCache[cacheKey];
        }
      }
    }

    const models = await fetchModelsForProvider(pid);
    if (!models.length) throw new Error(displayNameFor(pid) + ': No chat models found. Check key and URL.');

    let lastErr = 'All chat models failed';
    for (const model of models.slice(0, limit)) {
      for (const base of bases) {
        try {
          const text = await tryChatStream(base, model, apiKey, messages, pid, onToken, signal);
          if (text) {
            modelCache[cacheKey] = model;
            return { text, provider: pid, model };
          }
        } catch (e) {
          if (signal?.aborted) throw e;
          lastErr = e instanceof Error ? e.message : 'Unknown error';
        }
      }
    }
    throw new Error(displayNameFor(pid) + ': ' + lastErr);
  };

  if (selectedId !== 'auto') {
    if (!saved.includes(selectedId)) {
      throw new Error('Provider "' + displayNameFor(selectedId) + '" not connected. Add it in Model Hub.');
    }
    return attempt(selectedId, 10);
  }

  const errors: string[] = [];
  for (const pid of saved) {
    try { return await attempt(pid, 5); }
    catch (e) {
      if (signal?.aborted) throw e;
      errors.push(e instanceof Error ? e.message : pid + ': Failed');
    }
  }
  throw new Error('All providers failed: ' + errors.join(' | '));
}

/* ══════════════════════════════════════════════════════════
   ROUTE — NON-STREAMING (backward compatible)
   ══════════════════════════════════════════════════════════ */
export async function routeChatRequest(
  messages: ChatMessage[],
  preferredProvider?: string,
  preferredModel?: string
): Promise<RouterResponse> {
  let out = '';
  return routeChatRequestStream(
    messages,
    (_piece, full) => { out = full; },
    preferredProvider,
    preferredModel
  ).then(r => ({ ...r, text: r.text || out }));
}

export function getAvailableProviders(): string[] {
  return Object.keys(PROVIDER_REGISTRY);
}

export { detectProviderFromApiKey, PROVIDER_REGISTRY } from './providers';