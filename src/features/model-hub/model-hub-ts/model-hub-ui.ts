/**
 * model-hub-ui.ts — Model Hub + Universe Search + Key Scanner v4
 * ✅ Pre-save verification: invalid key storage tak pahunchti hi nahi
 * ✅ Universe intact: CORS/timeout/5xx → key phir bhi save (unverified badge)
 * ✅ Custom provider config sirf probe pass hone ke baad persist hoti hai
 * ✅ Connected tab background scan aate hi auto-refresh
 */
import { saveApiKey, deleteApiKey, getAllSavedProviders } from '../../../core/crypto';
import { PROVIDER_REGISTRY, detectProviderFromApiKey } from '../../../core/providers';
import { probeApiKey } from '../../../core/key-validate';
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
const I_MAX = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="1.6" y="1.6" width="8.8" height="8.8" rx="1.6"/></svg>';
const I_RESTORE = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><rect x="3.6" y="1.6" width="6.8" height="6.8" rx="1.4"/><path d="M8.4 10.4H3a1.4 1.4 0 0 1-1.4-1.4V3.6"/></svg>';
const I_CLOSE = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><line x1="2.6" y1="2.6" x2="9.4" y2="9.4"/><line x1="9.4" y1="2.6" x2="2.6" y2="9.4"/></svg>';
const I_HUB = svg('<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>', 1.9);

/* ── PROVIDER CARDS ── */
interface ProviderCard { id: string; name: string; desc: string; color: string; icon: string; getKeyUrl: string }
const brand = (c: string, b: string, w = 1.8): string => `<svg viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${b}</svg>`;
const CARDS: ProviderCard[] = [
  { id: 'groq', name: 'Groq', desc: 'Fastest inference · free tier', color: '#f55036', icon: brand('#f55036', '<path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>'), getKeyUrl: 'https://console.groq.com/keys' },
  { id: 'gemini', name: 'Google Gemini', desc: 'Multimodal · 1M+ context', color: '#4285f4', icon: brand('#4285f4', '<path d="M12 3.2c.6 4.3 3.3 7 7.6 7.6-4.3.6-7 3.3-7.6 7.6-.6-4.3-3.3-7-7.6-7.6 4.3-.6 7-3.3 7.6-7.6z"/>'), getKeyUrl: 'https://aistudio.google.com/apikey' },
  { id: 'openrouter', name: 'OpenRouter', desc: '300+ models · one key', color: '#6366f1', icon: brand('#6366f1', '<circle cx="12" cy="12" r="3"/><path d="M12 2v4m0 12v4M4.93 4.93l2.83 2.83m8.48 8.48l2.83 2.83M2 12h4m12 0h4M4.93 19.07l2.83-2.83m8.48-8.48l2.83-2.83"/>'), getKeyUrl: 'https://openrouter.ai/settings/keys' },
  { id: 'xai', name: 'xAI Grok', desc: 'Grok 4 · real-time knowledge', color: '#a1a1aa', icon: brand('#a1a1aa', '<path d="M4 4l16 16M20 4L4 20"/>', 1.9), getKeyUrl: 'https://console.x.ai' },
  { id: 'openai', name: 'OpenAI', desc: 'GPT-5 · o-series reasoning', color: '#10a37f', icon: brand('#10a37f', '<path d="M12 2.6a5 5 0 0 1 4.3 2.5 5 5 0 0 1 2.2 6.9 5 5 0 0 1-2.2 6.9A5 5 0 0 1 12 21.4a5 5 0 0 1-4.3-2.5 5 5 0 0 1-2.2-6.9 5 5 0 0 1 2.2-6.9A5 5 0 0 1 12 2.6z"/><circle cx="12" cy="12" r="2.4"/>'), getKeyUrl: 'https://platform.openai.com/api-keys' },
  { id: 'anthropic', name: 'Anthropic', desc: 'Claude Opus · Sonnet · Haiku', color: '#d97757', icon: brand('#d97757', '<path d="M6.5 19L12 5l5.5 14M8.7 14.2h6.6"/>', 2), getKeyUrl: 'https://console.anthropic.com/settings/keys' },
  { id: 'deepseek', name: 'DeepSeek', desc: 'V3 · R1 reasoning · very cheap', color: '#1a73e8', icon: brand('#1a73e8', '<circle cx="12" cy="12" r="10"/><path d="M8 12h8M12 8v8"/>'), getKeyUrl: 'https://platform.deepseek.com/api_keys' },
  { id: 'mistral', name: 'Mistral AI', desc: 'Large · Codestral · free tier', color: '#ff7000', icon: brand('#ff7000', '<path d="M4 4h4v4H4zM10 4h4v4h-4zM16 4h4v4h-4zM4 10h4v4H4zM16 10h4v4h-4zM4 16h4v4H4zM10 16h4v4h-4zM16 16h4v4h-4z"/>', 1.4), getKeyUrl: 'https://console.mistral.ai/api-keys' },
  { id: 'together', name: 'Together AI', desc: '200+ open models · Llama · Qwen', color: '#0f6fff', icon: brand('#0f6fff', '<circle cx="7" cy="12" r="3.4"/><circle cx="17" cy="12" r="3.4"/><path d="M10.4 12h3.2"/>'), getKeyUrl: 'https://api.together.xyz/settings/api-keys' },
  { id: 'fireworks', name: 'Fireworks AI', desc: 'Blazing fast open-model serving', color: '#6720ff', icon: brand('#6720ff', '<path d="M12 2v6M12 16v6M2 12h6M16 12h6M5.6 5.6l4.2 4.2M14.2 14.2l4.2 4.2M18.4 5.6l-4.2 4.2M9.8 14.2l-4.2 4.2"/>', 1.7), getKeyUrl: 'https://fireworks.ai/account/api-keys' },
  { id: 'nvidia', name: 'NVIDIA NIM', desc: 'GPU-optimised microservices', color: '#76b900', icon: brand('#76b900', '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M9 9h6v6H9z"/>'), getKeyUrl: 'https://build.nvidia.com/settings/api-keys' },
  { id: 'cohere', name: 'Cohere', desc: 'Command R+ · RAG · rerank', color: '#39594d', icon: brand('#39594d', '<path d="M4 15c3-6 6-6 8-3s5 3 8-3"/><circle cx="7" cy="8" r="2"/>'), getKeyUrl: 'https://dashboard.cohere.com/api-keys' },
  { id: 'perplexity', name: 'Perplexity', desc: 'Sonar · live web search built in', color: '#20808d', icon: brand('#20808d', '<circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21M11 4v14M4 11h14"/>', 1.6), getKeyUrl: 'https://www.perplexity.ai/settings/api' },
  { id: 'cerebras', name: 'Cerebras', desc: 'Wafer-scale chips · extreme speed', color: '#c8372d', icon: brand('#c8372d', '<rect x="3.5" y="3.5" width="17" height="17" rx="1.5"/><path d="M8 8h8v8H8zM3.5 12h4.5M16 12h4.5M12 3.5V8M12 16v4.5"/>', 1.5), getKeyUrl: 'https://cloud.cerebras.ai/platform' },
  { id: 'sambanova', name: 'SambaNova', desc: 'RDU inference · Llama 405B fast', color: '#ee3d2c', icon: brand('#ee3d2c', '<path d="M3 17c4-10 8-10 12 0M9 7c4 10 8 10 12 0"/>', 1.9), getKeyUrl: 'https://cloud.sambanova.ai/apis' },
  { id: 'hyperbolic', name: 'Hyperbolic', desc: 'Decentralised GPU · cheap', color: '#0ea5e9', icon: brand('#0ea5e9', '<path d="M4 18c4 0 4-12 8-12s4 12 8 12"/>', 1.9), getKeyUrl: 'https://app.hyperbolic.xyz/settings' },
  { id: 'novita', name: 'Novita AI', desc: 'Low-cost Llama · Qwen · DeepSeek', color: '#22c55e', icon: brand('#22c55e', '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>', 1.5), getKeyUrl: 'https://novita.ai/settings/key-management' },
  { id: 'ai21', name: 'AI21 Labs', desc: 'Jamba · hybrid SSM-Transformer', color: '#ff6b4a', icon: brand('#ff6b4a', '<path d="M5 19V7l7 8 7-8v12"/>', 2), getKeyUrl: 'https://studio.ai21.com/account/api-key' },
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
const hueOf = (s: string): number => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; };
const ago = (ms: number | null): string => { if (ms === null) return 'not synced'; const m = Math.floor(ms / 60000); if (m < 1) return 'just now'; if (m < 60) return `${m}m ago`; const h = Math.floor(m / 60); return h < 24 ? `${h}h ago` : `${Math.floor(h / 24)}d ago`; };

function displayName(pid: string): string {
  const c = CARDS.find(x => x.id === pid); if (c) return c.name;
  const reg = PROVIDER_REGISTRY[pid]; if (reg) return reg.displayName;
  const uni = getCachedProviders().find(p => p.registryId === pid || p.id === pid); if (uni) return uni.name;
  try { const raw = localStorage.getItem('asuum_custom_' + pid); if (raw) { const cfg = JSON.parse(raw) as { displayName?: string }; if (cfg.displayName) return cfg.displayName; } } catch { /* ignore */ }
  return pid.replace(/^custom_/, '').replace(/_/g, ' ');
}
function glyph(p: UniverseProvider): string {
  const k = CARDS.find(c => c.id === p.registryId || c.id === p.id);
  return k ? k.icon : `<span class="mh-prov-letter" style="--mh-h:${hueOf(p.id)}">${esc((p.name.charAt(0) || '?').toUpperCase())}</span>`;
}
const fallbackIcon = (): string => brand('#71717a', '<circle cx="12" cy="12" r="8.4"/><path d="M12 7.6v8.8M7.6 12h8.8"/>');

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
  const k = savedIds.length, l = getInstalledModels().length, map: Record<string, number> = { keys: k, local: l, active: k + l };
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
    if (pill) { const n = savedIds.length + getInstalledModels().length; pill.textContent = String(n); pill.classList.toggle('zero', n === 0); }
    syncQuickCounts();
  }
  function detach(): void { if (dlUnsub) { dlUnsub(); dlUnsub = null; } }
  function render(): void {
    detach(); content.innerHTML = curTab === 'keys' ? buildKeys() : curTab === 'local' ? buildLocal() : buildActive();
    bind(content); content.scrollTop = 0;
    if (curTab === 'local' || curTab === 'active') dlUnsub = onDownloadsChange(() => { if (curTab === 'local') syncLocal(content); else syncConnected(content); void refreshSaved(); });
  }

  /* ══ UNIVERSE SEARCH ══ */
  function provCard(p: UniverseProvider): string {
    const on = p.registryId !== null && savedIds.includes(p.registryId), viaOR = !p.hasConsole;
    const free = p.freeCount > 0 ? `<span class="mh-prov-free">${I_SPARK}<span>${p.freeCount} free</span></span>` : '';
    return `<div class="mh-card mh-prov-card${on ? ' mh-active-card' : ''}"><div class="mh-logo">${glyph(p)}</div><div class="mh-info"><p class="mh-name">${esc(p.name)}${p.directKey ? '<span class="mh-prov-direct">DIRECT KEY</span>' : ''}${on ? '<span class="mh-prov-on">CONNECTED</span>' : ''}</p><p class="mh-desc">${esc(p.topModels.join(' · '))}</p><div class="mh-meta-row">${chip(I_CPU, `${p.modelCount} models`)}${chip(I_HASH, contextLabel(p))}${chip(I_ACTIVITY, priceLabel(p))}${free}</div></div><div class="mh-actions"><a class="mh-btn ${viaOR ? 'mh-btn-rm' : 'mh-btn-go'}" href="${esc(p.keyUrl)}" target="_blank" rel="noopener noreferrer">${viaOR ? I_GLOBE : I_KEY}<span>${viaOR ? 'Via OpenRouter' : 'Get API Key'}</span></a></div></div>`;
  }
  function paintProviders(): void {
    const root = contentRef; if (!root) return;
    const grid = q<HTMLElement>(root, '#mhProvGrid'), stat = q<HTMLElement>(root, '#mhProvStat'), meta = q<HTMLElement>(root, '#mhProvMeta');
    if (!grid) return;
    if (uniLoading && !uniList.length) { grid.innerHTML = `<div class="mh-prov-loading"><span class="mh-spinner"></span><span>Discovering providers…</span></div>`; if (stat) stat.textContent = 'Syncing'; return; }
    if (!uniList.length) { grid.innerHTML = `<div class="mh-search-empty">Could not reach provider index.</div>`; if (stat) stat.textContent = 'Offline'; return; }
    const list = searchUniverseProviders(uniQuery, uniList, uniFilter);
    if (meta) meta.textContent = `${list.length} / ${uniList.length}`; if (stat) stat.textContent = ago(providerCacheAge());
    grid.innerHTML = list.length ? list.map(provCard).join('') : `<div class="mh-search-empty">No match for "${esc(uniQuery)}".</div>`;
  }
  async function ensureUniverse(force = false): Promise<void> { if (uniLoading) return; uniLoading = true; uniTried = true; paintProviders(); try { uniList = await loadUniverseProviders(force); } finally { uniLoading = false; paintProviders(); } }

  /* ══ API KEYS TAB ══ */
  function buildKeys(): string {
    const total = Object.keys(PROVIDER_REGISTRY).length;
    return `<div class="mh-paste-section"><div class="mh-paste-head"><span class="mh-paste-ico">${I_KEY}</span><div class="mh-paste-txt"><h3>Paste any API key</h3><p>Auto-detected for ${total} providers · verified before saving.</p></div></div><div class="mh-paste-row"><div class="mh-input-wrap"><input type="password" id="universalKeyInput" class="mh-universal-input" placeholder="Paste your API key here" autocomplete="off" spellcheck="false" aria-label="API key"><button type="button" id="eyeToggleBtn" class="mh-eye-btn" title="Show key">${I_EYE_OPEN}</button></div><button id="universalConnectBtn" class="mh-btn mh-btn-go" type="button" disabled>${I_LINK_OFF}<span>Connect</span></button></div><div id="universalDetected" class="mh-detected-badge"></div><div class="mh-custom-fields" id="customFieldsRow"><input type="text" id="customName" class="mh-custom-name-input" placeholder="Provider name" autocomplete="off" spellcheck="false"><input type="url" id="customBaseUrl" class="mh-custom-url-input" placeholder="Base URL (https://api.provider.com/v1)" autocomplete="off" spellcheck="false"></div></div>
    <div class="mh-prov-head"><span class="mh-providers-label">${I_GLOBE}<span>Universe Provider Search</span></span><span class="mh-section-line"></span><span class="mh-prov-sync" id="mhProvStat">—</span><button class="mh-prov-refresh" type="button" id="mhProvRefresh" title="Refresh">${I_REFRESH}</button></div>
    <div class="mh-search-section mh-prov-search"><div class="mh-search-wrap"><span class="mh-search-icon">${I_SEARCH}</span><input type="text" id="mhProvSearch" class="mh-search-input" placeholder="Search providers — claude, llama, qwen…" autocomplete="off" spellcheck="false"><span class="mh-search-status" id="mhProvMeta"></span></div><div class="mh-prov-filters" role="group"><button class="mh-prov-chip${uniFilter === 'all' ? ' on' : ''}" type="button" data-prov-filter="all">All</button><button class="mh-prov-chip${uniFilter === 'direct' ? ' on' : ''}" type="button" data-prov-filter="direct">${I_KEY}<span>Direct key</span></button><button class="mh-prov-chip${uniFilter === 'free' ? ' on' : ''}" type="button" data-prov-filter="free">${I_SPARK}<span>Free models</span></button></div><div class="mh-cards-grid mh-prov-grid" id="mhProvGrid"></div></div>`;
  }

  /* ══ CONNECTED TAB ══ */
  const dlCard = (d: DownloadItem): string => { const pct = Math.round(d.progress * 100), paused = d.status === 'paused'; return `<div class="mh-card" data-dl-card="${esc(d.id)}" data-status="${d.status}"><div class="mh-logo">${I_DOWNLOAD}</div><div class="mh-info"><p class="mh-name">${esc(d.name)}</p><div class="mh-mini-track"><div class="mh-mini-fill" data-dl-fill style="width:${pct}%"></div></div><div class="mh-meta-row"><span class="mh-meta-chip">${I_HASH}<span data-dl-pct>${paused ? 'Paused' : `${pct}%`}</span></span>${chip(I_DOWNLOAD, d.sizeLabel)}</div></div><div class="mh-actions"><button class="mh-install-btn" data-mini-pause="${esc(d.id)}" title="${paused ? 'Resume' : 'Pause'}">${paused ? I_PLAY : I_PAUSE}</button><button class="mh-install-btn cancel" data-mini-cancel="${esc(d.id)}" title="Cancel">${I_X}</button></div></div>`; };
  const instCard = (id: string, name: string, size: string): string => `<div class="mh-card mh-active-card" data-installed-card="${esc(id)}"><div class="mh-logo">${I_CPU}</div><div class="mh-info"><p class="mh-name">${esc(name)}</p><div class="mh-meta-row">${chip(I_DOWNLOAD, size)}${chip(I_CHECK, 'On device')}${chip(I_LOCK, 'Private')}</div></div><div class="mh-actions">${badge('Ready')}<button class="mh-btn mh-btn-rm mh-btn-icon" data-remove-model="${esc(id)}" title="Remove">${I_TRASH}</button></div></div>`;

  function connCard(pid: string): string {
    const c = CARDS.find(x => x.id === pid), uni = uniList.find(p => p.registryId === pid || p.id === pid);
    const icon = c ? c.icon : uni ? glyph(uni) : fallbackIcon();
    const rep = getCachedScan(pid);
    let row: string;
    if (rep && rep.status === 'ok') row = `<div class="mh-meta-row mh-scan-row">${chip(I_CPU, `${rep.total} models`)}${rep.freeCount ? `<span class="mh-prov-free">${I_SPARK}<span>${rep.freeCount} free</span></span>` : ''}${chip(I_HASH, ctxLabel(rep.maxContext) + ' ctx')}${chip(I_ACTIVITY, rep.latencyMs + 'ms')}<span class="mh-scan-age">${esc(scanAgeLabel(rep))}</span></div>`;
    else if (rep) { const lbl = rep.status === 'cors' ? 'CORS blocked' : rep.status === 'invalid' ? 'Key rejected' : rep.status === 'nokey' ? 'No key' : 'Scan failed'; row = `<div class="mh-meta-row mh-scan-row"><span class="mh-scan-warn">${I_ALERT}<span>${lbl}</span></span><span class="mh-scan-age">${esc(scanAgeLabel(rep))}</span></div>`; }
    else row = `<div class="mh-meta-row mh-scan-row"><span class="mh-scan-age">Scanning…</span></div>`;
    return `<div class="mh-card mh-active-card mh-conn-card" data-conn-card="${esc(pid)}"><div class="mh-logo">${icon}</div><div class="mh-info"><p class="mh-name">${esc(displayName(pid))}</p><div class="mh-meta-row">${chip(I_LOCK, 'Encrypted')}${pid.startsWith('custom_') ? chip(I_SERVER, 'Custom') : chip(I_CHECK, 'Auto')}${chip(I_HASH, pid, true)}</div>${row}</div><div class="mh-actions"><button class="mh-btn mh-btn-rm mh-scan-details" type="button" data-scan-details="${esc(pid)}">${I_INFO}<span>Details</span></button><button class="mh-btn mh-btn-rm mh-btn-icon" type="button" data-d="${esc(pid)}" title="Disconnect">${I_TRASH}</button></div></div>`;
  }

  function buildActive(): string {
    const models = getInstalledModels(), live = getDownloads().filter(isLive); let h = '';
    if (live.length) h += `<div class="mh-section-head" data-section="downloading"><span class="mh-providers-label">Downloading</span><span class="mh-section-line"></span><span class="mh-section-meta" data-dl-count>${live.length}</span></div><div class="mh-cards-grid" data-dl-grid>` + live.map(dlCard).join('') + '</div>';
    if (models.length) h += `<div class="mh-section-head mh-section-gap" data-section="installed"><span class="mh-providers-label">Installed</span><span class="mh-section-line"></span><span class="mh-section-meta" data-installed-count>${models.length}</span></div><div class="mh-cards-grid" data-installed-grid>` + models.map(m => instCard(m.id, m.name, m.sizeLabel)).join('') + '</div>';
    if (savedIds.length) h += head('API connections', `<span class="mh-section-meta">${savedIds.length}</span>`, 'mh-section-gap') + '<div class="mh-cards-grid">' + savedIds.map(connCard).join('') + '</div>';
    return h || `<div class="mh-empty"><span class="mh-empty-ico">${I_SHIELD}</span><h3>Nothing connected yet</h3><p>Paste an API key or install a local model.</p></div>`;
  }

  function syncConnected(root: HTMLElement): void {
    const live = getDownloads().filter(isLive), installed = getInstalledModels();
    const sec = q<HTMLElement>(root, '[data-section="downloading"]'), grid = q<HTMLElement>(root, '[data-dl-grid]'), cnt = q<HTMLElement>(root, '[data-dl-count]');
    if (live.length) {
      if (!sec || !grid) { root.innerHTML = buildActive(); bind(root); return; }
      if (cnt) cnt.textContent = String(live.length);
      for (const d of live) {
        let card = q<HTMLElement>(grid, `[data-dl-card="${CSS.escape(d.id)}"]`);
        if (!card) { const tmp = document.createElement('div'); tmp.innerHTML = dlCard(d); card = tmp.firstElementChild as HTMLElement; grid.prepend(card); bindMini(card); }
        else { const pct = Math.round(d.progress * 100), paused = d.status === 'paused'; card.dataset.status = d.status; const f = q<HTMLElement>(card, '[data-dl-fill]'); if (f) f.style.width = `${pct}%`; const p = q<HTMLElement>(card, '[data-dl-pct]'); if (p) p.textContent = paused ? 'Paused' : `${pct}%`; const b = q<HTMLButtonElement>(card, '[data-mini-pause]'); if (b) { const want = paused ? I_PLAY : I_PAUSE; if (b.innerHTML !== want) b.innerHTML = want; b.title = paused ? 'Resume' : 'Pause'; } }
      }
      qa<HTMLElement>(grid, '[data-dl-card]').forEach(c => { if (!live.some(d => d.id === (c.getAttribute('data-dl-card') ?? ''))) c.remove(); });
    } else if (sec) { sec.remove(); grid?.remove(); }
    const ic = q<HTMLElement>(root, '[data-installed-count]'); if (ic) ic.textContent = String(installed.length);
    const ig = q<HTMLElement>(root, '[data-installed-grid]');
    if (ig) { for (const m of installed) { if (q(ig, `[data-installed-card="${CSS.escape(m.id)}"]`)) continue; const tmp = document.createElement('div'); tmp.innerHTML = instCard(m.id, m.name, m.sizeLabel); ig.prepend(tmp.firstElementChild as HTMLElement); bindRemove(ig); } qa<HTMLElement>(ig, '[data-installed-card]').forEach(c => { if (!installed.some(m => m.id === (c.getAttribute('data-installed-card') ?? ''))) c.remove(); }); }
    else if (installed.length) { root.innerHTML = buildActive(); bind(root); }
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
    for (const m of list) { const tag = m.deviceRecommended ? '<span class="mh-device-rec-tag">RECOMMENDED</span>' : ''; const inst = getInstalledModels().some(x => x.id === m.id); h += `<div class="mh-card${inst ? ' mh-active-card' : ''}" data-model-card="${esc(m.id)}"><div class="mh-logo">${I_CPU}</div><div class="mh-info"><p class="mh-name">${esc(m.name)}${tag}</p><p class="mh-desc">${esc(m.description)}</p><div class="mh-meta-row">${chip(I_DOWNLOAD, m.size)}${chip(I_CPU, m.params)}</div></div><div class="mh-actions" data-actions>${actions(m.id, m.name, m.url ?? '', m.size)}</div></div>`; }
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
    const rep = getCachedScan(scanPid), c = CARDS.find(x => x.id === scanPid);
    q<HTMLElement>(ov, '#mhScanLogo')!.innerHTML = c ? c.icon : fallbackIcon();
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
    const inp = q<HTMLInputElement>(root, '#universalKeyInput'), btn = q<HTMLButtonElement>(root, '#universalConnectBtn');
    const badgeEl = q<HTMLElement>(root, '#universalDetected'), row = q<HTMLElement>(root, '#customFieldsRow');
    const nameI = q<HTMLInputElement>(root, '#customName'), urlI = q<HTMLInputElement>(root, '#customBaseUrl'), eye = q<HTMLButtonElement>(root, '#eyeToggleBtn');
    let found: { id: string; baseUrl: string; displayName: string } | null = null, custom = false, visible = false;
    const setBadge = (kind: 'ok' | 'warn', icon: string, text: string): void => { if (!badgeEl) return; badgeEl.className = 'mh-detected-badge show ' + kind; badgeEl.innerHTML = `<span class="mh-db-ico">${icon}</span><span class="mh-db-txt">${esc(text)}</span>`; };
    const hideBadge = (): void => { if (badgeEl) { badgeEl.className = 'mh-detected-badge'; badgeEl.innerHTML = ''; } };
    const setLabel = (l: string, i: string): void => { if (btn) btn.innerHTML = `${i}<span>${esc(l)}</span>`; };
    if (eye && inp) eye.onclick = e => { e.preventDefault(); e.stopPropagation(); visible = !visible; inp.type = visible ? 'text' : 'password'; eye.innerHTML = visible ? I_EYE_CLOSED : I_EYE_OPEN; eye.title = visible ? 'Hide' : 'Show'; inp.focus(); };
    if (inp && btn) {
      const validate = (): void => { if (!custom || verifying) return; btn.disabled = !((nameI?.value.trim() ?? '') && /^https?:\/\//i.test(urlI?.value.trim() ?? '') && inp.value.trim().length > 8); };
      inp.oninput = () => {
        if (verifying) return;
        const key = inp.value.trim(); found = null; custom = false;
        if (key.length < 8) { btn.disabled = true; hideBadge(); if (row) row.style.display = 'none'; inp.classList.remove('ok'); setLabel('Connect', I_LINK_OFF); return; }
        const det = detectProviderFromApiKey(key);
        if (det) {
          found = det; if (row) row.style.display = 'none'; inp.classList.add('ok');
          const already = savedIds.includes(det.id); btn.disabled = already;
          if (already) { setBadge('warn', I_ALERT, det.displayName + ' already connected'); setLabel('Connected', I_CHECK_CIRCLE); }
          else { setBadge('ok', I_CHECK_CIRCLE, 'Detected ' + det.displayName + ' · will verify on connect'); setLabel('Connect', I_LINK_OFF); }
        } else {
          custom = true; setBadge('warn', I_HELP, 'Unknown key — add name and URL, we will probe it');
          if (row) row.style.display = 'flex'; inp.classList.remove('ok'); setLabel('Connect', I_LINK_OFF); validate();
        }
      };
      if (nameI) nameI.oninput = validate; if (urlI) urlI.oninput = validate;

      btn.onclick = async () => {
        if (verifying) return;
        const key = inp.value.trim(); if (!key) return;

        let pid = found?.id ?? '', name = '', customBase = '';
        if (custom || !pid) {
          const n = nameI?.value.trim() ?? '', u = (urlI?.value.trim() ?? '').replace(/\/+$/, '');
          if (!n || !/^https?:\/\//i.test(u)) { toast('Enter name and valid URL', 'err'); return; }
          pid = 'custom_' + n.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 20);
          name = n; customBase = u;
        } else name = found?.displayName ?? pid;

        if (savedIds.includes(pid)) { toast(name + ' already connected', 'err'); return; }

        /* ⚡ STEP 1 — VERIFY BEFORE SAVE */
        verifying = true;
        btn.disabled = true;
        if (nameI) nameI.disabled = true;
        if (urlI) urlI.disabled = true;
        inp.readOnly = true;
        setLabel('Verifying…', I_ACTIVITY);
        setBadge('warn', I_ACTIVITY, 'Checking key with ' + name + '…');

        const probe = await probeApiKey({
          providerId: pid, apiKey: key,
          baseUrl: customBase || undefined,
          providerName: name,
        });

        const unlock = (): void => {
          verifying = false;
          inp.readOnly = false;
          if (nameI) nameI.disabled = false;
          if (urlI) urlI.disabled = false;
        };

        /* Definitive rejection — key storage tak pahunchti hi nahi */
        if (probe.verdict === 'invalid') {
          unlock();
          setBadge('warn', I_ALERT, probe.message);
          setLabel('Connect', I_LINK_OFF);
          btn.disabled = false;
          inp.classList.remove('ok');
          toast(probe.message, 'err');
          return;
        }

        /* ⚡ STEP 2 — SAVE (valid aur unverifiable dono save hote hain) */
        setLabel('Saving…', I_DOWNLOAD);
        try {
          if (customBase) {
            try { localStorage.setItem('asuum_custom_' + pid, JSON.stringify({ baseUrl: customBase, displayName: name })); } catch { /* quota */ }
          }
          await saveApiKey(pid, key);
          await refreshSaved();

          if (probe.verdict === 'valid') {
            const extra = probe.modelCount > 0 ? ` · ${probe.modelCount} models` : '';
            setBadge('ok', I_CHECK_CIRCLE, probe.message);
            toast(name + ' connected' + extra, 'ok');
          } else {
            setBadge('warn', I_ALERT, probe.message);
            toast(name + ' saved — ' + probe.message, 'err');
          }

          /* ⚡ STEP 3 — full inventory scan; Connected tab auto-refresh */
          void scanProvider(pid, true).then(r => {
            if (curTab === 'active' && contentRef) { contentRef.innerHTML = buildActive(); bind(contentRef); }
            if (r.status === 'ok' && probe.verdict !== 'valid') toast(`${name}: ${r.total} models`, 'ok');
          });

          unlock();
          inp.value = ''; inp.classList.remove('ok'); inp.type = 'password'; visible = false;
          if (eye) { eye.innerHTML = I_EYE_OPEN; eye.title = 'Show'; }
          hideBadge(); if (row) row.style.display = 'none';
          if (nameI) nameI.value = ''; if (urlI) urlI.value = '';
          found = null; custom = false; setLabel('Connect', I_LINK_OFF);
          render();
        } catch (e) {
          unlock();
          toast('Failed: ' + (e instanceof Error ? e.message : String(e)), 'err');
          setLabel('Connect', I_LINK_OFF); btn.disabled = false;
        }
      };
    }
    const ps = q<HTMLInputElement>(root, '#mhProvSearch');
    if (ps) { ps.value = uniQuery; ps.oninput = () => { uniQuery = ps.value; paintProviders(); }; qa<HTMLButtonElement>(root, '[data-prov-filter]').forEach(b => b.onclick = () => { uniFilter = (b.getAttribute('data-prov-filter') ?? 'all') as ProviderFilter; qa<HTMLButtonElement>(root, '[data-prov-filter]').forEach(x => x.classList.toggle('on', x === b)); paintProviders(); }); const rf = q<HTMLButtonElement>(root, '#mhProvRefresh'); if (rf) rf.onclick = async () => { rf.disabled = true; await ensureUniverse(true); rf.disabled = false; toast(uniList.length ? `${uniList.length} providers` : 'Offline?', uniList.length ? 'ok' : 'err'); }; paintProviders(); if (!uniTried) void ensureUniverse(); }
    qa<HTMLButtonElement>(root, '[data-d]').forEach(b => b.onclick = async () => { const id = b.getAttribute('data-d') || '', name = displayName(id); if (!confirm('Disconnect ' + name + '?')) return; try { await deleteApiKey(id); clearScan(id); if (id.startsWith('custom_')) { try { localStorage.removeItem('asuum_custom_' + id); } catch { /* ignore */ } } await refreshSaved(); toast(name + ' disconnected', 'err'); render(); } catch { toast('Failed', 'err'); } });
    const si = q<HTMLInputElement>(root, '#mhSearchInput'), st = q<HTMLElement>(root, '#mhSearchStatus'), sr = q<HTMLElement>(root, '#mhSearchResults');
    if (si && sr) { const clearOut = (): void => { results = []; sr.innerHTML = ''; if (st) st.textContent = ''; }; if (query) si.value = query; si.oninput = () => { query = si.value.trim(); if (debounce) { clearTimeout(debounce); debounce = null; } if (query.length < 2) { clearOut(); return; } if (st) st.textContent = 'Searching...'; debounce = setTimeout(async () => { const cq = si.value.trim(); if (cq.length < 2) { clearOut(); return; } try { results = await searchHFModels(cq); query = cq; if (st) st.textContent = results.length ? `${results.length} results` : 'No results'; renderResults(sr, results); } catch { if (st) st.textContent = 'Failed'; sr.innerHTML = ''; } }, 400); }; if (query.length >= 2 && results.length) { renderResults(sr, results); if (st) st.textContent = `${results.length} results`; } else clearOut(); }
    const re = q<HTMLButtonElement>(root, '#mhReanalyzeBtn'); if (re) re.onclick = async () => { re.disabled = true; re.innerHTML = '<span class="mh-spinner"></span>'; try { device = await reAnalyzeDevice(); toast(`Re-analyzed: ${device.ramGB}GB · GPU ${device.gpuTier.toUpperCase()} · ${device.maxBrowserModelMB}MB`, 'ok'); render(); } catch (e) { toast('Failed: ' + (e instanceof Error ? e.message : String(e)), 'err'); re.disabled = false; re.innerHTML = I_REFRESH; } };
    bindActions(root);
    const clr = q<HTMLButtonElement>(root, '#mhClearCacheBtn'); if (clr) clr.onclick = async () => { if (!confirm('Delete ALL downloaded models?')) return; clr.disabled = true; try { toast(`Cleared ${await clearEverything()} entries`, 'ok'); render(); } catch { toast('Failed', 'err'); } finally { clr.disabled = false; } };
    const eb = q<HTMLButtonElement>(root, '#connectExternalBtn'), ei = q<HTMLInputElement>(root, '#externalServerUrl'); if (eb && ei) eb.onclick = async () => { const url = ei.value.trim(); if (!url) { toast('Enter a URL', 'err'); return; } eb.disabled = true; try { await connectExternalServer(url); toast('Connected!', 'ok'); render(); } catch { toast('Failed', 'err'); eb.disabled = false; } };
  }

  /* ── HF SEARCH RESULTS ── */
  function renderResults(box: HTMLElement, list: HFSearchResult[]): void {
    if (!list.length) { box.innerHTML = '<div class="mh-search-empty">No GGUF models found.</div>'; return; }
    let h = '<div class="mh-cards-grid">';
    for (const r of list) { const rec = r.deviceScore === 2, warn = r.deviceScore === 1, cls = rec ? 'mh-card mh-device-rec' : warn ? 'mh-card mh-device-warn' : 'mh-card', label = r.recommendation === 'web' ? 'Install' : r.recommendation === 'native' ? 'Desktop App' : 'Too Large', tag = rec ? '<span class="mh-device-rec-tag">RECOMMENDED</span>' : warn ? '<span class="mh-device-warn-tag">MAY BE SLOW</span>' : ''; h += `<div class="${cls}"><div class="mh-logo">${I_CPU}</div><div class="mh-info"><p class="mh-name">${esc(r.name)} ${tag}</p><p class="mh-desc">${esc(r.author)} · ${fmtDl(r.downloads)} dl · ${r.likes} ♥</p><div class="mh-meta-row">${chip(I_DOWNLOAD, r.sizeLabel)}${chip(I_HASH, r.deviceLabel)}</div></div><div class="mh-actions"><button class="mh-btn ${r.recommendation === 'web' ? 'mh-btn-go' : 'mh-btn-rm'} mh-search-install-btn" data-url="${esc(r.ggufUrl ?? '')}" data-rec="${r.recommendation}" data-name="${esc(r.name)}" data-size="${esc(r.sizeLabel)}" data-id="${esc(r.id)}">${r.recommendation === 'web' ? I_DOWNLOAD : I_DESKTOP}<span>${label}</span></button></div></div>`; }
    box.innerHTML = h + '</div>';
    qa<HTMLButtonElement>(box, '.mh-search-install-btn').forEach(b => b.onclick = () => { const url = b.dataset.url, rec = b.dataset.rec, name = b.dataset.name || 'model', id = b.dataset.id || name; if (!url) return; if (rec === 'native') { toast(`${name} needs Desktop App.`, 'err'); return; } if (rec === 'too-large') { toast(`${name} too large.`, 'err'); return; } enqueueDownload({ id, name, url, sizeLabel: b.dataset.size || '' }); toast(`${name} added`, 'ok'); b.disabled = true; b.innerHTML = `${I_CHECK}<span>Queued</span>`; });
  }
  function toast(msg: string, type: 'ok' | 'err'): void { if (!toastEl) return; toastEl.innerHTML = `<span class="mh-toast-ico">${type === 'ok' ? I_CHECK_CIRCLE : I_ALERT}</span><span>${esc(msg)}</span>`; toastEl.className = 'mh-toast show ' + type; setTimeout(() => { if (toastEl) toastEl.className = 'mh-toast'; }, 3500); }
}