/**
 * splash-ui.ts — SPLASH TIMING CONTROLLER
 * Total ~3.4s (fast load) to ~4s (slow load)
 * Guaranteed minimum visible window AFTER app-ready
 */

const MIN_TOTAL_MS = 3400;
const MIN_VISIBLE_AFTER_READY_MS = 1600;
const EXIT_MS = 420;

let dismissed = false;

function prefersReduced(): boolean {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  catch { return false; }
}

export function dismissSplash(): void {
  if (dismissed) return;
  dismissed = true;

  const el = document.getElementById('asuumSplash');
  if (!el) {
    console.warn('[splash] #asuumSplash not found');
    return;
  }

  const reduced = prefersReduced();
  const minTotal = reduced ? 900 : MIN_TOTAL_MS;
  const minAfter = reduced ? 300 : MIN_VISIBLE_AFTER_READY_MS;

  const elapsed = performance.now();
  const wait = Math.max(minAfter, minTotal - elapsed);

  console.log(`[splash] elapsed ${Math.round(elapsed)}ms → hold ${Math.round(wait)}ms (total ~${Math.round(elapsed + wait)}ms)`);

  window.setTimeout(() => {
    document.body.classList.add('splash-done');
    window.setTimeout(() => {
      el.remove();
    }, EXIT_MS + 80);
  }, wait);
}

export function forceRemoveSplash(): void {
  document.body.classList.add('splash-done');
  document.getElementById('asuumSplash')?.remove();
}