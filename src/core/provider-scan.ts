/**
 * provider-scan.ts — LIVE KEY SCANNER
 * ✅ /models fetch → full inventory · free/paid · context · pricing
 * ✅ Adapters: OpenAI / Gemini / Anthropic / Cohere
 * ✅ 24h cache · CORS-safe · key NEVER logged
 */
import { PROVIDER_REGISTRY } from './providers';
import { loadApiKey } from './crypto';

const CACHE_PREFIX = 'asuum_scan_v1_';
const TTL = 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 12000;

export type ScanStatus = 'ok' | 'invalid' | 'cors' | 'unsupported' | 'nokey' | 'error';
export type ModelFilter = 'all' | 'free' | 'paid';

export interface ScannedModel {
  id: string; label: string; owner: string; free: boolean;
  inPrice: number | null; outPrice: number | null; context: number; created: number;
}

export interface ScanReport {
  providerId: string; providerName: string; status: ScanStatus; message: string;
  scannedAt: number; latencyMs: number; endpoint: string; keyMask: string;
  models: ScannedModel[]; total: number; freeCount: number; paidCount: number;
  maxContext: number; pricingKnown: boolean; freeTier: boolean;
}

const FREE_TIER = new Set(['groq', 'gemini', 'openrouter', 'cerebras', 'mistral', 'nvidia']);

type Shape = 'openai' | 'gemini' | 'anthropic' | 'cohere';
interface Target { url: string; headers: Record<string, string>; shape: Shape }
interface RawModel {
  id?: string; name?: string; display_name?: string; displayName?: string;
  owned_by?: string; ownedBy?: string; created?: number; created_at?: number;
  context_length?: number; context_window?: number; inputTokenLimit?: number; max_tokens?: number;
  pricing?: { prompt?: string; completion?: string };
}
interface RawBody { data?: RawModel[]; models?: RawModel[]; error?: { message?: string } }

const num = (v: unknown): number | null => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const maskKey = (k: string): string => k.length <= 10 ? '••••' : `${k.slice(0, 6)}••••${k.slice(-4)}`;

function baseUrlFor(pid: string): string | null {
  if (pid.startsWith('custom_')) {
    try {
      const raw = localStorage.getItem('asuum_custom_' + pid);
      if (raw) { const c = JSON.parse(raw) as { baseUrl?: string }; if (c.baseUrl) return c.baseUrl; }
    } catch { /* ignore */ }
    return null;
  }
  return PROVIDER_REGISTRY[pid]?.baseUrl ?? null;
}

function targetFor(pid: string, key: string): Target | null {
  if (pid === 'gemini') return {
    url: `https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${encodeURIComponent(key)}`,
    headers: {}, shape: 'gemini',
  };
  if (pid === 'anthropic') return {
    url: 'https://api.anthropic.com/v1/models?limit=200',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    shape: 'anthropic',
  };
  if (pid === 'cohere') return {
    url: 'https://api.cohere.ai/v2/models?page_size=200',
    headers: { Authorization: `Bearer ${key}` }, shape: 'cohere',
  };
  const base = baseUrlFor(pid);
  if (!base) return null;
  return {
    url: `${base.replace(/\/+$/, '')}/models`,
    headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' }, shape: 'openai',
  };
}

function parse(body: RawBody, shape: Shape): ScannedModel[] {
  const rows: RawModel[] = Array.isArray(body.data) ? body.data
    : Array.isArray(body.models) ? body.models
    : Array.isArray(body as unknown as RawModel[]) ? (body as unknown as RawModel[]) : [];

  const out: ScannedModel[] = [];
  for (const r of rows) {
    let id = String(r.id ?? r.name ?? '').trim();
    if (!id) continue;
    if (shape === 'gemini') id = id.replace(/^models\//, '');

    const pin = num(r.pricing?.prompt), pout = num(r.pricing?.completion);
    const inPrice = pin === null ? null : pin * 1_000_000;
    const outPrice = pout === null ? null : pout * 1_000_000;
    const free = /:free$/i.test(id) || (inPrice !== null && inPrice === 0 && (outPrice ?? 0) === 0);

    out.push({
      id,
      label: String(r.display_name ?? r.displayName ?? id),
      owner: String(r.owned_by ?? r.ownedBy ?? ''),
      free, inPrice, outPrice,
      context: num(r.context_length) ?? num(r.context_window) ?? num(r.inputTokenLimit) ?? num(r.max_tokens) ?? 0,
      created: num(r.created) ?? num(r.created_at) ?? 0,
    });
  }
  out.sort((a, b) => (Number(b.free) - Number(a.free)) || (b.context - a.context) || a.id.localeCompare(b.id));
  return out;
}

function readCache(pid: string): ScanReport | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + pid);
    if (!raw) return null;
    const r = JSON.parse(raw) as ScanReport;
    return r && r.providerId ? r : null;
  } catch { return null; }
}
function writeCache(r: ScanReport): void {
  try { localStorage.setItem(CACHE_PREFIX + r.providerId, JSON.stringify(r)); } catch { /* quota */ }
}

export const getCachedScan = (pid: string): ScanReport | null => readCache(pid);
export const scanFresh = (pid: string): boolean => {
  const r = readCache(pid);
  return !!r && r.status === 'ok' && Date.now() - r.scannedAt < TTL;
};
export const clearScan = (pid: string): void => {
  try { localStorage.removeItem(CACHE_PREFIX + pid); } catch { /* ignore */ }
};
export function clearAllScans(): void {
  try {
    const kill: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX)) kill.push(k);
    }
    kill.forEach(k => localStorage.removeItem(k));
  } catch { /* ignore */ }
}

function blank(pid: string, status: ScanStatus, message: string, endpoint = ''): ScanReport {
  return {
    providerId: pid, providerName: PROVIDER_REGISTRY[pid]?.displayName ?? pid,
    status, message, scannedAt: Date.now(), latencyMs: 0, endpoint, keyMask: '',
    models: [], total: 0, freeCount: 0, paidCount: 0, maxContext: 0,
    pricingKnown: false, freeTier: FREE_TIER.has(pid),
  };
}

/** Cache-first unless force. Never throws. Key sirf header mein jaati hai. */
export async function scanProvider(pid: string, force = false): Promise<ScanReport> {
  const cached = readCache(pid);
  if (cached && !force && cached.status === 'ok' && Date.now() - cached.scannedAt < TTL) return cached;

  let loaded: string | null = null;
  try { loaded = await loadApiKey(pid); } catch { loaded = null; }
  if (!loaded) return blank(pid, 'nokey', 'No saved key found for this provider.');

  /* const string — catch/finally mein bhi type-safe */
  const key: string = loaded;
  loaded = null;

  const target = targetFor(pid, key);
  if (!target) return blank(pid, 'unsupported', 'This provider has no known model-list endpoint.');

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
  const t0 = performance.now();
  const mask = maskKey(key);
  const fail = (status: ScanStatus, message: string): ScanReport => {
    const r = blank(pid, status, message, target.url);
    r.latencyMs = Math.round(performance.now() - t0);
    r.keyMask = mask;
    writeCache(r);
    return r;
  };

  try {
    const res = await fetch(target.url, { method: 'GET', headers: target.headers, signal: ac.signal });
    const latencyMs = Math.round(performance.now() - t0);

    if (res.status === 401 || res.status === 403) return fail('invalid', 'Key rejected by provider (401/403). It may be expired or revoked.');
    if (!res.ok) return fail('error', `Provider returned HTTP ${res.status}.`);

    const models = parse((await res.json()) as RawBody, target.shape);
    if (!models.length) return fail('error', 'Connected, but the provider returned an empty model list.');

    const pricingKnown = models.some(m => m.inPrice !== null);
    const freeCount = models.filter(m => m.free).length;
    const report: ScanReport = {
      providerId: pid, providerName: PROVIDER_REGISTRY[pid]?.displayName ?? pid,
      status: 'ok', message: 'Key verified · live inventory fetched.',
      scannedAt: Date.now(), latencyMs, endpoint: target.url.split('?')[0], keyMask: mask,
      models, total: models.length, freeCount,
      paidCount: pricingKnown ? models.length - freeCount : 0,
      maxContext: models.reduce((m, x) => Math.max(m, x.context), 0),
      pricingKnown, freeTier: FREE_TIER.has(pid),
    };
    writeCache(report);
    return report;
  } catch (e) {
    const aborted = e instanceof Error && e.name === 'AbortError';
    return fail(aborted ? 'error' : 'cors', aborted
      ? 'Scan timed out. Provider may be slow or unreachable.'
      : 'Browser blocked the request (CORS) or network failed. Key is still saved and usable.');
  } finally {
    clearTimeout(timer);
  }
}

/* ── display helpers ── */
export function scanAgeLabel(r: ScanReport | null): string {
  if (!r) return 'never scanned';
  const m = Math.floor((Date.now() - r.scannedAt) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h ago` : `${Math.floor(h / 24)}d ago`;
}
export const ctxLabel = (n: number): string =>
  !n ? '—' : n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : `${Math.round(n / 1000)}K`;

export function priceCell(m: ScannedModel): string {
  if (m.free) return 'Free';
  if (m.inPrice === null) return '—';
  const i = m.inPrice < 0.01 ? '<$0.01' : `$${m.inPrice.toFixed(2)}`;
  const o = m.outPrice === null ? '' : m.outPrice < 0.01 ? ' / <$0.01' : ` / $${m.outPrice.toFixed(2)}`;
  return `${i}${o} per M`;
}

export function filterModels(r: ScanReport, q: string, f: ModelFilter): ScannedModel[] {
  let list = r.models;
  if (f === 'free') list = list.filter(m => m.free);
  else if (f === 'paid') list = list.filter(m => !m.free);
  const s = q.trim().toLowerCase();
  if (!s) return list;
  return list.filter(m => m.id.toLowerCase().includes(s) || m.label.toLowerCase().includes(s) || m.owner.toLowerCase().includes(s));
}