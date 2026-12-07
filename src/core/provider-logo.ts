/**
 * provider-logo.ts — UNIVERSAL LOGO HUNTER v11.1
 * --------------------------------------------------------------------------
 * FIX: startHunt() mein `best` closure-narrowing issue solve kiya.
 *      Ab local variable + explicit Hit type → src/dark pe koi TS error nahi.
 * NAYA: multi-aggregator index (OpenRouter + Together + HuggingFace) se
 *       real icon URLs pehle try hote hain — sabse accurate source.
 * NAYA: HF org avatar endpoint har org ke liye try hota hai.
 * probe() mein img.src reset nahi (wo load cancel karta tha).
 * Dark-logo detection → tile auto white/dark. Black box gone.
 * Model-family aliases: granite→ibm.com, qwen→qwen.ai, claude→anthropic.com
 * LOADER: Asuum 5-lines ocean wave.
 */
import { PROVIDER_REGISTRY, resolveProvider } from './providers';
import { ensureIndex, lookupSync, lookup, hfAvatar, clearIndex } from './logo-index';

const CACHE_KEY = 'asuum_logo_v11';
const TTL_OK = 30 * 24 * 60 * 60 * 1000;
const TTL_FAIL = 10 * 60 * 1000;
const FIRST_TIMEOUT = 1600;
const NEXT_TIMEOUT = 3000;
const BATCH = 4;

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
  openrouter: 'openrouter.ai',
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

interface Entry { url: string | null; at: number; done?: boolean; dark?: boolean }
type Cache = Record<string, Entry>;
let cache: Cache | null = null;
let modalOpen = false;

function load(): Cache {
  if (cache) return cache;
  try { cache = JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}') as Cache; } catch { cache = {}; }
  return cache!;
}
function flush(): void { try { localStorage.setItem(CACHE_KEY, JSON.stringify(load())); } catch { /* quota */ } }
function cached(sig: string): Entry | null {
  const e = load()[sig];
  if (!e) return null;
  if (Date.now() - e.at > (e.url ? TTL_OK : TTL_FAIL)) return null;
  return e;
}
function store(sig: string, url: string | null, done: boolean, dark = false): void {
  load()[sig] = { url, at: Date.now(), done, dark };
  flush();
}

/* ══════════ domain derivation ══════════ */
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

export interface LogoPlan { sig: string; domains: string[]; tokens: string[]; orgs: string[] }

function tokensOf(s: string): string[] {
  return s.toLowerCase().split(/[\s\-_/.:0-9]+/).filter(w => w.length >= 2);
}

export function logoPlan(pid: string, name: string, hintUrl?: string): LogoPlan {
  const domains: string[] = [];
  const orgs: string[] = [];
  const tokens: string[] = [];
  const add = (d: string | null): void => { if (d && !domains.includes(d)) domains.push(d); };
  const addOrg = (o: string): void => { const c = o.trim(); if (c && c.length >= 2 && !orgs.includes(c)) orgs.push(c); };
  const addTok = (t: string): void => { const c = norm(t); if (c.length >= 2 && !tokens.includes(c)) tokens.push(c); };

  addTok(name);
  for (const w of tokensOf(name)) { addTok(w); add(aliasFor(w)); }
  add(aliasFor(name));

  add(rootDomain(PROVIDER_REGISTRY[pid]?.baseUrl ?? ''));
  add(rootDomain(resolveProvider(pid)?.baseUrl ?? ''));
  add(rootDomain(customBase(pid)));
  if (hintUrl && !/openrouter\.ai/i.test(hintUrl)) add(rootDomain(hintUrl));

  const org = pid.split('/')[0] ?? pid;
  addOrg(org); addTok(org);
  add(aliasFor(org));
  for (const w of tokensOf(org)) { addTok(w); add(aliasFor(w)); }
  if (pid.includes('/')) {
    const rest = pid.split('/').slice(1).join('');
    addTok(rest);
    for (const w of tokensOf(rest)) addTok(w);
  }

  const slug = norm(org);
  if (slug.length > 2) for (const t of ['com', 'ai', 'io', 'co', 'net', 'org', 'dev', 'xyz', 'tech']) add(`${slug}.${t}`);
  const ns = norm(name);
  if (ns.length > 2 && ns !== slug) for (const t of ['com', 'ai', 'io']) add(`${ns}.${t}`);

  return { sig: domains.length ? domains.join('|') : `mono:${pid}`, domains, tokens, orgs };
}

export function localModelLogoPlan(modelId: string, modelName: string, modelUrl?: string): LogoPlan {
  const domains: string[] = [];
  const orgs: string[] = [];
  const tokens: string[] = [];
  const add = (d: string | null): void => { if (d && !domains.includes(d)) domains.push(d); };
  const addOrg = (o: string): void => { const c = o.trim(); if (c && c.length >= 2 && !orgs.includes(c)) orgs.push(c); };
  const addTok = (t: string): void => { const c = norm(t); if (c.length >= 2 && !tokens.includes(c)) tokens.push(c); };

  addTok(modelName);
  for (const w of tokensOf(modelName)) { addTok(w); add(aliasFor(w)); }
  add(aliasFor(modelName));

  if (modelUrl) {
    try {
      const u = new URL(modelUrl);
      if (/huggingface\.co/i.test(u.hostname)) {
        const parts = u.pathname.split('/').filter(Boolean);
        if (parts[0]) {
          addOrg(parts[0]); addTok(parts[0]); add(aliasFor(parts[0]));
          for (const w of tokensOf(parts[0])) { addTok(w); add(aliasFor(w)); }
        }
        if (parts[1]) { addTok(parts[1]); for (const w of tokensOf(parts[1])) { addTok(w); add(aliasFor(w)); } }
      } else add(rootDomain(modelUrl));
    } catch { /* ignore */ }
  }
  if (modelId.includes('/')) {
    const org = modelId.split('/')[0];
    addOrg(org); addTok(org); add(aliasFor(org));
    for (const w of tokensOf(org)) { addTok(w); add(aliasFor(w)); }
    const rest = modelId.split('/').slice(1).join(' ');
    addTok(modelId.replace(/\//g, ''));
    for (const w of tokensOf(rest)) { addTok(w); add(aliasFor(w)); }
  } else addTok(modelId);

  add('huggingface.co');
  return { sig: `local:${domains.join('|')}:${orgs.join(',')}`, domains, tokens, orgs };
}

/* ══════════ sources ══════════ */
interface Src { url: string; min: number; kind: string }

function sourcesFor(d: string): Src[] {
  const e = encodeURIComponent(d);
  return [
    { url: `https://logo.clearbit.com/${d}?size=128&format=png`, min: 32, kind: 'clearbit' },
    { url: `https://www.google.com/s2/favicons?domain=${e}&sz=128`, min: 32, kind: 'google' },
    { url: `https://${d}/apple-touch-icon.png`, min: 40, kind: 'apple' },
    { url: `https://${d}/apple-touch-icon-precomposed.png`, min: 40, kind: 'apple' },
    { url: `https://icons.duckduckgo.com/ip3/${d}.ico`, min: 20, kind: 'ddg' },
    { url: `https://unavatar.io/${d}?fallback=false`, min: 32, kind: 'unavatar' },
    { url: `https://favicon.im/${d}?larger=true`, min: 24, kind: 'faviconim' },
    { url: `https://api.faviconkit.com/${d}/144`, min: 32, kind: 'faviconkit' },
    { url: `https://${d}/favicon.ico`, min: 16, kind: 'direct' },
  ];
}

function buildChain(plan: LogoPlan, icon: string | null): Src[] {
  const out: Src[] = [];
  const seen = new Set<string>();
  const push = (s: Src): void => { if (s.url && !seen.has(s.url)) { seen.add(s.url); out.push(s); } };

  /* 0. Explicit icon from universe payload */
  if (icon) push({ url: icon, min: 20, kind: 'explicit' });

  /* 1. Aggregator index — sync hit (instant, most accurate) */
  const idx = lookupSync(plan.tokens);
  if (idx) push({ url: idx.url, min: 20, kind: 'index' });

  /* 2. HF org avatars — deterministic, real org logos */
  for (const o of plan.orgs) {
    const av = hfAvatar(o);
    if (av) push({ url: av, min: 24, kind: 'hfavatar' });
  }

  /* 3. Domain hunt round-robin */
  const per = plan.domains.map(sourcesFor);
  const depth = per[0]?.length ?? 0;
  for (let rank = 0; rank < depth; rank++) for (const list of per) { const s = list[rank]; if (s) push(s); }
  return out;
}

/* ══════════ probe ══════════ */
interface Hit { src: Src; dark: boolean }

function looksGeneric(w: number, h: number, kind: string): boolean {
  if (kind === 'explicit' || kind === 'index' || kind === 'apple' || kind === 'clearbit' || kind === 'hfavatar') return false;
  if (w === h && (w === 16 || w === 32) && (kind === 'google' || kind === 'ddg' || kind === 'faviconim')) return true;
  return false;
}

function isDarkImage(img: HTMLImageElement): boolean {
  try {
    const c = document.createElement('canvas');
    const S = 24;
    c.width = S; c.height = S;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0, S, S);
    const d = ctx.getImageData(0, 0, S, S).data;
    let sum = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3];
      if (a < 40) continue;
      sum += (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114);
      n++;
    }
    if (!n) return false;
    return (sum / n) > 170;
  } catch { return false; }
}

function probe(s: Src, timeout: number): Promise<Hit | null> {
  return new Promise(resolve => {
    const img = new Image();
    let settled = false;
    const finish = (v: Hit | null): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(v);
    };
    const timer = setTimeout(() => finish(null), timeout);
    img.referrerPolicy = 'no-referrer';
    img.decoding = 'async';
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const w = img.naturalWidth, h = img.naturalHeight;
      if (w < s.min || h < Math.min(s.min, 16) || looksGeneric(w, h, s.kind)) { finish(null); return; }
      finish({ src: s, dark: isDarkImage(img) });
    };
    img.onerror = () => {
      if (img.crossOrigin) {
        const retry = new Image();
        let done2 = false;
        const fin2 = (v: Hit | null): void => { if (done2) return; done2 = true; clearTimeout(timer); finish(v); };
        retry.referrerPolicy = 'no-referrer';
        retry.decoding = 'async';
        retry.onload = () => {
          const w = retry.naturalWidth, h = retry.naturalHeight;
          if (w < s.min || h < Math.min(s.min, 16) || looksGeneric(w, h, s.kind)) { fin2(null); return; }
          fin2({ src: s, dark: false });
        };
        retry.onerror = () => fin2(null);
        retry.src = s.url;
        return;
      }
      finish(null);
    };
    img.src = s.url;
  });
}

/* ══════════ hunt ══════════ */
interface Hunt { first: Promise<Hit | null>; full: Promise<Hit | null> }
const hunts = new Map<string, Hunt>();
const listeners = new Map<string, Set<(h: Hit | null) => void>>();

function notify(sig: string, h: Hit | null): void {
  listeners.get(sig)?.forEach(fn => { try { fn(h); } catch { /* ignore */ } });
}
function subscribe(sig: string, fn: (h: Hit | null) => void): () => void {
  let set = listeners.get(sig);
  if (!set) { set = new Set(); listeners.set(sig, set); }
  set.add(fn);
  return () => { set?.delete(fn); if (set && !set.size) listeners.delete(sig); };
}

const RANK: Record<string, number> = {
  explicit: 0, index: 0, hfavatar: 1, clearbit: 2, apple: 3,
  google: 4, unavatar: 5, ddg: 6, faviconim: 7, faviconkit: 8, direct: 9,
};

function rankOf(h: Hit): number { return RANK[h.src.kind] ?? 9; }

function startHunt(sig: string, chain: Src[], plan: LogoPlan): Hunt {
  let firstRes: (h: Hit | null) => void = () => {};
  const first = new Promise<Hit | null>(r => { firstRes = r; });
  let fired = false;
  const emit = (h: Hit | null): void => { if (!fired) { fired = true; firstRes(h); } };

  const full = (async (): Promise<Hit | null> => {
    /* ⚡ FIX: best sirf isi scope mein rehta hai — koi closure assignment nahi.
       Isse TS narrowing sahi kaam karti hai aur .src / .src pe error nahi aata. */
    let best: Hit | null = null;

    for (let i = 0; i < chain.length; i += BATCH) {
      const batch = chain.slice(i, i + BATCH);
      const results = await Promise.all(batch.map(s => probe(s, i === 0 ? FIRST_TIMEOUT : NEXT_TIMEOUT)));
      const hits = results.filter((r): r is Hit => r !== null);

      if (hits.length) {
        hits.sort((a, b) => rankOf(a) - rankOf(b));
        const top: Hit = hits[0];
        const current: Hit | null = best;
        if (current === null || rankOf(top) < rankOf(current)) {
          best = top;
          store(sig, top.src.url, false, top.dark);
          emit(top);
          notify(sig, top);
        }
        const after: Hit | null = best;
        if (after !== null && rankOf(after) <= 1) break;
      }

      /* Pehla batch fail → aggregator index ready hone ka wait karke retry */
      if (i === 0 && best === null) {
        const idx = await lookup(plan.tokens);
        if (idx) {
          const hit = await probe({ url: idx.url, min: 20, kind: 'index' }, NEXT_TIMEOUT);
          if (hit) {
            best = hit;
            store(sig, hit.src.url, false, hit.dark);
            emit(hit);
            notify(sig, hit);
            break;
          }
        }
      }
    }

    const final: Hit | null = best;
    if (final !== null) {
      store(sig, final.src.url, true, final.dark);
    } else {
      store(sig, null, true, false);
    }
    emit(final);
    notify(sig, final);
    return final;
  })();

  return { first, full };
}

function hunt(sig: string, chain: Src[], plan: LogoPlan): Hunt {
  const run = hunts.get(sig);
  if (run) return run;
  const h = startHunt(sig, chain, plan);
  hunts.set(sig, h);
  void h.full.finally(() => { hunts.delete(sig); });
  return h;
}

/* ══════════ paint ══════════ */
function paint(host: HTMLElement, url: string, name: string, dark: boolean): void {
  const img = host.querySelector<HTMLImageElement>('.pv-img');
  if (!img) return;
  if (img.getAttribute('src') !== url) img.src = url;
  host.classList.add('has-img');
  host.classList.toggle('pv-dark-tile', dark);
  host.classList.remove('has-fallback', 'is-hunting');
  host.dataset.pvState = 'ready';
  host.setAttribute('data-pv-url', url);
  host.onclick = (ev: MouseEvent) => { ev.stopPropagation(); openZoom(url, name, dark); };
}
function paintFallback(host: HTMLElement): void {
  host.classList.remove('has-img', 'is-hunting', 'pv-dark-tile');
  host.classList.add('has-fallback');
  host.dataset.pvState = 'fallback';
  host.onclick = null;
}
function paintHunting(host: HTMLElement): void {
  host.classList.remove('has-img', 'has-fallback', 'pv-dark-tile');
  host.classList.add('is-hunting');
  host.dataset.pvState = 'hunting';
  host.onclick = null;
}

/* ══════════ zoom ══════════ */
function openZoom(url: string, name: string, dark: boolean): void {
  if (modalOpen || !url) return;
  modalOpen = true;
  const ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.93);display:flex;align-items:center;justify-content:center;backdrop-filter:blur(14px);opacity:0;transition:opacity .2s';
  const box = document.createElement('div');
  box.style.cssText = 'position:relative;max-width:90vw;max-height:90vh;display:flex;flex-direction:column;align-items:center';
  const im = document.createElement('img');
  im.src = url; im.alt = name; im.referrerPolicy = 'no-referrer';
  im.style.cssText = `max-width:min(400px,84vw);max-height:68vh;object-fit:contain;border-radius:22px;background:${dark ? '#0b0b0f' : '#fff'};padding:28px;box-shadow:0 30px 70px rgba(0,0,0,.65);transform:scale(.9);opacity:0;transition:all .32s cubic-bezier(.34,1.56,.64,1)`;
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
  const hue = hueOf(plan.sig);
  const c = cached(plan.sig);
  const ready = !!(c?.url);
  const dead = !!(c && !c.url && c.done);
  const dark = !!c?.dark;
  const cls = ready ? ` has-img${dark ? ' pv-dark-tile' : ''}` : dead ? ' has-fallback' : ' is-hunting';
  const state = ready ? 'ready' : dead ? 'fallback' : 'hunting';
  const chain = ready || dead ? [] : buildChain(plan, icon);
  PLANS.set(plan.sig, plan);

  return `<span class="pv-mark${cls}" data-pv-mark data-pv-state="${state}"`
    + ` data-pv-sig="${esc(plan.sig)}" data-pv-name="${esc(name)}"`
    + ` data-pv-chain="${esc(chain.map(s => `${s.url}|${s.min}|${s.kind}`).join(' '))}"`
    + (ready ? ` data-pv-url="${esc(c!.url!)}"` : '')
    + ` style="--pv-h:${hue}">`
    + ASUUM_OCEAN
    + `<img class="pv-fallback-icon" src="${BLUE_ARROW}" alt="" aria-hidden="true"/>`
    + `<img class="pv-img" alt="" referrerpolicy="no-referrer" decoding="async"${ready ? ` src="${esc(c!.url!)}"` : ''}>`
    + `</span>`;
}

export function providerMark(pid: string, name: string, hintUrl?: string, icon?: string | null): string {
  return markFromPlan(logoPlan(pid, name, hintUrl), name, icon ?? null);
}
export function localModelMark(modelId: string, modelName: string, modelUrl?: string): string {
  return markFromPlan(localModelLogoPlan(modelId, modelName, modelUrl), modelName, null);
}

/* ══════════ wiring ══════════ */
function decodeChain(raw: string): Src[] {
  return raw.split(' ').filter(Boolean).map(tok => {
    const p = tok.split('|');
    return { url: p[0], min: Number(p[1]) || 24, kind: p[2] || 'direct' };
  });
}

export function wireProviderLogos(root: ParentNode): void {
  injectStyles();
  void ensureIndex();

  root.querySelectorAll<HTMLElement>('[data-pv-mark]').forEach(host => {
    if (host.dataset.pvStarted === '1') return;
    host.dataset.pvStarted = '1';

    const sig = host.getAttribute('data-pv-sig') ?? '';
    const name = host.getAttribute('data-pv-name') ?? '';
    const existing = host.getAttribute('data-pv-url');

    if (existing) { paint(host, existing, name, host.classList.contains('pv-dark-tile')); return; }
    if (host.dataset.pvState === 'fallback') { paintFallback(host); return; }

    const chain = decodeChain(host.getAttribute('data-pv-chain') ?? '');
    const plan = PLANS.get(sig) ?? { sig, domains: [], tokens: [name], orgs: [] };
    if (!chain.length) { paintFallback(host); return; }

    paintHunting(host);
    const un = subscribe(sig, hit => {
      if (!host.isConnected) { un(); return; }
      if (hit) paint(host, hit.src.url, name, hit.dark);
      else paintFallback(host);
    });
    const h = hunt(sig, chain, plan);
    void h.first.then(hit => {
      if (!host.isConnected) { un(); return; }
      if (hit) paint(host, hit.src.url, name, hit.dark);
    });
    void h.full.then(hit => {
      if (!host.isConnected) { un(); return; }
      if (!hit) paintFallback(host);
      un();
    });
  });
}

export function clearProviderLogoCache(): void {
  cache = {}; hunts.clear(); listeners.clear(); PLANS.clear();
  clearIndex();
  try { localStorage.removeItem(CACHE_KEY); } catch { /* ignore */ }
  document.querySelectorAll<HTMLElement>('[data-pv-mark]').forEach(host => {
    host.classList.remove('has-img', 'has-fallback', 'pv-dark-tile');
    host.classList.add('is-hunting');
    host.dataset.pvStarted = '';
    host.dataset.pvState = 'hunting';
    host.removeAttribute('data-pv-url');
    host.onclick = null;
    const img = host.querySelector<HTMLImageElement>('.pv-img');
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
.pv-mark.has-img.pv-dark-tile{background:#0b0b0f;box-shadow:inset 0 0 0 1px rgba(255,255,255,.12),0 2px 8px rgba(0,0,0,.4)}
.pv-mark.has-img:hover{transform:translateY(-2px) scale(1.06);box-shadow:inset 0 0 0 1px rgba(15,23,42,.14),0 8px 22px rgba(0,0,0,.3);z-index:3}
.pv-ocean{position:absolute;width:62%;height:auto;max-height:62%;left:50%;top:50%;transform:translate(-50%,-50%);opacity:0;transition:opacity .22s ease;pointer-events:none;filter:drop-shadow(0 0 6px rgba(56,189,248,.4))}
.pv-mark.is-hunting .pv-ocean{opacity:1}
.pv-ob{transform-box:fill-box;transform-origin:50% 100%;animation:pvWave 1.9s cubic-bezier(.37,0,.63,1) infinite}
.pv-ob1{animation-delay:0s}.pv-ob2{animation-delay:.16s}.pv-ob3{animation-delay:.32s}.pv-ob4{animation-delay:.48s}.pv-ob5{animation-delay:.64s}
@keyframes pvWave{0%{transform:scaleY(1)}50%{transform:scaleY(.34)}100%{transform:scaleY(1)}}
.pv-img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;padding:11%;box-sizing:border-box;opacity:0;transform:scale(.88);transition:opacity .24s ease,transform .3s cubic-bezier(.22,1,.36,1);pointer-events:none}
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