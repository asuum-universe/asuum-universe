/**
 * providers.ts — KNOWN CATALOG + UNIVERSE HELPERS
 * ✅ 18 known providers = convenience (auto-detect, logo, models)
 * ✅ Ye GATE nahi hai — koi bhi custom provider chal sakta hai
 * ✅ Naya provider add karna optional hai, zaroori nahi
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
   KEY PREFIX DETECTION (convenience only — not a gate)
   ══════════════════════════════════════════════════════════ */
const PREFIX_MAP: Array<{ prefix: string; id: string; baseUrl: string; displayName: string }> = [];
for (const [id, cfg] of Object.entries(PROVIDER_REGISTRY)) {
  for (const prefix of cfg.prefixes) {
    PREFIX_MAP.push({ prefix, id, baseUrl: cfg.baseUrl, displayName: cfg.displayName });
  }
}
PREFIX_MAP.sort((a, b) => b.prefix.length - a.prefix.length);

export function detectProviderFromApiKey(key: string): { id: string; baseUrl: string; displayName: string } | null {
  for (const entry of PREFIX_MAP) {
    if (key.startsWith(entry.prefix)) {
      return { id: entry.id, baseUrl: entry.baseUrl, displayName: entry.displayName };
    }
  }
  return null;
}

export function ambiguousCandidates(key: string): Array<{ id: string; displayName: string }> {
  if (!/^sk-[A-Za-z0-9]/.test(key) || key.startsWith('sk-proj-') || key.startsWith('sk-ant-') || key.startsWith('sk-or-')) return [];
  return ['deepseek', 'openai', 'novita'].map(id => ({ id, displayName: PROVIDER_REGISTRY[id].displayName }));
}

/* ══════════════════════════════════════════════════════════
   UNIVERSE HELPERS — any provider, zero hardcoding
   ══════════════════════════════════════════════════════════ */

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

const CUSTOM_PREFIX = 'asuum_custom_';

/** Trailing slash + accidental endpoint paths hatao */
export function normalizeBaseUrl(raw: string): string {
  let url = String(raw || '').trim().replace(/\/+$/, '');
  url = url.replace(/\/(chat\/completions|completions|models|embeddings|messages)\/?$/i, '');
  return url.replace(/\/+$/, '');
}

/** Custom config sirf USI id ke liye — koi full-scan nahi (key leak fix) */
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
    } catch { /* ignore corrupt entry */ }
  }
  return null;
}

/**
 * ⚡ UNIVERSE RESOLVER
 * Order: known registry → custom config → null
 * Key-prefix detection YAHAN NAHI hoti (wo sirf 'auto' mode mein use hoti hai)
 * Isse Groq ki key kabhi kisi custom endpoint pe nahi jayegi.
 */
export function resolveProvider(providerId: string): ResolvedProvider | null {
  const known = PROVIDER_REGISTRY[providerId];
  if (known) {
    return {
      id: providerId,
      baseUrl: normalizeBaseUrl(known.baseUrl),
      displayName: known.displayName,
      isCustom: false,
    };
  }

  const custom = getCustomConfig(providerId);
  if (custom) {
    return {
      id: providerId,
      baseUrl: custom.baseUrl,
      displayName: custom.displayName,
      isCustom: true,
    };
  }

  return null;
}

export function isKnownProvider(id: string): boolean {
  return Object.prototype.hasOwnProperty.call(PROVIDER_REGISTRY, id);
}

export function displayNameFor(id: string): string {
  return resolveProvider(id)?.displayName
    ?? id.replace(/^custom_/, '').replace(/_/g, ' ');
}

/** Naya custom provider save karne ka single entry point */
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
   URL CORRECTIONS — dashboard URLs ko API base mein badlo
   ══════════════════════════════════════════════════════════ */
const URL_CORRECTIONS: Record<string, string> = {
  'aistudio.google.com': PROVIDER_REGISTRY.gemini.baseUrl,
  'console.groq.com': PROVIDER_REGISTRY.groq.baseUrl,
  'platform.openai.com': PROVIDER_REGISTRY.openai.baseUrl,
  'console.anthropic.com': PROVIDER_REGISTRY.anthropic.baseUrl,
  'console.x.ai': PROVIDER_REGISTRY.xai.baseUrl,
  'platform.deepseek.com': PROVIDER_REGISTRY.deepseek.baseUrl,
  'build.nvidia.com': PROVIDER_REGISTRY.nvidia.baseUrl,
  'openrouter.ai/settings': PROVIDER_REGISTRY.openrouter.baseUrl,
  'openrouter.ai/keys': PROVIDER_REGISTRY.openrouter.baseUrl,
  'console.mistral.ai': PROVIDER_REGISTRY.mistral.baseUrl,
  'dashboard.cohere.com': PROVIDER_REGISTRY.cohere.baseUrl,
  'api.together.xyz/settings': PROVIDER_REGISTRY.together.baseUrl,
  'fireworks.ai/account': PROVIDER_REGISTRY.fireworks.baseUrl,
  'perplexity.ai/settings': PROVIDER_REGISTRY.perplexity.baseUrl,
  'cloud.cerebras.ai': PROVIDER_REGISTRY.cerebras.baseUrl,
  'cloud.sambanova.ai': PROVIDER_REGISTRY.sambanova.baseUrl,
  'app.hyperbolic.xyz': PROVIDER_REGISTRY.hyperbolic.baseUrl,
  'novita.ai/settings': PROVIDER_REGISTRY.novita.baseUrl,
  'studio.ai21.com': PROVIDER_REGISTRY.ai21.baseUrl,
};

export function correctUrl(url: string): string {
  const normalized = normalizeBaseUrl(url);
  for (const [wrongDomain, correct] of Object.entries(URL_CORRECTIONS)) {
    if (normalized.includes(wrongDomain)) return correct;
  }
  return normalized;
}