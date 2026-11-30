/**
 * provider-search.ts — UNIVERSE PROVIDER SEARCH (OpenRouter powered)
 * ✅ ONE fetch → 300+ models → 60+ unique providers (no API key needed)
 * ✅ localStorage cache (6h TTL) → instant local search + offline
 * ✅ Merges PROVIDER_REGISTRY → "direct key" vs "via OpenRouter"
 * ✅ Strict-TS, no `any`, abort-safe
 */
import { PROVIDER_REGISTRY } from './providers';

const CACHE_KEY = 'asuum_universe_providers_v1';
const CACHE_TTL = 6 * 60 * 60 * 1000;
const ENDPOINT = 'https://openrouter.ai/api/v1/models';
const OR_KEYS = 'https://openrouter.ai/settings/keys';

export interface UniverseProvider {
  id: string;                 // openrouter slug, e.g. "anthropic"
  name: string;               // pretty display name
  modelCount: number;
  freeCount: number;
  topModels: string[];        // up to 3 short model names
  minInput: number | null;    // USD per 1M tokens
  minOutput: number | null;
  maxContext: number;
  modalities: string[];
  keyUrl: string;             // direct console link OR openrouter
  directKey: boolean;         // present in PROVIDER_REGISTRY → paste-key works
  hasConsole: boolean;        // known public key console
  registryId: string | null;  // mapped registry id
}

interface ORPricing { prompt?: string; completion?: string; request?: string; image?: string }
interface ORArch { modality?: string; input_modalities?: string[]; output_modalities?: string[] }
interface ORModel {
  id: string;
  name?: string;
  context_length?: number;
  pricing?: ORPricing;
  architecture?: ORArch;
  top_provider?: { context_length?: number };
}
interface ORResponse { data?: ORModel[] }
interface CacheShape { at: number; list: UniverseProvider[] }

/* ── Pretty names for popular slugs ── */
const PRETTY: Record<string, string> = {
  openai: 'OpenAI', anthropic: 'Anthropic', google: 'Google', 'meta-llama': 'Meta Llama',
  mistralai: 'Mistral AI', 'x-ai': 'xAI', qwen: 'Qwen · Alibaba', deepseek: 'DeepSeek',
  cohere: 'Cohere', microsoft: 'Microsoft', amazon: 'Amazon Bedrock', nvidia: 'NVIDIA',
  allenai: 'AllenAI', ai21: 'AI21 Labs', 'z-ai': 'Z.ai', moonshotai: 'Moonshot AI',
  '01-ai': '01.AI', tencent: 'Tencent', bytedance: 'ByteDance', baidu: 'Baidu',
  minimax: 'MiniMax', perplexity: 'Perplexity', groq: 'Groq', together: 'Together AI',
  fireworks: 'Fireworks', openrouter: 'OpenRouter', inflection: 'Inflection',
  databricks: 'Databricks', upstage: 'Upstage', liquid: 'Liquid AI', nousresearch: 'Nous Research',
  'arcee-ai': 'Arcee AI', gryphe: 'Gryphe', sao10k: 'SAO10K', thedrummer: 'TheDrummer',
  neversleep: 'NeverSleep', cognitivecomputations: 'Cognitive Computations', huggingfaceh4: 'HuggingFace H4',
  alibaba: 'Alibaba', stepfun: 'StepFun', internlm: 'InternLM', opengvlab: 'OpenGVLab',
  inclusionai: 'InclusionAI', tngtech: 'TNG Tech', raifle: 'Raifle', aion: 'Aion Labs',
};

/* ── Known public key consoles ── */
const CONSOLE: Record<string, string> = {
  openai: 'https://platform.openai.com/api-keys',
  anthropic: 'https://console.anthropic.com/settings/keys',
  google: 'https://aistudio.google.com/apikey',
  mistralai: 'https://console.mistral.ai/api-keys',
  deepseek: 'https://platform.deepseek.com/api_keys',
  cohere: 'https://dashboard.cohere.com/api-keys',
  'x-ai': 'https://console.x.ai',
  groq: 'https://console.groq.com/keys',
  together: 'https://api.together.xyz/settings/api-keys',
  fireworks: 'https://fireworks.ai/account/api-keys',
  perplexity: 'https://www.perplexity.ai/settings/api',
  nvidia: 'https://build.nvidia.com/settings/api-keys',
  qwen: 'https://dashscope.console.aliyun.com/apiKey',
  moonshotai: 'https://platform.moonshot.cn/console/api-keys',
  'z-ai': 'https://open.bigmodel.cn/usercenter/apikeys',
  minimax: 'https://platform.minimaxi.com/user-center/basic-information/interface-key',
  '01-ai': 'https://platform.lingyiwanwu.com/apikeys',
  ai21: 'https://studio.ai21.com/account/api-key',
  upstage: 'https://console.upstage.ai/api-keys',
  openrouter: OR_KEYS,
  microsoft: 'https://portal.azure.com/#view/HubsExtension/BrowseAll',
  amazon: 'https://console.aws.amazon.com/bedrock/home#/api-keys',
  baidu: 'https://console.bce.baidu.com/qianfan/ais/console/applicationConsole/application',
  tencent: 'https://console.cloud.tencent.com/hunyuan/api-key',
  bytedance: 'https://console.volcengine.com/ark/region:ark+cn-beijing/apiKey',
  alibaba: 'https://dashscope.console.aliyun.com/apiKey',
  stepfun: 'https://platform.stepfun.com/interface-key',
};

/* ── OpenRouter slug → our registry id ── */
const ALIAS: Record<string, string> = {
  google: 'gemini', 'x-ai': 'xai', mistralai: 'mistral',
  openai: 'openai', anthropic: 'anthropic', deepseek: 'deepseek',
  cohere: 'cohere', groq: 'groq', together: 'together',
  fireworks: 'fireworks', nvidia: 'nvidia', openrouter: 'openrouter',
};

let memory: UniverseProvider[] | null = null;
let inflight: Promise<UniverseProvider[]> | null = null;

const num = (s?: string): number | null => {
  if (s === undefined || s === null || s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

const pretty = (slug: string): string =>
  PRETTY[slug] ?? slug.split(/[-_]/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

function readCache(): CacheShape | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const c = JSON.parse(raw) as CacheShape;
    if (!c || !Array.isArray(c.list) || !c.list.length) return null;
    return c;
  } catch { return null; }
}

function writeCache(list: UniverseProvider[]): void {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), list } satisfies CacheShape)); }
  catch { /* quota — ignore */ }
}

/** Instant synchronous list (memory → cache → empty). */
export function getCachedProviders(): UniverseProvider[] {
  if (memory?.length) return memory;
  const c = readCache();
  if (c) { memory = c.list; return c.list; }
  return [];
}

/** Age of cache in ms, or null if never fetched. */
export function providerCacheAge(): number | null {
  const c = readCache();
  return c ? Date.now() - c.at : null;
}

export function providerCacheFresh(): boolean {
  const age = providerCacheAge();
  return age !== null && age < CACHE_TTL;
}

function build(data: ORModel[]): UniverseProvider[] {
  interface Acc {
    id: string; models: string[]; free: number;
    minIn: number | null; minOut: number | null;
    ctx: number; mods: Set<string>;
  }
  const map = new Map<string, Acc>();

  for (const m of data) {
    const slash = m.id.indexOf('/');
    if (slash < 1) continue;
    const slug = m.id.slice(0, slash).toLowerCase();
    if (!slug || slug === 'auto') continue;

    let a = map.get(slug);
    if (!a) {
      a = { id: slug, models: [], free: 0, minIn: null, minOut: null, ctx: 0, mods: new Set<string>() };
      map.set(slug, a);
    }

    const short = m.id.slice(slash + 1);
    a.models.push(short);
    if (/:free$/i.test(m.id) || num(m.pricing?.prompt) === 0) a.free += 1;

    const pin = num(m.pricing?.prompt);
    const pout = num(m.pricing?.completion);
    if (pin !== null) {
      const perM = pin * 1_000_000;
      a.minIn = a.minIn === null ? perM : Math.min(a.minIn, perM);
    }
    if (pout !== null) {
      const perM = pout * 1_000_000;
      a.minOut = a.minOut === null ? perM : Math.min(a.minOut, perM);
    }

    const ctx = m.top_provider?.context_length ?? m.context_length ?? 0;
    if (ctx > a.ctx) a.ctx = ctx;

    const inputs = m.architecture?.input_modalities;
    if (Array.isArray(inputs)) inputs.forEach(x => a!.mods.add(String(x)));
    else if (m.architecture?.modality) a.mods.add(m.architecture.modality);
  }

  const out: UniverseProvider[] = [];
  for (const a of map.values()) {
    const regId = ALIAS[a.id] ?? (PROVIDER_REGISTRY[a.id] ? a.id : null);
    const direct = regId !== null && !!PROVIDER_REGISTRY[regId];
    const consoleUrl = CONSOLE[a.id] ?? null;
    out.push({
      id: a.id,
      name: pretty(a.id),
      modelCount: a.models.length,
      freeCount: a.free,
      topModels: a.models.slice(0, 3),
      minInput: a.minIn,
      minOutput: a.minOut,
      maxContext: a.ctx,
      modalities: Array.from(a.mods),
      keyUrl: consoleUrl ?? OR_KEYS,
      directKey: direct,
      hasConsole: consoleUrl !== null,
      registryId: regId,
    });
  }

  /* Direct-key providers first, then model count */
  out.sort((x, y) =>
    (Number(y.directKey) - Number(x.directKey)) ||
    (y.modelCount - x.modelCount) ||
    x.name.localeCompare(y.name)
  );
  return out;
}

/**
 * Load the universe. Cache-first; `force` bypasses TTL.
 * Never throws — returns cached/empty on failure.
 */
export async function loadUniverseProviders(force = false): Promise<UniverseProvider[]> {
  const cached = getCachedProviders();
  if (cached.length && !force && providerCacheFresh()) return cached;
  if (inflight) return inflight;

  inflight = (async () => {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 15000);
    try {
      const res = await fetch(ENDPOINT, { signal: ac.signal, headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`OpenRouter ${res.status}`);
      const json = (await res.json()) as ORResponse;
      const rows = Array.isArray(json.data) ? json.data : [];
      if (!rows.length) throw new Error('Empty response');
      const list = build(rows);
      memory = list;
      writeCache(list);
      return list;
    } catch {
      return cached;
    } finally {
      clearTimeout(timer);
      inflight = null;
    }
  })();

  return inflight;
}

export type ProviderFilter = 'all' | 'direct' | 'free';

/** Pure local filter — instant, no network. */
export function searchUniverseProviders(
  query: string,
  list: UniverseProvider[],
  filter: ProviderFilter = 'all'
): UniverseProvider[] {
  const q = query.trim().toLowerCase();
  let base = list;
  if (filter === 'direct') base = base.filter(p => p.directKey);
  else if (filter === 'free') base = base.filter(p => p.freeCount > 0);
  if (!q) return base;

  const scored: Array<{ p: UniverseProvider; s: number }> = [];
  for (const p of base) {
    const name = p.name.toLowerCase();
    let s = 0;
    if (name === q || p.id === q) s = 100;
    else if (name.startsWith(q) || p.id.startsWith(q)) s = 80;
    else if (name.includes(q) || p.id.includes(q)) s = 60;
    else if (p.topModels.some(m => m.toLowerCase().includes(q))) s = 40;
    else if (p.modalities.some(m => m.toLowerCase().includes(q))) s = 20;
    if (s > 0) scored.push({ p, s });
  }
  scored.sort((a, b) =>
    (b.s - a.s) ||
    (Number(b.p.directKey) - Number(a.p.directKey)) ||
    (b.p.modelCount - a.p.modelCount)
  );
  return scored.map(x => x.p);
}

/** Human label for cheapest input price. */
export function priceLabel(p: UniverseProvider): string {
  if (p.minInput === null) return 'Pricing varies';
  if (p.minInput === 0) return 'Free models';
  if (p.minInput < 0.01) return '<$0.01 /M';
  return `$${p.minInput.toFixed(2)} /M in`;
}

export function contextLabel(p: UniverseProvider): string {
  if (!p.maxContext) return '—';
  if (p.maxContext >= 1_000_000) return `${(p.maxContext / 1_000_000).toFixed(1)}M ctx`;
  return `${Math.round(p.maxContext / 1000)}K ctx`;
}

export function clearProviderCache(): void {
  memory = null;
  try { localStorage.removeItem(CACHE_KEY); } catch { /* ignore */ }
}