/**
 * logo-index.ts — MULTI-AGGREGATOR ICON + DOMAIN HARVESTER v2
 * --------------------------------------------------------------------------
 * OpenRouter, Together AI, HuggingFace se real icon URLs + org domains.
 * NAYA: discovered domains register hote hain (web-discovery se).
 * 24 ghante cache, phir har lookup instant.
 */

const IDX_KEY = 'asuum_logo_index_v2';
const IDX_TTL = 24 * 60 * 60 * 1000;
const FETCH_TIMEOUT = 7000;

export interface IndexEntry { url: string; src: string }
interface Store { at: number; map: Record<string, IndexEntry>; domains: Record<string, string> }

let mem: Store | null = null;
let loading: Promise<Store> | null = null;

function read(): Store {
  if (mem) return mem;
  try {
    const raw = localStorage.getItem(IDX_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Store>;
      if (p && typeof p.at === 'number' && p.map) {
        mem = { at: p.at, map: p.map, domains: p.domains ?? {} };
        return mem;
      }
    }
  } catch { /* ignore */ }
  mem = { at: 0, map: {}, domains: {} };
  return mem;
}
function write(s: Store): void {
  mem = s;
  try { localStorage.setItem(IDX_KEY, JSON.stringify(s)); } catch { /* quota */ }
}

export function normKey(t: string): string {
  return t.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const ICON_KEYS = ['icon', 'iconUrl', 'icon_url', 'logo', 'logoUrl', 'logo_url',
  'image', 'imageUrl', 'image_url', 'avatar', 'avatarUrl', 'avatar_url',
  'providerLogo', 'provider_logo', 'thumbnail', 'picture', 'img'];

function pickUrl(o: unknown): string | null {
  if (!o || typeof o !== 'object') return null;
  const r = o as Record<string, unknown>;
  for (const k of ICON_KEYS) {
    const v = r[k];
    if (typeof v === 'string' && /^(https?:)?\/\//i.test(v)) {
      return v.startsWith('//') ? 'https:' + v : v;
    }
    if (v && typeof v === 'object') {
      const nested = pickUrl(v);
      if (nested) return nested;
    }
  }
  return null;
}

const SITE_KEYS = ['website', 'websiteUrl', 'website_url', 'homepage', 'homepageUrl', 'url', 'site'];

function pickSite(o: unknown): string | null {
  if (!o || typeof o !== 'object') return null;
  const r = o as Record<string, unknown>;
  for (const k of SITE_KEYS) {
    const v = r[k];
    if (typeof v === 'string' && /^https?:\/\//i.test(v)) return v;
  }
  return null;
}

function hostRoot(u: string): string | null {
  try {
    const h = new URL(u).hostname.toLowerCase().replace(/^(www|api|docs|blog)\./, '');
    return h.includes('.') ? h : null;
  } catch { return null; }
}

function put(map: Record<string, IndexEntry>, token: string, url: string, src: string): void {
  const k = normKey(token);
  if (k.length < 2 || map[k]) return;
  map[k] = { url, src };
}

function putDomain(domains: Record<string, string>, token: string, site: string | null): void {
  if (!site) return;
  const k = normKey(token); const d = hostRoot(site);
  if (k.length < 2 || !d || domains[k]) return;
  domains[k] = d;
}

async function grab(url: string): Promise<unknown | null> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), FETCH_TIMEOUT);
  try {
    const res = await fetch(url, { signal: ac.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; }
  finally { clearTimeout(t); }
}

async function fromOpenRouter(map: Record<string, IndexEntry>, domains: Record<string, string>): Promise<void> {
  const data = await grab('https://openrouter.ai/api/v1/models');
  if (!data || typeof data !== 'object') return;
  const rows = (data as { data?: unknown[] }).data;
  if (!Array.isArray(rows)) return;
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    const id = typeof r.id === 'string' ? r.id : '';
    if (!id) continue;
    const org = id.split('/')[0];
    const icon = pickUrl(r) ?? pickUrl(r.top_provider) ?? pickUrl(r.architecture);
    if (icon && org) put(map, org, icon, 'openrouter');
    if (icon) put(map, id.replace(/\//g, ''), icon, 'openrouter');
    putDomain(domains, org, pickSite(r) ?? pickSite(r.top_provider));
  }
}

async function fromOpenRouterProviders(map: Record<string, IndexEntry>, domains: Record<string, string>): Promise<void> {
  const data = await grab('https://openrouter.ai/api/frontend/models/find');
  if (!data || typeof data !== 'object') return;
  const d = (data as { data?: unknown }).data;
  const rows = Array.isArray(d) ? d : (d && typeof d === 'object' ? (d as { models?: unknown[] }).models : null);
  if (!Array.isArray(rows)) return;
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    const slug = typeof r.slug === 'string' ? r.slug : typeof r.id === 'string' ? r.id : '';
    const icon = pickUrl(r) ?? pickUrl(r.endpoint) ?? pickUrl(r.provider);
    if (slug && icon) {
      put(map, slug.split('/')[0], icon, 'openrouter');
      put(map, slug.replace(/\//g, ''), icon, 'openrouter');
    }
    if (slug) putDomain(domains, slug.split('/')[0], pickSite(r) ?? pickSite(r.provider));
  }
}

async function fromTogether(map: Record<string, IndexEntry>, domains: Record<string, string>): Promise<void> {
  const data = await grab('https://api.together.xyz/v1/models');
  const rows = Array.isArray(data) ? data : (data && typeof data === 'object' ? (data as { data?: unknown[] }).data : null);
  if (!Array.isArray(rows)) return;
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    const id = typeof r.id === 'string' ? r.id : '';
    const icon = pickUrl(r) ?? pickUrl(r.organization) ?? pickUrl(r.owner);
    if (id && icon) {
      put(map, id.split('/')[0], icon, 'together');
      put(map, id.replace(/\//g, ''), icon, 'together');
    }
    if (id) putDomain(domains, id.split('/')[0], pickSite(r.organization) ?? pickSite(r.owner));
  }
}

async function fromHuggingFace(map: Record<string, IndexEntry>, domains: Record<string, string>): Promise<void> {
  const data = await grab('https://huggingface.co/api/models?limit=200&sort=downloads&direction=-1&full=true');
  if (!Array.isArray(data)) return;
  for (const row of data) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    const id = typeof r.id === 'string' ? r.id : (typeof r.modelId === 'string' ? r.modelId : '');
    if (!id) continue;
    const org = id.split('/')[0];
    const avatar = typeof r.avatarUrl === 'string' ? r.avatarUrl : pickUrl(r);
    if (org && avatar) {
      const abs = avatar.startsWith('http') ? avatar : `https://huggingface.co${avatar}`;
      put(map, org, abs, 'huggingface');
    }
    if (org) put(map, org, `https://huggingface.co/${org}/avatar.png`, 'hf-avatar');
    putDomain(domains, org, pickSite(r));
  }
}

async function build(): Promise<Store> {
  const map: Record<string, IndexEntry> = {};
  const domains: Record<string, string> = {};
  await Promise.allSettled([
    fromOpenRouter(map, domains),
    fromOpenRouterProviders(map, domains),
    fromTogether(map, domains),
    fromHuggingFace(map, domains),
  ]);
  const s: Store = { at: Date.now(), map, domains };
  write(s);
  return s;
}

export function ensureIndex(): Promise<Store> {
  const s = read();
  if (s.at && Date.now() - s.at < IDX_TTL && Object.keys(s.map).length) return Promise.resolve(s);
  if (loading) return loading;
  loading = build().finally(() => { loading = null; });
  return loading;
}

export function lookupSync(tokens: string[]): IndexEntry | null {
  const s = read();
  if (!s.map) return null;
  for (const t of tokens) {
    const k = normKey(t);
    if (!k) continue;
    if (s.map[k]) return s.map[k];
    for (const key of Object.keys(s.map)) {
      if (key.length >= 3 && (k.startsWith(key) || key.startsWith(k))) return s.map[key];
    }
  }
  return null;
}

export async function lookup(tokens: string[]): Promise<IndexEntry | null> {
  const hit = lookupSync(tokens);
  if (hit) return hit;
  await ensureIndex();
  return lookupSync(tokens);
}

/** Indexed official domains (aggregators se) */
export function indexedDomains(tokens: string[]): string[] {
  const s = read(); const out: string[] = [];
  for (const t of tokens) {
    const k = normKey(t);
    if (k.length < 2) continue;
    const d = s.domains[k];
    if (d && !out.includes(d)) out.push(d);
  }
  return out;
}

/** Runtime domain registration (web-discovery se) */
export function registerDomain(token: string, domain: string): void {
  const s = read(); const k = normKey(token);
  if (k.length < 2 || !domain.includes('.')) return;
  if (s.domains[k] === domain) return;
  s.domains[k] = domain;
  write(s);
}

export function hfAvatar(org: string): string | null {
  const clean = org.trim().split('/')[0];
  if (!clean || clean.length < 2) return null;
  return `https://huggingface.co/${encodeURIComponent(clean)}/avatar.png`;
}

export function clearIndex(): void {
  mem = null;
  try { localStorage.removeItem(IDX_KEY); } catch { /* ignore */ }
}

export function indexSize(): number {
  return Object.keys(read().map).length;
}