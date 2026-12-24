/**
 * src/features/model-hub/model-hub-ts/download-tray.ts
 * --------------------------------------------------------------------------
 * Downloads tray + dual-mode Model Hub indicator.
 *
 * INDICATOR — one element, two cross-fading SVGs:
 *   Sidebar OPEN   → 34px ring beside the "Model Hub" label:
 *                    track circle + live progress arc + tray + falling arrow.
 *   Sidebar CLOSED → 13px badge on the icon corner (chat-count footprint):
 *                    NO arc, NO numerals — only tray + falling arrow.
 *   Colour is constant in both modes; only the arrow moves. Never flickers.
 *
 * TRAY — header: icon · title · count · [accordion arrow] · [close].
 *        No trash button. Close hides it permanently until a NEW download
 *        starts or the indicator is clicked. Collapse preference persists.
 */
import {
  getDownloads, hasLiveItems, getOverallProgress, onDownloadsChange,
  pauseItem, resumeItem, cancelItem, retryItem, dismissItem,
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
const I_CHEVRON = svg('<polyline points="6 9 12 15 18 9"/>', 2.2);
const I_CPU = svg('<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><line x1="9" y1="1" x2="9" y2="4"/><line x1="15" y1="1" x2="15" y2="4"/><line x1="9" y1="20" x2="9" y2="23"/><line x1="15" y1="20" x2="15" y2="23"/><line x1="20" y1="9" x2="23" y2="9"/><line x1="20" y1="14" x2="23" y2="14"/><line x1="1" y1="9" x2="4" y2="9"/><line x1="1" y1="14" x2="4" y2="14"/>', 1.7);

/* ══════════ GEOMETRY ══════════
   FULL : 34×34 · centre 17,17 · arc r 15 · stroke 2.4
   MINI : 13×13 · tray + arrow only, no arc, no text
   ═════════════════════════════ */
const SIZE = 34;
const CX = 17;
const CY = 17;
const RR = 15;
const CIRC = 2 * Math.PI * RR;
const MINI = 13;

function indicatorMarkup(): string {
  return `
<svg class="mh-ring-full" viewBox="0 0 ${SIZE} ${SIZE}" width="${SIZE}" height="${SIZE}" aria-hidden="true" focusable="false">
  <g transform="rotate(-90 ${CX} ${CY})">
    <circle class="mh-ring-track" cx="${CX}" cy="${CY}" r="${RR}" fill="none" stroke-width="2.4"/>
    <circle class="mh-ring-fill" cx="${CX}" cy="${CY}" r="${RR}" fill="none" stroke-width="2.4" stroke-linecap="round"
      stroke-dasharray="${CIRC.toFixed(4)}" stroke-dashoffset="${CIRC.toFixed(4)}"/>
  </g>
  <g class="mh-ring-glyph" fill="none" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
    <path class="mh-gl-tray" d="M10 22v1.4a1.6 1.6 0 0 0 1.6 1.6h10.8a1.6 1.6 0 0 0 1.6-1.6V22"/>
    <g class="mh-gl-arrow">
      <line x1="17" y1="9" x2="17" y2="18.6"/>
      <polyline points="13.1 14.7 17 18.6 20.9 14.7"/>
    </g>
  </g>
</svg>
<svg class="mh-ring-mini" viewBox="0 0 ${MINI} ${MINI}" width="${MINI}" height="${MINI}" aria-hidden="true" focusable="false">
  <g class="mh-mini-glyph" fill="none" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round">
    <path class="mh-gl-tray" d="M3.6 8.5v.8a1 1 0 0 0 1 1h3.8a1 1 0 0 0 1-1v-.8"/>
    <g class="mh-gl-arrow">
      <line x1="6.5" y1="2.7" x2="6.5" y2="6.9"/>
      <polyline points="4.9 5.3 6.5 6.95 8.1 5.3"/>
    </g>
  </g>
</svg>`;
}

const COLLAPSE_KEY = 'asuum_dl_tray_collapsed_v1';

let trayEl: HTMLElement | null = null;
let listEl: HTMLElement | null = null;
let countEl: HTMLElement | null = null;
let toggleBtn: HTMLButtonElement | null = null;
let overallFill: HTMLElement | null = null;
let ringBox: HTMLElement | null = null;
let ringFill: SVGCircleElement | null = null;

let mounted = false;
let userDismissed = false;
let prevLiveCount = 0;
let collapsed = readCollapsed();
let lastAria = '';

function readCollapsed(): boolean {
  try { return localStorage.getItem(COLLAPSE_KEY) === '1'; } catch { return false; }
}
function writeCollapsed(v: boolean): void {
  try { localStorage.setItem(COLLAPSE_KEY, v ? '1' : '0'); } catch { /* ignore */ }
}

export function initializeDownloadTray(): void {
  if (mounted) return;
  mounted = true;
  buildTray();
  buildIndicator();
  void initDownloadManager().then(() => { syncTray(); syncIndicator(); });
  onDownloadsChange(() => { syncTray(); syncIndicator(); });
  window.addEventListener('resize', () => syncIndicator(), { passive: true });
  const sb = document.getElementById('sidebar');
  if (sb) {
    new MutationObserver(() => syncIndicator()).observe(sb, {
      attributes: true, attributeFilter: ['class', 'style', 'data-collapsed', 'aria-expanded'],
    });
  }
  syncTray();
  syncIndicator();
}

/* ══════════ TRAY ══════════ */
function buildTray(): void {
  document.getElementById('mhDownloadTray')?.remove();
  const t = document.createElement('div');
  t.id = 'mhDownloadTray';
  t.className = 'mh-dl-tray' + (collapsed ? ' collapsed' : '');
  t.setAttribute('role', 'region');
  t.setAttribute('aria-label', 'Model downloads');
  t.innerHTML = `
    <div class="mh-dl-overall" aria-hidden="true"><div class="mh-dl-overall-fill" id="mhDlOverall"></div></div>
    <div class="mh-dl-head">
      <span class="mh-dl-head-ico">${I_DOWNLOAD}</span>
      <span class="mh-dl-head-title">Downloads</span>
      <span class="mh-dl-head-count" id="mhDlCount"></span>
      <button class="mh-dl-icon-btn mh-dl-toggle" type="button" id="mhDlCollapse"
        aria-controls="mhDlList" aria-expanded="${collapsed ? 'false' : 'true'}"
        title="${collapsed ? 'Expand' : 'Collapse'}"
        aria-label="${collapsed ? 'Expand downloads' : 'Collapse downloads'}">${I_CHEVRON}</button>
      <button class="mh-dl-icon-btn mh-dl-close" type="button" id="mhDlHide" title="Hide" aria-label="Hide downloads">${I_X}</button>
    </div>
    <div class="mh-dl-list" id="mhDlList"></div>
  `;
  document.body.appendChild(t);
  trayEl = t;
  listEl = t.querySelector('#mhDlList');
  countEl = t.querySelector('#mhDlCount');
  toggleBtn = t.querySelector('#mhDlCollapse');
  overallFill = t.querySelector('#mhDlOverall');

  toggleBtn?.addEventListener('click', () => setCollapsed(!collapsed));

  t.querySelector('#mhDlHide')?.addEventListener('click', () => {
    userDismissed = true;
    t.classList.remove('show');
  });

  if (listEl) listEl.setAttribute('aria-hidden', collapsed ? 'true' : 'false');
}

function setCollapsed(v: boolean): void {
  collapsed = v;
  writeCollapsed(v);
  trayEl?.classList.toggle('collapsed', v);
  if (toggleBtn) {
    toggleBtn.setAttribute('aria-expanded', v ? 'false' : 'true');
    toggleBtn.title = v ? 'Expand' : 'Collapse';
    toggleBtn.setAttribute('aria-label', v ? 'Expand downloads' : 'Collapse downloads');
  }
  if (listEl) listEl.setAttribute('aria-hidden', v ? 'true' : 'false');
}

/* ══════════ INDICATOR ══════════ */
function buildIndicator(): void {
  document.getElementById('mhHubDownloadRing')?.remove();
  const btn = document.getElementById('modelHubBtn');
  if (!btn) return;

  const box = document.createElement('span');
  box.id = 'mhHubDownloadRing';
  box.className = 'mh-ring-box';
  box.setAttribute('role', 'button');
  box.setAttribute('tabindex', '0');
  box.setAttribute('aria-label', 'Open downloads');
  box.innerHTML = indicatorMarkup();
  btn.appendChild(box);

  ringBox = box;
  ringFill = box.querySelector('.mh-ring-fill') as SVGCircleElement | null;
  lastAria = '';

  const open = (e: Event): void => {
    e.preventDefault();
    e.stopPropagation();
    userDismissed = false;
    setCollapsed(false);
    syncTray();
  };
  box.addEventListener('click', open);
  box.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') open(e);
  });
}

function syncIndicator(): void {
  if (!ringBox || !ringFill) {
    buildIndicator();
    if (!ringBox || !ringFill) return;
  }

  const items = getDownloads();
  const live = hasLiveItems();
  const active = items.some(d => d.status === 'downloading');
  const paused = !active && items.some(d => d.status === 'paused');
  const queued = !active && !paused && live;

  ringBox.classList.toggle('active', live);
  ringBox.classList.toggle('downloading', live && active);
  ringBox.classList.toggle('paused', live && paused);
  ringBox.classList.toggle('queued', live && queued);
  document.getElementById('modelHubBtn')?.classList.toggle('mh-has-download', live);

  const p = live ? Math.max(0, Math.min(1, getOverallProgress())) : 0;
  ringFill.setAttribute('stroke-dashoffset', (CIRC * (1 - p)).toFixed(4));

  const pct = Math.round(p * 100);
  const aria = !live
    ? 'Open downloads'
    : paused
      ? `Downloads paused at ${pct} percent — open tray`
      : queued
        ? 'Download queued — open tray'
        : `Downloading ${pct} percent — open tray`;

  if (aria !== lastAria) {
    ringBox.setAttribute('aria-label', aria);
    ringBox.title = aria;
    lastAria = aria;
  }
}

/* ══════════ SYNC TRAY ══════════ */
function syncTray(): void {
  if (!trayEl || !listEl) return;

  const all = getDownloads().filter(i => i.status !== 'cancelled');
  const liveItems = all.filter(i =>
    i.status === 'downloading' || i.status === 'queued' || i.status === 'paused'
  );
  const currentLiveCount = liveItems.length;

  /* Only a NEW live download re-opens a dismissed tray. Progress ticks never do. */
  if (currentLiveCount > prevLiveCount && currentLiveCount > 0) userDismissed = false;
  prevLiveCount = currentLiveCount;

  const show = all.length > 0 && !userDismissed;
  trayEl.classList.toggle('show', show);
  trayEl.classList.toggle('has-live', currentLiveCount > 0);

  if (overallFill) {
    const p = currentLiveCount > 0 ? Math.max(0, Math.min(1, getOverallProgress())) : 0;
    overallFill.style.width = `${Math.round(p * 100)}%`;
  }

  if (!show) return;

  if (countEl) {
    const done = all.filter(i => i.status === 'done').length;
    countEl.textContent = currentLiveCount > 0 ? `${done}/${all.length}` : String(all.length);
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
      <button class="mh-dl-icon-btn" type="button" data-dl-pause title="Pause" aria-label="Pause">${I_PAUSE}</button>
      <button class="mh-dl-icon-btn" type="button" data-dl-retry title="Retry" aria-label="Retry">${I_RETRY}</button>
      <button class="mh-dl-icon-btn mh-dl-close" type="button" data-dl-cancel title="Cancel and delete" aria-label="Cancel and delete">${I_X}</button>
      <button class="mh-dl-icon-btn" type="button" data-dl-dismiss title="Remove from list" aria-label="Remove from list">${I_CHECK}</button>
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

  if (nameEl && nameEl.textContent !== item.name) {
    nameEl.textContent = item.name;
    nameEl.title = item.name;
  }
  if (fill) fill.style.width = `${pct}%`;

  const isQueued = item.status === 'queued';
  const isDown = item.status === 'downloading';
  const isPaused = item.status === 'paused';
  const isDone = item.status === 'done';
  const isErr = item.status === 'error';
  const isLive = isQueued || isDown || isPaused;

  if (stateEl) {
    stateEl.textContent = isDone ? 'Done'
      : isErr ? 'Failed'
        : isPaused ? 'Paused'
          : isQueued ? 'Queued'
            : `${pct}%`;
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