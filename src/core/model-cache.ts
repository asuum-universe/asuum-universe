/**
 * model-cache.ts — Exact per-URL cache control for GGUF models
 * ✅ Own Cache Storage bucket (predictable keys = exact deletion)
 * ✅ MODEL_BUCKET + readCachedBlob exported (used by local-ai)
 * ✅ Streaming download with progress + abort support
 * ✅ Partial/corrupt entry detection & self-healing
 * ✅ deleteModelCache(url) — truly removes bytes (own + foreign buckets)
 * ✅ clearAllModelCaches() — caches + model-related IndexedDB
 * ✅ Strict TypeScript clean (no `any`, no unsafe casts)
 */

/* ============================================================
   CONSTANTS
   ============================================================ */
export const MODEL_BUCKET = 'asuum-models-v1';
const META_KEY = 'asuum_model_cache_meta_v1';
const MIME = 'application/octet-stream';

/** Buckets that belong to model runtimes — safe to purge on "clear all". */
const FOREIGN_BUCKET_HINT = /wllama|web-?llm|mlc|asuum|gguf|transformers/i;
/** IndexedDB names created by model runtimes. */
const FOREIGN_DB_HINT = /wllama|web-?llm|mlc|asuum|gguf/i;

/* ============================================================
   TYPES
   ============================================================ */
interface CacheMetaEntry {
  bytes: number;
  storedAt: number;
  complete: boolean;
}
type CacheMeta = Record<string, CacheMetaEntry>;

export interface ModelCacheInfo {
  url: string;
  present: boolean;
  bytes: number;
  storedAt: number | null;
  complete: boolean;
}

export interface CacheUsage {
  modelBytes: number;
  entries: number;
  quota: number;
  usage: number;
}

/* ============================================================
   META (localStorage) — size hints + completeness flags
   ============================================================ */
function readMeta(): CacheMeta {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === 'object') return parsed as CacheMeta;
    }
  } catch { /* ignore corrupt meta */ }
  return {};
}

function writeMeta(meta: CacheMeta): void {
  try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch { /* storage full/blocked */ }
}

function setMeta(url: string, entry: CacheMetaEntry): void {
  const meta = readMeta();
  meta[url] = entry;
  writeMeta(meta);
}

function dropMeta(url: string): void {
  const meta = readMeta();
  if (url in meta) { delete meta[url]; writeMeta(meta); }
}

/* ============================================================
   BUCKET ACCESS
   ============================================================ */
function cacheAvailable(): boolean {
  return typeof caches !== 'undefined';
}

async function openBucket(): Promise<Cache | null> {
  if (!cacheAvailable()) return null;
  try { return await caches.open(MODEL_BUCKET); } catch { return null; }
}

function fileNameOf(url: string): string {
  const clean = url.split('?')[0].split('#')[0];
  return clean.split('/').pop() ?? '';
}

function abortError(): DOMException {
  return new DOMException('Aborted', 'AbortError');
}

/* ============================================================
   DOWNLOAD → CACHE (streaming, abortable, resumable-by-cache)
   ============================================================ */
/**
 * Fetch a model into our own bucket.
 * - If a COMPLETE entry exists, it's reused instantly (no network).
 * - If a PARTIAL/corrupt entry exists, it's dropped and re-downloaded.
 * - Aborting leaves NO partial entry behind (clean cancel).
 */
export async function fetchModelToCache(
  url: string,
  onProgress: (loaded: number, total: number) => void,
  signal?: AbortSignal
): Promise<void> {
  const cache = await openBucket();
  if (!cache) throw new Error('Cache Storage unavailable in this browser');

  if (signal?.aborted) throw abortError();

  // Reuse only if we previously marked it complete AND bytes are really there
  const meta = readMeta()[url];
  const existing = await cache.match(url);
  if (existing) {
    const blob = await existing.blob();
    const complete = meta?.complete === true && blob.size > 0;
    if (complete) {
      onProgress(blob.size, blob.size);
      return;
    }
    // Partial / unknown leftovers → remove so we start clean
    try { await cache.delete(url); } catch { /* ignore */ }
    dropMeta(url);
  }

  const res = await fetch(url, { signal, cache: 'no-store' });
  if (!res.ok) throw new Error(`Download failed: HTTP ${res.status}`);

  const headerTotal = Number(res.headers.get('content-length') ?? 0);
  const total = Number.isFinite(headerTotal) && headerTotal > 0 ? headerTotal : 0;
  const reader = res.body?.getReader();

  let blob: Blob;

  if (reader) {
    const parts: ArrayBuffer[] = [];
    let loaded = 0;
    try {
      for (;;) {
        if (signal?.aborted) throw abortError();
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;

        // Copy into a standalone ArrayBuffer (safe for Blob + no detached views)
        const copy = new ArrayBuffer(value.byteLength);
        new Uint8Array(copy).set(value);
        parts.push(copy);

        loaded += value.byteLength;
        onProgress(loaded, total || loaded);
      }
    } catch (err) {
      try { await reader.cancel(); } catch { /* ignore */ }
      throw err;
    } finally {
      try { reader.releaseLock(); } catch { /* ignore */ }
    }

    if (signal?.aborted) throw abortError();
    blob = new Blob(parts, { type: MIME });
  } else {
    blob = await res.blob();
    onProgress(blob.size, blob.size);
  }

  if (signal?.aborted) throw abortError();
  if (blob.size === 0) throw new Error('Downloaded file is empty');

  // Integrity check when server told us the size
  if (total > 0 && blob.size !== total) {
    throw new Error(`Incomplete download: got ${blob.size} of ${total} bytes`);
  }

  await cache.put(url, new Response(blob, {
    headers: { 'content-type': MIME, 'content-length': String(blob.size) },
  }));

  setMeta(url, { bytes: blob.size, storedAt: Date.now(), complete: true });
}

/* ============================================================
   READ
   ============================================================ */
/** Blob for engine loading (local-ai creates an object URL from this). */
export async function readCachedBlob(url: string): Promise<Blob | null> {
  const cache = await openBucket();
  if (!cache) return null;
  try {
    const res = await cache.match(url);
    if (!res) return null;
    const blob = await res.blob();
    return blob.size > 0 ? blob : null;
  } catch { return null; }
}

/** True only when a COMPLETE, non-empty entry exists. */
export async function hasModelCache(url: string): Promise<boolean> {
  const cache = await openBucket();
  if (!cache) return false;
  try {
    const res = await cache.match(url);
    if (!res) return false;
    const blob = await res.blob();
    if (blob.size === 0) return false;
    const meta = readMeta()[url];
    // No meta (older build) → trust bytes; with meta → require complete flag
    return meta ? meta.complete === true : true;
  } catch { return false; }
}

export async function getModelCacheBytes(url: string): Promise<number> {
  const blob = await readCachedBlob(url);
  if (blob) return blob.size;
  return readMeta()[url]?.bytes ?? 0;
}

/** Full inspection — useful for UI badges / debugging. */
export async function inspectModelCache(url: string): Promise<ModelCacheInfo> {
  const meta = readMeta()[url];
  const blob = await readCachedBlob(url);
  return {
    url,
    present: !!blob,
    bytes: blob?.size ?? meta?.bytes ?? 0,
    storedAt: meta?.storedAt ?? null,
    complete: !!blob && (meta ? meta.complete === true : true),
  };
}

/** Every URL currently held in our bucket. */
export async function listCachedModels(): Promise<ModelCacheInfo[]> {
  const cache = await openBucket();
  if (!cache) return [];
  const out: ModelCacheInfo[] = [];
  try {
    const meta = readMeta();
    const keys = await cache.keys();
    for (const req of keys) {
      const res = await cache.match(req);
      const size = res ? (await res.blob()).size : 0;
      const m = meta[req.url];
      out.push({
        url: req.url,
        present: size > 0,
        bytes: size || m?.bytes || 0,
        storedAt: m?.storedAt ?? null,
        complete: size > 0 && (m ? m.complete === true : true),
      });
    }
  } catch { /* ignore */ }
  return out;
}

/* ============================================================
   DELETE — exact URL, plus foreign buckets holding same file
   ============================================================ */
export async function deleteModelCache(url: string): Promise<number> {
  let removed = 0;
  const fileName = fileNameOf(url);

  // 1) Our bucket — exact key
  const cache = await openBucket();
  if (cache) {
    try { if (await cache.delete(url)) removed += 1; } catch { /* ignore */ }
    // Also try ignoring query/vary differences
    try {
      if (await cache.delete(url, { ignoreSearch: true, ignoreVary: true })) removed += 1;
    } catch { /* ignore */ }
  }

  // 2) Foreign buckets (wllama / webllm / older builds)
  if (cacheAvailable()) {
    try {
      const names = await caches.keys();
      for (const name of names) {
        if (name === MODEL_BUCKET) continue;
        if (!FOREIGN_BUCKET_HINT.test(name)) continue;
        try {
          const c = await caches.open(name);
          const keys = await c.keys();
          for (const req of keys) {
            const sameUrl = req.url === url;
            const sameFile = fileName.length > 6 && req.url.includes(fileName);
            if (sameUrl || sameFile) {
              if (await c.delete(req)) removed += 1;
            }
          }
        } catch { /* ignore bucket */ }
      }
    } catch { /* ignore */ }
  }

  dropMeta(url);
  return removed;
}

/** Delete several models in one go. */
export async function deleteManyModelCaches(urls: string[]): Promise<number> {
  let total = 0;
  for (const u of urls) {
    try { total += await deleteModelCache(u); } catch { /* ignore */ }
  }
  return total;
}

/* ============================================================
   CLEAR ALL — caches + model IndexedDB
   ============================================================ */
export async function clearAllModelCaches(): Promise<number> {
  let removed = 0;

  if (cacheAvailable()) {
    try {
      const names = await caches.keys();
      for (const name of names) {
        const isOurs = name === MODEL_BUCKET;
        const isModelish = FOREIGN_BUCKET_HINT.test(name);
        if (!isOurs && !isModelish) continue;
        try {
          const c = await caches.open(name);
          const keys = await c.keys();
          removed += keys.length;
          await caches.delete(name);
        } catch { /* ignore bucket */ }
      }
    } catch { /* ignore */ }
  }

  try {
    if (typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function') {
      const dbs = await indexedDB.databases();
      for (const db of dbs) {
        const name = db.name;
        if (!name || !FOREIGN_DB_HINT.test(name)) continue;
        try {
          await new Promise<void>(resolve => {
            const req = indexedDB.deleteDatabase(name);
            req.onsuccess = () => resolve();
            req.onerror = () => resolve();
            req.onblocked = () => resolve();
          });
          removed += 1;
        } catch { /* ignore db */ }
      }
    }
  } catch { /* ignore */ }

  writeMeta({});
  return removed;
}

/* ============================================================
   USAGE / MAINTENANCE
   ============================================================ */
export async function totalCachedBytes(): Promise<number> {
  const cache = await openBucket();
  if (!cache) return 0;
  let sum = 0;
  try {
    const keys = await cache.keys();
    for (const req of keys) {
      const res = await cache.match(req);
      if (res) sum += (await res.blob()).size;
    }
  } catch { /* ignore */ }
  return sum;
}

export async function getCacheUsage(): Promise<CacheUsage> {
  const list = await listCachedModels();
  const modelBytes = list.reduce((s, i) => s + i.bytes, 0);
  let quota = 0;
  let usage = 0;
  try {
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      quota = est.quota ?? 0;
      usage = est.usage ?? 0;
    }
  } catch { /* ignore */ }
  return { modelBytes, entries: list.length, quota, usage };
}

/** Drop entries whose bytes vanished or were never completed. */
export async function pruneIncompleteCache(): Promise<number> {
  const cache = await openBucket();
  if (!cache) return 0;
  let dropped = 0;
  const meta = readMeta();
  try {
    const keys = await cache.keys();
    for (const req of keys) {
      const res = await cache.match(req);
      const size = res ? (await res.blob()).size : 0;
      const m = meta[req.url];
      const bad = size === 0 || (m ? m.complete !== true : false);
      if (bad) {
        try { await cache.delete(req); dropped += 1; } catch { /* ignore */ }
        dropMeta(req.url);
      }
    }
  } catch { /* ignore */ }
  return dropped;
}

/** Ask browser to keep our model bytes (best-effort, no prompt). */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch { /* ignore */ }
  return false;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1073741824) return `${(bytes / 1048576).toFixed(0)} MB`;
  return `${(bytes / 1073741824).toFixed(2)} GB`;
}