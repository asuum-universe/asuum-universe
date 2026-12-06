/**
 * key-validate.ts — PRE-SAVE KEY VERIFICATION (network probe)
 * --------------------------------------------------------------------------
 * Universe-safe contract:
 *   'valid'        → provider ne key accept ki (200). Save + details dikhao.
 *   'invalid'      → provider ne key REJECT ki (401/403) ya key malformed hai.
 *                    SIRF ye case save ko rokta hai.
 *   'unverifiable' → CORS / timeout / 5xx / unknown endpoint. Browser prove
 *                    nahi kar sakta, isliye key PHIR BHI SAVE hoti hai.
 *                    (BYOK universe feature kabhi break nahi hota.)
 *
 * Key kabhi log nahi hoti, URL query mein nahi jaati, error mein echo nahi hoti.
 * Har registry provider + koi bhi custom OpenAI-compatible endpoint support.
 */
import { resolveProvider, normalizeBaseUrl } from './providers';

export type ProbeVerdict = 'valid' | 'invalid' | 'unverifiable';
export type ProbeReason =
  | 'ok' | 'empty' | 'quota'
  | 'auth' | 'malformed'
  | 'rate' | 'notfound' | 'server' | 'cors' | 'timeout';

export interface KeyProbe {
  verdict: ProbeVerdict;
  reason: ProbeReason;
  httpStatus: number | null;
  latencyMs: number;
  endpoint: string;
  modelCount: number;
  freeCount: number;
  maxContext: number;
  message: string;
}

const TIMEOUT_MS = 12000;

interface Target { url: string; headers: Record<string, string> }

function bearer(key: string): Record<string, string> {
  return { Authorization: `Bearer ${key}`, Accept: 'application/json' };
}

/** Per-provider probe shape. Key hamesha header mein, URL mein kabhi nahi. */
function targetsFor(providerId: string, key: string, customBase?: string): Target[] {
  if (providerId === 'anthropic') {
    return [{
      url: 'https://api.anthropic.com/v1/models?limit=1',
      headers: {
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
        Accept: 'application/json',
      },
    }];
  }

  if (providerId === 'cohere') {
    return [{ url: 'https://api.cohere.ai/v2/models?page_size=1', headers: bearer(key) }];
  }

  if (providerId === 'gemini') {
    return [
      { url: 'https://generativelanguage.googleapis.com/v1beta/openai/models', headers: bearer(key) },
      {
        url: 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1',
        headers: { 'x-goog-api-key': key, Accept: 'application/json' },
      },
    ];
  }

  /* Custom base pehle — config abhi save nahi hui hoti, isliye explicit param */
  const base = customBase
    ? normalizeBaseUrl(customBase)
    : (resolveProvider(providerId)?.baseUrl ?? '');
  if (!base) return [];

  const out: Target[] = [{ url: base + '/models', headers: bearer(key) }];
  if (!/\/v\d+(\/openai)?$/i.test(base) && !/\/openai$/i.test(base)) {
    out.push({ url: base + '/v1/models', headers: bearer(key) });
  }
  return out;
}

interface RawModel {
  id?: string; name?: string;
  context_length?: number; context_window?: number;
  inputTokenLimit?: number; max_tokens?: number;
  pricing?: { prompt?: string; completion?: string };
}
interface RawBody { data?: RawModel[]; models?: RawModel[] }

function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function inventory(body: unknown): { total: number; free: number; maxCtx: number } {
  let rows: RawModel[] = [];
  if (Array.isArray(body)) rows = body as RawModel[];
  else if (body && typeof body === 'object') {
    const b = body as RawBody;
    if (Array.isArray(b.data)) rows = b.data;
    else if (Array.isArray(b.models)) rows = b.models;
  }

  let total = 0, free = 0, maxCtx = 0;
  for (const r of rows) {
    const id = String(r?.id ?? r?.name ?? '').trim();
    if (!id) continue;
    total++;
    const pin = num(r?.pricing?.prompt);
    const pout = num(r?.pricing?.completion);
    if (/:free$/i.test(id) || (r?.pricing && pin === 0 && pout === 0)) free++;
    maxCtx = Math.max(
      maxCtx,
      num(r?.context_length), num(r?.context_window),
      num(r?.inputTokenLimit), num(r?.max_tokens)
    );
  }
  return { total, free, maxCtx };
}

function result(
  verdict: ProbeVerdict, reason: ProbeReason, message: string,
  extra: Partial<KeyProbe> = {}
): KeyProbe {
  return {
    verdict, reason, message,
    httpStatus: null, latencyMs: 0, endpoint: '',
    modelCount: 0, freeCount: 0, maxContext: 0,
    ...extra,
  };
}

/** Network se pehle obvious garbage rok do. */
export function malformedKey(key: string): boolean {
  const k = key.trim();
  if (k.length < 8) return true;
  if (/\s/.test(k)) return true;
  if (!/^[\x21-\x7E]+$/.test(k)) return true;
  if (/^(.)\1{7,}$/.test(k)) return true;
  if (/your[_-]?api[_-]?key|paste[_-]?key|xxxxxxxx|placeholder/i.test(k)) return true;
  return false;
}

export interface ProbeOptions {
  providerId: string;
  apiKey: string;
  baseUrl?: string;
  providerName?: string;
  signal?: AbortSignal;
}

export async function probeApiKey(opts: ProbeOptions): Promise<KeyProbe> {
  const key = (opts.apiKey ?? '').trim();
  const label = opts.providerName || 'Provider';

  if (malformedKey(key)) {
    return result('invalid', 'malformed', 'That does not look like a valid API key.');
  }

  const targets = targetsFor(opts.providerId, key, opts.baseUrl);
  if (!targets.length) {
    return result('unverifiable', 'notfound', 'No model-list endpoint for this provider. Key saved unverified.');
  }

  const t0 = performance.now();

  for (const t of targets) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
    if (opts.signal) {
      if (opts.signal.aborted) ac.abort();
      else opts.signal.addEventListener('abort', () => ac.abort(), { once: true });
    }

    const endpoint = t.url.split('?')[0];
    const elapsed = (): number => Math.round(performance.now() - t0);

    try {
      const res = await fetch(t.url, { method: 'GET', headers: t.headers, signal: ac.signal });
      const latencyMs = elapsed();
      const status = res.status;

      /* Definitive rejection — provider ne khud key reject ki */
      if (status === 401 || status === 403) {
        return result('invalid', 'auth',
          `${label} rejected this key (${status}). Check or regenerate it.`,
          { httpStatus: status, latencyMs, endpoint });
      }

      /* Key authenticated, balance nahi — key valid hai */
      if (status === 402) {
        return result('valid', 'quota',
          `${label} accepted the key, but the account has no balance.`,
          { httpStatus: status, latencyMs, endpoint });
      }

      if (status === 429) {
        return result('unverifiable', 'rate',
          `${label} rate-limited the check. Key saved unverified.`,
          { httpStatus: status, latencyMs, endpoint });
      }

      /* Endpoint galat ho sakta hai — doosra candidate try karo */
      if (status === 404) continue;

      if (status >= 500) {
        return result('unverifiable', 'server',
          `${label} server error (${status}). Key saved unverified.`,
          { httpStatus: status, latencyMs, endpoint });
      }

      if (!res.ok) {
        return result('unverifiable', 'server',
          `${label} returned ${status}. Key saved unverified.`,
          { httpStatus: status, latencyMs, endpoint });
      }

      let body: unknown = null;
      try { body = await res.json(); } catch { /* non-JSON 200 = still authenticated */ }
      const inv = inventory(body);

      if (inv.total === 0) {
        return result('valid', 'empty',
          `${label} accepted the key, but returned no models.`,
          { httpStatus: status, latencyMs, endpoint });
      }

      return result('valid', 'ok',
        `Verified · ${inv.total} models available.`,
        {
          httpStatus: status, latencyMs, endpoint,
          modelCount: inv.total, freeCount: inv.free, maxContext: inv.maxCtx,
        });
    } catch (err: unknown) {
      const latencyMs = elapsed();
      const aborted = err instanceof Error && err.name === 'AbortError';
      if (aborted) {
        return result('unverifiable', 'timeout',
          `${label} did not respond in time. Key saved unverified.`,
          { latencyMs, endpoint });
      }
      /* Browser ne request roki (CORS) — key galat hone ka proof nahi */
      return result('unverifiable', 'cors',
        `Browser blocked verification (CORS). Key saved unverified.`,
        { latencyMs, endpoint });
    } finally {
      clearTimeout(timer);
    }
  }

  return result('unverifiable', 'notfound',
    `No model-list endpoint responded. Key saved unverified.`,
    { latencyMs: Math.round(performance.now() - t0) });
}