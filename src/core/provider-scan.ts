/**
 * provider-scan.ts — LIVE KEY SCANNER v2 (Multi-provider intelligence)
 * ✅ Gemini: "models" array + name prefix stripping + free model DB
 * ✅ Anthropic: x-api-key header + claude model parsing
 * ✅ Cohere: v2 API + model list
 * ✅ OpenAI-compatible: Groq, DeepSeek, OpenRouter, Together, Fireworks, Mistral, NVIDIA, Cerebras, SambaNova, Hyperbolic, Novita, AI21, Perplexity, xAI, OpenAI
 * ✅ Built-in free model intelligence (hardcoded per provider)
 * ✅ Built-in pricing intelligence (hardcoded per provider per model)
 * ✅ 24h cache · CORS-safe · key NEVER logged
 */
import { PROVIDER_REGISTRY } from './providers';
import { loadApiKey } from './crypto';

const CACHE_PREFIX = 'asuum_scan_v2_';
const TTL = 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 15000;

export type ScanStatus = 'ok' | 'invalid' | 'cors' | 'unsupported' | 'nokey' | 'error';

export interface ScannedModel {
  id: string;
  label: string;
  owner: string;
  free: boolean;
  inPrice: number | null;
  outPrice: number | null;
  context: number;
  created: number;
  modalities?: string[];
}

export interface ScanReport {
  providerId: string;
  providerName: string;
  status: ScanStatus;
  message: string;
  scannedAt: number;
  latencyMs: number;
  endpoint: string;
  keyMask: string;
  models: ScannedModel[];
  total: number;
  freeCount: number;
  paidCount: number;
  maxContext: number;
  pricingKnown: boolean;
  freeTier: boolean;
}

/* ── Known free-tier providers ── */
const FREE_TIER_PROVIDERS = new Set([
  'groq', 'gemini', 'openrouter', 'cerebras', 'mistral', 'nvidia',
  'sambanova', 'hyperbolic', 'together', 'novita',
]);

/* ── Known free models per provider (hardcoded intelligence) ── */
const KNOWN_FREE_MODELS: Record<string, Set<string>> = {
  openrouter: new Set([
    'meta-llama/llama-3.2-3b-instruct:free',
    'meta-llama/llama-3.1-8b-instruct:free',
    'meta-llama/llama-3.1-70b-instruct:free',
    'meta-llama/llama-3.3-70b-instruct:free',
    'meta-llama/llama-3-8b-instruct:free',
    'qwen/qwen-2.5-72b-instruct:free',
    'qwen/qwen-2.5-7b-instruct:free',
    'qwen/qwen-2.5-coder-32b-instruct:free',
    'mistralai/mistral-7b-instruct:free',
    'mistralai/mistral-7b-instruct-v0.3:free',
    'google/gemma-2-9b-it:free',
    'google/gemma-2-27b-it:free',
    'microsoft/phi-3-medium-128k-instruct:free',
    'microsoft/phi-3-mini-128k-instruct:free',
    'nousresearch/hermes-3-llama-3.1-405b:free',
    'huggingfaceh4/zephyr-7b-beta:free',
  ]),
  groq: new Set([
    'llama-3.1-8b-instant', 'llama-3.1-70b-versatile', 'llama-3.3-70b-versatile',
    'llama3-8b-8192', 'llama3-70b-8192', 'llama-guard-3-8b',
    'gemma2-9b-it', 'gemma-7b-it', 'mixtral-8x7b-32768',
  ]),
  gemini: new Set([
    'gemini-1.5-flash', 'gemini-1.5-flash-8b', 'gemini-1.5-flash-8b-latest',
    'gemini-1.5-flash-latest', 'gemini-pro', 'gemini-1.0-pro',
    'gemini-2.0-flash-exp', 'gemini-2.0-flash-thinking-exp',
    'gemini-exp-1206',
    'text-embedding-004', 'aqa',
  ]),
  cerebras: new Set(['llama3.1-8b', 'llama3.1-70b', 'llama-3.3-70b']),
  sambanova: new Set(['Meta-Llama-3.1-8B-Instruct', 'Meta-Llama-3.1-70B-Instruct', 'Meta-Llama-3.1-405B-Instruct']),
  hyperbolic: new Set(['meta-llama/Meta-Llama-3-8B-Instruct']),
  mistral: new Set(['open-mistral-7b', 'open-mixtral-8x7b', 'open-mixtral-8x22b', 'mistral-small-latest']),
};

/* ── Pricing intelligence (USD per 1M tokens) ── */
const KNOWN_PRICING: Record<string, Record<string, { in: number; out: number }>> = {
  gemini: {
    'gemini-1.5-pro': { in: 1.25, out: 5.0 },
    'gemini-1.5-pro-latest': { in: 1.25, out: 5.0 },
    'gemini-1.5-flash': { in: 0.075, out: 0.30 },
    'gemini-1.5-flash-8b': { in: 0.0375, out: 0.15 },
    'gemini-2.0-flash-exp': { in: 0.075, out: 0.30 },
    'gemini-2.0-flash-thinking-exp': { in: 0.075, out: 0.30 },
  },
  openai: {
    'gpt-4o': { in: 2.50, out: 10.0 },
    'gpt-4o-mini': { in: 0.15, out: 0.60 },
    'gpt-4-turbo': { in: 10.0, out: 30.0 },
    'gpt-3.5-turbo': { in: 0.50, out: 1.50 },
    'o1': { in: 15.0, out: 60.0 },
    'o1-mini': { in: 3.0, out: 12.0 },
  },
  anthropic: {
    'claude-3-5-sonnet-latest': { in: 3.0, out: 15.0 },
    'claude-3-5-sonnet-20241022': { in: 3.0, out: 15.0 },
    'claude-3-5-haiku-latest': { in: 0.80, out: 4.0 },
    'claude-3-5-haiku-20241022': { in: 0.80, out: 4.0 },
    'claude-3-opus-latest': { in: 15.0, out: 75.0 },
    'claude-3-opus-20240229': { in: 15.0, out: 75.0 },
    'claude-3-sonnet-20240229': { in: 3.0, out: 15.0 },
    'claude-3-haiku-20240307': { in: 0.25, out: 1.25 },
  },
  deepseek: {
    'deepseek-chat': { in: 0.14, out: 0.28 },
    'deepseek-coder': { in: 0.14, out: 0.28 },
    'deepseek-reasoner': { in: 0.55, out: 2.19 },
  },
  mistral: {
    'mistral-large-latest': { in: 2.0, out: 6.0 },
    'mistral-small-latest': { in: 0.20, out: 0.60 },
    'codestral-latest': { in: 0.30, out: 0.90 },
  },
};

type Shape = 'openai' | 'gemini' | 'anthropic' | 'cohere';
interface Target { url: string; headers: Record<string, string>; shape: Shape }

/* ── Helpers ── */
const num = (v: unknown): number | null => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

function maskKey(key: string): string {
  if (key.length <= 10) return '••••';
  return `${key.slice(0, 6)}••••${key.slice(-4)}`;
}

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

/* ── Per-provider endpoint selection ── */
function targetFor(pid: string, key: string): Target | null {
  if (pid === 'gemini') {
    return {
      url: `https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${encodeURIComponent(key)}`,
      headers: {},
      shape: 'gemini',
    };
  }
  if (pid === 'anthropic') {
    return {
      url: 'https://api.anthropic.com/v1/models?limit=200',
      headers: {
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      shape: 'anthropic',
    };
  }
  if (pid === 'cohere') {
    return {
      url: 'https://api.cohere.ai/v2/models?page_size=200',
      headers: { Authorization: `Bearer ${key}` },
      shape: 'cohere',
    };
  }
  const base = baseUrlFor(pid);
  if (!base) return null;
  return {
    url: `${base.replace(/\/+$/, '')}/models`,
    headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
    shape: 'openai',
  };
}

/* ── Intelligence: is this model free / what's its price? ── */
function isModelFree(pid: string, modelId: string, apiPrice: number | null): boolean {
  if (apiPrice === 0) return true;
  if (/:free$/i.test(modelId)) return true;
  const known = KNOWN_FREE_MODELS[pid];
  if (!known) return false;
  if (known.has(modelId)) return true;
  for (const k of known) if (modelId.startsWith(k + '-') || modelId === k) return true;
  return false;
}

function getModelPricing(pid: string, modelId: string, apiIn: number | null, apiOut: number | null): { in: number | null; out: number | null } {
  if (apiIn !== null || apiOut !== null) return { in: apiIn, out: apiOut };
  const known = KNOWN_PRICING[pid];
  if (!known) return { in: null, out: null };
  const exact = known[modelId];
  if (exact) return { in: exact.in, out: exact.out };
  // Base model match (e.g. "gemini-1.5-pro-002" → "gemini-1.5-pro")
  for (const [k, p] of Object.entries(known)) {
    if (modelId.startsWith(k + '-') || modelId.startsWith(k + '_') || modelId.startsWith(k + ':')) return { in: p.in, out: p.out };
  }
  return { in: null, out: null };
}

/* ── Shape parsers ── */
interface ParsedRow {
  id: string;
  label: string;
  owner: string;
  context: number;
  created: number;
  apiIn: number | null;
  apiOut: number | null;
}

function parseOpenAI(data: unknown[]): ParsedRow[] {
  const out: ParsedRow[] = [];
  for (const r of data as Array<Record<string, unknown>>) {
    const id = String(r.id ?? r.name ?? '').trim();
    if (!id) continue;
    const pricing = r.pricing as { prompt?: string; completion?: string } | undefined;
    const pin = num(pricing?.prompt);
    const pout = num(pricing?.completion);
    out.push({
      id,
      label: String(r.display_name ?? r.displayName ?? r.name ?? id),
      owner: String(r.owned_by ?? r.ownedBy ?? ''),
      context: num(r.context_length) ?? num(r.context_window) ?? num(r.inputTokenLimit) ?? num(r.max_tokens) ?? 0,
      created: num(r.created) ?? num(r.created_at) ?? 0,
      apiIn: pin === null ? null : pin * 1_000_000,
      apiOut: pout === null ? null : pout * 1_000_000,
    });
  }
  return out;
}

function parseGemini(data: unknown[]): ParsedRow[] {
  const out: ParsedRow[] = [];
  for (const r of data as Array<Record<string, unknown>>) {
    const rawName = String(r.name ?? '').trim();
    if (!rawName) continue;
    const id = rawName.replace(/^models\//, '');
    out.push({
      id,
      label: String(r.displayName ?? r.display_name ?? id),
      owner: 'Google',
      context: num(r.inputTokenLimit) ?? num(r.contextLength) ?? 0,
      created: 0,
      apiIn: null, apiOut: null,
    });
  }
  return out;
}

function parseAnthropic(data: unknown[]): ParsedRow[] {
  const out: ParsedRow[] = [];
  for (const r of data as Array<Record<string, unknown>>) {
    const id = String(r.id ?? r.model_id ?? '').trim();
    if (!id) continue;
    out.push({
      id,
      label: String(r.display_name ?? r.displayName ?? id),
      owner: 'Anthropic',
      context: num(r.context_window) ?? num(r.max_tokens) ?? 0,
      created: num(r.created_at) ? Date.parse(String(r.created_at)) / 1000 : 0,
      apiIn: null, apiOut: null,
    });
  }
  return out;
}

function parseCohere(data: unknown[]): ParsedRow[] {
  const out: ParsedRow[] = [];
  for (const r of data as Array<Record<string, unknown>>) {
    const id = String(r.name ?? r.model_id ?? r.id ?? '').trim();
    if (!id) continue;
    out.push({
      id,
      label: String(r.display_name ?? r.displayName ?? id),
      owner: 'Cohere',
      context: num(r.context_length) ?? num(r.contextLength) ?? 0,
      created: 0,
      apiIn: null, apiOut: null,
    });
  }
  return out;
}

/* ── Main parser dispatcher ── */
function parseBody(body: unknown, shape: Shape): ParsedRow[] {
  const b = body as Record<string, unknown>;
  let rows: unknown[] = [];
  if (Array.isArray(b.data)) rows = b.data as unknown[];
  else if (Array.isArray(b.models)) rows = b.models as unknown[];
  else if (Array.isArray(body)) rows = body as unknown[];

  switch (shape) {
    case 'openai': return parseOpenAI(rows);
    case 'gemini': return parseGemini(rows);
    case 'anthropic': return parseAnthropic(rows);
    case 'cohere': return parseCohere(rows);
  }
}

/* ── Cache ── */
function readCache(pid: string): ScanReport | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + pid);
    if (!raw) return null;
    const r = JSON.parse(raw) as ScanReport;
    if (!r || !r.providerId) return null;
    return r;
  } catch { return null; }
}

function writeCache(r: ScanReport): void {
  try { localStorage.setItem(CACHE_PREFIX + r.providerId, JSON.stringify(r)); } catch { /* quota */ }
}

export function getCachedScan(pid: string): ScanReport | null { return readCache(pid); }

export function scanFresh(pid: string): boolean {
  const r = readCache(pid);
  return !!r && r.status === 'ok' && Date.now() - r.scannedAt < TTL;
}

export function clearScan(pid: string): void {
  try { localStorage.removeItem(CACHE_PREFIX + pid); } catch { /* ignore */ }
}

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

function blank(pid: string, status: ScanStatus, message: string, endpoint = '', keyMask = ''): ScanReport {
  return {
    providerId: pid,
    providerName: PROVIDER_REGISTRY[pid]?.displayName ?? pid,
    status, message,
    scannedAt: Date.now(),
    latencyMs: 0,
    endpoint,
    keyMask,
    models: [],
    total: 0, freeCount: 0, paidCount: 0, maxContext: 0,
    pricingKnown: false,
    freeTier: FREE_TIER_PROVIDERS.has(pid),
  };
}

/**
 * Scan a connected provider. Cache-first unless `force`.
 * Never throws. Key sirf request header mein jaati hai — log/store nahi hoti.
 */
export async function scanProvider(pid: string, force = false): Promise<ScanReport> {
  const cached = readCache(pid);
  if (cached && !force && cached.status === 'ok' && Date.now() - cached.scannedAt < TTL) return cached;

  let apiKey: string;
  try { 
    const loaded = await loadApiKey(pid);
    if (!loaded) return blank(pid, 'nokey', 'No saved key found for this provider.');
    apiKey = loaded;
  } catch { 
    return blank(pid, 'nokey', 'Failed to load API key from storage.');
  }

  const keyMask = maskKey(apiKey);
  const target = targetFor(pid, apiKey);
  if (!target) {
    return blank(pid, 'unsupported', 'This provider has no known model-list endpoint.', '', keyMask);
  }

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
  const t0 = performance.now();

  try {
    const res = await fetch(target.url, { method: 'GET', headers: target.headers, signal: ac.signal });
    const latencyMs = Math.round(performance.now() - t0);

    if (res.status === 401 || res.status === 403) {
      const r = blank(pid, 'invalid', 'Key rejected by provider (401/403). It may be expired or revoked.', target.url, keyMask);
      r.latencyMs = latencyMs;
      writeCache(r);
      return r;
    }
    if (!res.ok) {
      let errMsg = `Provider returned HTTP ${res.status}`;
      try {
        const errBody = await res.json() as { error?: { message?: string } };
        if (errBody?.error?.message) errMsg += `: ${errBody.error.message.slice(0, 80)}`;
      } catch { /* ignore */ }
      const r = blank(pid, 'error', errMsg, target.url, keyMask);
      r.latencyMs = latencyMs;
      writeCache(r);
      return r;
    }

    const body = await res.json();
    const parsed = parseBody(body, target.shape);
    if (!parsed.length) {
      const r = blank(pid, 'error', 'Connected, but the provider returned an empty model list.', target.url, keyMask);
      r.latencyMs = latencyMs;
      writeCache(r);
      return r;
    }

    /* ── Enrich with free/pricing intelligence ── */
    const models: ScannedModel[] = parsed.map(p => {
      const pricing = getModelPricing(pid, p.id, p.apiIn, p.apiOut);
      const free = isModelFree(pid, p.id, pricing.in);
      return {
        id: p.id,
        label: p.label,
        owner: p.owner,
        free,
        inPrice: pricing.in,
        outPrice: pricing.out,
        context: p.context,
        created: p.created,
      };
    });

    models.sort((a, b) =>
      (Number(b.free) - Number(a.free)) ||
      (b.context - a.context) ||
      a.id.localeCompare(b.id)
    );

    const pricingKnown = models.some(m => m.inPrice !== null);
    const freeCount = models.filter(m => m.free).length;

    const report: ScanReport = {
      providerId: pid,
      providerName: PROVIDER_REGISTRY[pid]?.displayName ?? pid,
      status: 'ok',
      message: `Key verified · ${models.length} models discovered.`,
      scannedAt: Date.now(),
      latencyMs,
      endpoint: target.url.split('?')[0],
      keyMask,
      models,
      total: models.length,
      freeCount,
      paidCount: pricingKnown ? models.length - freeCount : 0,
      maxContext: models.reduce((m, x) => Math.max(m, x.context), 0),
      pricingKnown,
      freeTier: FREE_TIER_PROVIDERS.has(pid),
    };
    writeCache(report);
    return report;
  } catch (e) {
    const aborted = e instanceof Error && e.name === 'AbortError';
    const msg = aborted
      ? 'Scan timed out. Provider may be slow or unreachable.'
      : 'Browser blocked the request (CORS) or network failed. Key is still saved and usable.';
    const r = blank(pid, aborted ? 'error' : 'cors', msg, target.url, keyMask);
    r.latencyMs = Math.round(performance.now() - t0);
    writeCache(r);
    return r;
  } finally {
    clearTimeout(timer);
  }
}

/* ── Display helpers ── */
export function scanAgeLabel(r: ScanReport | null): string {
  if (!r) return 'never scanned';
  const m = Math.floor((Date.now() - r.scannedAt) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export function ctxLabel(n: number): string {
  if (!n) return '—';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  return `${Math.round(n / 1000)}K`;
}

export function priceCell(m: ScannedModel): string {
  if (m.free) return 'Free';
  if (m.inPrice === null) return '—';
  const i = m.inPrice < 0.01 ? '<$0.01' : `$${m.inPrice.toFixed(2)}`;
  const o = m.outPrice === null ? '' : m.outPrice < 0.01 ? ' / <$0.01' : ` / $${m.outPrice.toFixed(2)}`;
  return `${i}${o} per M`;
}

export type ModelFilter = 'all' | 'free' | 'paid';

export function filterModels(r: ScanReport, q: string, f: ModelFilter): ScannedModel[] {
  let list = r.models;
  if (f === 'free') list = list.filter(m => m.free);
  else if (f === 'paid') list = list.filter(m => !m.free);
  const s = q.trim().toLowerCase();
  if (!s) return list;
  return list.filter(m =>
    m.id.toLowerCase().includes(s) ||
    m.label.toLowerCase().includes(s) ||
    m.owner.toLowerCase().includes(s)
  );
}