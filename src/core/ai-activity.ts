/**
 * ai-activity.ts — LIVE GENERATION TELEMETRY
 * --------------------------------------------------------------------------
 * Router ke har step ka live record: kaunsa provider, kaunsa model,
 * kaunsa endpoint, kya hua, kitna time laga.
 * UI isse subscribe karke cinematic trace dikhata hai.
 * Koi network nahi, koi storage nahi — sirf in-memory, per generation.
 */

export type ActStatus = 'pending' | 'active' | 'ok' | 'fail' | 'skip';
export type ActKind =
  | 'route' | 'provider' | 'auth' | 'discover' | 'model'
  | 'endpoint' | 'stream' | 'free' | 'info' | 'warn';

export interface ActivityStep {
  id: string;
  kind: ActKind;
  label: string;
  detail: string;
  status: ActStatus;
  provider: string;
  model: string;
  ms: number | null;
  at: number;
}

export type ActMode = 'cloud' | 'free' | 'local' | null;

export interface ActivitySnapshot {
  id: number;
  running: boolean;
  startedAt: number;
  endedAt: number | null;
  steps: ActivityStep[];
  source: string | null;
  model: string | null;
  mode: ActMode;
  ok: boolean;
}

const MAX_STEPS = 90;

let snap: ActivitySnapshot = blank();
let seq = 0;
let stepSeq = 0;
let raf: number | null = null;
const listeners = new Set<(s: ActivitySnapshot) => void>();

function blank(): ActivitySnapshot {
  return {
    id: 0, running: false, startedAt: 0, endedAt: null,
    steps: [], source: null, model: null, mode: null, ok: false,
  };
}

function clone(): ActivitySnapshot {
  return { ...snap, steps: snap.steps.slice() };
}

function emit(): void {
  if (raf !== null) return;
  raf = requestAnimationFrame(() => {
    raf = null;
    const c = clone();
    listeners.forEach(fn => { try { fn(c); } catch { /* ignore */ } });
  });
}

export function onActivity(fn: (s: ActivitySnapshot) => void): () => void {
  listeners.add(fn);
  try { fn(clone()); } catch { /* ignore */ }
  return () => { listeners.delete(fn); };
}

export function getActivity(): ActivitySnapshot { return clone(); }
export function isTracing(): boolean { return snap.running; }

export function beginActivity(): number {
  seq += 1;
  stepSeq = 0;
  snap = {
    id: seq, running: true, startedAt: performance.now(), endedAt: null,
    steps: [], source: null, model: null, mode: null, ok: false,
  };
  emit();
  return seq;
}

export interface StepExtra { provider?: string; model?: string; status?: ActStatus }

export function pushStep(kind: ActKind, label: string, detail = '', extra: StepExtra = {}): string {
  if (!snap.running) return '';
  stepSeq += 1;
  const id = 's' + stepSeq;
  snap.steps.push({
    id, kind, label, detail,
    status: extra.status ?? 'active',
    provider: extra.provider ?? '',
    model: extra.model ?? '',
    ms: null,
    at: performance.now(),
  });
  if (snap.steps.length > MAX_STEPS) {
    const idx = snap.steps.findIndex(s => s.status !== 'active');
    snap.steps.splice(idx >= 0 ? idx : 0, 1);
  }
  emit();
  return id;
}

export function updateStep(id: string, status: ActStatus, detail?: string, ms?: number): void {
  if (!id || !snap.running) return;
  const s = snap.steps.find(x => x.id === id);
  if (!s) return;
  s.status = status;
  if (typeof detail === 'string') s.detail = detail;
  if (typeof ms === 'number') s.ms = Math.round(ms);
  else if (status === 'ok' || status === 'fail' || status === 'skip') s.ms = Math.round(performance.now() - s.at);
  emit();
}

export function setSource(source: string, model: string, mode: ActMode): void {
  snap.source = source;
  snap.model = model;
  snap.mode = mode;
  emit();
}

export function endActivity(ok: boolean): void {
  if (!snap.running) return;
  snap.running = false;
  snap.ok = ok;
  snap.endedAt = performance.now();
  for (const s of snap.steps) if (s.status === 'active') s.status = ok ? 'ok' : 'skip';
  emit();
}

export function activityElapsed(): number {
  if (!snap.startedAt) return 0;
  const end = snap.endedAt ?? performance.now();
  return Math.max(0, end - snap.startedAt);
}

export function resetActivity(): void {
  snap = blank();
  emit();
}