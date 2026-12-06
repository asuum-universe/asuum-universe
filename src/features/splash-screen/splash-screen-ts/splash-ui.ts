/**
 * splash-ui.ts — SPLASH TIMING + HARD-CUT REMOVAL
 * --------------------------------------------------------------------------
 * Ghosting fix: pehle app-root fade-in aur splash fade-out ek saath chalte
 * the → 400ms tak dono blend hote the = "illusion". Ab:
 *   1. app-ready lagta hai → app shell instant opaque (splash ke neeche)
 *   2. do frames wait → welcome screen poori tarah painted
 *   3. splash class + DOM node ek hi frame mein remove → hard cut
 * Koi opacity transition, koi transform drift nahi.
 * --------------------------------------------------------------------------
 * Ocean wave animation hata di gayi — pillars sirf ek baar rise karke static.
 */

const MIN_TOTAL_MS = 3200;
const MIN_VISIBLE_AFTER_READY_MS = 1200;

let dismissed = false;
let pendingTimer: number | null = null;

function prefersReduced(): boolean {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  catch { return false; }
}

/** Splash node ko turant, poori tarah hata do — koi transition nahi. */
function hardRemove(el: HTMLElement | null): void {
  document.body.classList.add('splash-done');
  if (el) {
    el.style.transition = 'none';
    el.style.animation = 'none';
    el.style.display = 'none';
    el.remove();
  }
}

export function dismissSplash(): void {
  if (dismissed) return;
  dismissed = true;

  const el = document.getElementById('asuumSplash');
  if (!el) return;

  const reduced = prefersReduced();
  const minTotal = reduced ? 800 : MIN_TOTAL_MS;
  const minAfter = reduced ? 240 : MIN_VISIBLE_AFTER_READY_MS;

  const elapsed = performance.now();
  const wait = Math.max(minAfter, minTotal - elapsed);

  pendingTimer = window.setTimeout(() => {
    pendingTimer = null;
    /* Do frames: pehla app shell paint, doosra confirm — phir hard cut */
    requestAnimationFrame(() => {
      requestAnimationFrame(() => { hardRemove(el); });
    });
  }, wait);
}

/** Emergency escape — init crash ya stuck splash */
export function forceRemoveSplash(): void {
  if (pendingTimer !== null) { clearTimeout(pendingTimer); pendingTimer = null; }
  dismissed = true;
  hardRemove(document.getElementById('asuumSplash'));
}