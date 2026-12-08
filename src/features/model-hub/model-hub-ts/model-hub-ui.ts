/**
 * model-hub-ui.ts — Model Hub · MAGIC CONNECT + UNIVERSAL DISCOVERY + FREE MODE v13
 * ✅ Sirf key paste → provider + endpoint + naam auto (3-layer discovery)
 * ✅ Universal search: koi bhi company → Wikipedia/Wikidata/HF se
 *    official website + asli logo + Connect card
 * ✅ FREE CLOUD: bina key, bina login — browser-direct Pollinations
 * ✅ Discovered domain logo-hunter ko feed hota hai (accurate logos)
 * ✅ Inline rename · scan details · local models
 */
import { saveApiKey, deleteApiKey, getAllSavedProviders } from '../../../core/crypto';
import {
  PROVIDER_REGISTRY, detectProviderFromApiKey,
  displayNameFor, setProviderLabel, clearProviderLabel, autoNameFromKey,
} from '../../../core/providers';
import { probeApiKey, discoverEndpoint, type DiscoverStage } from '../../../core/key-validate';
import { providerMark, localModelMark, domainMark, wireProviderLogos, refreshProviderLogos } from '../../../core/provider-logo';
import { discoverCompanies, apiKeySearchUrl, learnDomain, clearDiscoveryCache, type DiscoveredCompany } from '../../../core/web-discovery';
import { FREE_PROVIDER_ID, FREE_LABEL } from '../../../core/free-ai';
import { LOCAL_MODELS, connectExternalServer, searchHFModels, getOrAnalyzeDevice, reAnalyzeDevice, type HFSearchResult, type DeviceProfile } from '../../../core/local-ai';
import { enqueueDownload, getDownloads, getInstalledModels, onDownloadsChange, pauseItem, resumeItem, cancelItem, removeInstalled, clearEverything, initDownloadManager, type DownloadItem } from '../../../core/download-manager';
import { loadUniverseProviders, getCachedProviders, searchUniverseProviders, providerCacheAge, priceLabel, contextLabel, type UniverseProvider, type ProviderFilter } from '../../../core/provider-search';
import { scanProvider, getCachedScan, clearScan, scanAgeLabel, ctxLabel, priceCell, filterModels, type ModelFilter } from '../../../core/provider-scan';
import { initializeDownloadTray } from './download-tray';

/* ── ICONS ── */
const svg = (b: string, w = 2): string => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${b}</svg>`;
const I_CHECK = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="4.5 10.4 8.2 14 15.5 6.4"/></svg>';
const I_CHECK_CIRCLE = svg('<circle cx="12" cy="12" r="9.5"/><polyline points="8 12.4 10.8 15.2 16.2 9.4"/>', 1.9);
const I_LOCK = svg('<rect x="4.5" y="10.5" width="15" height="10.5" rx="2.4"/><path d="M8.2 10.5V7.6a3.8 3.8 0 0 1 7.6 0v2.9"/><circle cx="12" cy="15.6" r="1.15" fill="currentColor" stroke="none"/>', 1.8);
const I_TRASH = svg('<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>', 1.8);
const I_ALERT = svg('<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>', 1.9);
const I_HELP = svg('<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>', 1.9);
const I_KEY = svg('<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/>', 1.8);
const I_SHIELD = svg('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>', 1.8);
const I_CPU = svg('<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><line x1="9" y1="1" x2="9" y2="4"/><line x1="15" y1="1" x2="15" y2="4"/><line x1="9" y1="20" x2="9" y2="23"/><line x1="15" y1="20" x2="15" y2="23"/><line x1="20" y1="9" x2="23" y2="9"/><line x1="20" y1="14" x2="23" y2="14"/><line x1="1" y1="9" x2="4" y2="9"/><line x1="1" y1="14" x2="4" y2="14"/>', 1.7);
const I_SERVER = svg('<rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><line x1="6" y1="6" x2="6.01" y2="6"/><line x1="6" y1="18" x2="6.01" y2="18"/>', 1.8);
const I_DOWNLOAD = svg('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>', 1.8);
const I_PAUSE = svg('<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>', 1.8);
const I_PLAY = svg('<polygon points="5 3 19 12 5 21 5 3"/>', 1.8);
const I_X = svg('<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>', 1.8);
const I_LINK_OFF = svg('<path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/>', 1.8);
const I_HASH = svg('<line x1="4" y1="9" x2="20" y2="9"/><line x1="4" y1="15" x2="20" y2="15"/><line x1="10" y1="3" x2="8" y2="21"/><line x1="16" y1="3" x2="14" y2="21"/>', 1.8);
const I_EYE_OPEN = svg('<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>', 1.9);
const I_EYE_CLOSED = svg('<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>', 1.9);
const I_SEARCH = svg('<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>', 1.9);
const I_DESKTOP = svg('<rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>', 1.8);
const I_ACTIVITY = svg('<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>', 1.9);
const I_REFRESH = svg('<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>', 1.9);
const I_GLOBE = svg('<circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19M12 2.5c2.6 2.9 2.6 16.1 0 19M12 2.5c-2.6 2.9-2.6 16.1 0 19"/>', 1.7);
const I_SPARK = svg('<path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z"/>', 1.7);
const I_INFO = svg('<circle cx="12" cy="12" r="9.5"/><line x1="12" y1="11" x2="12" y2="16.5"/><circle cx="12" cy="7.8" r="1.1" fill="currentColor" stroke="none"/>', 1.8);
const I_EDIT = svg('<path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/>', 1.8);
const I_EXTERNAL = svg('<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>', 1.8);
const I_MAX = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="1.6" y="1.6" width="8.8" height="8.8" rx="1.6"/></svg>';
const I_RESTORE = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><rect x="3.6" y="1.6" width="6.8" height="6.8" rx="1.4"/><path d="M8.4 10.4H3a1.4 1.4 0 0 1-1.4-1.4V3.6"/></svg>';
const I_CLOSE = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><line x1="2.6" y1="2.6" x2="9.4" y2="9.4"/><line x1="9.4" y1="2.6" x2="2.6" y2="9.4"/></svg>';
const I_HUB = svg('<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>', 1.9);

/* ── PROVIDER CARDS ── */
interface ProviderCard { id: string; name: string; desc: string; getKeyUrl: string }
const CARDS: ProviderCard[] = [
  { id: 'groq', name: 'Groq', desc: 'Fastest inference · free tier', getKeyUrl: 'https://console.groq.com/keys' },
  { id: 'gemini', name: 'Google Gemini', desc: 'Multimodal · 1M+ context', getKeyUrl: 'https://aistudio.google.com/apikey' },
  { id: 'openrouter', name: 'OpenRouter', desc: '300+ models · one key', getKeyUrl: 'https://openrouter.ai/settings/keys' },
  { id: 'xai', name: 'xAI Grok', desc: 'Grok 4 · real-time knowledge', getKeyUrl: 'https://console.x.ai' },
  { id: 'openai', name: 'OpenAI', desc: 'GPT-5 · o-series reasoning', getKeyUrl: 'https://platform.openai.com/api-keys' },
  { id: 'anthropic', name: 'Anthropic', desc: 'Claude Opus · Sonnet · Haiku', getKeyUrl: 'https://console.anthropic.com/settings/keys' },
  { id: 'deepseek', name: 'DeepSeek', desc: 'V3 · R1 reasoning · very cheap', getKeyUrl: 'https://platform.deepseek.com/api_keys' },
  { id: 'mistral', name: 'Mistral AI', desc: 'Large · Codestral · free tier', getKeyUrl: 'https://console.mistral.ai/api-keys' },
  { id: 'together', name: 'Together AI', desc: '200+ open models · Llama · Qwen', getKeyUrl: 'https://api.together.xyz/settings/api-keys' },
  { id: 'fireworks', name: 'Fireworks AI', desc: 'Blazing fast open-model serving', getKeyUrl: 'https://fireworks.ai/account/api-keys' },
  { id: 'nvidia', name: 'NVIDIA NIM', desc: 'GPU-optimised microservices', getKeyUrl: 'https://build.nvidia.com/settings/api-keys' },
  { id: 'cohere', name: 'Cohere', desc: 'Command R+ · RAG · rerank', getKeyUrl: 'https://dashboard.cohere.com/api-keys' },
  { id: 'perplexity', name: 'Perplexity', desc: 'Sonar · live web search built in', getKeyUrl: 'https://www.perplexity.ai/settings/api' },
  { id: 'cerebras', name: 'Cerebras', desc: 'Wafer-scale chips · extreme speed', getKeyUrl: 'https://cloud.cerebras.ai/platform' },
  { id: 'sambanova', name: 'SambaNova', desc: 'RDU inference · Llama 405B fast', getKeyUrl: 'https://cloud.sambanova.ai/apis' },
  { id: 'hyperbolic', name: 'Hyperbolic', desc: 'Decentralised GPU · cheap', getKeyUrl: 'https://app.hyperbolic.xyz/settings' },
  { id: 'novita', name: 'Novita AI', desc: 'Low-cost Llama · Qwen · DeepSeek', getKeyUrl: 'https://novita.ai/settings/key-management' },
  { id: 'ai21', name: 'AI21 Labs', desc: 'Jamba · hybrid SSM-Transformer', getKeyUrl: 'https://studio.ai21.com/account/api-key' },
];

/* ── HELPERS ── */
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const el = (v: EventTarget | null): Element | null => (v instanceof Element ? v : null);
const q = <T extends Element>(r: ParentNode, s: string): T | null => r.querySelector<T>(s);
const qa = <T extends Element>(r: ParentNode, s: string): T[] => Array.from(r.querySelectorAll<T>(s));
const hubBtn = (): HTMLElement | null => document.getElementById('modelHubBtn');
const sbNode = (): HTMLElement | null => document.getElementById('sidebar');
const sbExpanded = (): boolean => !!sbNode()?.classList.contains('expanded');
const sbMobile = (): boolean => window.innerWidth <= 768;
const railMode = (): boolean => !sbMobile() && !sbExpanded();
const isLive = (d: DownloadItem): boolean => d.status === 'downloading' || d.status === 'paused' || d.status === 'queued';
const chip = (i: string, l: string, mono = false): string => `<span class="mh-meta-chip${mono ? ' mono' : ''}">${i}<span>${esc(l)}</span></span>`;
const badge = (l: string): string => `<span class="mh-shell"><span class="mh-shell-ico">${I_CHECK}</span><span class="mh-shell-txt">${esc(l)}</span></span>`;
const fmtDl = (n: number): string => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : String(n);
const head = (l: string, m = '', c = ''): string => `<div class="mh-section-head${c ? ' ' + c : ''}"><span class="mh-providers-label">${l}</span><span class="mh-section-line"></span>${m}</div>`;
const ago = (ms: number | null): string => { if (ms === null) return 'not synced'; const m = Math.floor(ms / 60000); if (m < 1) return 'just now'; if (m < 60) return `${m}m ago`; const h = Math.floor(m / 60); return h < 24 ? `${h}h ago` : `${Math.floor(h / 24)}d ago`; };

function displayName(pid: string): string {
  if (pid === FREE_PROVIDER_ID) return FREE_LABEL;
  const renamed = displayNameFor(pid);
  if (renamed && renamed !== pid.replace(/^custom_/, '').replace(/_/g, ' ')) return renamed;
  const c = CARDS.find(x => x.id === pid); if (c) return c.name;
  const uni = getCachedProviders().find(p => p.registryId === pid || p.id === pid); if (uni) return uni.name;
  return renamed;
}

function pickIcon(p: UniverseProvider): string | null {
  const r = p as unknown as Record<string, unknown>;
  for (const k of ['icon', 'iconUrl', 'icon_url', 'logo', 'logoUrl', 'logo_url', 'image', 'imageUrl', 'image_url', 'avatar', 'providerLogo']) {
    const v = r[k];
    if (typeof v === 'string' && /^https?:\/\//i.test(v)) return v;
  }
  return null;
}

function markFor(pid: string, hintUrl?: string, icon?: string | null): string {
  return providerMark(pid, displayName(pid), hintUrl, icon ?? null);
}
function markForUniverse(p: UniverseProvider): string {
  const pid = p.registryId ?? p.id;
  const hint = p.hasConsole ? p.keyUrl : undefined;
  return providerMark(pid, p.name, hint, pickIcon(p));
}
function markForInstalled(id: string, name: string): string {
  const known = LOCAL_MODELS.find(m => m.id === id);
  const dl = getDownloads().find(d => d.id === id);
  return localModelMark(id, name, known?.url ?? dl?.url ?? '');
}

/* ── STYLES ── */
let magicStyled = false;
function injectMagicStyles(): void {
  if (magicStyled || document.getElementById('mhMagicStyles')) { magicStyled = true; return; }
  magicStyled = true;
  const s = document.createElement('style');
  s.id = 'mhMagicStyles';
  s.textContent = `
.mh-magic-note{display:flex;align-items:center;gap:6px;margin-top:8px;font-size:11.5px;line-height:1.45;color:var(--theme-text-muted,#71717a)}
.mh-magic-note svg{width:12px;height:12px;flex:0 0 auto}
.mh-seed-wrap{display:none;margin-top:10px}
.mh-seed-wrap.show{display:block}
.mh-seed-input{width:100%;box-sizing:border-box;padding:9px 12px;border-radius:9px;border:1px solid var(--theme-border,#e4e4e7);background:var(--theme-surface,#fafafa);color:var(--theme-text-primary,#18181b);font-family:inherit;font-size:12.5px;outline:none;transition:border-color .16s ease}
.mh-seed-input:focus{border-color:var(--theme-text-muted,#71717a)}
.mh-seed-hint{margin-top:6px;font-size:11px;color:var(--theme-text-muted,#a1a1aa)}
.mh-name-row{display:flex;align-items:center;gap:6px;min-width:0}
.mh-rename-btn{width:20px;height:20px;flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;border:none;background:transparent;border-radius:5px;color:var(--theme-text-muted,#a1a1aa);cursor:pointer;opacity:0;transition:opacity .15s ease,background .15s ease,color .15s ease}
.mh-card:hover .mh-rename-btn{opacity:1}
.mh-rename-btn:hover{background:var(--theme-surface-hover,#f4f4f5);color:var(--theme-text-primary,#18181b)}
.mh-rename-btn svg{width:11px;height:11px}
.mh-name-input{flex:1;min-width:0;padding:3px 7px;border-radius:6px;border:1px solid var(--theme-text-muted,#a1a1aa);background:var(--theme-bg,#fff);color:var(--theme-text-primary,#18181b);font-family:inherit;font-size:13px;font-weight:600;outline:none}
.mh-disc-head{display:flex;align-items:center;gap:8px;margin:16px 0 9px;font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--theme-text-muted,#71717a)}
.mh-disc-head svg{width:13px;height:13px}
.mh-disc-head .ln{flex:1;height:1px;background:var(--theme-border,#e4e4e7)}
.mh-disc-src{font-size:9.5px;font-weight:700;letter-spacing:.05em;padding:2px 6px;border-radius:5px;background:var(--theme-surface-hover,#f4f4f5);color:var(--theme-text-muted,#71717a);text-transform:uppercase}
.mh-disc-actions{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.mh-disc-note{padding:10px 12px;border-radius:9px;background:var(--theme-surface,#fafafa);border:1px solid var(--theme-border,#e4e4e7);font-size:11.5px;color:var(--theme-text-muted,#71717a);display:flex;align-items:center;gap:7px}
.mh-disc-note svg{width:13px;height:13px;flex:0 0 auto}
.mh-free-card{position:relative;overflow:hidden}
.mh-free-card::before{content:'';position:absolute;left:0;top:0;bottom:0;width:2px;background:linear-gradient(180deg,#7dd3fc,#0284c7);opacity:.75}
.mh-free-tag{font-size:9.5px;font-weight:800;letter-spacing:.06em;padding:2px 6px;border-radius:5px;background:linear-gradient(135deg,#0ea5e9,#0284c7);color:#fff;margin-left:6px;flex:0 0 auto}
.mh-free-note{display:flex;align-items:flex-start;gap:7px;margin-top:9px;padding:9px 11px;border-radius:9px;background:var(--theme-surface,#fafafa);border:1px solid var(--theme-border,#e4e4e7);font-size:11.5px;line-height:1.45;color:var(--theme-text-muted,#71717a)}
.mh-free-note svg{width:13px;height:13px;flex:0 0 auto;margin-top:1px;color:#0ea5e9}
`;
  document.head.appendChild(s);
}

/* ── STATE ── */
let toastEl: HTMLElement | null = null, contentRef: HTMLElement | null = null, overlayRef: HTMLElement | null = null;
let curTab = 'keys', initialized = false, savedIds: string[] = [], device: DeviceProfile | null = null;
let dlUnsub: (() => void) | null = null, results: HFSearchResult[] = [], query = '';
let debounce: ReturnType<typeof setTimeout> | null = null;
let uniList: UniverseProvider[] = getCachedProviders(), uniQuery = '', uniFilter: ProviderFilter = 'all', uniLoading = false, uniTried = false;
let qEl: HTMLElement | null = null, qOpen = false, qPinned = false, qWired = false;
let qOpenT: ReturnType<typeof setTimeout> | null = null, qCloseT: ReturnType<typeof setTimeout> | null = null;
let qPick: ((t: string) => void) | null = null, qOpenFull: (() => void) | null = null;
const Q_IN = 0, Q_OUT = 70;
let scanPid = '', scanQ = '', scanF: ModelFilter = 'all', scanBusy = false;
let verifying = false;
let discTimer: ReturnType<typeof setTimeout> | null = null;
let discToken = 0;
let discRows: DiscoveredCompany[] = [];
let discBusy = false;

/* ── FREE MODE ── */
function storedProvider(): string {
  try { return localStorage.getItem('asuum_selected_provider') || 'auto'; } catch { return 'auto'; }
}
function freeModeOn(): boolean {
  if (storedProvider() === FREE_PROVIDER_ID) return true;
  return savedIds.length === 0;
}
function setFreeMode(on: boolean): void {
  try {
    localStorage.setItem('asuum_selected_provider', on ? FREE_PROVIDER_ID : 'auto');
    localStorage.setItem('asuum_selected_model', 'auto');
  } catch { /* ignore */ }
}

/* ── QUICK POP ── */
function ensureQuick(): HTMLElement {
  if (qEl && document.body.contains(qEl)) return qEl;
  const p = document.createElement('div');
  p.id = 'mhQuickPop'; p.className = 'mh-quick-pop'; p.setAttribute('role', 'menu'); p.setAttribute('aria-label', 'Model Hub sections');
  p.innerHTML = ([['keys', I_KEY, 'API Keys'], ['local', I_CPU, 'Local Models'], ['active', I_SHIELD, 'Connected']] as const)
    .map(([t, i, l]) => `<button class="mh-quick-item" type="button" role="menuitem" data-hub-tab="${t}">${i}<span class="mh-quick-label">${l}</span><span class="mh-quick-badge zero" data-quick-count="${t}">0</span></button>`).join('');
  document.body.appendChild(p); qEl = p; return p;
}
function syncQuickCounts(): void {
  if (!qEl) return;
  const k = savedIds.length, l = getInstalledModels().length;
  const map: Record<string, number> = { keys: k, local: l, active: k + l + (freeModeOn() ? 1 : 0) };
  qa<HTMLElement>(qEl, '[data-quick-count]').forEach(n => { const v = map[n.getAttribute('data-quick-count') ?? ''] ?? 0; n.textContent = v > 99 ? '99+' : String(v); n.classList.toggle('zero', v === 0); });
}
function positionQuick(): void {
  const p = qEl, b = hubBtn(); if (!p || !b) return;
  const r = b.getBoundingClientRect(); if (!r.width && !r.height) return;
  const VW = window.innerWidth, VH = window.innerHeight;
  if (railMode()) {
    p.classList.remove('below'); p.style.width = '212px';
    const w = p.offsetWidth || 212, h = p.offsetHeight || 124;
    let left = r.right + 10; if (left + w > VW - 12) left = Math.max(12, r.left - w - 10);
    let top = r.top - 6; if (top + h > VH - 12) top = VH - h - 12;
    p.style.left = `${Math.round(left)}px`; p.style.top = `${Math.round(Math.max(12, top))}px`; return;
  }
  p.classList.add('below');
  const sr = sbNode()?.getBoundingClientRect(), w = Math.max(180, Math.round(sr ? sr.width : 208) - 10);
  p.style.width = `${w}px`; const h = p.offsetHeight || 124;
  let left = (sr ? sr.left : r.left) + 5; if (left + w > VW - 10) left = Math.max(10, VW - w - 10);
  let top = r.bottom + 6; if (top + h > VH - 10) top = Math.max(10, r.top - h - 6);
  p.style.left = `${Math.round(left)}px`; p.style.top = `${Math.round(top)}px`;
}
function clearQT(): void { if (qOpenT !== null) { clearTimeout(qOpenT); qOpenT = null; } if (qCloseT !== null) { clearTimeout(qCloseT); qCloseT = null; } }
function openQuick(): void {
  if (overlayRef?.classList.contains('open')) return;
  const b = hubBtn(); if (!b) return; const p = ensureQuick(); clearQT(); syncQuickCounts(); qOpen = true;
  b.classList.add('mh-quick-active'); b.setAttribute('aria-expanded', 'true'); positionQuick();
  requestAnimationFrame(() => { p.classList.add('open'); positionQuick(); });
}
function closeQuick(force = false): void {
  clearQT(); if (force) qPinned = false; qOpen = false;
  const b = hubBtn(); if (b) { b.classList.remove('mh-quick-active'); b.setAttribute('aria-expanded', 'false'); }
  qEl?.classList.remove('open');
}
function wireQuick(onPick: (t: string) => void, onFull: () => void): void {
  qPick = onPick; qOpenFull = onFull; if (qWired) return; qWired = true; ensureQuick();
  document.addEventListener('click', (e: MouseEvent) => {
    const t = el(e.target); if (!t) return;
    if (t.closest('#sidebarToggle,.sb-toggle-btn')) { closeQuick(true); return; }
    if (t.closest('#modelHubBtn')) { if (t.closest('.mh-ring-box')) return; e.preventDefault(); e.stopPropagation(); if (qOpen && qPinned) closeQuick(true); else { qPinned = true; openQuick(); } return; }
    const item = t.closest('.mh-quick-item'); if (item) { e.preventDefault(); e.stopPropagation(); closeQuick(true); qPick?.(item.getAttribute('data-hub-tab') ?? 'keys'); return; }
    if (qOpen && !t.closest('#mhQuickPop')) closeQuick(true);
  }, true);
  document.addEventListener('dblclick', (e: MouseEvent) => { const t = el(e.target); if (!t || !t.closest('#modelHubBtn') || t.closest('.mh-ring-box')) return; e.preventDefault(); e.stopPropagation(); closeQuick(true); qOpenFull?.(); }, true);
  document.addEventListener('mouseover', (e: MouseEvent) => { const t = el(e.target); if (!t) return; if (t.closest('#mhQuickPop')) { if (qCloseT !== null) { clearTimeout(qCloseT); qCloseT = null; } return; } if (!t.closest('#modelHubBtn') || !railMode()) return; if (qCloseT !== null) { clearTimeout(qCloseT); qCloseT = null; } if (qOpen) return; qOpenT = setTimeout(() => { qOpenT = null; openQuick(); }, Q_IN); }, true);
  document.addEventListener('mouseout', (e: MouseEvent) => { const t = el(e.target); if (!t) return; if (!t.closest('#modelHubBtn') && !t.closest('#mhQuickPop')) return; const rel = el(e.relatedTarget); if (rel && (rel.closest('#modelHubBtn') || rel.closest('#mhQuickPop'))) return; if (qOpenT !== null) { clearTimeout(qOpenT); qOpenT = null; } if (!qOpen || qPinned) return; qCloseT = setTimeout(() => { qCloseT = null; closeQuick(); }, Q_OUT); }, true);
  document.addEventListener('touchstart', (e: TouchEvent) => { const t = el(e.target); if (!t || !qOpen) return; if (t.closest('#mhQuickPop') || t.closest('#modelHubBtn')) return; closeQuick(true); }, { capture: true, passive: true });
  document.addEventListener('keydown', (e: KeyboardEvent) => { if (e.key === 'Escape' && qOpen) closeQuick(true); }, true);
  window.addEventListener('resize', () => { if (!qOpen) return; if (sbMobile() || railMode() || qPinned) positionQuick(); else closeQuick(true); }, { passive: true });
  window.addEventListener('scroll', () => { if (qOpen) closeQuick(true); }, { capture: true, passive: true });
}

/* ── INIT ── */
export function initializeModelHubUI(): void {
  injectMagicStyles();
  const ov = document.getElementById('mhOverlay'), md = document.getElementById('mhModal'), ct = document.getElementById('mhContent'), btn = document.getElementById('modelHubBtn');
  if (ov && md && ct && btn) setup(ov, md, ct, btn); else buildFromScratch();
}
function buildFromScratch(): void {
  document.querySelectorAll('#mhOverlay').forEach(n => n.remove());
  let btn = document.getElementById('modelHubBtn') as HTMLButtonElement | null;
  if (!btn) { btn = document.createElement('button'); btn.id = 'modelHubBtn'; btn.type = 'button'; btn.className = 'sb-action-btn model-hub-btn'; btn.title = 'Model Hub'; btn.innerHTML = `<svg class="sb-icon-hub" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg><span class="sb-btn-text">Model Hub</span>`; (document.querySelector('.sb-middle') || document.querySelector('.sidebar-content') || document.body).appendChild(btn); }
  const ov = document.createElement('div'); ov.id = 'mhOverlay'; ov.className = 'mh-overlay'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Model Hub');
  const md = document.createElement('div'); md.id = 'mhModal'; md.className = 'mh-modal';
  md.innerHTML = `<div class="mh-titlebar"><div class="mh-titlebar-left"><div class="mh-titlebar-logo">${I_HUB}</div><span class="mh-titlebar-text">Model Hub</span><span class="mh-titlebar-sub">BYOK</span></div><div class="mh-win-controls"><button class="mh-win-btn" type="button" id="mhMaxBtn" title="Maximize" aria-label="Maximize">${I_MAX}</button><button class="mh-win-btn mh-close" type="button" id="mhCloseBtn" title="Close" aria-label="Close">${I_CLOSE}</button></div></div><div class="mh-tabs-bar" role="tablist"><button class="mh-tab active" type="button" role="tab" aria-selected="true" data-tab="keys">${I_KEY}<span>API Keys</span></button><button class="mh-tab" type="button" role="tab" aria-selected="false" data-tab="local">${I_CPU}<span>Local Models</span></button><button class="mh-tab" type="button" role="tab" aria-selected="false" data-tab="active">${I_SHIELD}<span>Connected</span><span class="mh-tab-count zero">0</span></button></div><div id="mhContent" class="mh-content"></div>`;
  ov.appendChild(md); document.body.appendChild(ov); setup(ov, md, md.querySelector('#mhContent') as HTMLElement, btn);
}

function setup(overlay: HTMLElement, modal: HTMLElement, content: HTMLElement, openBtn: HTMLElement): void {
  if (initialized) return; initialized = true; contentRef = content; overlayRef = overlay;
  initializeDownloadTray(); void initDownloadManager();
  toastEl = document.querySelector('.mh-toast');
  if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'mh-toast'; toastEl.setAttribute('role', 'status'); toastEl.setAttribute('aria-live', 'polite'); document.body.appendChild(toastEl); }

  const setTab = (tab: string): void => qa<HTMLElement>(modal, '.mh-tab').forEach(x => { const on = x.getAttribute('data-tab') === tab; x.classList.toggle('active', on); x.setAttribute('aria-selected', on ? 'true' : 'false'); });
  const openAt = async (tab: string): Promise<void> => { curTab = tab; setTab(tab); overlay.classList.add('open'); await refreshSaved(); device = await getOrAnalyzeDevice(); render(); };
  const close = (): void => { overlay.classList.remove('open'); detach(); };
  openBtn.setAttribute('aria-haspopup', 'menu'); openBtn.setAttribute('aria-expanded', 'false');
  wireQuick(t => { void openAt(t); }, () => { void openAt(curTab); });
  q<HTMLButtonElement>(modal, '.mh-close')?.addEventListener('click', close);
  const mx = q<HTMLButtonElement>(modal, '#mhMaxBtn');
  if (mx) mx.onclick = () => { const full = modal.classList.toggle('full'); mx.innerHTML = full ? I_RESTORE : I_MAX; mx.title = full ? 'Restore' : 'Maximize'; mx.setAttribute('aria-label', mx.title); };
  overlay.onclick = e => { if (e.target === overlay) close(); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && overlay.classList.contains('open')) close(); });
  qa<HTMLElement>(modal, '.mh-tab').forEach(t => t.addEventListener('click', async () => { curTab = t.getAttribute('data-tab') || 'keys'; setTab(curTab); await refreshSaved(); render(); }));
  void refreshSaved().then(() => { render(); });

  async function refreshSaved(): Promise<void> {
    try { savedIds = await getAllSavedProviders(); } catch { savedIds = []; }
    const pill = q<HTMLElement>(modal, '.mh-tab[data-tab="active"] .mh-tab-count');
    if (pill) { const n = savedIds.length + getInstalledModels().length + (freeModeOn() ? 1 : 0); pill.textContent = String(n); pill.classList.toggle('zero', n === 0); }
    syncQuickCounts();
  }
  function detach(): void { if (dlUnsub) { dlUnsub(); dlUnsub = null; } }
  function render(): void {
    detach(); content.innerHTML = curTab === 'keys' ? buildKeys() : curTab === 'local' ? buildLocal() : buildActive();
    bind(content); content.scrollTop = 0;
    if (curTab === 'local' || curTab === 'active') dlUnsub = onDownloadsChange(() => { if (curTab === 'local') syncLocal(content); else syncConnected(content); void refreshSaved(); });
  }

  /* ══ FREE CLOUD CARD ══ */
  function freeCard(): string {
    const on = freeModeOn();
    const btnLabel = on ? 'Use my keys' : 'Use free mode';
    const btnIcon = on ? I_KEY : I_SPARK;
    const btnCls = on ? 'mh-btn-rm' : 'mh-btn-go';
    return `<div class="mh-card mh-free-card${on ? ' mh-active-card' : ''}">
      <div class="mh-logo">${domainMark('pollinations.ai', FREE_LABEL)}</div>
      <div class="mh-info">
        <p class="mh-name">${esc(FREE_LABEL)}<span class="mh-free-tag">FREE</span>${on ? '<span class="mh-prov-on">ACTIVE</span>' : ''}</p>
        <p class="mh-desc">Chat instantly — no API key, no login, no sign-up. Your browser talks directly to the community cloud; Asuum runs no server in between.</p>
        <div class="mh-meta-row">${chip(I_SPARK, 'No key')}${chip(I_SHIELD, 'Browser-direct')}${chip(I_GLOBE, 'Pollinations')}${chip(I_LOCK, 'Nothing stored')}</div>
      </div>
      <div class="mh-actions">
        <button class="mh-btn ${btnCls} mh-free-toggle" type="button" data-free-on="${on ? '1' : '0'}">${btnIcon}<span>${btnLabel}</span></button>
      </div>
    </div>`;
  }

  function bindFree(root: Element): void {
    qa<HTMLButtonElement>(root, '.mh-free-toggle').forEach(b => {
      if (b.dataset.bound) return; b.dataset.bound = '1';
      b.onclick = () => {
        const on = b.getAttribute('data-free-on') === '1';
        if (on && savedIds.length === 0) {
          toast('Connect an API key or install a local model to switch', 'err');
          return;
        }
        setFreeMode(!on);
        toast(!on ? 'Free cloud active — chat without any key' : 'Switched to your connected keys', 'ok');
        void refreshSaved().then(() => render());
      };
    });
  }

  /* ══ UNIVERSE SEARCH ══ */
  function provCard(p: UniverseProvider): string {
    const on = p.registryId !== null && savedIds.includes(p.registryId), viaOR = !p.hasConsole;
    const free = p.freeCount > 0 ? `<span class="mh-prov-free">${I_SPARK}<span>${p.freeCount} free</span></span>` : '';
    return `<div class="mh-card mh-prov-card${on ? ' mh-active-card' : ''}"><div class="mh-logo">${markForUniverse(p)}</div><div class="mh-info"><p class="mh-name">${esc(p.name)}${p.directKey ? '<span class="mh-prov-direct">DIRECT KEY</span>' : ''}${on ? '<span class="mh-prov-on">CONNECTED</span>' : ''}</p><p class="mh-desc">${esc(p.topModels.join(' · '))}</p><div class="mh-meta-row">${chip(I_CPU, `${p.modelCount} models`)}${chip(I_HASH, contextLabel(p))}${chip(I_ACTIVITY, priceLabel(p))}${free}</div></div><div class="mh-actions"><a class="mh-btn ${viaOR ? 'mh-btn-rm' : 'mh-btn-go'}" href="${esc(p.keyUrl)}" target="_blank" rel="noopener noreferrer">${viaOR ? I_GLOBE : I_KEY}<span>${viaOR ? 'Via OpenRouter' : 'Get API Key'}</span></a></div></div>`;
  }

  /* ══ DISCOVERED COMPANY CARD ══ */
  function discCard(c: DiscoveredCompany): string {
    const srcLabel = c.source === 'wikipedia' ? 'Wikipedia' : c.source === 'huggingface' ? 'Hugging Face' : 'Web';
    return `<div class="mh-card mh-prov-card mh-disc-card">
      <div class="mh-logo">${domainMark(c.domain, c.name, c.logo)}</div>
      <div class="mh-info">
        <p class="mh-name">${esc(c.name)}<span class="mh-disc-src">${esc(srcLabel)}</span></p>
        <p class="mh-desc">${esc(c.description)}</p>
        <div class="mh-meta-row">${chip(I_GLOBE, c.domain)}</div>
      </div>
      <div class="mh-actions mh-disc-actions">
        <a class="mh-btn mh-btn-rm" href="${esc(c.website)}" target="_blank" rel="noopener noreferrer">${I_EXTERNAL}<span>Website</span></a>
        <a class="mh-btn mh-btn-rm" href="${esc(apiKeySearchUrl(c.name))}" target="_blank" rel="noopener noreferrer">${I_KEY}<span>Find key</span></a>
        <button class="mh-btn mh-btn-go mh-disc-connect" type="button" data-disc-domain="${esc(c.domain)}" data-disc-name="${esc(c.name)}">${I_LINK_OFF}<span>Connect</span></button>
      </div>
    </div>`;
  }

  function paintDiscovery(): void {
    const root = contentRef; if (!root) return;
    const box = q<HTMLElement>(root, '#mhWebDisc'); if (!box) return;
    const term = uniQuery.trim();
    if (term.length < 2) { box.innerHTML = ''; return; }
    if (discBusy && !discRows.length) {
      box.innerHTML = `<div class="mh-disc-head">${I_GLOBE}<span>Discovering from the web</span><span class="ln"></span></div><div class="mh-disc-note"><span class="mh-spinner"></span><span>Searching Wikipedia, Wikidata and Hugging Face for “${esc(term)}”…</span></div>`;
      return;
    }
    if (!discRows.length) { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="mh-disc-head">${I_GLOBE}<span>Discovered from the web</span><span class="ln"></span><span>${discRows.length}</span></div>`
      + `<div class="mh-cards-grid">${discRows.map(discCard).join('')}</div>`;
    wireProviderLogos(box);
    bindDiscConnect(box);
  }

  function bindDiscConnect(box: HTMLElement): void {
    qa<HTMLButtonElement>(box, '.mh-disc-connect').forEach(b => {
      if (b.dataset.bound) return; b.dataset.bound = '1';
      b.onclick = () => {
        const domain = b.getAttribute('data-disc-domain') ?? '';
        const name = b.getAttribute('data-disc-name') ?? '';
        if (!domain) return;
        learnDomain(name, domain);
        const seed = q<HTMLInputElement>(contentRef ?? document, '#mhSeedInput');
        const wrap = q<HTMLElement>(contentRef ?? document, '#mhSeedWrap');
        const keyI = q<HTMLInputElement>(contentRef ?? document, '#universalKeyInput');
        if (wrap) wrap.classList.add('show');
        if (seed) { seed.value = domain; seed.dispatchEvent(new Event('input')); }
        if (keyI) { keyI.focus(); keyI.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        toast(`Paste your ${name} API key above`, 'ok');
      };
    });
  }

  function scheduleDiscovery(): void {
    if (discTimer) { clearTimeout(discTimer); discTimer = null; }
    const term = uniQuery.trim();
    if (term.length < 2) { discRows = []; discBusy = false; paintDiscovery(); return; }
    discBusy = true; paintDiscovery();
    const my = ++discToken;
    discTimer = setTimeout(async () => {
      discTimer = null;
      try {
        const rows = await discoverCompanies(term);
        if (my !== discToken) return;
        discRows = rows;
      } catch { if (my === discToken) discRows = []; }
      finally { if (my === discToken) { discBusy = false; paintDiscovery(); } }
    }, 420);
  }

  function paintProviders(): void {
    const root = contentRef; if (!root) return;
    const grid = q<HTMLElement>(root, '#mhProvGrid'), stat = q<HTMLElement>(root, '#mhProvStat'), meta = q<HTMLElement>(root, '#mhProvMeta');
    if (!grid) return;
    if (uniLoading && !uniList.length) { grid.innerHTML = `<div class="mh-prov-loading"><span class="mh-spinner"></span><span>Discovering providers…</span></div>`; if (stat) stat.textContent = 'Syncing'; paintDiscovery(); return; }
    if (!uniList.length) { grid.innerHTML = `<div class="mh-search-empty">Local index offline — web discovery below.</div>`; if (stat) stat.textContent = 'Offline'; paintDiscovery(); return; }
    const list = searchUniverseProviders(uniQuery, uniList, uniFilter);
    if (meta) meta.textContent = `${list.length} / ${uniList.length}`; if (stat) stat.textContent = ago(providerCacheAge());
    grid.innerHTML = list.length ? list.map(provCard).join('') : `<div class="mh-search-empty">No local match for "${esc(uniQuery)}" — searching the web…</div>`;
    wireProviderLogos(grid);
    paintDiscovery();
  }
  async function ensureUniverse(force = false): Promise<void> { if (uniLoading) return; uniLoading = true; uniTried = true; paintProviders(); try { uniList = await loadUniverseProviders(force); } finally { uniLoading = false; paintProviders(); } }

  /* ══ API KEYS TAB ══ */
  function buildKeys(): string {
    const total = Object.keys(PROVIDER_REGISTRY).length;
    const freeHint = freeModeOn()
      ? `<div class="mh-free-note">${I_SPARK}<span><strong>Free cloud is active.</strong> You can chat right now without any key. Paste a key below whenever you want deeper, private, faster answers.</span></div>`
      : '';
    return `<div class="mh-paste-section">
      <div class="mh-paste-head"><span class="mh-paste-ico">${I_KEY}</span><div class="mh-paste-txt"><h3>Paste any API key</h3><p>Provider, endpoint and name are found automatically · ${total} known instantly.</p></div></div>
      <div class="mh-paste-row">
        <div class="mh-input-wrap"><input type="password" id="universalKeyInput" class="mh-universal-input" placeholder="Paste your API key here" autocomplete="off" spellcheck="false" aria-label="API key"><button type="button" id="eyeToggleBtn" class="mh-eye-btn" title="Show key">${I_EYE_OPEN}</button></div>
        <button id="universalConnectBtn" class="mh-btn mh-btn-go" type="button" disabled>${I_LINK_OFF}<span>Connect</span></button>
      </div>
      <div id="universalDetected" class="mh-detected-badge"></div>
      <div class="mh-seed-wrap" id="mhSeedWrap">
        <input type="text" id="mhSeedInput" class="mh-seed-input" placeholder="Optional hint — provider name or website" autocomplete="off" spellcheck="false" aria-label="Provider name or website">
        <div class="mh-seed-hint">Optional. Asuum can also identify the provider from the key itself.</div>
      </div>
      <div class="mh-magic-note">${I_SHIELD}<span>Key is verified before saving and encrypted on this device only.</span></div>
      ${freeHint}
    </div>
    ${head('No key? Start instantly', '<span class="mh-section-meta">1</span>')}
    <div class="mh-cards-grid">${freeCard()}</div>
    <div class="mh-prov-head"><span class="mh-providers-label">${I_GLOBE}<span>Universal Search — any company</span></span><span class="mh-section-line"></span><span class="mh-prov-sync" id="mhProvStat">—</span><button class="mh-prov-refresh" type="button" id="mhProvRefresh" title="Refresh index, logos and web cache">${I_REFRESH}</button></div>
    <div class="mh-search-section mh-prov-search"><div class="mh-search-wrap"><span class="mh-search-icon">${I_SEARCH}</span><input type="text" id="mhProvSearch" class="mh-search-input" placeholder="Search any company or model — mistral, reka, ibm, qwen…" autocomplete="off" spellcheck="false"><span class="mh-search-status" id="mhProvMeta"></span></div><div class="mh-prov-filters" role="group"><button class="mh-prov-chip${uniFilter === 'all' ? ' on' : ''}" type="button" data-prov-filter="all">All</button><button class="mh-prov-chip${uniFilter === 'direct' ? ' on' : ''}" type="button" data-prov-filter="direct">${I_KEY}<span>Direct key</span></button><button class="mh-prov-chip${uniFilter === 'free' ? ' on' : ''}" type="button" data-prov-filter="free">${I_SPARK}<span>Free models</span></button></div><div class="mh-cards-grid mh-prov-grid" id="mhProvGrid"></div><div id="mhWebDisc"></div></div>`;
  }

  /* ══ CONNECTED TAB ══ */
  const dlCard = (d: DownloadItem): string => { const pct = Math.round(d.progress * 100), paused = d.status === 'paused'; return `<div class="mh-card" data-dl-card="${esc(d.id)}" data-status="${d.status}"><div class="mh-logo">${localModelMark(d.id, d.name, d.url)}</div><div class="mh-info"><p class="mh-name">${esc(d.name)}</p><div class="mh-mini-track"><div class="mh-mini-fill" data-dl-fill style="width:${pct}%"></div></div><div class="mh-meta-row"><span class="mh-meta-chip">${I_HASH}<span data-dl-pct>${paused ? 'Paused' : `${pct}%`}</span></span>${chip(I_DOWNLOAD, d.sizeLabel)}</div></div><div class="mh-actions"><button class="mh-install-btn" data-mini-pause="${esc(d.id)}" title="${paused ? 'Resume' : 'Pause'}">${paused ? I_PLAY : I_PAUSE}</button><button class="mh-install-btn cancel" data-mini-cancel="${esc(d.id)}" title="Cancel">${I_X}</button></div></div>`; };
  const instCard = (id: string, name: string, size: string): string => `<div class="mh-card mh-active-card" data-installed-card="${esc(id)}"><div class="mh-logo">${markForInstalled(id, name)}</div><div class="mh-info"><p class="mh-name">${esc(name)}</p><div class="mh-meta-row">${chip(I_DOWNLOAD, size)}${chip(I_CHECK, 'On device')}${chip(I_LOCK, 'Private')}</div></div><div class="mh-actions">${badge('Ready')}<button class="mh-btn mh-btn-rm mh-btn-icon" data-remove-model="${esc(id)}" title="Remove">${I_TRASH}</button></div></div>`;

  function connCard(pid: string): string {
    const uni = uniList.find(p => p.registryId === pid || p.id === pid);
    const rep = getCachedScan(pid);
    let row: string;
    if (rep && rep.status === 'ok') row = `<div class="mh-meta-row mh-scan-row">${chip(I_CPU, `${rep.total} models`)}${rep.freeCount ? `<span class="mh-prov-free">${I_SPARK}<span>${rep.freeCount} free</span></span>` : ''}${chip(I_HASH, ctxLabel(rep.maxContext) + ' ctx')}${chip(I_ACTIVITY, rep.latencyMs + 'ms')}<span class="mh-scan-age">${esc(scanAgeLabel(rep))}</span></div>`;
    else if (rep) { const lbl = rep.status === 'cors' ? 'CORS blocked' : rep.status === 'invalid' ? 'Key rejected' : rep.status === 'nokey' ? 'No key' : 'Scan failed'; row = `<div class="mh-meta-row mh-scan-row"><span class="mh-scan-warn">${I_ALERT}<span>${lbl}</span></span><span class="mh-scan-age">${esc(scanAgeLabel(rep))}</span></div>`; }
    else row = `<div class="mh-meta-row mh-scan-row"><span class="mh-scan-age">Scanning…</span></div>`;
    const hint = uni && uni.hasConsole ? uni.keyUrl : undefined;
    return `<div class="mh-card mh-active-card mh-conn-card" data-conn-card="${esc(pid)}"><div class="mh-logo">${markFor(pid, hint, uni ? pickIcon(uni) : null)}</div><div class="mh-info"><div class="mh-name-row"><p class="mh-name" data-name-for="${esc(pid)}">${esc(displayName(pid))}</p><button class="mh-rename-btn" type="button" data-rename="${esc(pid)}" title="Rename" aria-label="Rename">${I_EDIT}</button></div><div class="mh-meta-row">${chip(I_LOCK, 'Encrypted')}${pid.startsWith('custom_') ? chip(I_SERVER, 'Custom') : chip(I_CHECK, 'Auto')}${chip(I_HASH, pid, true)}</div>${row}</div><div class="mh-actions"><button class="mh-btn mh-btn-rm mh-scan-details" type="button" data-scan-details="${esc(pid)}">${I_INFO}<span>Details</span></button><button class="mh-btn mh-btn-rm mh-btn-icon" type="button" data-d="${esc(pid)}" title="Disconnect">${I_TRASH}</button></div></div>`;
  }

  function buildActive(): string {
    const models = getInstalledModels(), live = getDownloads().filter(isLive); let h = '';
    if (live.length) h += `<div class="mh-section-head" data-section="downloading"><span class="mh-providers-label">Downloading</span><span class="mh-section-line"></span><span class="mh-section-meta" data-dl-count>${live.length}</span></div><div class="mh-cards-grid" data-dl-grid>` + live.map(dlCard).join('') + '</div>';
    if (models.length) h += `<div class="mh-section-head mh-section-gap" data-section="installed"><span class="mh-providers-label">Installed</span><span class="mh-section-line"></span><span class="mh-section-meta" data-installed-count>${models.length}</span></div><div class="mh-cards-grid" data-installed-grid>` + models.map(m => instCard(m.id, m.name, m.sizeLabel)).join('') + '</div>';
    if (savedIds.length) h += head('API connections', `<span class="mh-section-meta">${savedIds.length}</span>`, 'mh-section-gap') + '<div class="mh-cards-grid">' + savedIds.map(connCard).join('') + '</div>';
    h += head('Free cloud', '<span class="mh-section-meta">1</span>', h ? 'mh-section-gap' : '') + '<div class="mh-cards-grid">' + freeCard() + '</div>';
    return h;
  }

  function syncConnected(root: HTMLElement): void {
    const live = getDownloads().filter(isLive), installed = getInstalledModels();
    const sec = q<HTMLElement>(root, '[data-section="downloading"]'), grid = q<HTMLElement>(root, '[data-dl-grid]'), cnt = q<HTMLElement>(root, '[data-dl-count]');
    if (live.length) {
      if (!sec || !grid) { root.innerHTML = buildActive(); bind(root); return; }
      if (cnt) cnt.textContent = String(live.length);
      for (const d of live) {
        let card = q<HTMLElement>(grid, `[data-dl-card="${CSS.escape(d.id)}"]`);
        if (!card) { const tmp = document.createElement('div'); tmp.innerHTML = dlCard(d); card = tmp.firstElementChild as HTMLElement; grid.prepend(card); bindMini(card); wireProviderLogos(card); }
        else { const pct = Math.round(d.progress * 100), paused = d.status === 'paused'; card.dataset.status = d.status; const f = q<HTMLElement>(card, '[data-dl-fill]'); if (f) f.style.width = `${pct}%`; const p = q<HTMLElement>(card, '[data-dl-pct]'); if (p) p.textContent = paused ? 'Paused' : `${pct}%`; const b = q<HTMLButtonElement>(card, '[data-mini-pause]'); if (b) { const want = paused ? I_PLAY : I_PAUSE; if (b.innerHTML !== want) b.innerHTML = want; b.title = paused ? 'Resume' : 'Pause'; } }
      }
      qa<HTMLElement>(grid, '[data-dl-card]').forEach(c => { if (!live.some(d => d.id === (c.getAttribute('data-dl-card') ?? ''))) c.remove(); });
    } else if (sec) { sec.remove(); grid?.remove(); }
    const ic = q<HTMLElement>(root, '[data-installed-count]'); if (ic) ic.textContent = String(installed.length);
    const ig = q<HTMLElement>(root, '[data-installed-grid]');
    if (ig) { for (const m of installed) { if (q(ig, `[data-installed-card="${CSS.escape(m.id)}"]`)) continue; const tmp = document.createElement('div'); tmp.innerHTML = instCard(m.id, m.name, m.sizeLabel); const node = tmp.firstElementChild as HTMLElement; ig.prepend(node); bindRemove(ig); wireProviderLogos(node); } qa<HTMLElement>(ig, '[data-installed-card]').forEach(c => { if (!installed.some(m => m.id === (c.getAttribute('data-installed-card') ?? ''))) c.remove(); }); }
    else if (installed.length) { root.innerHTML = buildActive(); bind(root); return; }
    wireProviderLogos(root);
  }

  /* ══ LOCAL TAB ══ */
  function buildLocal(): string {
    const p = device; let h = '<div class="mh-local"><div class="mh-local-topbar">';
    h += p ? `<div class="mh-device-bar"><span class="mh-device-bar-icon">${I_ACTIVITY}</span><span class="mh-device-bar-text">RAM ${p.ramGB}GB · ${p.gpuTier.toUpperCase()} GPU · Limit ${p.maxBrowserModelMB}MB</span><button class="mh-device-recheck-btn" id="mhReanalyzeBtn" title="Re-analyze">${I_REFRESH}</button></div>` : `<div class="mh-device-bar"><span class="mh-device-bar-text">Analyzing device...</span></div>`;
    h += `<button class="mh-clear-storage-btn" id="mhClearCacheBtn">${I_TRASH}<span>Clear Storage</span></button></div>`;
    h += head('External Server') + `<div class="mh-external-connect"><div class="mh-external-icon">${I_SERVER}</div><div class="mh-external-info"><h4>Ollama / LM Studio</h4><p>Connect to your local server.</p></div><div class="mh-external-form"><input type="url" id="externalServerUrl" class="mh-external-input" placeholder="http://localhost:11434"/><button class="mh-btn mh-btn-go" id="connectExternalBtn">${I_SERVER}<span>Connect</span></button></div></div>`;
    h += `<div class="mh-search-section"><div class="mh-search-wrap"><span class="mh-search-icon">${I_SEARCH}</span><input type="text" id="mhSearchInput" class="mh-search-input" placeholder="Search Hugging Face…" autocomplete="off" spellcheck="false"><span class="mh-search-status" id="mhSearchStatus"></span></div><div class="mh-search-results" id="mhSearchResults"></div></div>`;
    const list = p ? LOCAL_MODELS.map(m => { const mb = parseInt(m.size, 10) || 9999; return { ...m, deviceRecommended: mb <= p.maxBrowserModelMB && mb > p.maxBrowserModelMB * 0.4 }; }) : LOCAL_MODELS;
    h += head('Curated Models', `<span class="mh-section-meta">${list.length}</span>`) + '<div class="mh-cards-grid">';
    for (const m of list) { const tag = m.deviceRecommended ? '<span class="mh-device-rec-tag">RECOMMENDED</span>' : ''; const inst = getInstalledModels().some(x => x.id === m.id); h += `<div class="mh-card${inst ? ' mh-active-card' : ''}" data-model-card="${esc(m.id)}"><div class="mh-logo">${localModelMark(m.id, m.name, m.url ?? '')}</div><div class="mh-info"><p class="mh-name">${esc(m.name)}${tag}</p><p class="mh-desc">${esc(m.description)}</p><div class="mh-meta-row">${chip(I_DOWNLOAD, m.size)}${chip(I_CPU, m.params)}</div></div><div class="mh-actions" data-actions>${actions(m.id, m.name, m.url ?? '', m.size)}</div></div>`; }
    return h + '</div></div>';
  }
  function actions(id: string, name: string, url: string, size: string): string {
    const d = getDownloads().find(x => x.id === id);
    if (getInstalledModels().some(m => m.id === id) || d?.status === 'done') return `<span class="mh-ready-badge">${I_CHECK}<span>READY</span></span><button class="mh-btn mh-btn-rm mh-btn-icon" data-remove-model="${esc(id)}">${I_TRASH}</button>`;
    if (d && isLive(d)) { const pct = Math.round(d.progress * 100), paused = d.status === 'paused', label = paused ? 'Paused' : d.status === 'queued' ? 'Queued' : `${pct}%`; return `<div class="mh-inline-dl"><div class="mh-mini-track"><div class="mh-mini-fill" data-mini-fill style="width:${pct}%"></div></div><span class="mh-inline-pct" data-mini-pct>${label}</span><button class="mh-install-btn" data-mini-pause="${esc(id)}" title="${paused ? 'Resume' : 'Pause'}">${paused ? I_PLAY : I_PAUSE}</button><button class="mh-install-btn cancel" data-mini-cancel="${esc(id)}">${I_X}</button></div>`; }
    const btn = `<button class="mh-btn mh-btn-go mh-btn-install" data-model-id="${esc(id)}" data-model-name="${esc(name)}" data-model-url="${esc(url)}" data-model-size="${esc(size)}">`;
    if (d?.status === 'error') return `<span class="mh-device-warn-tag">FAILED</span>${btn}${I_REFRESH}<span>Retry</span></button><button class="mh-btn mh-btn-rm mh-btn-icon" data-mini-cancel="${esc(id)}">${I_X}</button>`;
    return `<div class="mh-engine-selector"><select class="mh-engine-select" data-model-id="${esc(id)}"><option value="auto">Auto</option><option value="cpu-wllama">CPU</option><option value="gpu-webllm">GPU</option></select>${btn}${I_DOWNLOAD}<span>Install</span></button></div>`;
  }
  function syncLocal(root: HTMLElement): void {
    qa<HTMLElement>(root, '[data-model-card]').forEach(card => {
      const id = card.getAttribute('data-model-card') || '', m = LOCAL_MODELS.find(x => x.id === id); if (!m) return;
      const box = q<HTMLElement>(card, '[data-actions]'); if (!box) return;
      const d = getDownloads().find(x => x.id === id), inline = q<HTMLElement>(box, '.mh-inline-dl');
      if (inline && d && isLive(d)) { const pct = Math.round(d.progress * 100), paused = d.status === 'paused'; const f = q<HTMLElement>(inline, '[data-mini-fill]'), l = q<HTMLElement>(inline, '[data-mini-pct]'), b = q<HTMLElement>(inline, '[data-mini-pause]'); if (f) f.style.width = pct + '%'; if (l) l.textContent = paused ? 'Paused' : d.status === 'queued' ? 'Queued' : pct + '%'; if (b) { const want = paused ? I_PLAY : I_PAUSE; if (b.innerHTML !== want) b.innerHTML = want; b.title = paused ? 'Resume' : 'Pause'; } card.classList.remove('mh-active-card'); return; }
      const next = actions(id, m.name, m.url ?? '', m.size); if (box.innerHTML !== next) { box.innerHTML = next; bindActions(box); }
      card.classList.toggle('mh-active-card', getInstalledModels().some(x => x.id === id) || d?.status === 'done');
    });
    wireProviderLogos(root);
  }

  /* ══ BIND HELPERS ══ */
  function bindMini(root: Element): void {
    qa<HTMLButtonElement>(root, '[data-mini-pause]').forEach(b => {
      if (b.dataset.bound) return; b.dataset.bound = '1';
      b.onclick = async () => { const id = b.getAttribute('data-mini-pause') || '', d = getDownloads().find(x => x.id === id); if (!d) return; if (d.status === 'paused') await resumeItem(id); else await pauseItem(id); };
    });
    qa<HTMLButtonElement>(root, '[data-mini-cancel]').forEach(b => {
      if (b.dataset.bound) return; b.dataset.bound = '1';
      b.onclick = async () => { const id = b.getAttribute('data-mini-cancel') || ''; b.disabled = true; await cancelItem(id); toast('Cancelled', 'ok'); if (curTab === 'active' && contentRef) syncConnected(contentRef); else if (contentRef) syncLocal(contentRef); };
    });
  }
  function bindRemove(root: Element): void {
    qa<HTMLButtonElement>(root, '[data-remove-model]').forEach(b => {
      if (b.dataset.bound) return; b.dataset.bound = '1';
      b.onclick = async () => { const id = b.getAttribute('data-remove-model') || ''; if (!confirm('Remove this model?')) return; b.disabled = true; await removeInstalled(id); toast('Removed', 'ok'); render(); };
    });
  }
  function bindScanButtons(root: Element): void {
    qa<HTMLButtonElement>(root, '[data-scan-details]').forEach(b => {
      if (b.dataset.bound) return; b.dataset.bound = '1';
      b.onclick = () => { void openScanModal(b.getAttribute('data-scan-details') ?? ''); };
    });
  }
  function bindRename(root: Element): void {
    qa<HTMLButtonElement>(root, '[data-rename]').forEach(b => {
      if (b.dataset.bound) return; b.dataset.bound = '1';
      b.onclick = (ev) => {
        ev.stopPropagation();
        const pid = b.getAttribute('data-rename') || '';
        const p = q<HTMLElement>(root, `[data-name-for="${CSS.escape(pid)}"]`);
        if (!p || p.dataset.editing === '1') return;
        p.dataset.editing = '1';
        const old = displayName(pid);
        const input = document.createElement('input');
        input.type = 'text'; input.className = 'mh-name-input';
        input.value = old; input.maxLength = 48;
        input.setAttribute('aria-label', 'Provider name');
        p.textContent = ''; p.appendChild(input);
        input.focus(); input.select();
        const finish = (save: boolean): void => {
          const val = input.value.trim();
          delete p.dataset.editing;
          if (save && val && val !== old) { setProviderLabel(pid, val); toast('Renamed to ' + val, 'ok'); render(); }
          else { p.textContent = old; }
        };
        input.onkeydown = (e: KeyboardEvent) => {
          e.stopPropagation();
          if (e.key === 'Enter') { e.preventDefault(); finish(true); }
          if (e.key === 'Escape') { e.preventDefault(); finish(false); }
        };
        input.onblur = () => finish(true);
        input.onclick = (e) => e.stopPropagation();
      };
    });
  }
  function bindActions(root: Element): void {
    qa<HTMLButtonElement>(root, '.mh-btn-install').forEach(b => b.onclick = () => {
      const id = b.dataset.modelId, url = b.dataset.modelUrl; if (!id || !url) return;
      const sel = q<HTMLSelectElement>(root, `.mh-engine-select[data-model-id="${id}"]`);
      if (sel?.value === 'gpu-webllm') toast('GPU coming soon.', 'ok');
      enqueueDownload({ id, name: b.dataset.modelName || id, url, sizeLabel: b.dataset.modelSize || '' });
      toast(`${b.dataset.modelName || id} added`, 'ok'); if (contentRef) syncLocal(contentRef);
    });
    bindMini(root);
    bindRemove(root);
    bindScanButtons(root);
    bindRename(root);
    bindFree(root);
  }

  /* ══ SCAN DETAILS MODAL ══ */
  function ensureScanModal(): HTMLElement {
    let ov = document.getElementById('mhScanOverlay'); if (ov) return ov;
    ov = document.createElement('div'); ov.id = 'mhScanOverlay'; ov.className = 'mh-scan-overlay';
    ov.innerHTML = `<div class="mh-scan-modal" role="dialog" aria-modal="true"><div class="mh-scan-top"><span class="mh-scan-logo" id="mhScanLogo"></span><div class="mh-scan-ttl"><strong id="mhScanName">Provider</strong><span id="mhScanSub">—</span></div><button class="mh-scan-x" type="button" id="mhScanClose" aria-label="Close">${I_CLOSE}</button></div><div class="mh-scan-stats" id="mhScanStats"></div><div class="mh-scan-tools"><div class="mh-search-wrap mh-scan-search"><span class="mh-search-icon">${I_SEARCH}</span><input type="text" id="mhScanSearch" class="mh-search-input" placeholder="Filter models…" autocomplete="off" spellcheck="false"><span class="mh-scan-status" id="mhScanCount"></span></div><div class="mh-prov-filters"><button class="mh-prov-chip on" type="button" data-scan-filter="all">All</button><button class="mh-prov-chip" type="button" data-scan-filter="free">${I_SPARK}<span>Free</span></button><button class="mh-prov-chip" type="button" data-scan-filter="paid">Paid</button></div></div><div class="mh-scan-list" id="mhScanList"></div><div class="mh-scan-foot"><span class="mh-scan-endpoint" id="mhScanEndpoint"></span><button class="mh-btn mh-btn-go" type="button" id="mhScanRescan">${I_REFRESH}<span>Rescan</span></button></div></div>`;
    document.body.appendChild(ov);
    ov.addEventListener('click', e => { if (e.target === ov) closeScanModal(); });
    q<HTMLButtonElement>(ov, '#mhScanClose')!.onclick = closeScanModal;
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && ov!.classList.contains('open')) { e.stopPropagation(); closeScanModal(); } }, true);
    const si = q<HTMLInputElement>(ov, '#mhScanSearch')!; si.oninput = () => { scanQ = si.value; paintScanList(); };
    qa<HTMLButtonElement>(ov, '[data-scan-filter]').forEach(b => b.onclick = () => { scanF = (b.getAttribute('data-scan-filter') ?? 'all') as ModelFilter; qa<HTMLButtonElement>(ov!, '[data-scan-filter]').forEach(x => x.classList.toggle('on', x === b)); paintScanList(); });
    q<HTMLButtonElement>(ov, '#mhScanRescan')!.onclick = () => { void runScan(scanPid, true); };
    return ov;
  }
  function closeScanModal(): void { document.getElementById('mhScanOverlay')?.classList.remove('open'); }
  function paintScanList(): void {
    const ov = document.getElementById('mhScanOverlay'); if (!ov) return;
    const box = q<HTMLElement>(ov, '#mhScanList')!, cnt = q<HTMLElement>(ov, '#mhScanCount')!, rep = getCachedScan(scanPid);
    if (scanBusy) { box.innerHTML = `<div class="mh-prov-loading"><span class="mh-spinner"></span><span>Scanning…</span></div>`; cnt.textContent = ''; return; }
    if (!rep) { box.innerHTML = `<div class="mh-search-empty">No report yet. Hit Rescan.</div>`; cnt.textContent = ''; return; }
    if (rep.status !== 'ok') { box.innerHTML = `<div class="mh-scan-fail">${I_ALERT}<div><strong>${esc(rep.status.toUpperCase())}</strong><p>${esc(rep.message)}</p></div></div>`; cnt.textContent = ''; return; }
    const list = filterModels(rep, scanQ, scanF); cnt.textContent = `${list.length} / ${rep.total}`;
    box.innerHTML = list.length ? list.map(m => `<div class="mh-scan-row-item${m.free ? ' is-free' : ''}"><span class="mh-scan-mid">${esc(m.id)}</span><span class="mh-scan-mctx">${esc(ctxLabel(m.context))}</span><span class="mh-scan-mprice${m.free ? ' free' : ''}">${esc(priceCell(m))}</span></div>`).join('') : `<div class="mh-search-empty">No match.</div>`;
  }
  function paintScanHead(): void {
    const ov = document.getElementById('mhScanOverlay'); if (!ov) return;
    const rep = getCachedScan(scanPid);
    const uni = uniList.find(p => p.registryId === scanPid || p.id === scanPid);
    const logoBox = q<HTMLElement>(ov, '#mhScanLogo')!;
    logoBox.innerHTML = markFor(scanPid, uni && uni.hasConsole ? uni.keyUrl : undefined, uni ? pickIcon(uni) : null);
    wireProviderLogos(logoBox);
    q<HTMLElement>(ov, '#mhScanName')!.textContent = displayName(scanPid);
    q<HTMLElement>(ov, '#mhScanSub')!.textContent = rep ? `${rep.keyMask || '••••'} · ${scanAgeLabel(rep)}` : 'not scanned';
    q<HTMLElement>(ov, '#mhScanEndpoint')!.textContent = rep?.endpoint ?? '';
    const stats = q<HTMLElement>(ov, '#mhScanStats')!;
    if (!rep || rep.status !== 'ok') { stats.innerHTML = `<div class="mh-scan-stat"><span>Status</span><strong>${esc(rep?.status ?? 'idle')}</strong></div>`; return; }
    stats.innerHTML = `<div class="mh-scan-stat"><span>Models</span><strong>${rep.total}</strong></div><div class="mh-scan-stat ok"><span>Free</span><strong>${rep.freeCount}</strong></div><div class="mh-scan-stat"><span>Paid</span><strong>${rep.pricingKnown ? rep.paidCount : 'n/a'}</strong></div><div class="mh-scan-stat"><span>Max ctx</span><strong>${esc(ctxLabel(rep.maxContext))}</strong></div><div class="mh-scan-stat"><span>Latency</span><strong>${rep.latencyMs}ms</strong></div>${rep.freeTier ? '<div class="mh-scan-stat ok"><span>Tier</span><strong>Free tier</strong></div>' : ''}`;
  }
  async function runScan(pid: string, force: boolean): Promise<void> {
    if (!pid || scanBusy) return; scanBusy = true;
    const btn = q<HTMLButtonElement>(document.getElementById('mhScanOverlay') ?? document.body, '#mhScanRescan'); if (btn) btn.disabled = true;
    paintScanList();
    try { await scanProvider(pid, force); } finally { scanBusy = false; if (btn) btn.disabled = false; paintScanHead(); paintScanList(); if (curTab === 'active' && contentRef) { contentRef.innerHTML = buildActive(); bind(contentRef); } }
  }
  async function openScanModal(pid: string): Promise<void> {
    scanPid = pid; scanQ = ''; scanF = 'all';
    const ov = ensureScanModal(), si = q<HTMLInputElement>(ov, '#mhScanSearch'); if (si) si.value = '';
    qa<HTMLButtonElement>(ov, '[data-scan-filter]').forEach(x => x.classList.toggle('on', x.getAttribute('data-scan-filter') === 'all'));
    ov.classList.add('open'); paintScanHead(); paintScanList();
    const rep = getCachedScan(pid); if (!rep || rep.status !== 'ok' || Date.now() - rep.scannedAt > 864e5) await runScan(pid, true);
  }

  /* ══ BINDINGS ══ */
  function bind(root: HTMLElement): void {
    /* ── MAGIC CONNECT ── */
    const inp = q<HTMLInputElement>(root, '#universalKeyInput');
    const btn = q<HTMLButtonElement>(root, '#universalConnectBtn');
    const badgeEl = q<HTMLElement>(root, '#universalDetected');
    const seedWrap = q<HTMLElement>(root, '#mhSeedWrap');
    const seedI = q<HTMLInputElement>(root, '#mhSeedInput');
    const eye = q<HTMLButtonElement>(root, '#eyeToggleBtn');

    let found: { id: string; baseUrl: string; displayName: string } | null = null;
    let visible = false;

    const setBadge = (kind: 'ok' | 'warn', icon: string, text: string): void => {
      if (!badgeEl) return;
      badgeEl.className = 'mh-detected-badge show ' + kind;
      badgeEl.innerHTML = `<span class="mh-db-ico">${icon}</span><span class="mh-db-txt">${esc(text)}</span>`;
    };
    const hideBadge = (): void => { if (badgeEl) { badgeEl.className = 'mh-detected-badge'; badgeEl.innerHTML = ''; } };
    const setLabel = (l: string, i: string): void => { if (btn) btn.innerHTML = `${i}<span>${esc(l)}</span>`; };
    const showSeed = (on: boolean): void => { if (seedWrap) seedWrap.classList.toggle('show', on); };

    const stageText = (stage: DiscoverStage, done: number, total: number): string => {
      if (stage === 'catalog') return `Matching known providers… ${done}/${total}`;
      if (stage === 'domains') return `Probing endpoints… ${done}/${total}`;
      return `Identifying provider from key… ${done}/${total}`;
    };

    const refreshGate = (): void => {
      if (!btn || !inp || verifying) return;
      const key = inp.value.trim();
      if (key.length < 8) { btn.disabled = true; return; }
      if (found) { btn.disabled = savedIds.includes(found.id); return; }
      btn.disabled = false;
    };

    if (eye && inp) eye.onclick = e => {
      e.preventDefault(); e.stopPropagation();
      visible = !visible; inp.type = visible ? 'text' : 'password';
      eye.innerHTML = visible ? I_EYE_CLOSED : I_EYE_OPEN;
      eye.title = visible ? 'Hide' : 'Show'; inp.focus();
    };

    if (inp && btn) {
      inp.oninput = () => {
        if (verifying) return;
        const key = inp.value.trim();
        found = null;
        if (key.length < 8) {
          hideBadge(); showSeed(false); inp.classList.remove('ok');
          setLabel('Connect', I_LINK_OFF); refreshGate(); return;
        }
        const det = detectProviderFromApiKey(key);
        if (det) {
          found = det; showSeed(false); inp.classList.add('ok');
          if (savedIds.includes(det.id)) {
            setBadge('warn', I_ALERT, det.displayName + ' already connected');
            setLabel('Connected', I_CHECK_CIRCLE);
          } else {
            setBadge('ok', I_CHECK_CIRCLE, det.displayName + ' · endpoint auto-set · verifying on connect');
            setLabel('Connect', I_LINK_OFF);
          }
        } else {
          inp.classList.remove('ok'); showSeed(true);
          setBadge('warn', I_HELP, 'Asuum will identify this key automatically — hint is optional');
          setLabel('Connect', I_LINK_OFF);
        }
        refreshGate();
      };
      if (seedI) seedI.oninput = refreshGate;

      inp.onkeydown = (e: KeyboardEvent) => { if (e.key === 'Enter' && !btn.disabled) { e.preventDefault(); btn.click(); } };
      if (seedI) seedI.onkeydown = (e: KeyboardEvent) => { if (e.key === 'Enter' && !btn.disabled) { e.preventDefault(); btn.click(); } };

      btn.onclick = async () => {
        if (verifying) return;
        const key = inp.value.trim(); if (!key) return;

        let pid = found?.id ?? '';
        let name = found?.displayName ?? '';
        let customBase = '';
        let probe;

        verifying = true;
        btn.disabled = true;
        inp.readOnly = true;
        if (seedI) seedI.disabled = true;

        const unlock = (): void => {
          verifying = false;
          inp.readOnly = false;
          if (seedI) seedI.disabled = false;
        };

        if (!pid) {
          const seed = (seedI?.value.trim() ?? '') || autoNameFromKey(key);
          setLabel('Finding endpoint…', I_GLOBE);
          setBadge('warn', I_ACTIVITY, 'Identifying provider…');

          const disc = await discoverEndpoint(key, seed, undefined, (stage, done, total) => {
            setBadge('warn', I_ACTIVITY, stageText(stage, done, total));
          });

          if (!disc) {
            unlock();
            setBadge('warn', I_ALERT, 'No provider accepted this key. It may be expired, or from a private endpoint — add its website as a hint.');
            setLabel('Connect', I_LINK_OFF);
            btn.disabled = false;
            toast('Could not identify this key', 'err');
            return;
          }

          if (disc.providerId) {
            pid = disc.providerId;
            name = disc.providerName;
          } else {
            pid = 'custom_' + seed.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 20);
            name = seed;
            customBase = disc.baseUrl;
          }
          probe = disc.probe;
          setBadge('ok', I_CHECK_CIRCLE, 'Identified ' + name + ' · ' + probe.message);
        } else {
          if (savedIds.includes(pid)) { unlock(); toast(name + ' already connected', 'err'); refreshGate(); return; }
          setLabel('Verifying…', I_ACTIVITY);
          setBadge('warn', I_ACTIVITY, 'Checking key with ' + name + '…');
          probe = await probeApiKey({ providerId: pid, apiKey: key, providerName: name });
        }

        if (probe.verdict === 'invalid') {
          unlock();
          setBadge('warn', I_ALERT, probe.message);
          setLabel('Connect', I_LINK_OFF);
          btn.disabled = false;
          inp.classList.remove('ok');
          toast(probe.message, 'err');
          return;
        }

        if (savedIds.includes(pid)) { unlock(); toast(name + ' already connected', 'err'); render(); return; }

        setLabel('Saving…', I_DOWNLOAD);
        try {
          if (customBase) {
            try { localStorage.setItem('asuum_custom_' + pid, JSON.stringify({ baseUrl: customBase, displayName: name })); } catch { /* quota */ }
          }
          await saveApiKey(pid, key);
          /* Real key aa gayi → free mode off, user ka provider use ho */
          setFreeMode(false);
          await refreshSaved();

          if (probe.verdict === 'valid') {
            const extra = probe.modelCount > 0 ? ` · ${probe.modelCount} models` : '';
            setBadge('ok', I_CHECK_CIRCLE, probe.message);
            toast(name + ' connected' + extra, 'ok');
          } else {
            setBadge('warn', I_ALERT, probe.message);
            toast(name + ' saved — ' + probe.message, 'err');
          }

          void scanProvider(pid, true).then(r => {
            if (curTab === 'active' && contentRef) { contentRef.innerHTML = buildActive(); bind(contentRef); }
            if (r.status === 'ok' && probe.verdict !== 'valid') toast(`${name}: ${r.total} models`, 'ok');
          });

          unlock();
          inp.value = ''; inp.classList.remove('ok'); inp.type = 'password'; visible = false;
          if (eye) { eye.innerHTML = I_EYE_OPEN; eye.title = 'Show'; }
          if (seedI) seedI.value = '';
          showSeed(false); hideBadge();
          found = null; setLabel('Connect', I_LINK_OFF);
          render();
        } catch (e) {
          unlock();
          toast('Failed: ' + (e instanceof Error ? e.message : String(e)), 'err');
          setLabel('Connect', I_LINK_OFF); btn.disabled = false;
        }
      };
    }

    /* ── UNIVERSAL SEARCH ── */
    const ps = q<HTMLInputElement>(root, '#mhProvSearch');
    if (ps) {
      ps.value = uniQuery;
      ps.oninput = () => { uniQuery = ps.value; paintProviders(); scheduleDiscovery(); };
      qa<HTMLButtonElement>(root, '[data-prov-filter]').forEach(b => b.onclick = () => { uniFilter = (b.getAttribute('data-prov-filter') ?? 'all') as ProviderFilter; qa<HTMLButtonElement>(root, '[data-prov-filter]').forEach(x => x.classList.toggle('on', x === b)); paintProviders(); });
      const rf = q<HTMLButtonElement>(root, '#mhProvRefresh');
      if (rf) rf.onclick = async () => {
        rf.disabled = true;
        clearDiscoveryCache();
        discRows = []; discToken++;
        refreshProviderLogos();
        await ensureUniverse(true);
        if (contentRef) { contentRef.innerHTML = buildKeys(); bind(contentRef); }
        scheduleDiscovery();
        rf.disabled = false;
        toast(uniList.length ? `${uniList.length} providers · caches refreshed` : 'Offline?', uniList.length ? 'ok' : 'err');
      };
      paintProviders();
      if (uniQuery.trim().length >= 2) scheduleDiscovery();
      if (!uniTried) void ensureUniverse();
    }

    /* ── DISCONNECT ── */
    qa<HTMLButtonElement>(root, '[data-d]').forEach(b => b.onclick = async () => {
      const id = b.getAttribute('data-d') || '', name = displayName(id);
      if (!confirm('Disconnect ' + name + '?')) return;
      try {
        await deleteApiKey(id); clearScan(id); clearProviderLabel(id);
        if (id.startsWith('custom_')) { try { localStorage.removeItem('asuum_custom_' + id); } catch { /* ignore */ } }
        await refreshSaved();
        if (savedIds.length === 0) setFreeMode(true);
        toast(name + ' disconnected', 'err'); render();
      } catch { toast('Failed', 'err'); }
    });

    /* ── HF SEARCH ── */
    const si = q<HTMLInputElement>(root, '#mhSearchInput'), st = q<HTMLElement>(root, '#mhSearchStatus'), sr = q<HTMLElement>(root, '#mhSearchResults');
    if (si && sr) {
      const clearOut = (): void => { results = []; sr.innerHTML = ''; if (st) st.textContent = ''; };
      if (query) si.value = query;
      si.oninput = () => {
        query = si.value.trim();
        if (debounce) { clearTimeout(debounce); debounce = null; }
        if (query.length < 2) { clearOut(); return; }
        if (st) st.textContent = 'Searching...';
        debounce = setTimeout(async () => {
          const cq = si.value.trim(); if (cq.length < 2) { clearOut(); return; }
          try { results = await searchHFModels(cq); query = cq; if (st) st.textContent = results.length ? `${results.length} results` : 'No results'; renderResults(sr, results); }
          catch { if (st) st.textContent = 'Failed'; sr.innerHTML = ''; }
        }, 400);
      };
      if (query.length >= 2 && results.length) { renderResults(sr, results); if (st) st.textContent = `${results.length} results`; } else clearOut();
    }

    const re = q<HTMLButtonElement>(root, '#mhReanalyzeBtn');
    if (re) re.onclick = async () => {
      re.disabled = true; re.innerHTML = '<span class="mh-spinner"></span>';
      try { device = await reAnalyzeDevice(); toast(`Re-analyzed: ${device.ramGB}GB · GPU ${device.gpuTier.toUpperCase()} · ${device.maxBrowserModelMB}MB`, 'ok'); render(); }
      catch (e) { toast('Failed: ' + (e instanceof Error ? e.message : String(e)), 'err'); re.disabled = false; re.innerHTML = I_REFRESH; }
    };

    bindActions(root);

    const clr = q<HTMLButtonElement>(root, '#mhClearCacheBtn');
    if (clr) clr.onclick = async () => {
      if (!confirm('Delete ALL downloaded models?')) return;
      clr.disabled = true;
      try { toast(`Cleared ${await clearEverything()} entries`, 'ok'); render(); }
      catch { toast('Failed', 'err'); }
      finally { clr.disabled = false; }
    };

    const eb = q<HTMLButtonElement>(root, '#connectExternalBtn'), ei = q<HTMLInputElement>(root, '#externalServerUrl');
    if (eb && ei) eb.onclick = async () => {
      const url = ei.value.trim(); if (!url) { toast('Enter a URL', 'err'); return; }
      eb.disabled = true;
      try { await connectExternalServer(url); toast('Connected!', 'ok'); render(); }
      catch { toast('Failed', 'err'); eb.disabled = false; }
    };

    wireProviderLogos(root);
  }

  /* ── HF SEARCH RESULTS ── */
  function renderResults(box: HTMLElement, list: HFSearchResult[]): void {
    if (!list.length) { box.innerHTML = '<div class="mh-search-empty">No GGUF models found.</div>'; return; }
    let h = '<div class="mh-cards-grid">';
    for (const r of list) {
      const rec = r.deviceScore === 2, warn = r.deviceScore === 1;
      const cls = rec ? 'mh-card mh-device-rec' : warn ? 'mh-card mh-device-warn' : 'mh-card';
      const label = r.recommendation === 'web' ? 'Install' : r.recommendation === 'native' ? 'Desktop App' : 'Too Large';
      const tag = rec ? '<span class="mh-device-rec-tag">RECOMMENDED</span>' : warn ? '<span class="mh-device-warn-tag">MAY BE SLOW</span>' : '';
      h += `<div class="${cls}"><div class="mh-logo">${localModelMark(r.id, r.name, r.ggufUrl ?? '')}</div><div class="mh-info"><p class="mh-name">${esc(r.name)} ${tag}</p><p class="mh-desc">${esc(r.author)} · ${fmtDl(r.downloads)} dl · ${r.likes} ♥</p><div class="mh-meta-row">${chip(I_DOWNLOAD, r.sizeLabel)}${chip(I_HASH, r.deviceLabel)}</div></div><div class="mh-actions"><button class="mh-btn ${r.recommendation === 'web' ? 'mh-btn-go' : 'mh-btn-rm'} mh-search-install-btn" data-url="${esc(r.ggufUrl ?? '')}" data-rec="${r.recommendation}" data-name="${esc(r.name)}" data-size="${esc(r.sizeLabel)}" data-id="${esc(r.id)}">${r.recommendation === 'web' ? I_DOWNLOAD : I_DESKTOP}<span>${label}</span></button></div></div>`;
    }
    box.innerHTML = h + '</div>';
    wireProviderLogos(box);
    qa<HTMLButtonElement>(box, '.mh-search-install-btn').forEach(b => b.onclick = () => {
      const url = b.dataset.url, rec = b.dataset.rec, name = b.dataset.name || 'model', id = b.dataset.id || name;
      if (!url) return;
      if (rec === 'native') { toast(`${name} needs Desktop App.`, 'err'); return; }
      if (rec === 'too-large') { toast(`${name} too large.`, 'err'); return; }
      enqueueDownload({ id, name, url, sizeLabel: b.dataset.size || '' });
      toast(`${name} added`, 'ok'); b.disabled = true; b.innerHTML = `${I_CHECK}<span>Queued</span>`;
    });
  }

  function toast(msg: string, type: 'ok' | 'err'): void {
    if (!toastEl) return;
    toastEl.innerHTML = `<span class="mh-toast-ico">${type === 'ok' ? I_CHECK_CIRCLE : I_ALERT}</span><span>${esc(msg)}</span>`;
    toastEl.className = 'mh-toast show ' + type;
    setTimeout(() => { if (toastEl) toastEl.className = 'mh-toast'; }, 3500);
  }
}