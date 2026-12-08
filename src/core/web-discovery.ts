/**
 * web-discovery.ts — UNIVERSAL COMPANY DISCOVERY (keyless, unlimited)
 * --------------------------------------------------------------------------
 * Kisi bhi company ka naam → official website + logo + description.
 * Sources (sab public, CORS-open, koi API key nahi):
 *   1. Wikipedia search + extracts + pageimages
 *   2. Wikidata P856 (official website) — sabse accurate
 *   3. Wikipedia extlinks fallback
 *   4. HuggingFace orgs (models API → author + avatar)
 *   5. Domain probe (favicon load se domain existence verify)
 *
 * Cache: localStorage, 7 din hit / 1 ghanta miss.
 * Learned domains persist hote hain taaki logo-hunter unhe use kare.
 */

const CACHE_KEY = 'asuum_web_disc_v1';
const LEARN_KEY = 'asuum_learned_domains_v1';
const TTL_OK = 7 * 24 * 60 * 60 * 1000;
const TTL_MISS = 60 * 60 * 1000;
const NET_TIMEOUT = 8000;

export type DiscSource = 'wikipedia' | 'huggingface' | 'domain';

export interface DiscoveredCompany {
  name: string;
  domain: string;
  website: string;
  description: string;
  logo: string | null;
  source: DiscSource;
  score: number;
}

interface Entry { at: number; rows: DiscoveredCompany[] }
type Cache = Record<string, Entry>;

let cache: Cache | null = null;
let learned: Record<string, string> | null = null;
const inflight = new Map<string, Promise<DiscoveredCompany[]>>();

/* ══════════ storage ══════════ */
function loadCache(): Cache {
  if (cache) return cache;
  try { cache = JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}') as Cache; } catch { cache = {}; }
  return cache!;
}
function saveCache(): void {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(loadCache())); } catch { /* quota */ }
}
function loadLearned(): Record<string, string> {
  if (learned) return learned;
  try { learned = JSON.parse(localStorage.getItem(LEARN_KEY) ?? '{}') as Record<string, string>; }
  catch { learned = {}; }
  return learned!;
}
function saveLearned(): void {
  try { localStorage.setItem(LEARN_KEY, JSON.stringify(loadLearned())); } catch { /* quota */ }
}

export function keyOf(t: string): string { return t.toLowerCase().replace(/[^a-z0-9]/g, ''); }

/** Token → official domain (persisted). Logo hunter isse use karta hai. */
export function learnDomain(token: string, domain: string): void {
  const k = keyOf(token); const d = domain.trim().toLowerCase();
  if (k.length < 2 || !d.includes('.')) return;
  const m = loadLearned();
  if (m[k] === d) return;
  m[k] = d; saveLearned();
}

export function learnedDomain(token: string): string | null {
  const k = keyOf(token);
  if (k.length < 2) return null;
  const m = loadLearned();
  if (m[k]) return m[k];
  for (const key of Object.keys(m)) {
    if (key.length >= 3 && (k.startsWith(key) || key.startsWith(k))) return m[key];
  }
  return null;
}

export function learnedDomains(tokens: string[]): string[] {
  const out: string[] = [];
  for (const t of tokens) { const d = learnedDomain(t); if (d && !out.includes(d)) out.push(d); }
  return out;
}

/* ══════════ net helpers ══════════ */
async function json(url: string, signal?: AbortSignal): Promise<unknown | null> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), NET_TIMEOUT);
  if (signal) {
    if (signal.aborted) ac.abort();
    else signal.addEventListener('abort', () => ac.abort(), { once: true });
  }
  try {
    const res = await fetch(url, { signal: ac.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; }
  finally { clearTimeout(timer); }
}

const SOCIAL = /(wikipedia|wikidata|wikimedia|facebook|twitter|x\.com|linkedin|instagram|youtube|github|crunchbase|bloomberg|reuters|nytimes|forbes|techcrunch|theverge|arxiv|doi\.org|archive\.org|google\.com\/search)/i;

function hostOf(u: string): string | null {
  try {
    const x = new URL(u.includes('://') ? u : 'https://' + u);
    const h = x.hostname.toLowerCase();
    if (!h.includes('.') || /^\d+\.\d+\.\d+\.\d+$/.test(h)) return null;
    return h;
  } catch { return null; }
}

const STRIP_SUB = /^(www|api|console|docs|platform|app|cloud|blog|shop|store|en|m)\./i;
function rootOf(host: string): string {
  let h = host, prev = '';
  while (prev !== h) { prev = h; h = h.replace(STRIP_SUB, ''); }
  return h;
}

/** Image load se domain existence verify (no CORS issue) */
function domainAlive(domain: string): Promise<boolean> {
  return new Promise(resolve => {
    const img = new Image();
    let done = false;
    const fin = (v: boolean): void => { if (done) return; done = true; img.onload = null; img.onerror = null; resolve(v); };
    const t = setTimeout(() => fin(false), 4500);
    img.referrerPolicy = 'no-referrer';
    img.onload = () => { clearTimeout(t); fin(img.naturalWidth >= 8); };
    img.onerror = () => { clearTimeout(t); fin(false); };
    img.src = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;
  });
}

/* ══════════ Wikipedia + Wikidata ══════════ */
interface WSearch { query?: { search?: Array<{ title?: string; pageid?: number; snippet?: string }> } }
interface WPage {
  title?: string;
  extract?: string;
  thumbnail?: { source?: string };
  pageprops?: { wikibase_item?: string };
  extlinks?: Array<{ '*'?: string; url?: string }>;
}
interface WQuery { query?: { pages?: Record<string, WPage> } }
interface WClaims { claims?: Record<string, Array<{ mainsnak?: { datavalue?: { value?: unknown } } }>> }

const WIKI = 'https://en.wikipedia.org/w/api.php';
const WDATA = 'https://www.wikidata.org/w/api.php';

async function officialFromWikidata(qid: string, signal?: AbortSignal): Promise<string | null> {
  const u = `${WDATA}?action=wbgetclaims&entity=${encodeURIComponent(qid)}&property=P856&format=json&origin=*`;
  const d = await json(u, signal) as WClaims | null;
  const arr = d?.claims?.P856;
  if (!Array.isArray(arr)) return null;
  for (const c of arr) {
    const v = c?.mainsnak?.datavalue?.value;
    if (typeof v === 'string') { const h = hostOf(v); if (h) return rootOf(h); }
  }
  return null;
}

function officialFromExtlinks(p: WPage): string | null {
  const links = p.extlinks ?? [];
  for (const l of links) {
    const u = typeof l === 'string' ? l : (l['*'] ?? l.url ?? '');
    if (!u || SOCIAL.test(u)) continue;
    const h = hostOf(u);
    if (h) return rootOf(h);
  }
  return null;
}

async function fromWikipedia(query: string, signal?: AbortSignal): Promise<DiscoveredCompany[]> {
  const s = await json(
    `${WIKI}?action=query&format=json&origin=*&list=search&srsearch=${encodeURIComponent(query)}&srlimit=5&srprop=snippet`,
    signal
  ) as WSearch | null;

  let hits = s?.query?.search ?? [];
  if (!hits.length) {
    const s2 = await json(
      `${WIKI}?action=query&format=json&origin=*&list=search&srsearch=${encodeURIComponent(query + ' company')}&srlimit=5&srprop=snippet`,
      signal
    ) as WSearch | null;
    hits = s2?.query?.search ?? [];
  }
  if (!hits.length) return [];

  const ids = hits.map(h => h.pageid).filter((x): x is number => typeof x === 'number').slice(0, 4);
  if (!ids.length) return [];

  const d = await json(
    `${WIKI}?action=query&format=json&origin=*&prop=extracts|pageimages|pageprops|extlinks`
    + `&exintro&explaintext&exsentences=2&pithumbsize=256&ellimit=60&pageids=${ids.join('|')}`,
    signal
  ) as WQuery | null;

  const pages = d?.query?.pages ?? {};
  const out: DiscoveredCompany[] = [];

  for (const id of ids) {
    const p = pages[String(id)];
    if (!p?.title) continue;

    let domain: string | null = null;
    const qid = p.pageprops?.wikibase_item;
    if (qid) domain = await officialFromWikidata(qid, signal);
    if (!domain) domain = officialFromExtlinks(p);
    if (!domain) continue;

    const desc = (p.extract ?? '').replace(/\s+/g, ' ').trim().slice(0, 180);
    out.push({
      name: p.title,
      domain,
      website: `https://${domain}`,
      description: desc || `${p.title} — official website`,
      logo: p.thumbnail?.source ?? null,
      source: 'wikipedia',
      score: 100 - out.length * 6,
    });
    learnDomain(p.title, domain);
  }
  return out;
}

/* ══════════ HuggingFace orgs ══════════ */
interface HFRow { id?: string; modelId?: string; author?: string; avatarUrl?: string }

async function fromHuggingFace(query: string, signal?: AbortSignal): Promise<DiscoveredCompany[]> {
  const d = await json(
    `https://huggingface.co/api/models?search=${encodeURIComponent(query)}&limit=24&full=true&sort=downloads&direction=-1`,
    signal
  );
  if (!Array.isArray(d)) return [];

  const seen = new Map<string, DiscoveredCompany>();
  for (const row of d as HFRow[]) {
    const id = row?.id ?? row?.modelId ?? '';
    const org = (row?.author ?? id.split('/')[0] ?? '').trim();
    if (!org || org.length < 2) continue;
    const k = keyOf(org);
    if (seen.has(k)) continue;
    const av = typeof row?.avatarUrl === 'string'
      ? (row.avatarUrl.startsWith('http') ? row.avatarUrl : `https://huggingface.co${row.avatarUrl}`)
      : `https://huggingface.co/${encodeURIComponent(org)}/avatar.png`;
    seen.set(k, {
      name: org,
      domain: 'huggingface.co',
      website: `https://huggingface.co/${encodeURIComponent(org)}`,
      description: `Hugging Face organisation · ${org}`,
      logo: av,
      source: 'huggingface',
      score: 70 - seen.size * 3,
    });
    if (seen.size >= 4) break;
  }
  return [...seen.values()];
}

/* ══════════ domain guess + verify ══════════ */
const TLDS = ['com', 'ai', 'io', 'co', 'dev', 'net', 'org'] as const;

async function fromDomainGuess(query: string, signal?: AbortSignal): Promise<DiscoveredCompany[]> {
  const slug = keyOf(query);
  if (slug.length < 3) return [];
  const cands = TLDS.map(t => `${slug}.${t}`);
  const checks = await Promise.all(cands.map(async d => ({ d, ok: await domainAlive(d) })));
  const win = checks.find(c => c.ok);
  if (!win || signal?.aborted) return [];
  learnDomain(query, win.d);
  return [{
    name: query.trim(),
    domain: win.d,
    website: `https://${win.d}`,
    description: `Official website · ${win.d}`,
    logo: null,
    source: 'domain',
    score: 40,
  }];
}

/* ══════════ public API ══════════ */
export async function discoverCompanies(query: string, signal?: AbortSignal): Promise<DiscoveredCompany[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const ck = keyOf(q);

  const e = loadCache()[ck];
  if (e && Date.now() - e.at < (e.rows.length ? TTL_OK : TTL_MISS)) return e.rows;

  const run = inflight.get(ck);
  if (run) return run;

  const job = (async (): Promise<DiscoveredCompany[]> => {
    const [wiki, hf] = await Promise.all([
      fromWikipedia(q, signal).catch(() => [] as DiscoveredCompany[]),
      fromHuggingFace(q, signal).catch(() => [] as DiscoveredCompany[]),
    ]);

    let rows = [...wiki, ...hf];
    if (!rows.length) rows = await fromDomainGuess(q, signal).catch(() => []);

    /* dedupe by domain+name */
    const seen = new Set<string>();
    rows = rows.filter(r => {
      const k = r.domain + '|' + keyOf(r.name);
      if (seen.has(k)) return false;
      seen.add(k); return true;
    }).sort((a, b) => b.score - a.score).slice(0, 6);

    for (const r of rows) if (r.source !== 'huggingface') learnDomain(r.name, r.domain);

    loadCache()[ck] = { at: Date.now(), rows };
    saveCache();
    return rows;
  })().finally(() => { inflight.delete(ck); });

  inflight.set(ck, job);
  return job;
}

/** Logo-hunter ke liye: naam se official domain (cache-first) */
export async function resolveOfficialDomain(name: string, signal?: AbortSignal): Promise<string | null> {
  const n = name.trim();
  if (n.length < 2) return null;
  const known = learnedDomain(n);
  if (known) return known;
  const rows = await discoverCompanies(n, signal);
  const best = rows.find(r => r.source === 'wikipedia') ?? rows.find(r => r.source === 'domain');
  return best?.domain ?? null;
}

/** "Find API key" — koi API nahi, sirf search link (unlimited) */
export function apiKeySearchUrl(name: string): string {
  return `https://duckduckgo.com/?q=${encodeURIComponent(name + ' API key console')}`;
}

export function clearDiscoveryCache(): void {
  cache = {}; learned = null; inflight.clear();
  try { localStorage.removeItem(CACHE_KEY); localStorage.removeItem(LEARN_KEY); } catch { /* ignore */ }
}