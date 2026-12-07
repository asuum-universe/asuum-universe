/**
 * key-validate.ts — VERIFICATION + 3-LAYER UNIVERSAL DISCOVERY
 * --------------------------------------------------------------------------
 * discoverEndpoint() kisi bhi key + kisi bhi seed ke liye endpoint dhoondta hai:
 *   L1. Seed → catalog fuzzy match  ("gemini 2" → gemini → googleapis endpoint)
 *   L2. Seed → generic domain patterns (api.{slug}.{tld}/v1 …)
 *   L3. KEY-DRIVEN: key ko har known provider pe probe karo — jo accept kare
 *       wahi provider. Naam kuch bhi ho, key khud identify kar leti hai.
 *
 * Return mein providerId bhi aata hai taaki known provider ka native adapter
 * (Gemini / Anthropic / Cohere) automatically use ho.
 * Key kabhi log nahi hoti, error mein echo nahi hoti.
 */
import {
  resolveProvider, normalizeBaseUrl, deriveBaseCandidates,
  matchKnownProviders, allKnownProviders, detectProviderFromApiKey,
} from './providers';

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
const DISCOVER_TIMEOUT = 6500;
const DISCOVER_BATCH = 4;
const IDENTIFY_BATCH = 5;

interface Target { url: string; headers: Record<string, string> }

function bearer(key: string): Record<string, string> {
  return { Authorization: `Bearer ${key}`, Accept: 'application/json' };
}

function hostOf(u: string): string {
  try { return new URL(u.includes('://') ? u : 'https://' + u).hostname.toLowerCase(); }
  catch { return ''; }
}

function targetsFor(providerId: string, key: string, customBase?: string): Target[] {
  const base = customBase
    ? normalizeBaseUrl(customBase)
    : (resolveProvider(providerId)?.baseUrl ?? '');
  const host = hostOf(base);

  if (/anthropic\.com$/.test(host)) {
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
  if (/cohere\.(ai|com)$/.test(host)) {
    return [{ url: 'https://api.cohere.ai/v2/models?page_size=1', headers: bearer(key) }];
  }
  if (/generativelanguage\.googleapis\.com$/.test(host)) {
    return [
      { url: 'https://generativelanguage.googleapis.com/v1beta/openai/models', headers: bearer(key) },
      {
        url: 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1',
        headers: { 'x-goog-api-key': key, Accept: 'application/json' },
      },
    ];
  }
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
    maxCtx = Math.max(maxCtx, num(r?.context_length), num(r?.context_window), num(r?.inputTokenLimit), num(r?.max_tokens));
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

      if (status === 401 || status === 403) {
        return result('invalid', 'auth', `${label} rejected this key (${status}). Check or regenerate it.`,
          { httpStatus: status, latencyMs, endpoint });
      }
      if (status === 402) {
        return result('valid', 'quota', `${label} accepted the key, but the account has no balance.`,
          { httpStatus: status, latencyMs, endpoint });
      }
      if (status === 429) {
        return result('unverifiable', 'rate', `${label} rate-limited the check. Key saved unverified.`,
          { httpStatus: status, latencyMs, endpoint });
      }
      if (status === 404) continue;
      if (status >= 500) {
        return result('unverifiable', 'server', `${label} server error (${status}). Key saved unverified.`,
          { httpStatus: status, latencyMs, endpoint });
      }
      if (!res.ok) {
        return result('unverifiable', 'server', `${label} returned ${status}. Key saved unverified.`,
          { httpStatus: status, latencyMs, endpoint });
      }

      let body: unknown = null;
      try { body = await res.json(); } catch { /* non-JSON 200 = authenticated */ }
      const inv = inventory(body);

      if (inv.total === 0) {
        return result('valid', 'empty', `${label} accepted the key, but returned no models.`,
          { httpStatus: status, latencyMs, endpoint });
      }
      return result('valid', 'ok', `Verified · ${inv.total} models available.`, {
        httpStatus: status, latencyMs, endpoint,
        modelCount: inv.total, freeCount: inv.free, maxContext: inv.maxCtx,
      });
    } catch (err: unknown) {
      const latencyMs = elapsed();
      const aborted = err instanceof Error && err.name === 'AbortError';
      if (aborted) {
        return result('unverifiable', 'timeout', `${label} did not respond in time. Key saved unverified.`,
          { latencyMs, endpoint });
      }
      return result('unverifiable', 'cors', `Browser blocked verification (CORS). Key saved unverified.`,
        { latencyMs, endpoint });
    } finally {
      clearTimeout(timer);
    }
  }

  return result('unverifiable', 'notfound', `No model-list endpoint responded. Key saved unverified.`,
    { latencyMs: Math.round(performance.now() - t0) });
}

/* ══════════════════════════════════════════════════════════
   3-LAYER UNIVERSAL DISCOVERY
   ══════════════════════════════════════════════════════════ */
export interface Discovery {
  baseUrl: string;
  providerId: string | null;
  providerName: string;
  probe: KeyProbe;
}

export type DiscoverStage = 'catalog' | 'domains' | 'identify';

async function tryCandidate(base: string, key: string, signal?: AbortSignal): Promise<Discovery | null> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), DISCOVER_TIMEOUT);
  if (signal) {
    if (signal.aborted) ac.abort();
    else signal.addEventListener('abort', () => ac.abort(), { once: true });
  }
  const url = base.replace(/\/+$/, '') + '/models';
  const t0 = performance.now();
  try {
    const res = await fetch(url, { method: 'GET', headers: bearer(key), signal: ac.signal });
    const latencyMs = Math.round(performance.now() - t0);
    if (res.status === 200 || res.status === 402) {
      let body: unknown = null;
      try { body = await res.json(); } catch { /* ignore */ }
      const inv = inventory(body);
      return {
        baseUrl: base, providerId: null, providerName: '',
        probe: {
          verdict: 'valid',
          reason: res.status === 402 ? 'quota' : (inv.total ? 'ok' : 'empty'),
          httpStatus: res.status, latencyMs, endpoint: url,
          modelCount: inv.total, freeCount: inv.free, maxContext: inv.maxCtx,
          message: inv.total ? `Verified · ${inv.total} models available.` : 'Endpoint accepted the key.',
        },
      };
    }
    return null;
  } catch { return null; }
  finally { clearTimeout(timer); }
}

/**
 * Seed kuch bhi ho ("gemini 2", "my llm", "example.com") — endpoint mil hi jayega
 * agar key valid hai. Teen layer, best-first.
 */
export async function discoverEndpoint(
  key: string,
  seed: string,
  signal?: AbortSignal,
  onProgress?: (stage: DiscoverStage, done: number, total: number) => void
): Promise<Discovery | null> {
  const k = key.trim();
  if (malformedKey(k)) return null;

  /* L0: key prefix se direct provider (seed galat ho to bhi) */
  const byPrefix = detectProviderFromApiKey(k);
  if (byPrefix) {
    onProgress?.('catalog', 1, 1);
    const p = await probeApiKey({ providerId: byPrefix.id, apiKey: k, providerName: byPrefix.displayName, signal });
    if (p.verdict === 'valid') {
      return { baseUrl: byPrefix.baseUrl, providerId: byPrefix.id, providerName: byPrefix.displayName, probe: p };
    }
  }

  /* L1: seed → catalog fuzzy match */
  const matches = matchKnownProviders(seed);
  for (let i = 0; i < matches.length; i++) {
    if (signal?.aborted) return null;
    const m = matches[i];
    onProgress?.('catalog', i + 1, matches.length);
    const p = await probeApiKey({ providerId: m.id, apiKey: k, providerName: m.displayName, signal });
    if (p.verdict === 'valid') {
      return { baseUrl: m.baseUrl, providerId: m.id, providerName: m.displayName, probe: p };
    }
  }

  /* L2: seed → generic domain patterns */
  const candidates = deriveBaseCandidates(seed);
  for (let i = 0; i < candidates.length; i += DISCOVER_BATCH) {
    if (signal?.aborted) return null;
    const batch = candidates.slice(i, i + DISCOVER_BATCH);
    const hits = await Promise.all(batch.map(b => tryCandidate(b, k, signal)));
    onProgress?.('domains', Math.min(i + batch.length, candidates.length), candidates.length);
    const win = hits.find((h): h is Discovery => h !== null);
    if (win) return win;
  }

  /* L3: KEY-DRIVEN — key ko har known provider pe try karo */
  const all = allKnownProviders().filter(m => !matches.some(x => x.id === m.id) && m.id !== byPrefix?.id);
  for (let i = 0; i < all.length; i += IDENTIFY_BATCH) {
    if (signal?.aborted) return null;
    const batch = all.slice(i, i + IDENTIFY_BATCH);
    const probes = await Promise.all(batch.map(async m => {
      const p = await probeApiKey({ providerId: m.id, apiKey: k, providerName: m.displayName, signal });
      return p.verdict === 'valid' ? { m, p } : null;
    }));
    onProgress?.('identify', Math.min(i + batch.length, all.length), all.length);
    const win = probes.find((x): x is { m: typeof all[number]; p: KeyProbe } => x !== null);
    if (win) {
      return {
        baseUrl: win.m.baseUrl, providerId: win.m.id,
        providerName: win.m.displayName, probe: win.p,
      };
    }
  }

  return null;
}