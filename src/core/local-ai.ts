/**
 * local-ai.ts — UNIVERSE FILE (Strict-TS + Cache-First + Abort-Safe)
 * ✅ MODEL_BUCKET + readCachedBlob exported for download-manager
 * ✅ Cache-first loading via model-cache (delete = real byte removal)
 * ✅ Generation guard prevents stale progress callbacks
 * ✅ pause / resume / cancelLoad — deterministic state transitions
 * ✅ Device checkpoint + re-analyze + device-aware HF search
 */
import { Wllama } from '@wllama/wllama';
import wasmFromCdn from '@wllama/wllama/esm/wasm-from-cdn.js';
import {
  fetchModelToCache, hasModelCache, deleteModelCache,
  clearAllModelCaches, readCachedBlob, MODEL_BUCKET,
} from './model-cache';

/* ============================================================
   TYPES
   ============================================================ */
export type EngineType = 'gpu-webllm' | 'cpu-wllama' | 'external' | null;
export type EngineStatus = 'idle' | 'loading' | 'paused' | 'ready' | 'generating' | 'error' | 'cancelled';

export interface DeviceProfile {
  ramGB: number;
  threads: number;
  hasWebGPU: boolean;
  hasF16: boolean;
  gpuTier: 'high' | 'medium' | 'low' | 'none';
  maxBrowserModelMB: number;
  analyzedAt: number;
}

export interface LocalState {
  status: EngineStatus;
  engine: EngineType;
  modelId: string | null;
  modelUrl: string | null;
  progress: number;
  message: string;
  mode: string | null;
  error: string | null;
  externalUrl?: string;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ModelInfo {
  id: string;
  name: string;
  size: string;
  params: string;
  description: string;
  url?: string;
  webllmId?: string;
  recommended?: boolean;
  deviceRecommended?: boolean;
  vramMB?: number;
  engines: Array<'gpu-webllm' | 'cpu-wllama' | 'external'>;
}

export interface GpuCaps {
  webgpu: boolean;
  adapter: boolean;
  f16: boolean;
}

export interface HFSearchResult {
  id: string;
  name: string;
  author: string;
  downloads: number;
  likes: number;
  tags: string[];
  sizeBytes: number;
  sizeLabel: string;
  canRunInBrowser: boolean;
  ggufUrl: string | null;
  recommendation: 'web' | 'native' | 'too-large';
  deviceScore: number;
  deviceLabel: string;
}

interface StreamChunk {
  choices: Array<{ delta?: { content?: string | null } }>;
}

/* ============================================================
   NAVIGATOR / GPU TYPING (no `any`)
   ============================================================ */
interface AdapterLike {
  features: { has(f: string): boolean };
}
interface NavInfo {
  deviceMemory?: number;
  hardwareConcurrency?: number;
  gpu?: { requestAdapter(): Promise<AdapterLike | null> };
}

function navInfo(): NavInfo {
  return navigator as unknown as NavInfo;
}

/* ============================================================
   MODULE STATE (declared before first use)
   ============================================================ */
const CHECKPOINT_KEY = 'asuum_device_checkpoint_v1';

let capsCache: GpuCaps | null = null;

const state: LocalState = {
  status: 'idle',
  engine: null,
  modelId: null,
  modelUrl: null,
  progress: 0,
  message: '',
  mode: null,
  error: null,
};

let wllama: Wllama | null = null;
let externalUrl: string | null = null;
let genAbort: AbortController | null = null;

// Load-session bookkeeping
let loadAbort: AbortController | null = null;
let loadGen = 0;
let pausedUrl: string | null = null;
let cancelledFlag = false;

const listeners = new Set<(s: LocalState) => void>();

function emit(): void {
  const snap = { ...state };
  listeners.forEach(fn => {
    try { fn(snap); } catch { /* ignore listener errors */ }
  });
}

export function onLocalStateChange(fn: (s: LocalState) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function getLocalState(): LocalState { return { ...state }; }

export function isLocalReady(): boolean {
  return state.status === 'ready' && (wllama !== null || externalUrl !== null);
}

export function getPausedUrl(): string | null { return pausedUrl; }

function resetState(status: EngineStatus = 'idle'): void {
  state.status = status;
  state.engine = null;
  state.modelId = null;
  state.modelUrl = null;
  state.progress = 0;
  state.message = '';
  state.mode = null;
  state.error = null;
  state.externalUrl = undefined;
}

async function killWorker(): Promise<void> {
  const w = wllama;
  wllama = null;
  if (w) {
    try { await w.exit(); } catch { /* ignore exit errors */ }
  }
}

function errText(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === 'string') return e;
  try { return JSON.stringify(e); } catch { return 'Unknown error'; }
}

function errName(e: unknown): string {
  return e instanceof Error ? e.name : '';
}

/* ============================================================
   DEVICE CHECKPOINT
   ============================================================ */
export async function analyzeDevice(): Promise<DeviceProfile> {
  const nav = navInfo();
  const ram = nav.deviceMemory ?? 4;
  const threads = nav.hardwareConcurrency ?? 2;
  let hasWebGPU = false;
  let hasF16 = false;
  let gpuTier: DeviceProfile['gpuTier'] = 'none';

  if (nav.gpu) {
    try {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter) {
        hasWebGPU = true;
        try { hasF16 = adapter.features.has('shader-f16'); } catch { hasF16 = false; }
        gpuTier = hasF16 ? 'high' : 'medium';
      }
    } catch { /* ignore adapter errors */ }
  }

  let maxMB = 500;
  if (ram >= 16 && gpuTier === 'high') maxMB = 4000;
  else if (ram >= 8 && hasWebGPU) maxMB = 2000;
  else if (ram >= 8) maxMB = 1200;
  else if (ram >= 4) maxMB = 600;

  const profile: DeviceProfile = {
    ramGB: ram, threads, hasWebGPU, hasF16, gpuTier,
    maxBrowserModelMB: maxMB, analyzedAt: Date.now(),
  };

  try { localStorage.setItem(CHECKPOINT_KEY, JSON.stringify(profile)); } catch { /* ignore */ }
  return profile;
}

export function getSavedCheckpoint(): DeviceProfile | null {
  try {
    const raw = localStorage.getItem(CHECKPOINT_KEY);
    if (raw) return JSON.parse(raw) as DeviceProfile;
  } catch { /* ignore */ }
  return null;
}

export async function getOrAnalyzeDevice(): Promise<DeviceProfile> {
  const saved = getSavedCheckpoint();
  if (saved && Date.now() - saved.analyzedAt < 7 * 24 * 60 * 60 * 1000) return saved;
  return analyzeDevice();
}

export async function reAnalyzeDevice(): Promise<DeviceProfile> {
  capsCache = null;
  return analyzeDevice();
}

export async function getModelsWithDeviceRecs(): Promise<ModelInfo[]> {
  const p = await getOrAnalyzeDevice();
  return LOCAL_MODELS.map(m => {
    const sizeMB = parseInt(m.size, 10) || 9999;
    const fits = sizeMB <= p.maxBrowserModelMB;
    return { ...m, deviceRecommended: fits && sizeMB > p.maxBrowserModelMB * 0.4 };
  });
}

/* ============================================================
   GPU CAPS
   ============================================================ */
export async function detectGpuCaps(): Promise<GpuCaps> {
  if (capsCache) return capsCache;
  const p = await getOrAnalyzeDevice();
  capsCache = { webgpu: p.hasWebGPU, adapter: p.hasWebGPU, f16: p.hasF16 };
  return capsCache;
}

export function cachedCaps(): GpuCaps {
  return capsCache ?? { webgpu: false, adapter: false, f16: false };
}

export function deviceSummary(): string {
  const p = getSavedCheckpoint();
  if (!p) return 'Analyzing device...';
  return `RAM ${p.ramGB}GB · ${p.threads}T · GPU ${p.gpuTier.toUpperCase()} · Max ${p.maxBrowserModelMB}MB`;
}

export async function detectBestEngine(): Promise<EngineType> {
  const p = await getOrAnalyzeDevice();
  return p.hasWebGPU && p.hasF16 ? 'gpu-webllm' : 'cpu-wllama';
}

/* ============================================================
   CATALOG
   ============================================================ */
export const LOCAL_MODELS: ModelInfo[] = [
  {
    id: 'smollm-135m', name: 'SmolLM2 135M', size: '70 MB', params: '135M',
    description: 'Ultra-light, fastest. Best for 2-4GB RAM devices.',
    url: 'https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/main/SmolLM2-135M-Instruct-Q4_K_M.gguf',
    webllmId: 'SmolLM2-135M-Instruct-q4f16_1-MLC',
    recommended: true, engines: ['gpu-webllm', 'cpu-wllama', 'external'],
  },
  {
    id: 'smollm-360m', name: 'SmolLM2 360M', size: '258 MB', params: '360M',
    description: 'Balanced quality. Good for 4GB+ RAM with fast CPU.',
    url: 'https://huggingface.co/bartowski/SmolLM2-360M-Instruct-GGUF/resolve/main/SmolLM2-360M-Instruct-Q4_K_M.gguf',
    webllmId: 'SmolLM2-360M-Instruct-q4f32_1-MLC',
    engines: ['gpu-webllm', 'cpu-wllama', 'external'],
  },
  {
    id: 'tinyllama-1.1b', name: 'TinyLlama 1.1B', size: '669 MB', params: '1.1B',
    description: 'Better quality. Requires 6GB+ RAM, 4+ threads.',
    url: 'https://huggingface.co/TheBloke/TinyLlama-1.1B-Chat-v1.0-GGUF/resolve/main/tinyllama-1.1b-chat-v1.0.Q4_K_M.gguf',
    webllmId: 'TinyLlama-1.1B-Chat-v1.0-q4f16_1-MLC-1k',
    engines: ['gpu-webllm', 'cpu-wllama', 'external'],
  },
  {
    id: 'qwen-0.5b', name: 'Qwen 2.5 0.5B', size: '386 MB', params: '0.5B',
    description: 'Strong reasoning. Requires 4GB+ RAM.',
    url: 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf',
    webllmId: 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC',
    engines: ['gpu-webllm', 'cpu-wllama', 'external'],
  },
];

export function getModel(id: string): ModelInfo | undefined {
  return LOCAL_MODELS.find(m => m.id === id);
}

export function getDefaultModel(): ModelInfo {
  return LOCAL_MODELS.find(m => m.recommended) ?? LOCAL_MODELS[0];
}

export function resolveModelUrl(idOrUrl: string): string {
  return LOCAL_MODELS.find(m => m.id === idOrUrl)?.url ?? idOrUrl;
}

/* ============================================================
   HF SEARCH
   ============================================================ */
const WEB_MAX_BYTES = 2 * 1024 * 1024 * 1024;
const NATIVE_MAX_BYTES = 20 * 1024 * 1024 * 1024;

function formatBytes(b: number): string {
  if (b < 1024) return `${b} B`;
  if (b < 1048576) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1073741824) return `${(b / 1048576).toFixed(0)} MB`;
  return `${(b / 1073741824).toFixed(1)} GB`;
}

function getRecommendation(b: number): 'web' | 'native' | 'too-large' {
  if (b <= WEB_MAX_BYTES) return 'web';
  if (b <= NATIVE_MAX_BYTES) return 'native';
  return 'too-large';
}

function scoreModelForDevice(bytes: number, p: DeviceProfile): { score: number; label: string } {
  const mb = bytes / 1048576;
  const max = p.maxBrowserModelMB;
  if (mb <= max * 0.7) return { score: 2, label: 'Fits your device perfectly' };
  if (mb <= max) return { score: 1, label: 'Fits but may be slow' };
  if (mb <= max * 1.5) return { score: 0, label: 'Likely too large for browser' };
  return { score: 0, label: 'Needs Desktop App' };
}

interface HFFile { rfilename: string; size?: number }
interface HFModel {
  id: string; author?: string; downloads?: number; likes?: number;
  tags?: string[]; siblings?: HFFile[];
}

export async function searchHFModels(query: string, limit = 12): Promise<HFSearchResult[]> {
  if (!query || query.trim().length < 2) return [];
  const q = `${query.trim()} GGUF`;
  const endpoint = `https://huggingface.co/api/models?search=${encodeURIComponent(q)}&sort=downloads&direction=-1&limit=${limit}&full=true`;

  try {
    const res = await fetch(endpoint);
    if (!res.ok) throw new Error(`HF API ${res.status}`);
    const data = (await res.json()) as HFModel[];
    const profile = await getOrAnalyzeDevice();
    const out: HFSearchResult[] = [];

    for (const m of data) {
      const files = (m.siblings ?? [])
        .filter(f => f.rfilename.endsWith('.gguf'))
        .sort((a, b) => (b.size ?? 0) - (a.size ?? 0));
      if (!files.length) continue;

      const pick = files.find(f => /Q4_K_M|Q5_K_M/i.test(f.rfilename)) ?? files[0];
      const bytes = pick.size ?? 0;
      const { score, label } = scoreModelForDevice(bytes, profile);

      out.push({
        id: m.id,
        name: m.id.split('/').pop() ?? m.id,
        author: m.author ?? 'unknown',
        downloads: m.downloads ?? 0,
        likes: m.likes ?? 0,
        tags: m.tags ?? [],
        sizeBytes: bytes,
        sizeLabel: formatBytes(bytes),
        canRunInBrowser: bytes <= WEB_MAX_BYTES,
        ggufUrl: `https://huggingface.co/${m.id}/resolve/main/${pick.rfilename}`,
        recommendation: getRecommendation(bytes),
        deviceScore: score,
        deviceLabel: label,
      });
    }

    out.sort((a, b) => (b.deviceScore - a.deviceScore) || (b.downloads - a.downloads));
    return out;
  } catch (err) {
    console.error('HF search failed:', errText(err));
    return [];
  }
}

/* ============================================================
   LOAD — cache-first, abort-aware, generation-guarded
   ============================================================ */
export async function loadModelCPU(modelIdOrUrl?: string): Promise<void> {
  if (state.status === 'loading') throw new Error('Already loading.');

  const url = modelIdOrUrl ? resolveModelUrl(modelIdOrUrl) : (getDefaultModel().url ?? '');
  if (!url) throw new Error('No model URL provided.');

  const known = LOCAL_MODELS.find(m => m.url === url);
  const name = known?.name ?? (url.split('/').pop() ?? 'model.gguf');

  // Fresh session token
  loadGen += 1;
  const myGen = loadGen;
  cancelledFlag = false;
  loadAbort = new AbortController();
  const signal = loadAbort.signal;

  await killWorker();
  externalUrl = null;

  state.status = 'loading';
  state.engine = 'cpu-wllama';
  state.modelId = name;
  state.modelUrl = url;
  state.progress = 0;
  state.message = 'Preparing…';
  state.error = null;
  pausedUrl = url;
  emit();
  document.body.classList.add('local-model-loading');

  const alive = (): boolean => myGen === loadGen && !cancelledFlag && !signal.aborted;

  try {
    // 1) Ensure bytes are in our cache bucket
    const cached = await hasModelCache(url);
    if (!alive()) throw new DOMException('Aborted', 'AbortError');

    if (!cached) {
      state.message = 'Downloading…';
      emit();
      await fetchModelToCache(url, (loaded: number, total: number) => {
        if (!alive()) return;
        state.progress = total > 0 ? Math.min(0.98, loaded / total) : 0;
        state.message = `Downloading ${Math.round(loaded / 1048576)}MB / ${Math.round((total || loaded) / 1048576)}MB`;
        emit();
      }, signal);
    } else {
      state.progress = 0.98;
      state.message = 'Loading from device storage…';
      emit();
    }

    if (!alive()) throw new DOMException('Aborted', 'AbortError');

    // 2) Read blob from cache → hand to wllama via object URL
    const blob = await readCachedBlob(url);
    if (!blob) throw new Error('Cached model missing after download');
    if (!alive()) throw new DOMException('Aborted', 'AbortError');

    const blobUrl = URL.createObjectURL(blob);
    const cores = navigator.hardwareConcurrency || 1;
    const mode = cores > 1 ? 'cpu-multi' : 'cpu-single';

    const instance = new Wllama(wasmFromCdn, { parallelDownloads: 1, allowOffline: true });
    wllama = instance;

    try {
      state.message = 'Initializing engine…';
      emit();
      await instance.loadModelFromUrl(blobUrl, {
        n_ctx: 2048,
        n_threads: mode === 'cpu-multi' ? Math.min(cores, 4) : 1,
        progressCallback: ({ loaded, total }: { loaded: number; total: number }) => {
          if (!alive()) return;
          const frac = total > 0 ? loaded / total : 1;
          state.progress = 0.98 + frac * 0.02;
          state.message = 'Initializing engine…';
          emit();
        },
      });
    } finally {
      URL.revokeObjectURL(blobUrl);
    }

    if (!alive()) throw new DOMException('Aborted', 'AbortError');

    state.status = 'ready';
    state.progress = 1;
    state.message = `Ready (${mode}, ${cores} threads)`;
    state.mode = mode;
    pausedUrl = null;
    emit();
    document.body.classList.remove('local-model-loading');
  } catch (err: unknown) {
    document.body.classList.remove('local-model-loading');

    // Superseded by newer session — stay silent
    if (myGen !== loadGen) return;

    const msg = errText(err);
    const aborted = cancelledFlag || signal.aborted || errName(err) === 'AbortError' || /abort/i.test(msg);

    await killWorker();

    if (aborted) {
      if (cancelledFlag) {
        resetState('cancelled');
        state.message = 'Cancelled';
        pausedUrl = null;
      } else {
        state.status = 'paused';
        state.message = 'Paused';
        state.modelUrl = url;
        state.modelId = name;
        pausedUrl = url;
      }
      emit();
      return;
    }

    state.status = 'error';
    state.error = msg;
    state.message = 'Load failed';
    pausedUrl = null;
    emit();
    throw err instanceof Error ? err : new Error(msg);
  }
}

/* ============================================================
   PAUSE / RESUME / CANCEL
   ============================================================ */
export async function pauseDownload(): Promise<void> {
  if (state.status !== 'loading') return;
  pausedUrl = state.modelUrl ?? pausedUrl;
  loadAbort?.abort();
  loadGen += 1; // invalidate all pending callbacks immediately
  await killWorker();
  state.status = 'paused';
  state.message = 'Paused';
  emit();
  document.body.classList.remove('local-model-loading');
}

export async function resumeDownload(): Promise<void> {
  if (state.status !== 'paused' || !pausedUrl) return;
  const url = pausedUrl;
  state.status = 'idle'; // allow loadModelCPU to start fresh
  emit();
  await loadModelCPU(url);
}

/** Hard stop + optional byte deletion. Used by tray Cancel & model Remove. */
export async function cancelLoad(deleteBytes = true): Promise<void> {
  const url = state.modelUrl ?? pausedUrl;
  cancelledFlag = true;
  loadAbort?.abort();
  loadGen += 1;
  await killWorker();
  if (deleteBytes && url) {
    try { await deleteModelCache(url); } catch { /* ignore */ }
  }
  resetState('cancelled');
  state.message = 'Cancelled';
  pausedUrl = null;
  emit();
  document.body.classList.remove('local-model-loading');
}

/* ============================================================
   EXTERNAL SERVER
   ============================================================ */
export async function connectExternalServer(url: string): Promise<void> {
  if (!url || !/^https?:\/\//i.test(url)) throw new Error('Invalid URL');
  const base = url.replace(/\/+$/, '');
  try {
    const res = await fetch(`${base}/v1/models`, { method: 'GET' });
    if (!res.ok) throw new Error(`Server returned ${res.status}`);
  } catch (err) {
    throw new Error(`Cannot connect: ${errText(err)}`);
  }
  try { await cancelLoad(false); } catch { /* ignore */ }
  externalUrl = base;
  state.status = 'ready';
  state.engine = 'external';
  state.modelId = 'External Server';
  state.modelUrl = null;
  state.progress = 1;
  state.message = `Connected to ${base}`;
  state.mode = 'external';
  state.externalUrl = base;
  state.error = null;
  emit();
}

/* ============================================================
   CHAT
   ============================================================ */
export async function streamChat(
  messages: ChatMessage[],
  onToken: (piece: string, full: string) => void,
  opts?: { maxTokens?: number; temperature?: number }
): Promise<string> {
  if (state.status !== 'ready') throw new Error('Model not ready.');
  state.status = 'generating';
  state.message = 'Generating…';
  emit();
  genAbort = new AbortController();
  const signal = genAbort.signal;
  let full = '';

  try {
    if (state.engine === 'cpu-wllama' && wllama) {
      const stream = await wllama.createChatCompletion({
        messages,
        max_tokens: opts?.maxTokens ?? 256,
        temperature: opts?.temperature ?? 0.7,
        top_k: 40,
        top_p: 0.9,
        stream: true,
      });
      for await (const chunk of stream as AsyncIterable<StreamChunk>) {
        if (signal.aborted) break;
        const piece = chunk.choices[0]?.delta?.content ?? '';
        if (piece) { full += piece; onToken(piece, full); }
      }
    } else if (state.engine === 'external' && externalUrl) {
      const res = await fetch(`${externalUrl}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'default', messages,
          max_tokens: opts?.maxTokens ?? 256,
          temperature: opts?.temperature ?? 0.7,
          stream: true,
        }),
        signal,
      });
      if (!res.ok || !res.body) throw new Error(`Server error: ${res.status}`);

      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const d = line.slice(6).trim();
          if (d === '[DONE]') break;
          try {
            const j = JSON.parse(d) as StreamChunk;
            const piece = j.choices?.[0]?.delta?.content ?? '';
            if (piece) { full += piece; onToken(piece, full); }
          } catch { /* ignore malformed SSE lines */ }
        }
      }
    }

    state.status = 'ready';
    state.message = signal.aborted ? 'Stopped' : 'Ready';
    emit();
    return full;
  } catch (err: unknown) {
    if (errName(err) === 'AbortError') {
      state.status = 'ready';
      state.message = 'Stopped';
      emit();
      return full;
    }
    state.status = 'error';
    state.error = errText(err);
    state.message = 'Generation failed';
    emit();
    throw err instanceof Error ? err : new Error(errText(err));
  } finally {
    genAbort = null;
  }
}

export function stopGeneration(): void {
  if (state.status !== 'generating') return;
  genAbort?.abort();
  state.message = 'Stopping…';
  emit();
}

/* ============================================================
   CLEANUP
   ============================================================ */
export async function unloadModel(): Promise<void> {
  genAbort?.abort();
  await cancelLoad(false);
  resetState('idle');
  emit();
}

export async function removeModelFiles(url: string): Promise<number> {
  if (state.modelUrl === url || pausedUrl === url) {
    await cancelLoad(false);
  }
  return deleteModelCache(url);
}

export async function clearAllCachedModels(): Promise<number> {
  try { await cancelLoad(false); } catch { /* ignore */ }
  const n = await clearAllModelCaches();
  resetState('idle');
  emit();
  return n;
}

// Re-export for external consumers
export { MODEL_BUCKET };

/* ============================================================
   TEST HARNESS
   ============================================================ */
declare global {
  interface Window {
    asuumLocal?: {
      list(): void;
      search(q: string): Promise<void>;
      loadCPU(idOrUrl?: string): Promise<void>;
      pause(): Promise<void>;
      resume(): Promise<void>;
      cancel(): Promise<void>;
      connectExternal(url: string): Promise<void>;
      ask(text: string): Promise<void>;
      stop(): void;
      unload(): Promise<void>;
      clear(): Promise<void>;
      status(): void;
      caps(): void;
      bestEngine(): Promise<void>;
      deviceInfo(): void;
      reAnalyze(): Promise<void>;
    };
  }
}

export function registerTestHarness(): void {
  let lastPct = -1;
  onLocalStateChange(s => {
    if (s.status === 'loading') {
      const pct = Math.round(s.progress * 100);
      if (pct !== lastPct && pct % 5 === 0) {
        lastPct = pct;
        console.log(`📥 ${pct}% — ${s.message}`);
      }
    }
  });

  window.asuumLocal = {
    list(): void {
      console.table(LOCAL_MODELS.map(m => ({ id: m.id, name: m.name, size: m.size })));
    },
    async search(q: string): Promise<void> {
      const r = await searchHFModels(q);
      console.table(r.map(x => ({
        name: x.name, size: x.sizeLabel, score: x.deviceScore, label: x.deviceLabel,
      })));
    },
    async loadCPU(idOrUrl?: string): Promise<void> {
      const t0 = performance.now();
      try {
        await loadModelCPU(idOrUrl);
        console.log(`✅ ${((performance.now() - t0) / 1000).toFixed(1)}s`);
      } catch (e) { console.error('❌', errText(e)); }
    },
    async pause(): Promise<void> { await pauseDownload(); console.log('⏸️ Paused'); },
    async resume(): Promise<void> { await resumeDownload(); console.log('▶️ Resumed'); },
    async cancel(): Promise<void> {
      await cancelLoad(true);
      console.log('🛑 Cancelled + bytes deleted');
    },
    async connectExternal(url: string): Promise<void> {
      try { await connectExternalServer(url); console.log('✅ Connected'); }
      catch (e) { console.error('❌', errText(e)); }
    },
    async ask(text: string): Promise<void> {
      if (!text?.trim()) return;
      let out = '';
      let chunks = 0;
      const t0 = performance.now();
      try {
        await streamChat(
          [{ role: 'system', content: 'You are Asuum.' }, { role: 'user', content: text }],
          (p, f) => { out = f; chunks += 1; console.log(p); }
        );
        const s = (performance.now() - t0) / 1000;
        console.log('🤖', out, `⚡ ${(chunks / s).toFixed(1)} chunks/s`);
      } catch (e) { console.error('❌', errText(e)); }
    },
    stop(): void { stopGeneration(); },
    async unload(): Promise<void> { await unloadModel(); },
    async clear(): Promise<void> {
      console.log(`🧹 ${await clearAllCachedModels()} cleared`);
    },
    status(): void { console.log(getLocalState()); },
    caps(): void { void detectGpuCaps().then(c => console.log(deviceSummary(), c)); },
    async bestEngine(): Promise<void> { console.log('Best:', await detectBestEngine()); },
    deviceInfo(): void { console.log(getSavedCheckpoint() ?? 'No checkpoint yet'); },
    async reAnalyze(): Promise<void> { console.log(await reAnalyzeDevice()); },
  };
}