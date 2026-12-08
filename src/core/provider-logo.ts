/**
 * provider-logo.ts — FAST NATIVE LOGO LOADER v13
 * --------------------------------------------------------------------------
 * ROOT FIX: crossOrigin='anonymous' hataya. Favicon services CORS headers
 * nahi bhejte, isliye wo saari images fail ho rahi thi. Ab normal <img>
 * load hota hai — jo hamesha kaam karta hai.
 *
 * SPEED: src markup mein hi set → browser parse ke waqt hi load shuru.
 * Koi JS probe nahi, koi canvas nahi, koi batch-loop nahi.
 * Sirf 3 domains × 3 sources. Error pe agla source (~150ms).
 * Globe reject: naturalWidth < 20 (Google ka fallback globe 16px hai).
 * Cache: jeeta hua URL 30 din → dobara instant.
 * LOADER: Asuum 5-lines ocean wave.
 */
import { PROVIDER_REGISTRY, resolveProvider } from './providers';
import { lookupSync, hfAvatar, ensureIndex, indexedDomains, registerDomain, clearIndex } from './logo-index';
import { learnedDomains, learnDomain, resolveOfficialDomain } from './web-discovery';

const CACHE_KEY = 'asuum_logo_v13';
const TTL_OK = 30 * 24 * 60 * 60 * 1000;
const TTL_FAIL = 15 * 60 * 1000;
const MIN_PX = 20;
const MAX_DOMAINS = 3;

const ALIASES: Record<string, string> = {
  zai: 'z.ai', zhipu: 'z.ai', glm: 'z.ai', chatglm: 'z.ai',
  minimax: 'minimax.io', abab: 'minimax.io',
  ibm: 'ibm.com', granite: 'ibm.com', watsonx: 'ibm.com',
  groq: 'groq.com', xai: 'x.ai', grok: 'x.ai',
  deepseek: 'deepseek.com', fireworks: 'fireworks.ai',
  together: 'together.ai', novita: 'novita.ai',
  hyperbolic: 'hyperbolic.xyz', sambanova: 'sambanova.ai',
  cerebras: 'cerebras.ai', perplexity: 'perplexity.ai', sonar: 'perplexity.ai',
  mistral: 'mistral.ai', mistralai: 'mistral.ai', mixtral: 'mistral.ai',
  codestral: 'mistral.ai', magistral: 'mistral.ai', pixtral: 'mistral.ai',
  cohere: 'cohere.com', command: 'cohere.com', aya: 'cohere.com',
  anthropic: 'anthropic.com', claude: 'anthropic.com',
  openai: 'openai.com', gpt: 'openai.com', chatgpt: 'openai.com',
  o1: 'openai.com', o3: 'openai.com', o4: 'openai.com', dall: 'openai.com',
  gemini: 'google.com', google: 'google.com', gemma: 'google.com',
  palm: 'google.com', bard: 'google.com',
  huggingface: 'huggingface.co',
  qwen: 'qwen.ai', qwq: 'qwen.ai', alibaba: 'alibaba.com', tongyi: 'alibaba.com',
  tencent: 'tencent.com', hunyuan: 'tencent.com',
  meta: 'meta.com', llama: 'meta.com', metalama: 'meta.com',
  codellama: 'meta.com', llamaguard: 'meta.com',
  microsoft: 'microsoft.com', phi: 'microsoft.com', wizardlm: 'microsoft.com',
  nvidia: 'nvidia.com', nemotron: 'nvidia.com',
  ai21: 'ai21.com', jamba: 'ai21.com', jurassic: 'ai21.com',
  amazon: 'aws.amazon.com', nova: 'aws.amazon.com', titan: 'aws.amazon.com',
  nousresearch: 'nousresearch.com', hermes: 'nousresearch.com',
  allenai: 'allenai.org', olmo: 'allenai.org', tulu: 'allenai.org',
  databricks: 'databricks.com', dbrx: 'databricks.com',
  snowflake: 'snowflake.com', arctic: 'snowflake.com',
  liquid: 'liquid.ai', lfm: 'liquid.ai',
  arcee: 'arcee.ai', inflection: 'inflection.ai', pi: 'inflection.ai',
  upstage: 'upstage.ai', solar: 'upstage.ai',
  writer: 'writer.com', palmyra: 'writer.com',
  reka: 'reka.ai', aionlabs: 'aionlabs.ai', aion: 'aionlabs.ai',
  baidu: 'baidu.com', ernie: 'baidu.com',
  bytedance: 'bytedance.com', doubao: 'bytedance.com', seed: 'bytedance.com',
  stepfun: 'stepfun.com', step: 'stepfun.com',
  moonshot: 'moonshot.cn', moonshotai: 'moonshot.cn', kimi: 'moonshot.cn',
  lingyiwanwu: 'lingyiwanwu.com', yi: 'lingyiwanwu.com', '01ai': 'lingyiwanwu.com',
  internlm: 'internlm.org', intern: 'internlm.org', opengvlab: 'internlm.org',
  thudm: 'tsinghua.edu.cn', tsinghua: 'tsinghua.edu.cn',
  baichuan: 'baichuan-ai.com', baichuanai: 'baichuan-ai.com',
  sensenova: 'sensenova.cn', sensechat: 'sensenova.cn',
  iflytek: 'iflytek.com', spark: 'iflytek.com',
  kunlun: 'kunlun.com', skywork: 'skywork.ai',
  inception: 'inceptionlabs.ai', mercury: 'inceptionlabs.ai',
  primeintellect: 'primeintellect.ai', intellect: 'primeintellect.ai',
  mancer: 'mancer.tech', mythomax: 'mancer.tech',
  gryphe: 'gryphe.ai', pygmalion: 'pygmalionai.com',
  undi95: 'huggingface.co', neversleep: 'huggingface.co',
  cognitivecomputations: 'huggingface.co', dolphin: 'huggingface.co',
  sao10k: 'huggingface.co', motif: 'huggingface.co',
  inclusionai: 'huggingface.co', bartowski: 'huggingface.co',
  thebloke: 'huggingface.co', smollm: 'huggingface.co',
  smollm2: 'huggingface.co', tinyllama: 'huggingface.co',
  stabilityai: 'stability.ai', stablelm: 'stability.ai',
  tiiuae: 'tii.ae', falcon: 'tii.ae',
  mosaicml: 'databricks.com', mpt: 'databricks.com',
  eleutherai: 'eleuther.ai', gptj: 'eleuther.ai', pythia: 'eleuther.ai',
  bigscience: 'huggingface.co', bloom: 'huggingface.co',
  xverse: 'xverse.cn', orion: 'orionstar.com',
  nebius: 'nebius.com', lambda: 'lambda.ai', lepton: 'lepton.ai',
  anyscale: 'anyscale.com', modal: 'modal.com', baseten: 'baseten.co',
  replicate: 'replicate.com', runpod: 'runpod.io',
  venice: 'venice.ai', infermatic: 'infermatic.ai',
  chutes: 'chutes.ai', deepinfra: 'deepinfra.com',
  featherless: 'featherless.ai', kluster: 'kluster.ai',
  openrouter: 'openrouter.ai', lmsys: 'lmsys.org', vicuna: 'lmsys.org',
};

const BLUE_ARROW = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjM2I4MmY2IiBzdHJva2Utd2lkdGg9IjIiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCI+PHBhdGggZD0iTTEyIDE5VjUiLz48cGF0aCBkPSJNNSAxMmw3LTcgNyA3Ii8+PC9zdmc+';

const ASUUM_OCEAN = `<svg class="pv-ocean" viewBox="0 0 66 36" aria-hidden="true">
<defs><linearGradient id="pvOG" x1="0" y1="1" x2="0" y2="0">
<stop offset="0%" stop-color="#0284c7"/><stop offset="52%" stop-color="#0ea5e9"/><stop offset="100%" stop-color="#7dd3fc"/>
</linearGradient></defs>
<g fill="url(#pvOG)">
<rect class="pv-ob pv-ob1" x="0" y="0" width="6" height="36" rx="3"/>
<rect class="pv-ob pv-ob2" x="15" y="0" width="6" height="36" rx="3"/>
<rect class="pv-ob pv-ob3" x="30" y="0" width="6" height="36" rx="3"/>
<rect class="pv-ob pv-ob4" x="45" y="0" width="6" height="36" rx="3"/>
<rect class="pv-ob pv-ob5" x="60" y="0" width="6" height="36" rx="3"/>
</g></svg>`;

/* ══════════ cache ══════════ */
interface Entry { url: string | null; at: number }
let cache: Record<string, Entry> | null = null;
let modalOpen = false;

function load(): Record<string, Entry> {
  if (cache) return cache;
  try { cache = JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}') as Record<string, Entry>; }
  catch { cache = {}; }
  return cache!;
}
function flush(): void { try { localStorage.setItem(CACHE_KEY, JSON.stringify(load())); } catch { /* quota */ } }
function cached(sig: string): Entry | null {
  const e = load()[sig];
  if (!e) return null;
  if (Date.now() - e.at > (e.url ? TTL_OK : TTL_FAIL)) return null;
  return e;
}
function store(sig: string, url: string | null): void {
  load()[sig] = { url, at: Date.now() };
  flush();
}

/* ══════════ domain helpers ══════════ */
const STRIP = /^(api|console|docs|platform|app|cloud|build|studio|dashboard|integrate|www|chat|my|portal|developer|developers|inference|openai|router|gateway|cdn|assets|images)\./i;

export function rootDomain(rawUrl: string): string | null {
  if (!rawUrl) return null;
  let host = '';
  try { host = new URL(rawUrl.includes('://') ? rawUrl : 'https://' + rawUrl).hostname; } catch { return null; }
  if (!host || !host.includes('.')) return null;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || host === 'localhost') return null;
  let prev = '';
  while (prev !== host) { prev = host; host = host.replace(STRIP, ''); }
  if (host.split('.').length < 2) return null;
  return host.toLowerCase();
}

function norm(t: string): string { return t.toLowerCase().replace(/[^a-z0-9]/g, ''); }
function tokensOf(s: string): string[] {
  return s.toLowerCase().split(/[\s\-_/.:0-9]+/).filter(w => w.length >= 2);
}

function aliasFor(token: string): string | null {
  const c = norm(token);
  if (!c) return null;
  if (ALIASES[c]) return ALIASES[c];
  for (const k of Object.keys(ALIASES)) {
    if (k.length >= 3 && c.startsWith(k)) return ALIASES[k];
  }
  if (c.endsWith('ai') && c.length > 3) return `${c.slice(0, -2)}.ai`;
  return null;
}

function customBase(pid: string): string {
  try {
    const raw = localStorage.getItem('asuum_custom_' + pid)
      ?? (pid.startsWith('custom_') ? localStorage.getItem('asuum_custom_' + pid.slice(7)) : null);
    if (raw) { const cfg = JSON.parse(raw) as { baseUrl?: string }; if (cfg.baseUrl) return cfg.baseUrl; }
  } catch { /* ignore */ }
  return '';
}

export interface LogoPlan {
  sig: string; domains: string[]; tokens: string[]; orgs: string[]; label: string;
}

function makePlan(pid: string, name: string, hintUrl?: string, extraDomain?: string): LogoPlan {
  const domains: string[] = [];
  const orgs: string[] = [];
  const tokens: string[] = [];
  const add = (d: string | null): void => { if (d && !domains.includes(d)) domains.push(d); };
  const addOrg = (o: string): void => { const c = o.trim(); if (c.length >= 2 && !orgs.includes(c)) orgs.push(c); };
  const addTok = (t: string): void => { const c = norm(t); if (c.length >= 2 && !tokens.includes(c)) tokens.push(c); };

  addTok(name);
  for (const w of tokensOf(name)) addTok(w);

  if (extraDomain) add(extraDomain);

  /* learned + indexed official domains — most accurate */
  for (const d of learnedDomains([name, ...tokensOf(name), pid])) add(d);
  for (const d of indexedDomains([name, ...tokensOf(name), pid])) add(d);

  /* registry / custom / hint */
  add(rootDomain(PROVIDER_REGISTRY[pid]?.baseUrl ?? ''));
  add(rootDomain(resolveProvider(pid)?.baseUrl ?? ''));
  add(rootDomain(customBase(pid)));
  if (hintUrl && !/openrouter\.ai/i.test(hintUrl)) add(rootDomain(hintUrl));

  /* aliases */
  for (const w of tokensOf(name)) add(aliasFor(w));
  add(aliasFor(name));

  const org = pid.split('/')[0] ?? pid;
  addOrg(org); addTok(org);
  add(aliasFor(org));
  for (const w of tokensOf(org)) { addTok(w); add(aliasFor(w)); }

  /* slug guesses — last */
  const slug = norm(org);
  if (slug.length > 2) for (const t of ['com', 'ai', 'io']) add(`${slug}.${t}`);

  return {
    sig: domains.slice(0, MAX_DOMAINS).join('|') || `mono:${pid}`,
    domains: domains.slice(0, MAX_DOMAINS),
    tokens, orgs, label: name,
  };
}

export function logoPlan(pid: string, name: string, hintUrl?: string): LogoPlan {
  return makePlan(pid, name, hintUrl);
}

export function localModelLogoPlan(modelId: string, modelName: string, modelUrl?: string): LogoPlan {
  const p = makePlan(modelId, modelName, modelUrl);
  if (modelUrl) {
    try {
      const u = new URL(modelUrl);
      if (/huggingface\.co/i.test(u.hostname)) {
        const parts = u.pathname.split('/').filter(Boolean);
        if (parts[0] && !p.orgs.includes(parts[0])) p.orgs.unshift(parts[0]);
      }
    } catch { /* ignore */ }
  }
  if (!p.domains.includes('huggingface.co')) p.domains.push('huggingface.co');
  p.sig = 'local:' + p.sig;
  return p;
}

export function domainPlan(domain: string, name: string): LogoPlan {
  const d = rootDomain(domain) ?? domain;
  learnDomain(name, d);
  registerDomain(name, d);
  const p = makePlan(name, name, undefined, d);
  p.sig = 'web:' + d + '|' + norm(name);
  return p;
}

/* ══════════ source list — chhota aur tez ══════════ */
function sourcesFor(d: string): string[] {
  const e = encodeURIComponent(d);
  return [
    `https://www.google.com/s2/favicons?domain=${e}&sz=128`,
    `https://icons.duckduckgo.com/ip3/${d}.ico`,
    `https://${d}/apple-touch-icon.png`,
  ];
}

function buildSources(plan: LogoPlan, icon: string | null): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (u: string | null): void => { if (u && !seen.has(u)) { seen.add(u); out.push(u); } };

  push(icon);
  const idx = lookupSync(plan.tokens);
  if (idx) push(idx.url);
  for (const o of plan.orgs) push(hfAvatar(o));
  for (const d of plan.domains) for (const u of sourcesFor(d)) push(u);
  return out.slice(0, 12);
}

/* ══════════ delegated load / error ══════════ */
let wired = false;

function hostOf(img: HTMLImageElement): HTMLElement | null {
  return img.closest('.pv-mark');
}
function imgOf(host: HTMLElement): HTMLImageElement | null {
  return host.querySelector<HTMLImageElement>('.pv-img');
}
function list(host: HTMLElement): string[] {
  return (host.getAttribute('data-pv-srcs') ?? '').split(' ').filter(Boolean);
}

function succeed(host: HTMLElement, img: HTMLImageElement): void {
  host.classList.add('has-img');
  host.classList.remove('has-fallback', 'is-hunting');
  host.dataset.pvState = 'ready';
  const url = img.currentSrc || img.src;
  host.setAttribute('data-pv-url', url);
  const sig = host.getAttribute('data-pv-sig');
  if (sig) store(sig, url);
  const name = host.getAttribute('data-pv-name') ?? '';
  host.onclick = (ev: MouseEvent) => { ev.stopPropagation(); openZoom(url, name); };
}

function fail(host: HTMLElement): void {
  host.classList.remove('has-img', 'is-hunting');
  host.classList.add('has-fallback');
  host.dataset.pvState = 'fallback';
  host.onclick = null;
  const sig = host.getAttribute('data-pv-sig');
  if (sig) store(sig, null);
}

function advance(host: HTMLElement): void {
  const img = imgOf(host);
  if (!img) return;
  const urls = list(host);
  const i = Number(host.getAttribute('data-pv-i') ?? '0') + 1;
  if (i < urls.length) {
    host.setAttribute('data-pv-i', String(i));
    img.src = urls[i];
    return;
  }
  /* sab sources khatam → ek baar web se official domain dhoondo */
  if (host.dataset.pvWebTried === '1') { fail(host); return; }
  host.dataset.pvWebTried = '1';
  const label = host.getAttribute('data-pv-name') ?? '';
  void resolveOfficialDomain(label).then(d => {
    if (!host.isConnected || !d) { fail(host); return; }
    const known = list(host);
    if (known.some(u => u.includes(d))) { fail(host); return; }
    learnDomain(label, d);
    registerDomain(label, d);
    const extra = sourcesFor(d);
    host.setAttribute('data-pv-srcs', [...known, ...extra].join(' '));
    host.setAttribute('data-pv-i', String(known.length));
    img.src = extra[0];
  }).catch(() => fail(host));
}

function onLoad(ev: Event): void {
  const img = ev.target as HTMLImageElement | null;
  if (!img || !img.classList?.contains('pv-img')) return;
  const host = hostOf(img);
  if (!host || host.dataset.pvState === 'ready') return;
  /* Google ka fallback globe 16px hota hai — reject */
  if (img.naturalWidth >= MIN_PX && img.naturalHeight >= MIN_PX) succeed(host, img);
  else advance(host);
}

function onError(ev: Event): void {
  const img = ev.target as HTMLImageElement | null;
  if (!img || !img.classList?.contains('pv-img')) return;
  const host = hostOf(img);
  if (!host || host.dataset.pvState === 'ready') return;
  advance(host);
}

function delegate(): void {
  if (wired) return;
  wired = true;
  document.addEventListener('load', onLoad, true);
  document.addEventListener('error', onError, true);
}

/* ══════════ zoom ══════════ */
function openZoom(url: string, name: string): void {
  if (modalOpen || !url) return;
  modalOpen = true;
  const ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.93);display:flex;align-items:center;justify-content:center;backdrop-filter:blur(14px);opacity:0;transition:opacity .2s';
  const box = document.createElement('div');
  box.style.cssText = 'position:relative;max-width:90vw;max-height:90vh;display:flex;flex-direction:column;align-items:center';
  const im = document.createElement('img');
  im.src = url; im.alt = name; im.referrerPolicy = 'no-referrer';
  im.style.cssText = 'max-width:min(400px,84vw);max-height:68vh;object-fit:contain;border-radius:22px;background:#fff;padding:28px;box-shadow:0 30px 70px rgba(0,0,0,.65);transform:scale(.9);opacity:0;transition:all .32s cubic-bezier(.34,1.56,.64,1)';
  const lb = document.createElement('div');
  lb.textContent = name;
  lb.style.cssText = 'margin-top:20px;color:#fff;font-family:Inter,system-ui,sans-serif;font-size:1.1rem;font-weight:600;opacity:0;transform:translateY(10px);transition:all .3s ease .1s;text-align:center';
  const xb = document.createElement('button');
  xb.type = 'button'; xb.innerHTML = '&times;'; xb.setAttribute('aria-label', 'Close');
  xb.style.cssText = 'position:absolute;top:-46px;right:0;width:36px;height:36px;border:none;border-radius:50%;background:rgba(255,255,255,.14);color:#fff;font-size:26px;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:background .18s';
  xb.onmouseenter = () => { xb.style.background = 'rgba(255,255,255,.26)'; };
  xb.onmouseleave = () => { xb.style.background = 'rgba(255,255,255,.14)'; };
  const shut = (): void => {
    ov.style.opacity = '0'; im.style.transform = 'scale(.9)'; im.style.opacity = '0'; lb.style.opacity = '0';
    document.removeEventListener('keydown', onKey);
    setTimeout(() => { ov.remove(); modalOpen = false; }, 200);
  };
  const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') shut(); };
  xb.onclick = shut;
  ov.onclick = e => { if (e.target === ov) shut(); };
  document.addEventListener('keydown', onKey);
  box.append(im, lb, xb); ov.appendChild(box); document.body.appendChild(ov);
  requestAnimationFrame(() => {
    ov.style.opacity = '1'; im.style.transform = 'scale(1)'; im.style.opacity = '1';
    lb.style.opacity = '1'; lb.style.transform = 'translateY(0)';
  });
}

/* ══════════ markup ══════════ */
function hueOf(s: string): number { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) % 360; return h; }
function esc(s: string): string { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }

const PLANS = new Map<string, LogoPlan>();

function markFromPlan(plan: LogoPlan, name: string, icon: string | null): string {
  PLANS.set(plan.sig, plan);
  const hue = hueOf(plan.sig);
  const c = cached(plan.sig);

  if (c?.url) {
    return `<span class="pv-mark has-img" data-pv-mark data-pv-state="ready"`
      + ` data-pv-sig="${esc(plan.sig)}" data-pv-name="${esc(name)}"`
      + ` data-pv-srcs="${esc(c.url)}" data-pv-i="0" data-pv-url="${esc(c.url)}"`
      + ` style="--pv-h:${hue}">`
      + ASUUM_OCEAN
      + `<img class="pv-fallback-icon" src="${BLUE_ARROW}" alt="" aria-hidden="true"/>`
      + `<img class="pv-img" alt="" referrerpolicy="no-referrer" decoding="async" src="${esc(c.url)}">`
      + `</span>`;
  }

  const urls = c ? [] : buildSources(plan, icon);
  const state = urls.length ? 'hunting' : 'fallback';
  const cls = urls.length ? ' is-hunting' : ' has-fallback';

  return `<span class="pv-mark${cls}" data-pv-mark data-pv-state="${state}"`
    + ` data-pv-sig="${esc(plan.sig)}" data-pv-name="${esc(name)}"`
    + ` data-pv-srcs="${esc(urls.join(' '))}" data-pv-i="0"`
    + ` style="--pv-h:${hue}">`
    + ASUUM_OCEAN
    + `<img class="pv-fallback-icon" src="${BLUE_ARROW}" alt="" aria-hidden="true"/>`
    + `<img class="pv-img" alt="" referrerpolicy="no-referrer" decoding="async"${urls.length ? ` src="${esc(urls[0])}"` : ''}>`
    + `</span>`;
}

export function providerMark(pid: string, name: string, hintUrl?: string, icon?: string | null): string {
  return markFromPlan(logoPlan(pid, name, hintUrl), name, icon ?? null);
}
export function localModelMark(modelId: string, modelName: string, modelUrl?: string): string {
  return markFromPlan(localModelLogoPlan(modelId, modelName, modelUrl), modelName, null);
}
export function domainMark(domain: string, name: string, icon?: string | null): string {
  return markFromPlan(domainPlan(domain, name), name, icon ?? null);
}

/* ══════════ wiring ══════════ */
export function wireProviderLogos(root: ParentNode): void {
  injectStyles();
  delegate();
  void ensureIndex();

  root.querySelectorAll<HTMLElement>('[data-pv-mark]').forEach(host => {
    if (host.dataset.pvStarted === '1') return;
    host.dataset.pvStarted = '1';

    const name = host.getAttribute('data-pv-name') ?? '';
    const url = host.getAttribute('data-pv-url');
    const img = imgOf(host);

    if (url && img) {
      host.onclick = (ev: MouseEvent) => { ev.stopPropagation(); openZoom(url, name); };
      if (img.complete && img.naturalWidth >= MIN_PX) succeed(host, img);
      return;
    }
    if (!list(host).length) { fail(host); return; }
    /* src markup mein already hai — browser load kar raha hai.
       Agar tab tak complete ho gaya ho to turant handle karo. */
    if (img && img.complete) {
      if (img.naturalWidth >= MIN_PX) succeed(host, img);
      else advance(host);
    }
  });
}

export function clearProviderLogoCache(): void {
  cache = {}; PLANS.clear(); clearIndex();
  try { localStorage.removeItem(CACHE_KEY); } catch { /* ignore */ }
  document.querySelectorAll<HTMLElement>('[data-pv-mark]').forEach(host => {
    host.classList.remove('has-img', 'has-fallback');
    host.classList.add('is-hunting');
    host.dataset.pvStarted = '';
    host.dataset.pvWebTried = '';
    host.dataset.pvState = 'hunting';
    host.removeAttribute('data-pv-url');
    host.onclick = null;
    const img = imgOf(host);
    if (img) img.removeAttribute('src');
  });
}
export function refreshProviderLogos(root: ParentNode = document): void {
  clearProviderLogoCache();
  wireProviderLogos(root);
}

/* ══════════ styles ══════════ */
let styled = false;
function injectStyles(): void {
  if (styled || document.getElementById('pvMarkStyles')) { styled = true; return; }
  styled = true;
  const s = document.createElement('style');
  s.id = 'pvMarkStyles';
  s.textContent = `
.pv-mark{position:relative;display:inline-flex;align-items:center;justify-content:center;width:100%;height:100%;min-width:26px;min-height:26px;border-radius:10px;overflow:hidden;flex:0 0 auto;isolation:isolate;background:radial-gradient(115% 115% at 28% 8%,hsl(var(--pv-h) 84% 32%/.55) 0%,transparent 62%),linear-gradient(158deg,hsl(var(--pv-h) 58% 14%/.96),hsl(calc(var(--pv-h) + 36) 50% 8%/.98));box-shadow:inset 0 0 0 1px hsl(var(--pv-h) 68% 62%/.22);transition:box-shadow .24s ease,background .3s ease,transform .24s cubic-bezier(.22,1,.36,1)}
.pv-mark.has-img{cursor:pointer;background:#fff;box-shadow:inset 0 0 0 1px rgba(15,23,42,.10),0 2px 8px rgba(0,0,0,.16)}
.pv-mark.has-img:hover{transform:translateY(-2px) scale(1.06);box-shadow:inset 0 0 0 1px rgba(15,23,42,.14),0 8px 22px rgba(0,0,0,.3);z-index:3}
.pv-ocean{position:absolute;width:62%;height:auto;max-height:62%;left:50%;top:50%;transform:translate(-50%,-50%);opacity:0;transition:opacity .22s ease;pointer-events:none;filter:drop-shadow(0 0 6px rgba(56,189,248,.4))}
.pv-mark.is-hunting .pv-ocean{opacity:1}
.pv-ob{transform-box:fill-box;transform-origin:50% 100%;animation:pvWave 1.9s cubic-bezier(.37,0,.63,1) infinite}
.pv-ob1{animation-delay:0s}.pv-ob2{animation-delay:.16s}.pv-ob3{animation-delay:.32s}.pv-ob4{animation-delay:.48s}.pv-ob5{animation-delay:.64s}
@keyframes pvWave{0%{transform:scaleY(1)}50%{transform:scaleY(.34)}100%{transform:scaleY(1)}}
.pv-img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;padding:11%;box-sizing:border-box;opacity:0;transform:scale(.88);transition:opacity .2s ease,transform .26s cubic-bezier(.22,1,.36,1);pointer-events:none}
.pv-mark.has-img .pv-img{opacity:1;transform:scale(1)}
.pv-mark.has-img .pv-ocean{opacity:0}
.pv-fallback-icon{position:absolute;left:50%;top:50%;width:56%;height:56%;transform:translate(-50%,-50%);opacity:0;transition:opacity .22s ease;pointer-events:none}
.pv-mark.has-fallback .pv-fallback-icon{opacity:.85}
.pv-mark.has-fallback .pv-ocean{opacity:0}
.mh-card:hover .pv-mark.is-hunting{box-shadow:inset 0 0 0 1px hsl(var(--pv-h) 74% 66%/.4)}
.mh-scan-logo .pv-mark{border-radius:12px}
@media(prefers-reduced-motion:reduce){.pv-ob{animation:none;transform:scaleY(.7)}.pv-mark,.pv-img,.pv-ocean,.pv-fallback-icon{transition-duration:.01ms!important}}
`;
  document.head.appendChild(s);
}