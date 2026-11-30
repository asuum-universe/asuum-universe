/**
 * download-tray.ts — Chrome-style tray + circular progress ring
 * Ring 34px · black/white · top-start clockwise
 * Icon centered INSIDE the same SVG viewBox (no CSS positioning drift)
 * One arrow falls at a time, top → bottom, clean loop
 */
import {
  getDownloads, hasLiveItems, getOverallProgress, onDownloadsChange,
  pauseItem, resumeItem, cancelItem, retryItem, dismissItem, clearFinished,
  initDownloadManager, type DownloadItem,
} from '../../../core/download-manager';

const svg = (b: string, w = 1.9): string =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${b}</svg>`;

const I_DOWNLOAD = svg('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>', 2.2);
const I_PAUSE = svg('<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>');
const I_PLAY = svg('<polygon points="5 3 19 12 5 21 5 3"/>');
const I_X = svg('<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>');
const I_CHECK = svg('<polyline points="20 6 9 17 4 12"/>', 2.4);
const I_RETRY = svg('<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>');
const I_CHEVRON = svg('<polyline points="6 9 12 15 18 9"/>');
const I_CPU = svg('<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><line x1="9" y1="1" x2="9" y2="4"/><line x1="15" y1="1" x2="15" y2="4"/><line x1="9" y1="20" x2="9" y2="23"/><line x1="15" y1="20" x2="15" y2="23"/><line x1="20" y1="9" x2="23" y2="9"/><line x1="20" y1="14" x2="23" y2="14"/><line x1="1" y1="9" x2="4" y2="9"/><line x1="1" y1="14" x2="4" y2="14"/>', 1.7);
const I_TRASH = svg('<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>', 1.8);

/* ============================================================
   RING GEOMETRY — everything in ONE 34x34 SVG
   center = 17,17 · ring radius 15 · stroke 2.4
   Icon drawn around the SAME center → guaranteed alignment
   ============================================================ */
const SIZE = 34;
const CX = 17;
const CY = 17;
const RR = 15;                      // ring radius
const CIRC = 2 * Math.PI * RR;      // 94.2478

/**
 * Single SVG contains: track circle, progress circle, tray, falling arrow.
 * Arrow is a <g> translated in user units — no CSS % or px mismatch.
 */
function ringSVG(): string {
  return `
<svg class="mh-ring-svg" viewBox="0 0 ${SIZE} ${SIZE}" width="${SIZE}" height="${SIZE}" aria-hidden="true">
  <g transform="rotate(-90 ${CX} ${CY})">
    <circle class="mh-ring-track" cx="${CX}" cy="${CY}" r="${RR}" fill="none" stroke-width="2.4"/>
    <circle class="mh-ring-fill" cx="${CX}" cy="${CY}" r="${RR}" fill="none" stroke-width="2.4" stroke-linecap="round"
      stroke-dasharray="${CIRC.toFixed(4)}" stroke-dashoffset="${CIRC.toFixed(4)}"/>
  </g>
  <g class="mh-ring-glyph" fill="none" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
    <!-- tray: fixed, sits at bottom of inner area -->
    <path class="mh-gl-tray" d="M10 22v1.4a1.6 1.6 0 0 0 1.6 1.6h10.8a1.6 1.6 0 0 0 1.6-1.6V22"/>
    <!-- arrow: falls from above into the tray, one at a time -->
    <g class="mh-gl-arrow">
      <line x1="17" y1="9" x2="17" y2="18.6"/>
      <polyline points="13.1 14.7 17 18.6 20.9 14.7"/>
    </g>
  </g>
</svg>`;
}

let trayEl: HTMLElement | null = null;
let listEl: HTMLElement | null = null;
let countEl: HTMLElement | null = null;
let ringBox: HTMLElement | null = null;
let ringFill: SVGCircleElement | null = null;
let mounted = false;
let collapsed = false;
let userDismissed = false;

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function sidebarExpanded(): boolean {
  const sb = document.getElementById('sidebar');
  if (!sb) return false;
  if (sb.classList.contains('hub-fullscreen')) return true;
  const hints = ['collapsed', 'closed', 'rail', 'mini', 'compact', 'is-collapsed', 'sb-collapsed'];
  if (hints.some(c => sb.classList.contains(c))) return false;
  if (sb.getAttribute('data-collapsed') === 'true') return false;
  if (sb.getAttribute('aria-expanded') === 'false') return false;
  try {
    const w = sb.getBoundingClientRect().width;
    if (w > 0 && w < 120) return false;
  } catch { /* ignore */ }
  const label = document.querySelector('#modelHubBtn .sb-btn-text') as HTMLElement | null;
  if (label) {
    try {
      const cs = getComputedStyle(label);
      if (cs.display === 'none' || cs.visibility === 'hidden') return false;
      if (parseFloat(cs.opacity || '1') < 0.1) return false;
      if (label.getBoundingClientRect().width < 4) return false;
    } catch { /* ignore */ }
  }
  return true;
}

export function initializeDownloadTray(): void {
  if (mounted) return;
  mounted = true;

  buildTray();
  buildRing();
  void initDownloadManager().then(() => { syncTray(); syncRing(); });
  onDownloadsChange(() => { syncTray(); syncRing(); });

  const sb = document.getElementById('sidebar');
  if (sb) {
    new MutationObserver(() => syncRing()).observe(sb, {
      attributes: true,
      attributeFilter: ['class', 'data-collapsed', 'aria-expanded', 'style'],
    });
  }
  window.addEventListener('resize', () => syncRing(), { passive: true });

  syncTray();
  syncRing();
}

function buildTray(): void {
  document.getElementById('mhDownloadTray')?.remove();
  const t = document.createElement('div');
  t.id = 'mhDownloadTray';
  t.className = 'mh-dl-tray';
  t.setAttribute('role', 'region');
  t.setAttribute('aria-label', 'Model downloads');
  t.innerHTML = `
    <div class="mh-dl-head">
      <span class="mh-dl-head-ico">${I_DOWNLOAD}</span>
      <span class="mh-dl-head-title">Downloads</span>
      <span class="mh-dl-head-count" id="mhDlCount"></span>
      <button class="mh-dl-icon-btn" id="mhDlClear" title="Clear finished" aria-label="Clear finished">${I_TRASH}</button>
      <button class="mh-dl-icon-btn" id="mhDlCollapse" title="Collapse" aria-label="Collapse">${I_CHEVRON}</button>
      <button class="mh-dl-icon-btn mh-dl-close" id="mhDlHide" title="Hide" aria-label="Hide">${I_X}</button>
    </div>
    <div class="mh-dl-list" id="mhDlList"></div>
  `;
  document.body.appendChild(t);
  trayEl = t;
  listEl = t.querySelector('#mhDlList');
  countEl = t.querySelector('#mhDlCount');

  t.querySelector('#mhDlCollapse')?.addEventListener('click', () => {
    collapsed = !collapsed;
    t.classList.toggle('collapsed', collapsed);
  });
  t.querySelector('#mhDlHide')?.addEventListener('click', () => {
    userDismissed = true;
    t.classList.remove('show');
  });
  t.querySelector('#mhDlClear')?.addEventListener('click', () => clearFinished());
}

function buildRing(): void {
  document.getElementById('mhHubDownloadRing')?.remove();
  const btn = document.getElementById('modelHubBtn');
  if (!btn) return;

  const box = document.createElement('span');
  box.id = 'mhHubDownloadRing';
  box.className = 'mh-ring-box';
  box.setAttribute('role', 'button');
  box.setAttribute('tabindex', '0');
  box.setAttribute('aria-label', 'Open downloads');
  box.innerHTML = ringSVG();

  btn.appendChild(box);
  ringBox = box;
  ringFill = box.querySelector('.mh-ring-fill') as SVGCircleElement | null;

  const open = (e: Event): void => {
    e.preventDefault();
    e.stopPropagation();
    userDismissed = false;
    collapsed = false;
    trayEl?.classList.remove('collapsed');
    syncTray();
  };
  box.addEventListener('click', open);
  box.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') open(e);
  });
}

function syncRing(): void {
  if (!ringBox || !ringFill) {
    buildRing();
    if (!ringBox || !ringFill) return;
  }

  const live = hasLiveItems();
  const show = live && sidebarExpanded();
  ringBox.classList.toggle('active', show);
  document.getElementById('modelHubBtn')?.classList.toggle('mh-has-download', show);

  const active = getDownloads().some(d => d.status === 'downloading');
  ringBox.classList.toggle('downloading', show && active);

  if (!show) {
    ringFill.setAttribute('stroke-dashoffset', CIRC.toFixed(4));
    return;
  }

  const p = Math.max(0, Math.min(1, getOverallProgress()));
  ringFill.setAttribute('stroke-dashoffset', (CIRC * (1 - p)).toFixed(4));
}

function syncTray(): void {
  if (!trayEl || !listEl) return;
  const all = getDownloads().filter(i => i.status !== 'cancelled');
  const live = hasLiveItems();
  if (live) userDismissed = false;

  const show = all.length > 0 && !userDismissed;
  trayEl.classList.toggle('show', show);
  if (!show) return;

  if (countEl) {
    const done = all.filter(i => i.status === 'done').length;
    countEl.textContent = live ? `${done}/${all.length}` : String(all.length);
  }

  for (const item of all) {
    let row = listEl.querySelector(`[data-dl-row="${CSS.escape(item.id)}"]`) as HTMLElement | null;
    if (!row) {
      row = document.createElement('div');
      row.className = 'mh-dl-item';
      row.setAttribute('data-dl-row', item.id);
      row.innerHTML = skeleton();
      listEl.prepend(row);
      bindRow(row, item.id);
    }
    updateRow(row, item);
  }

  listEl.querySelectorAll<HTMLElement>('[data-dl-row]').forEach(row => {
    const id = row.getAttribute('data-dl-row') || '';
    if (!all.some(i => i.id === id)) row.remove();
  });
}

function skeleton(): string {
  return `
    <span class="mh-dl-item-ico">${I_CPU}</span>
    <div class="mh-dl-item-body">
      <div class="mh-dl-item-top">
        <span class="mh-dl-item-name" data-dl-name></span>
        <span class="mh-dl-item-state" data-dl-state></span>
      </div>
      <div class="mh-dl-track"><div class="mh-dl-fill" data-dl-fill></div></div>
      <span class="mh-dl-meta" data-dl-meta></span>
    </div>
    <div class="mh-dl-item-actions">
      <button class="mh-dl-icon-btn" data-dl-pause title="Pause" aria-label="Pause">${I_PAUSE}</button>
      <button class="mh-dl-icon-btn" data-dl-retry title="Retry" aria-label="Retry">${I_RETRY}</button>
      <button class="mh-dl-icon-btn mh-dl-close" data-dl-cancel title="Cancel and delete" aria-label="Cancel and delete">${I_X}</button>
      <button class="mh-dl-icon-btn" data-dl-dismiss title="Remove from list" aria-label="Remove from list">${I_CHECK}</button>
    </div>
  `;
}

function updateRow(row: HTMLElement, item: DownloadItem): void {
  row.dataset.status = item.status;
  const pct = Math.round(item.progress * 100);

  const nameEl = row.querySelector('[data-dl-name]') as HTMLElement | null;
  const fill = row.querySelector('[data-dl-fill]') as HTMLElement | null;
  const meta = row.querySelector('[data-dl-meta]') as HTMLElement | null;
  const stateEl = row.querySelector('[data-dl-state]') as HTMLElement | null;
  const pauseBtn = row.querySelector('[data-dl-pause]') as HTMLButtonElement | null;
  const retryBtn = row.querySelector('[data-dl-retry]') as HTMLButtonElement | null;
  const cancelBtn = row.querySelector('[data-dl-cancel]') as HTMLButtonElement | null;
  const dismissBtn = row.querySelector('[data-dl-dismiss]') as HTMLButtonElement | null;

  if (nameEl && !nameEl.textContent) nameEl.textContent = item.name;
  if (fill) fill.style.width = `${pct}%`;

  const isQueued = item.status === 'queued';
  const isDown = item.status === 'downloading';
  const isPaused = item.status === 'paused';
  const isDone = item.status === 'done';
  const isErr = item.status === 'error';
  const isLive = isQueued || isDown || isPaused;

  if (stateEl) {
    stateEl.textContent = isDone ? 'Done' : isErr ? 'Failed' : isPaused ? 'Paused' : isQueued ? 'Queued' : `${pct}%`;
  }

  if (meta) {
    if (isDone) meta.textContent = `${item.sizeLabel} · Installed`;
    else if (isErr) meta.textContent = item.message.slice(0, 64);
    else if (isPaused) meta.textContent = `${item.loadedMB} / ${item.totalMB || '?'} MB · Paused`;
    else if (isQueued) meta.textContent = 'Waiting for turn…';
    else meta.textContent = `${item.loadedMB} / ${item.totalMB || '?'} MB`;
  }

  if (pauseBtn) {
    pauseBtn.hidden = !isLive;
    const want = isPaused ? I_PLAY : I_PAUSE;
    if (pauseBtn.innerHTML !== want) pauseBtn.innerHTML = want;
    pauseBtn.title = isPaused ? 'Resume' : 'Pause';
    pauseBtn.setAttribute('aria-label', isPaused ? 'Resume' : 'Pause');
  }
  if (retryBtn) retryBtn.hidden = !isErr;
  if (cancelBtn) {
    cancelBtn.hidden = isDone;
    cancelBtn.title = isErr ? 'Delete and clear' : 'Cancel and delete files';
    cancelBtn.setAttribute('aria-label', cancelBtn.title);
  }
  if (dismissBtn) dismissBtn.hidden = !(isDone || isErr);
}

function bindRow(row: HTMLElement, id: string): void {
  row.querySelector('[data-dl-pause]')?.addEventListener('click', async () => {
    const it = getDownloads().find(x => x.id === id);
    if (!it) return;
    if (it.status === 'paused') await resumeItem(id);
    else await pauseItem(id);
  });
  row.querySelector('[data-dl-cancel]')?.addEventListener('click', async () => { await cancelItem(id); });
  row.querySelector('[data-dl-retry]')?.addEventListener('click', () => retryItem(id));
  row.querySelector('[data-dl-dismiss]')?.addEventListener('click', () => dismissItem(id));
}