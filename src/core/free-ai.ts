/**
 * free-ai.ts — KEYLESS FREE CLOUD v2 (no hardcode, dynamic models)
 * --------------------------------------------------------------------------
 * FIX 1: `referrer` attribution auto-add (device origin se) — bina iske 403.
 * FIX 2: koi model pin nahi. Pehle server-default (model omitted), phir
 *        /models se discover kiye gaye HAR model ko try.
 * FIX 3: 403 = "ye model gated" → agla model, fail nahi.
 * Request seedha browser → provider. Asuum ka koi server nahi.
 */
import { pushStep, updateStep, setSource } from './ai-activity';
import type { ChatMessage } from './ai-router';

const ROOT = 'https://text.pollinations.ai';
const STREAM_TIMEOUT = 45000;
const PLAIN_TIMEOUT = 20000;
const LIST_TIMEOUT = 9000;
const MAX_ATTEMPTS = 12;
const MODELS_TTL = 10 * 60 * 1000;

export const FREE_PROVIDER_ID = 'free';
export const FREE_LABEL = 'Asuum Free Cloud';

let modelCache: { list: string[]; at: number } | null = null;

export interface FreeResult { text: string; model: string }

interface OAChunk {
  choices?: Array<{ delta?: { content?: string | null }; message?: { content?: string | null }; text?: string | null }>;
}

/** Attribution — device ke origin se, koi hardcode nahi */
function refTag(): string {
  try {
    const h = location.hostname;
    if (h && h !== 'localhost' && !/^127\./.test(h)) return h;
    return 'asuum.local';
  } catch { return 'asuum.local'; }
}

function withRef(url: string, extra?: Record<string, string>): string {
  try {
    const u = new URL(url);
    u.searchParams.set('referrer', refTag());
    if (extra) for (const [k, v] of Object.entries(extra)) u.searchParams.set(k, v);
    return u.toString();
  } catch { return url; }
}

function link(ac: AbortController, external?: AbortSignal): void {
  if (!external) return;
  if (external.aborted) ac.abort();
  else external.addEventListener('abort', () => ac.abort(), { once: true });
}

export const FREE_TIP =
  'This reply came from the free community cloud. For deeper work — coding, long analysis, private files — connect your own API key or load a local model in Model Hub.';

export function looksAdvanced(messages: ChatMessage[]): boolean {
  const last = [...messages].reverse().find(m => m.role === 'user')?.content ?? '';
  const t = last.toLowerCase();
  if (last.length > 700) return true;
  return /\b(code|coding|program|function|bug|debug|refactor|typescript|python|javascript|sql|regex|algorithm|architecture|analy[sz]e|research|compare|prove|math|calculate|step[- ]by[- ]step|long|essay|thesis|plan a|strategy)\b/i.test(t);
}

/* ══════════ dynamic model discovery ══════════ */
function textCapable(row: Record<string, unknown>): boolean {
  const keys = ['output_modalities', 'modalities', 'outputModalities'];
  for (const k of keys) {
    const v = row[k];
    if (Array.isArray(v) && v.length) return v.some(x => typeof x === 'string' && /text/i.test(x));
  }
  const t = row.type ?? row.category;
  if (typeof t === 'string' && /image|audio|video|embed/i.test(t)) return false;
  return true;
}

export async function freeModels(signal?: AbortSignal): Promise<string[]> {
  if (modelCache && Date.now() - modelCache.at < MODELS_TTL) return modelCache.list;

  const urls = [withRef(ROOT + '/models'), withRef(ROOT + '/openai/models')];
  for (const url of urls) {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), LIST_TIMEOUT);
    link(ac, signal);
    try {
      const res = await fetch(url, { signal: ac.signal, headers: { Accept: 'application/json' } });
      if (!res.ok) continue;
      const data: unknown = await res.json();
      const rows = Array.isArray(data) ? data : (data && typeof data === 'object' ? (data as { data?: unknown[] }).data : null);
      if (!Array.isArray(rows)) continue;
      const out: string[] = [];
      for (const row of rows) {
        if (typeof row === 'string') { if (row && !out.includes(row)) out.push(row); continue; }
        if (!row || typeof row !== 'object') continue;
        const r = row as Record<string, unknown>;
        if (!textCapable(r)) continue;
        const n = r.name ?? r.id ?? r.model;
        if (typeof n === 'string' && n && !out.includes(n)) out.push(n);
      }
      if (out.length) { modelCache = { list: out, at: Date.now() }; return out; }
    } catch { /* next url */ }
    finally { clearTimeout(t); }
  }
  return [];
}

/* ══════════ SSE ══════════ */
async function readOAStream(
  body: ReadableStream<Uint8Array>,
  onToken?: (piece: string, full: string) => void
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
        const j = JSON.parse(payload) as OAChunk;
        const piece = j.choices?.[0]?.delta?.content
          ?? j.choices?.[0]?.message?.content
          ?? j.choices?.[0]?.text ?? '';
        if (piece) { full += piece; onToken?.(piece, full); }
      } catch { /* malformed */ }
    }
  }
  return full;
}

function systemFor(messages: ChatMessage[]): string {
  const sys = messages.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
  return sys || 'You are Asuum, a helpful, concise AI assistant. Answer in the same language the user writes in.';
}

function lastUser(messages: ChatMessage[]): string {
  return [...messages].reverse().find(m => m.role === 'user')?.content ?? '';
}

/* ══════════ one attempt ══════════ */
type Shape = 'stream' | 'post' | 'get';

async function attempt(
  shape: Shape,
  model: string | null,
  messages: ChatMessage[],
  onToken?: (piece: string, full: string) => void,
  signal?: AbortSignal
): Promise<{ text: string; status: number }> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), shape === 'stream' ? STREAM_TIMEOUT : PLAIN_TIMEOUT);
  link(ac, signal);
  const sys = systemFor(messages);
  const turns = messages.filter(m => m.role !== 'system');

  try {
    if (shape === 'stream') {
      const body: Record<string, unknown> = {
        messages: [{ role: 'system', content: sys }, ...turns],
        stream: true,
        referrer: refTag(),
      };
      if (model) body.model = model;
      const res = await fetch(withRef(ROOT + '/openai'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify(body),
        signal: ac.signal,
      });
      if (!res.ok) return { text: '', status: res.status };
      const ctype = res.headers.get('content-type') || '';
      if (res.body && !ctype.includes('application/json')) {
        return { text: await readOAStream(res.body, onToken), status: 200 };
      }
      const d = await res.json() as OAChunk;
      const text = d.choices?.[0]?.message?.content ?? d.choices?.[0]?.text ?? '';
      if (text) onToken?.(text, text);
      return { text, status: 200 };
    }

    if (shape === 'post') {
      const body: Record<string, unknown> = {
        messages: [{ role: 'system', content: sys }, ...turns],
        referrer: refTag(),
      };
      if (model) body.model = model;
      const res = await fetch(withRef(ROOT + '/'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/plain' },
        body: JSON.stringify(body),
        signal: ac.signal,
      });
      if (!res.ok) return { text: '', status: res.status };
      const text = (await res.text()).trim();
      if (text) onToken?.(text, text);
      return { text, status: 200 };
    }

    const extra: Record<string, string> = { system: sys.slice(0, 700) };
    if (model) extra.model = model;
    const url = withRef(`${ROOT}/${encodeURIComponent(lastUser(messages).slice(0, 1600))}`, extra);
    const res = await fetch(url, { signal: ac.signal, headers: { Accept: 'text/plain' } });
    if (!res.ok) return { text: '', status: res.status };
    const text = (await res.text()).trim();
    if (text) onToken?.(text, text);
    return { text, status: 200 };
  } finally { clearTimeout(timer); }
}

/* ══════════ public: universal free chat ══════════ */
export async function freeChatStream(
  messages: ChatMessage[],
  onToken?: (piece: string, full: string) => void,
  signal?: AbortSignal
): Promise<FreeResult> {
  const root = pushStep('free', 'Free cloud mode', 'no API key · browser-direct');
  setSource(FREE_LABEL, 'auto', 'free');

  const listStep = pushStep('discover', 'Discovering free models', 'text.pollinations.ai/models');
  const models = await freeModels(signal);
  updateStep(listStep, models.length ? 'ok' : 'skip',
    models.length ? `${models.length} text models found` : 'list blocked — using server default');

  /* null = model omitted → provider apna default anonymous model chunta hai */
  const queue: Array<string | null> = [null, ...models];
  const shapes: Shape[] = ['stream', 'post', 'get'];

  let tried = 0;
  let gated = 0;
  let lastStatus = 0;

  for (const model of queue) {
    for (const shape of shapes) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      if (tried >= MAX_ATTEMPTS) break;
      tried++;

      const label = model ?? 'server default';
      const step = pushStep('endpoint',
        shape === 'stream' ? 'Streaming request' : shape === 'post' ? 'Plain request' : 'Lightweight request',
        label, { model: label });

      try {
        const r = await attempt(shape, model, messages, onToken, signal);
        lastStatus = r.status || lastStatus;
        if (r.text) {
          updateStep(step, 'ok', `${r.text.length} chars`);
          updateStep(root, 'ok', `${label} · ${tried} attempt${tried > 1 ? 's' : ''}`);
          setSource(FREE_LABEL, label, 'free');
          return { text: r.text, model: label };
        }
        if (r.status === 403 || r.status === 401) {
          gated++;
          updateStep(step, 'skip', `${r.status} · model gated, trying next`);
        } else if (r.status === 429) {
          updateStep(step, 'skip', '429 · rate limited, trying next');
        } else {
          updateStep(step, 'fail', r.status ? `HTTP ${r.status}` : 'empty reply');
        }
      } catch (e) {
        if (signal?.aborted) { updateStep(step, 'skip', 'stopped'); throw e; }
        updateStep(step, 'fail', e instanceof Error ? e.message : 'network error');
      }
    }
    if (tried >= MAX_ATTEMPTS) break;
  }

  updateStep(root, 'fail', gated ? `${gated} gated responses` : 'no free endpoint answered');
  const hint = lastStatus === 403
    ? 'Free cloud ne is device se request block ki (403). Load a local model in Model Hub — it runs fully on your device, free and unlimited.'
    : 'Free cloud is unreachable right now. Load a local model in Model Hub, or connect your own API key.';
  throw new Error(hint);
}