/**
 * providers.ts — KNOWN CATALOG + UNIVERSAL HELPERS
 * ✅ 18 known providers = convenience catalog (auto-detect + URL)
 * ✅ matchKnownProviders(): kisi bhi seed ("gemini 2", "gpt-4o") ko
 *    catalog se fuzzy-match karta hai — koi per-provider hardcode nahi
 * ✅ deriveBaseCandidates(): generic URL shapes
 * ✅ Label overrides: kisi bhi provider ko rename
 */

export interface ProviderConfig {
  baseUrl: string;
  prefixes: string[];
  displayName: string;
  keyUrl: string;
  blurb: string;
  color: string;
}

export const PROVIDER_REGISTRY: Record<string, ProviderConfig> = {
  groq: {
    baseUrl: 'https://api.groq.com/openai/v1',
    prefixes: ['gsk_'],
    displayName: 'Groq',
    keyUrl: 'https://console.groq.com/keys',
    blurb: 'Fastest inference · generous free tier',
    color: '#f55036',
  },
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    prefixes: ['AIza'],
    displayName: 'Google Gemini',
    keyUrl: 'https://aistudio.google.com/apikey',
    blurb: 'Multimodal · 1M+ context · free tier',
    color: '#4285f4',
  },
  openrouter: {
    baseUrl: 'https://openrouter.ai/api/v1',
    prefixes: ['sk-or-'],
    displayName: 'OpenRouter',
    keyUrl: 'https://openrouter.ai/settings/keys',
    blurb: '300+ models · one key · free models',
    color: '#6366f1',
  },
  xai: {
    baseUrl: 'https://api.x.ai/v1',
    prefixes: ['xai-'],
    displayName: 'xAI Grok',
    keyUrl: 'https://console.x.ai',
    blurb: 'Grok 4 · real-time knowledge',
    color: '#a1a1aa',
  },
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    prefixes: ['sk-proj-', 'sk-svcacct-'],
    displayName: 'OpenAI',
    keyUrl: 'https://platform.openai.com/api-keys',
    blurb: 'GPT-5 · o-series reasoning · embeddings',
    color: '#10a37f',
  },
  anthropic: {
    baseUrl: 'https://api.anthropic.com/v1',
    prefixes: ['sk-ant-'],
    displayName: 'Anthropic',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    blurb: 'Claude Opus · Sonnet · Haiku',
    color: '#d97757',
  },
  deepseek: {
    baseUrl: 'https://api.deepseek.com/v1',
    prefixes: ['sk-'],
    displayName: 'DeepSeek',
    keyUrl: 'https://platform.deepseek.com/api_keys',
    blurb: 'V3 · R1 reasoning · very cheap',
    color: '#1a73e8',
  },
  mistral: {
    baseUrl: 'https://api.mistral.ai/v1',
    prefixes: ['mistral-'],
    displayName: 'Mistral AI',
    keyUrl: 'https://console.mistral.ai/api-keys',
    blurb: 'Large · Codestral · free experiment tier',
    color: '#ff7000',
  },
  together: {
    baseUrl: 'https://api.together.xyz/v1',
    prefixes: ['tok_', 'tgp_v1_'],
    displayName: 'Together AI',
    keyUrl: 'https://api.together.xyz/settings/api-keys',
    blurb: '200+ open models · Llama · Qwen · FLUX',
    color: '#0f6fff',
  },
  fireworks: {
    baseUrl: 'https://api.fireworks.ai/inference/v1',
    prefixes: ['fw_'],
    displayName: 'Fireworks AI',
    keyUrl: 'https://fireworks.ai/account/api-keys',
    blurb: 'Blazing fast open-model serving',
    color: '#6720ff',
  },
  nvidia: {
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    prefixes: ['nvapi-'],
    displayName: 'NVIDIA NIM',
    keyUrl: 'https://build.nvidia.com/settings/api-keys',
    blurb: 'GPU-optimised NIM microservices',
    color: '#76b900',
  },
  cohere: {
    baseUrl: 'https://api.cohere.ai/v2',
    prefixes: ['cohere-'],
    displayName: 'Cohere',
    keyUrl: 'https://dashboard.cohere.com/api-keys',
    blurb: 'Command R+ · RAG · rerank',
    color: '#39594d',
  },
  perplexity: {
    baseUrl: 'https://api.perplexity.ai',
    prefixes: ['pplx-'],
    displayName: 'Perplexity',
    keyUrl: 'https://www.perplexity.ai/settings/api',
    blurb: 'Sonar · live web search built in',
    color: '#20808d',
  },
  cerebras: {
    baseUrl: 'https://api.cerebras.ai/v1',
    prefixes: ['csk-'],
    displayName: 'Cerebras',
    keyUrl: 'https://cloud.cerebras.ai/platform',
    blurb: 'Wafer-scale chips · extreme speed',
    color: '#c8372d',
  },
  sambanova: {
    baseUrl: 'https://api.sambanova.ai/v1',
    prefixes: ['snova-'],
    displayName: 'SambaNova',
    keyUrl: 'https://cloud.sambanova.ai/apis',
    blurb: 'RDU inference · Llama 405B fast',
    color: '#ee3d2c',
  },
  hyperbolic: {
    baseUrl: 'https://api.hyperbolic.xyz/v1',
    prefixes: ['hb-'],
    displayName: 'Hyperbolic',
    keyUrl: 'https://app.hyperbolic.xyz/settings',
    blurb: 'Decentralised GPU · cheap open models',
    color: '#0ea5e9',
  },
  novita: {
    baseUrl: 'https://api.novita.ai/v3/openai',
    prefixes: ['sk-novita-'],
    displayName: 'Novita AI',
    keyUrl: 'https://novita.ai/settings/key-management',
    blurb: 'Low-cost Llama · Qwen · DeepSeek',
    color: '#22c55e',
  },
  ai21: {
    baseUrl: 'https://api.ai21.com/studio/v1',
    prefixes: ['ai21-'],
    displayName: 'AI21 Labs',
    keyUrl: 'https://studio.ai21.com/account/api-key',
    blurb: 'Jamba · hybrid SSM-Transformer',
    color: '#ff6b4a',
  },
};

/* ══════════════════════════════════════════════════════════
   KEY PREFIX DETECTION
   ══════════════════════════════════════════════════════════ */
const PREFIX_MAP: Array<{ prefix: string; id: string; baseUrl: string; displayName: string }> = [];
for (const [id, cfg] of Object.entries(PROVIDER_REGISTRY)) {
  for (const prefix of cfg.prefixes) {
    PREFIX_MAP.push({ prefix, id, baseUrl: cfg.baseUrl, displayName: cfg.displayName });
  }
}
PREFIX_MAP.sort((a, b) => b.prefix.length - a.prefix.length);

export function detectProviderFromApiKey(key: string): { id: string; baseUrl: string; displayName: string } | null {
  const k = key.trim();
  for (const entry of PREFIX_MAP) {
    if (k.startsWith(entry.prefix)) {
      return { id: entry.id, baseUrl: entry.baseUrl, displayName: entry.displayName };
    }
  }
  return null;
}

export function ambiguousCandidates(key: string): Array<{ id: string; displayName: string }> {
  const hits = PREFIX_MAP.filter(e => key.trim().startsWith(e.prefix));
  const seen = new Set<string>();
  const out: Array<{ id: string; displayName: string }> = [];
  for (const h of hits) {
    if (seen.has(h.id)) continue;
    seen.add(h.id);
    out.push({ id: h.id, displayName: h.displayName });
  }
  return out.length > 1 ? out : [];
}

/* ══════════════════════════════════════════════════════════
   SEED NORMALIZATION + FUZZY CATALOG MATCH
   "gemini 2" / "Gemini-2.0" / "gpt 4o" → catalog entry
   Koi per-provider hardcode nahi — sirf generic scoring.
   ══════════════════════════════════════════════════════════ */

/** Version numbers, spaces, punctuation hatao → brand token */
export function normalizeSeed(seed: string): string {
  return seed
    .toLowerCase()
    .replace(/\b(v|ver|version)\s*\d+(\.\d+)*\b/g, ' ')
    .replace(/\d+(\.\d+)*/g, ' ')
    .replace(/[^a-z]+/g, ' ')
    .trim()
    .replace(/\s+/g, '');
}

function seedTokens(seed: string): string[] {
  return seed.toLowerCase().split(/[^a-z]+/).filter(w => w.length >= 2);
}

export interface SeedMatch {
  id: string;
  baseUrl: string;
  displayName: string;
  score: number;
}

/** Catalog mein fuzzy match — best first. */
export function matchKnownProviders(seed: string): SeedMatch[] {
  const raw = seed.trim().toLowerCase();
  if (!raw) return [];
  const norm = normalizeSeed(raw);
  const tokens = seedTokens(raw);
  const out: SeedMatch[] = [];

  for (const [id, cfg] of Object.entries(PROVIDER_REGISTRY)) {
    const idN = id.toLowerCase();
    const nameN = cfg.displayName.toLowerCase();
    const nameTokens = nameN.split(/[^a-z]+/).filter(w => w.length >= 2);
    let score = 0;

    if (norm && norm === idN) score = Math.max(score, 100);
    if (norm && nameTokens.includes(norm)) score = Math.max(score, 95);
    if (norm && norm.length >= 3 && idN.startsWith(norm)) score = Math.max(score, 85);
    if (norm && norm.length >= 3 && nameN.replace(/\s+/g, '').startsWith(norm)) score = Math.max(score, 82);
    for (const t of tokens) {
      if (t === idN) score = Math.max(score, 90);
      if (nameTokens.includes(t)) score = Math.max(score, 88);
      if (t.length >= 3 && idN.includes(t)) score = Math.max(score, 70);
      if (t.length >= 3 && nameN.includes(t)) score = Math.max(score, 68);
    }
    if (norm && norm.length >= 4 && (idN.includes(norm) || nameN.replace(/\s+/g, '').includes(norm))) {
      score = Math.max(score, 60);
    }

    if (score > 0) out.push({ id, baseUrl: cfg.baseUrl, displayName: cfg.displayName, score });
  }

  return out.sort((a, b) => b.score - a.score).slice(0, 6);
}

/** Key-driven identification ke liye saare known endpoints */
export function allKnownProviders(): SeedMatch[] {
  return Object.entries(PROVIDER_REGISTRY).map(([id, cfg]) => ({
    id, baseUrl: cfg.baseUrl, displayName: cfg.displayName, score: 0,
  }));
}

/* ══════════════════════════════════════════════════════════
   LABEL OVERRIDES
   ══════════════════════════════════════════════════════════ */
const LABEL_PREFIX = 'asuum_label_';
const CUSTOM_PREFIX = 'asuum_custom_';

export interface CustomConfig {
  baseUrl: string;
  displayName: string;
}

export interface ResolvedProvider {
  id: string;
  baseUrl: string;
  displayName: string;
  isCustom: boolean;
}

export function getProviderLabel(id: string): string | null {
  try {
    const v = localStorage.getItem(LABEL_PREFIX + id);
    return v && v.trim() ? v.trim() : null;
  } catch { return null; }
}

export function setProviderLabel(id: string, name: string): void {
  const clean = name.trim().slice(0, 48);
  try {
    if (clean) localStorage.setItem(LABEL_PREFIX + id, clean);
    else localStorage.removeItem(LABEL_PREFIX + id);
  } catch { /* quota */ }
  try {
    const raw = localStorage.getItem(CUSTOM_PREFIX + id);
    if (raw) {
      const cfg = JSON.parse(raw) as CustomConfig;
      cfg.displayName = clean || cfg.displayName;
      localStorage.setItem(CUSTOM_PREFIX + id, JSON.stringify(cfg));
    }
  } catch { /* ignore */ }
}

export function clearProviderLabel(id: string): void {
  try { localStorage.removeItem(LABEL_PREFIX + id); } catch { /* ignore */ }
}

export function autoNameFromKey(key: string): string {
  const det = detectProviderFromApiKey(key.trim());
  if (det) return det.displayName;
  const m = /^([A-Za-z][A-Za-z0-9]{1,15})[-_]/.exec(key.trim());
  if (m) {
    const t = m[1];
    return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase() + ' API';
  }
  return 'Custom Provider';
}

/* ══════════════════════════════════════════════════════════
   UNIVERSAL ENDPOINT DERIVATION (generic shapes only)
   ══════════════════════════════════════════════════════════ */
const GENERIC_TLDS = ['com', 'ai', 'io', 'dev', 'net', 'org', 'co', 'xyz'] as const;
const GENERIC_PATHS = ['/v1', '/openai/v1', ''] as const;

function hostFromSeed(seed: string): string | null {
  const s = seed.trim().toLowerCase();
  if (!s) return null;
  try {
    const u = new URL(s.includes('://') ? s : 'https://' + s);
    const h = u.hostname;
    if (!h || !h.includes('.')) return null;
    return h;
  } catch { return null; }
}

export function deriveBaseCandidates(seed: string): string[] {
  const out: string[] = [];
  const push = (u: string): void => { const c = u.replace(/\/+$/, ''); if (c && !out.includes(c)) out.push(c); };
  const s = seed.trim().toLowerCase();
  if (!s) return out;

  const host = hostFromSeed(s);
  if (host) {
    const bare = host.replace(/^(api|www)\./, '');
    for (const p of GENERIC_PATHS) {
      push(`https://api.${bare}${p}`);
      push(`https://${bare}${p}`);
    }
    if (/^(api|www)\./.test(host)) for (const p of GENERIC_PATHS) push(`https://${host}${p}`);
    return out.slice(0, 14);
  }

  const slug = normalizeSeed(s) || s.replace(/[^a-z0-9]/g, '');
  if (slug.length < 2) return out;
  for (const tld of GENERIC_TLDS) {
    push(`https://api.${slug}.${tld}/v1`);
    push(`https://api.${slug}.${tld}`);
  }
  for (const tld of GENERIC_TLDS) push(`https://${slug}.${tld}/v1`);
  return out.slice(0, 20);
}

/* ══════════════════════════════════════════════════════════
   RESOLVER
   ══════════════════════════════════════════════════════════ */
export function normalizeBaseUrl(raw: string): string {
  let url = String(raw || '').trim().replace(/\/+$/, '');
  url = url.replace(/\/(chat\/completions|completions|models|embeddings|messages)\/?$/i, '');
  return url.replace(/\/+$/, '');
}

export function getCustomConfig(providerId: string): CustomConfig | null {
  const candidates = [
    CUSTOM_PREFIX + providerId,
    providerId.startsWith('custom_') ? CUSTOM_PREFIX + providerId.slice(7) : '',
  ].filter(Boolean) as string[];

  for (const key of candidates) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const cfg = JSON.parse(raw) as Partial<CustomConfig>;
      if (cfg && typeof cfg.baseUrl === 'string' && cfg.baseUrl) {
        return {
          baseUrl: normalizeBaseUrl(cfg.baseUrl),
          displayName: cfg.displayName || providerId.replace(/^custom_/, '').replace(/_/g, ' '),
        };
      }
    } catch { /* ignore */ }
  }
  return null;
}

export function resolveProvider(providerId: string): ResolvedProvider | null {
  const label = getProviderLabel(providerId);
  const known = PROVIDER_REGISTRY[providerId];
  if (known) {
    return {
      id: providerId,
      baseUrl: normalizeBaseUrl(known.baseUrl),
      displayName: label ?? known.displayName,
      isCustom: false,
    };
  }
  const custom = getCustomConfig(providerId);
  if (custom) {
    return {
      id: providerId,
      baseUrl: custom.baseUrl,
      displayName: label ?? custom.displayName,
      isCustom: true,
    };
  }
  return null;
}

export function isKnownProvider(id: string): boolean {
  return Object.prototype.hasOwnProperty.call(PROVIDER_REGISTRY, id);
}

export function displayNameFor(id: string): string {
  return getProviderLabel(id)
    ?? resolveProvider(id)?.displayName
    ?? id.replace(/^custom_/, '').replace(/_/g, ' ');
}

export function saveCustomProvider(name: string, baseUrl: string): string {
  const id = 'custom_' + name.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 20);
  const cfg: CustomConfig = { baseUrl: normalizeBaseUrl(baseUrl), displayName: name };
  try { localStorage.setItem(CUSTOM_PREFIX + id, JSON.stringify(cfg)); } catch { /* quota */ }
  return id;
}

export function removeCustomProvider(id: string): void {
  try {
    localStorage.removeItem(CUSTOM_PREFIX + id);
    if (id.startsWith('custom_')) localStorage.removeItem(CUSTOM_PREFIX + id.slice(7));
  } catch { /* ignore */ }
}

/* ══════════════════════════════════════════════════════════
   URL CORRECTIONS — registry se auto-generate
   ══════════════════════════════════════════════════════════ */
const URL_CORRECTIONS: Record<string, string> = {};
for (const cfg of Object.values(PROVIDER_REGISTRY)) {
  try {
    const dash = new URL(cfg.keyUrl).hostname;
    URL_CORRECTIONS[dash] = cfg.baseUrl;
  } catch { /* ignore */ }
}

export function correctUrl(url: string): string {
  const normalized = normalizeBaseUrl(url);
  for (const [dashHost, correct] of Object.entries(URL_CORRECTIONS)) {
    if (normalized.includes(dashHost)) return correct;
  }
  return normalized;
}