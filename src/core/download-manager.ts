/**
 * download-manager.ts — Chrome-style queue, deterministic controls
 * ✅ Cancel always available; deletes real bytes
 * ✅ Installed list verified against cache
 * ✅ Queue persisted across refresh
 */
import {
  loadModelCPU, pauseDownload, resumeDownload, cancelLoad,
  onLocalStateChange, getLocalState, removeModelFiles, clearAllCachedModels,
} from './local-ai';
import { hasModelCache, getModelCacheBytes, deleteModelCache } from './model-cache';

export type DownloadStatus = 'queued' | 'downloading' | 'paused' | 'done' | 'error' | 'cancelled';

export interface DownloadItem {
  id: string; name: string; url: string; sizeLabel: string;
  status: DownloadStatus; progress: number; loadedMB: number; totalMB: number;
  message: string; startedAt: number; finishedAt?: number;
}

export interface InstalledModel {
  id: string; name: string; url: string; sizeLabel: string; installedAt: number;
}

const INSTALLED_KEY = 'asuum_installed_models_v2';
const QUEUE_KEY = 'asuum_download_queue_v2';

let items: DownloadItem[] = [];
let installed: InstalledModel[] = [];
let runningId: string | null = null;
let runnerBusy = false;
let unsubState: (() => void) | null = null;
let bootDone = false;

let lastEmit = 0;
let pendingEmit: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T;
  } catch { /* ignore */ }
  return fallback;
}
function writeJSON(key: string, val: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* ignore */ }
}
function persistQueue(): void {
  const keep = items
    .filter(i => i.status !== 'cancelled')
    .slice(0, 30)
    .map(i => ({ ...i, status: (i.status === 'downloading' ? 'paused' : i.status) as DownloadStatus }));
  writeJSON(QUEUE_KEY, keep);
}
function persistInstalled(): void { writeJSON(INSTALLED_KEY, installed); }

function emit(force = false): void {
  const now = performance.now();
  if (!force && now - lastEmit < 110) {
    if (!pendingEmit) pendingEmit = setTimeout(() => { pendingEmit = null; emit(true); }, 110);
    return;
  }
  lastEmit = now;
  listeners.forEach(fn => { try { fn(); } catch { /* ignore */ } });
}

export function onDownloadsChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function getDownloads(): DownloadItem[] { return items.map(i => ({ ...i })); }
export function getInstalledModels(): InstalledModel[] { return installed.map(i => ({ ...i })); }
export function getItem(id: string): DownloadItem | null {
  const i = items.find(x => x.id === id);
  return i ? { ...i } : null;
}
export function hasActiveDownloads(): boolean {
  return items.some(i => i.status === 'downloading' || i.status === 'queued');
}
export function hasLiveItems(): boolean {
  return items.some(i => i.status === 'downloading' || i.status === 'queued' || i.status === 'paused');
}
export function getOverallProgress(): number {
  const live = items.filter(i => i.status === 'downloading' || i.status === 'queued' || i.status === 'paused');
  if (!live.length) return 0;
  return live.reduce((s, i) => s + (i.status === 'queued' ? 0 : i.progress), 0) / live.length;
}
export function isModelInstalled(id: string): boolean { return installed.some(m => m.id === id); }

function find(id: string): DownloadItem | undefined { return items.find(i => i.id === id); }

function patch(id: string, p: Partial<DownloadItem>, force = false): void {
  const it = find(id);
  if (!it) return;
  Object.assign(it, p);
  if (force) persistQueue();
  emit(force);
}

function parseMB(msg: string): { loaded: number; total: number } {
  const l = msg.match(/(\d+)\s*MB/);
  const t = msg.match(/\/\s*(\d+)\s*MB/);
  return { loaded: l ? parseInt(l[1], 10) : 0, total: t ? parseInt(t[1], 10) : 0 };
}

function markInstalled(item: DownloadItem): void {
  if (installed.some(m => m.id === item.id)) return;
  installed.unshift({
    id: item.id, name: item.name, url: item.url,
    sizeLabel: item.sizeLabel, installedAt: Date.now(),
  });
  persistInstalled();
}

async function runNext(): Promise<void> {
  if (runnerBusy || runningId) return;
  const next = items.find(i => i.status === 'queued');
  if (!next) return;

  runnerBusy = true;
  runningId = next.id;
  patch(next.id, { status: 'downloading', message: 'Starting…', startedAt: Date.now() }, true);

  if (unsubState) { unsubState(); unsubState = null; }
  unsubState = onLocalStateChange(s => {
    const it = find(next.id);
    if (!it || it.status === 'cancelled') return;
    if (s.modelUrl && s.modelUrl !== it.url) return;

    if (s.status === 'loading') {
      const { loaded, total } = parseMB(s.message);
      patch(next.id, {
        status: 'downloading',
        progress: Math.max(0, Math.min(0.995, s.progress)),
        loadedMB: loaded || it.loadedMB,
        totalMB: total || it.totalMB,
        message: s.message,
      });
    } else if (s.status === 'paused') {
      patch(next.id, { status: 'paused', message: 'Paused' }, true);
    }
  });

  try {
    await loadModelCPU(next.url);
    const it = find(next.id);
    const finalState = getLocalState();

    if (it && it.status !== 'cancelled') {
      if (finalState.status === 'ready') {
        const bytes = await getModelCacheBytes(it.url);
        const mb = bytes ? Math.round(bytes / 1048576) : (it.totalMB || it.loadedMB);
        patch(next.id, {
          status: 'done', progress: 1, message: 'Installed',
          loadedMB: mb, totalMB: mb, finishedAt: Date.now(),
        }, true);
        markInstalled(it);
      } else if (finalState.status === 'paused') {
        patch(next.id, { status: 'paused', message: 'Paused' }, true);
      } else if (finalState.status === 'cancelled') {
        patch(next.id, { status: 'cancelled', message: 'Cancelled' }, true);
      }
    }
  } catch (e) {
    const it = find(next.id);
    if (it && it.status !== 'cancelled' && it.status !== 'paused') {
      patch(next.id, { status: 'error', message: e instanceof Error ? e.message : String(e) }, true);
    }
  } finally {
    if (unsubState) { unsubState(); unsubState = null; }
    runningId = null;
    runnerBusy = false;
    persistQueue();
    emit(true);
    void runNext();
  }
}

export function enqueueDownload(model: { id: string; name: string; url: string; sizeLabel: string }): void {
  const ex = find(model.id);
  if (ex && (ex.status === 'downloading' || ex.status === 'queued')) return;
  if (ex && ex.status === 'paused') { void resumeItem(model.id); return; }

  const totalMB = parseInt(model.sizeLabel, 10) || 0;
  const item: DownloadItem = {
    id: model.id, name: model.name, url: model.url, sizeLabel: model.sizeLabel,
    status: 'queued', progress: 0, loadedMB: 0, totalMB,
    message: 'Queued', startedAt: Date.now(),
  };
  items = [item, ...items.filter(i => i.id !== model.id)];
  persistQueue();
  emit(true);
  void runNext();
}

export async function pauseItem(id: string): Promise<void> {
  const it = find(id);
  if (!it) return;
  if (it.status === 'queued') { patch(id, { status: 'paused', message: 'Paused (queued)' }, true); return; }
  if (it.status !== 'downloading') return;
  patch(id, { status: 'paused', message: 'Pausing…' }, true);
  await pauseDownload();
  patch(id, { status: 'paused', message: 'Paused' }, true);
}

export async function resumeItem(id: string): Promise<void> {
  const it = find(id);
  if (!it || it.status !== 'paused') return;

  if (runningId === id) {
    patch(id, { status: 'downloading', message: 'Resuming…' }, true);
    try { await resumeDownload(); }
    catch (e) { patch(id, { status: 'error', message: e instanceof Error ? e.message : String(e) }, true); }
    return;
  }
  patch(id, { status: 'queued', message: 'Queued' }, true);
  void runNext();
}

export async function cancelItem(id: string): Promise<void> {
  const it = find(id);
  if (!it) return;
  const wasRunning = runningId === id;

  patch(id, { status: 'cancelled', message: 'Cancelling…' }, true);

  if (wasRunning) {
    try { await cancelLoad(true); } catch { /* ignore */ }
    runningId = null; runnerBusy = false;
  } else {
    try { await deleteModelCache(it.url); } catch { /* ignore */ }
  }

  installed = installed.filter(m => m.id !== id);
  persistInstalled();

  patch(id, { status: 'cancelled', message: 'Cancelled', progress: 0, loadedMB: 0 }, true);
  items = items.filter(i => i.id !== id);
  persistQueue();
  emit(true);
  void runNext();
}

export function retryItem(id: string): void {
  const it = find(id);
  if (!it) return;
  patch(id, { status: 'queued', progress: 0, loadedMB: 0, message: 'Queued', finishedAt: undefined }, true);
  void runNext();
}

export function dismissItem(id: string): void {
  const it = find(id);
  if (it && (it.status === 'downloading' || it.status === 'queued' || it.status === 'paused')) return;
  items = items.filter(i => i.id !== id);
  persistQueue();
  emit(true);
}

export function clearFinished(): void {
  items = items.filter(i => i.status === 'downloading' || i.status === 'queued' || i.status === 'paused');
  persistQueue();
  emit(true);
}

export async function removeInstalled(id: string): Promise<void> {
  const rec = installed.find(m => m.id === id);
  const it = find(id);
  const url = rec?.url ?? it?.url;

  if (runningId === id) {
    try { await cancelLoad(false); } catch { /* ignore */ }
    runningId = null; runnerBusy = false;
  }
  if (url) { try { await removeModelFiles(url); } catch { /* ignore */ } }

  installed = installed.filter(m => m.id !== id);
  persistInstalled();
  items = items.filter(i => i.id !== id);
  persistQueue();
  emit(true);
  void runNext();
}

export async function clearEverything(): Promise<number> {
  try { await cancelLoad(false); } catch { /* ignore */ }
  runningId = null; runnerBusy = false;
  const n = await clearAllCachedModels();
  items = []; installed = [];
  persistQueue(); persistInstalled();
  emit(true);
  return n;
}

export async function initDownloadManager(): Promise<void> {
  if (bootDone) return;
  bootDone = true;

  items = readJSON<DownloadItem[]>(QUEUE_KEY, []);
  installed = readJSON<InstalledModel[]>(INSTALLED_KEY, []);

  items = items.map(i => i.status === 'downloading'
    ? { ...i, status: 'paused' as DownloadStatus, message: 'Paused' }
    : i);

  const verified: InstalledModel[] = [];
  for (const m of installed) {
    try { if (await hasModelCache(m.url)) verified.push(m); } catch { /* drop */ }
  }
  installed = verified;

  persistInstalled();
  persistQueue();
  emit(true);
}