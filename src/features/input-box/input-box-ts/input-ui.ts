/**
 * input-ui.ts — INSTANT OPEN/CLOSE · SMART REVEAL ANCHOR · SIDEBAR-SAFE
 * ✅ Close = instant (no box flash), keyboard foran dismiss
 * ✅ Bottom-anchored (chat/mobile): reveal container ke bottom ko follow → smooth glide down
 * ✅ Centred (desktop welcome): reveal close-button ki jagah pe locked
 * ✅ Mobile sidebar open → reveal hidden (z-index bhi sidebar se neeche)
 */
import { eventBus } from '../../../event-bus';
import { getAllSavedProviders } from '../../../core/crypto';
import { fetchModelsForProvider } from '../../../core/ai-router';

const MAX_HEIGHT = 200;
const MOBILE_BP = 768;
const CLOSED_H = 44;
const WELCOME_TOP_DESKTOP = '46%';
const WELCOME_TOP_MOBILE = '44%';
const CHAT_BOTTOM_DESKTOP = '20px';
const SIDEBAR_ANIM_MS = 460;
const KEYBOARD_SETTLE_MS = 520;

const ICON_MINIMIZE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`;
const ICON_EXPAND = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>`;
const ICON_ARROW = `<svg class="tree-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 6 15 12 9 18"/></svg>`;
const ICON_TICK = `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;

let selectedProviderId = 'auto';
let selectedModelId = 'auto';
let dropdownOpen = false;
const expandedProviders = new Set<string>();
const cachedModelsMap: Record<string, string[]> = {};
let isFetching = false;

function getStored(key: string, fb: string): string { try { return localStorage.getItem(key) || fb; } catch { return fb; } }
function save(key: string, val: string): void { try { localStorage.setItem(key, val); } catch { /* blocked */ } }
function isMobileView(): boolean { return window.matchMedia(`(max-width: ${MOBILE_BP}px)`).matches; }
function emitGeometry(): void { document.dispatchEvent(new CustomEvent('asuum:input-geometry')); }

function panelCentreX(): number {
  const p = document.getElementById('mainPanel');
  const r = p?.getBoundingClientRect();
  return r && r.width > 0 ? r.left + r.width / 2 : window.innerWidth / 2;
}

/** Mobile drawer / overlay open hai? */
function mobileSidebarOpen(): boolean {
  if (!isMobileView()) return false;
  const sb = document.getElementById('sidebar');
  if (sb && sb.classList.contains('expanded')) return true;
  const ov = document.querySelector('.sidebar-mobile-overlay');
  return !!ov && ov.classList.contains('visible');
}

export function getSelectedProvider(): string { return selectedProviderId; }
export function getSelectedModel(): string { return selectedModelId; }

/* ─────────────────────────────────────────────────────────────
   GEOMETRY — keyboard lift SIRF jab input open ho.
   Closed = resting bottom foran (keyboard dismiss ke saath slide).
   ───────────────────────────────────────────────────────────── */
function setupResponsiveInput(
  inputContainer: HTMLElement,
  inputField: HTMLTextAreaElement,
  mainPanel: HTMLElement | null,
  isOpen: () => boolean
): { refresh: () => void } {
  const mq = window.matchMedia(`(max-width: ${MOBILE_BP}px)`);
  const panelEl = mainPanel ?? (inputContainer.closest('.main-panel') as HTMLElement | null);
  const sv = (p: string, v: string): void => { inputContainer.style.setProperty(p, v); };

  const applyClosed = (): void => {
    const closed = !isOpen();
    const actions = inputContainer.querySelector('.input-actions') as HTMLElement | null;
    const closeB = inputContainer.querySelector('.input-close-btn') as HTMLElement | null;
    inputContainer.classList.toggle('input-closed', closed);
    if (closed) {
      sv('height', `${CLOSED_H}px`); sv('min-height', `${CLOSED_H}px`);
      sv('padding', '0'); sv('cursor', 'pointer');
      inputField.style.display = 'none';
      if (actions) actions.style.display = 'none';
      if (closeB) closeB.style.display = 'none';
    } else {
      inputContainer.style.removeProperty('height');
      inputContainer.style.removeProperty('min-height');
      inputContainer.style.removeProperty('padding');
      inputContainer.style.removeProperty('cursor');
      inputField.style.removeProperty('display');
      if (actions) actions.style.removeProperty('display');
      if (closeB) closeB.style.removeProperty('display');
    }
  };

  const applyGeometry = (): void => {
    const mobile = mq.matches;
    const r = panelEl?.getBoundingClientRect();
    const panelLeft = r ? r.left : 0;
    const panelWidth = r && r.width > 0 ? r.width : window.innerWidth;
    const width = mobile ? Math.max(220, panelWidth - 20) : Math.min(panelWidth * 0.9, 760);

    const centerX = Math.round(panelLeft + panelWidth / 2);
    sv('--inp-left', `${centerX}px`);
    sv('left', `${centerX}px`);
    sv('width', `${Math.round(width)}px`);
    sv('max-width', `${Math.round(width)}px`);
    sv('border-radius', mobile ? '16px' : '14px');

    const chatActive = !!panelEl && panelEl.classList.contains('chat-active');
    inputContainer.classList.toggle('mode-chat', chatActive);
    inputContainer.classList.toggle('mode-welcome', !chatActive);

    if (!chatActive) {
      sv('--inp-top', mobile ? WELCOME_TOP_MOBILE : WELCOME_TOP_DESKTOP);
      sv('--inp-bottom', 'auto');
      sv('--inp-shift', '-50%');
      if (!mobile) panelEl?.classList.remove('keyboard-open');
    } else {
      sv('--inp-top', 'auto');
      sv('--inp-shift', '0px');
      if (!mobile) {
        sv('--inp-bottom', CHAT_BOTTOM_DESKTOP);
        panelEl?.classList.remove('keyboard-open');
      }
    }

    if (mobile) {
      const vv = window.visualViewport;
      const kb = vv ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0;
      /* ⚡ Lift sirf jab OPEN ho. Closed → foran resting bottom. */
      const lifted = kb > 80 && isOpen();
      panelEl?.classList.toggle('keyboard-open', lifted);
      sv('--inp-bottom', lifted ? `${kb + 10}px` : 'calc(12px + env(safe-area-inset-bottom, 0px))');
      sv('--inp-top', 'auto');
      sv('--inp-shift', '0px');
      if (window.scrollY !== 0 || window.scrollX !== 0) window.scrollTo(0, 0);
      if (lifted) {
        const cm = document.querySelector('.chat-messages');
        if (cm) cm.scrollTop = cm.scrollHeight;
      }
    }
  };

  const applyAll = (): void => {
    applyGeometry();
    applyClosed();
    emitGeometry();
    requestAnimationFrame(() => { applyGeometry(); });
  };

  let raf: number | null = null;
  const schedule = (): void => {
    if (raf !== null) return;
    raf = requestAnimationFrame(() => { raf = null; applyAll(); });
  };

  if (typeof mq.addEventListener === 'function') mq.addEventListener('change', applyAll);
  else (mq as unknown as { addListener: (fn: () => void) => void }).addListener(applyAll);

  window.addEventListener('resize', schedule);
  window.addEventListener('orientationchange', () => { setTimeout(applyAll, 140); });
  if (panelEl && typeof ResizeObserver !== 'undefined') new ResizeObserver(schedule).observe(panelEl);
  if (panelEl && typeof MutationObserver !== 'undefined') {
    new MutationObserver(schedule).observe(panelEl, { attributes: true, attributeFilter: ['class'] });
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', schedule);
    window.visualViewport.addEventListener('scroll', schedule);
  }
  inputField.addEventListener('focus', () => { [0, 80, 200, 360].forEach(d => setTimeout(schedule, d)); });
  inputField.addEventListener('blur', () => { [0, 60, 160, 320].forEach(d => setTimeout(schedule, d)); });
  document.addEventListener('asuum:chat-mode', () => setTimeout(schedule, 60));
  document.addEventListener('asuum:message-sent', () => { [0, 80, 240].forEach(d => setTimeout(schedule, d)); });

  applyAll();
  setTimeout(applyAll, 60);
  setTimeout(applyAll, 320);
  return { refresh: applyAll };
}

export function initializeInputUI(): void {
  console.log('⌨️ Input UI (instant close · smart reveal · sidebar-safe)');

  const inputField = document.querySelector('.chat-input') as HTMLTextAreaElement | null;
  const sendBtn = document.getElementById('sendBtn') as HTMLButtonElement | null;
  const plusBtn = document.querySelector('.plus-btn') as HTMLElement | null;
  const inputContainer = document.querySelector('.input-container') as HTMLElement | null;
  const actionsBar = document.querySelector('.input-actions') as HTMLElement | null;
  const mainPanel = document.getElementById('mainPanel');
  if (!inputField || !inputContainer || !actionsBar) return;

  ['position', 'top', 'bottom', 'right', 'margin', 'transform', 'border', 'outline', 'box-shadow', 'background', 'z-index', 'overflow', 'box-sizing']
    .forEach(p => inputContainer.style.removeProperty(p));

  let inputOpen = true;
  const inputApi = setupResponsiveInput(inputContainer, inputField, mainPanel, () => inputOpen);

  selectedProviderId = getStored('asuum_selected_provider', 'auto');
  selectedModelId = getStored('asuum_selected_model', 'auto');

  inputContainer.querySelectorAll('.input-close-btn, .input-reveal-zone, .provider-selector-wrap').forEach(el => el.remove());
  document.querySelectorAll('.input-fixed-reveal').forEach(el => el.remove());

  /* ── Provider selector ── */
  const selectorWrap = document.createElement('div');
  selectorWrap.className = 'provider-selector-wrap';
  const trigger = document.createElement('button');
  trigger.className = 'provider-trigger'; trigger.type = 'button';
  trigger.title = 'Select Provider & Model';
  trigger.setAttribute('aria-haspopup', 'tree'); trigger.setAttribute('aria-expanded', 'false');
  const dropdown = document.createElement('div');
  dropdown.className = 'provider-dropdown'; dropdown.setAttribute('role', 'tree');

  function updateTriggerLabel(): void {
    let label = 'Auto';
    if (selectedProviderId !== 'auto') {
      label = selectedProviderId.charAt(0).toUpperCase() + selectedProviderId.slice(1);
      if (selectedModelId !== 'auto') {
        label += ' / ' + (selectedModelId.length > 16 ? selectedModelId.slice(0, 14) + '…' : selectedModelId);
      }
    }
    trigger.innerHTML = '<span class="provider-label">' + label + '</span>';
  }

  function isWelcomeMode(): boolean {
    const p = document.getElementById('mainPanel');
    return !!p && !p.classList.contains('chat-active');
  }
  function applyDropdownPosition(): void {
    const above = isMobileView() || !isWelcomeMode();
    dropdown.classList.toggle('pos-above', above);
    dropdown.classList.toggle('pos-below', !above);
  }
  function syncDropdownHeight(): void {
    if (!isMobileView()) { dropdown.style.removeProperty('max-height'); return; }
    const r = selectorWrap.getBoundingClientRect();
    const vvOffset = window.visualViewport?.offsetTop ?? 0;
    const available = r.top - vvOffset - 16;
    const cap = window.innerWidth <= 480 ? 222 : 240;
    dropdown.style.setProperty('max-height', `${Math.max(120, Math.min(available, cap))}px`, 'important');
  }

  async function buildDropdownContent(): Promise<DocumentFragment> {
    const frag = document.createDocumentFragment();
    const autoOn = selectedProviderId === 'auto' && selectedModelId === 'auto';
    const autoRow = document.createElement('button');
    autoRow.type = 'button'; autoRow.className = 'tree-item tree-auto' + (autoOn ? ' active' : '');
    autoRow.innerHTML = '<span class="tree-label">Auto (Smart)</span>' + (autoOn ? '<span class="tree-tick">' + ICON_TICK + '</span>' : '');
    autoRow.onclick = e => { e.stopPropagation(); select('auto', 'auto'); };
    frag.appendChild(autoRow);

    let savedIds: string[] = [];
    try { savedIds = await getAllSavedProviders(); } catch { savedIds = []; }
    if (!savedIds.length) {
      const empty = document.createElement('div');
      empty.className = 'tree-empty'; empty.textContent = 'No keys connected';
      frag.appendChild(empty); return frag;
    }

    const rebuild = (): void => {
      requestAnimationFrame(async () => {
        dropdown.innerHTML = ''; dropdown.appendChild(await buildDropdownContent()); syncDropdownHeight();
      });
    };

    for (const pid of savedIds) {
      const open = expandedProviders.has(pid);
      const sep = document.createElement('div'); sep.className = 'tree-sep'; frag.appendChild(sep);

      const provRow = document.createElement('button');
      provRow.type = 'button'; provRow.className = 'tree-item tree-provider' + (open ? ' expanded' : '');
      provRow.setAttribute('aria-expanded', String(open));
      provRow.innerHTML = '<span class="tree-arrow-wrap">' + ICON_ARROW + '</span><span class="tree-label">' + pid.charAt(0).toUpperCase() + pid.slice(1) + '</span>';
      provRow.onclick = e => {
        e.stopPropagation();
        if (expandedProviders.has(pid)) expandedProviders.delete(pid); else expandedProviders.add(pid);
        rebuild();
      };
      frag.appendChild(provRow);

      if (!open) continue;

      const models = cachedModelsMap[pid];
      if (!models) {
        const loading = document.createElement('div');
        loading.className = 'tree-loading'; loading.dataset.provider = pid; loading.textContent = 'Loading models...';
        frag.appendChild(loading);
        if (!isFetching) {
          isFetching = true;
          fetchModelsForProvider(pid)
            .then(list => { cachedModelsMap[pid] = list; isFetching = false; if (expandedProviders.has(pid) && dropdownOpen) rebuild(); })
            .catch(() => { cachedModelsMap[pid] = []; isFetching = false; if (dropdownOpen) rebuild(); });
        }
        continue;
      }

      const autoModOn = selectedProviderId === pid && selectedModelId === 'auto';
      const autoModRow = document.createElement('button');
      autoModRow.type = 'button'; autoModRow.className = 'tree-item tree-model' + (autoModOn ? ' active' : '');
      autoModRow.innerHTML = '<span class="tree-label">Auto Model</span>' + (autoModOn ? '<span class="tree-tick">' + ICON_TICK + '</span>' : '');
      autoModRow.onclick = e => { e.stopPropagation(); select(pid, 'auto'); };
      frag.appendChild(autoModRow);

      if (!models.length) {
        const none = document.createElement('div');
        none.className = 'tree-empty'; none.textContent = 'No models available';
        frag.appendChild(none);
      }
      for (const mid of models) {
        const on = selectedProviderId === pid && selectedModelId === mid;
        const mSep = document.createElement('div'); mSep.className = 'tree-sep tree-sep-model'; frag.appendChild(mSep);
        const modRow = document.createElement('button');
        modRow.type = 'button'; modRow.className = 'tree-item tree-model' + (on ? ' active' : '');
        modRow.innerHTML = '<span class="tree-label">' + mid + '</span>' + (on ? '<span class="tree-tick">' + ICON_TICK + '</span>' : '');
        modRow.onclick = e => { e.stopPropagation(); select(pid, mid); };
        frag.appendChild(modRow);
      }
    }
    return frag;
  }

  async function refreshDropdown(): Promise<void> {
    dropdown.innerHTML = ''; dropdown.appendChild(await buildDropdownContent()); syncDropdownHeight();
  }
  function select(provId: string, modId: string): void {
    selectedProviderId = provId; selectedModelId = modId;
    save('asuum_selected_provider', provId); save('asuum_selected_model', modId);
    updateTriggerLabel(); closeDropdown();
    document.dispatchEvent(new CustomEvent('asuum:provider-changed', { detail: { provider: provId, model: modId } }));
  }
  async function openDropdown(): Promise<void> {
    dropdownOpen = true; applyDropdownPosition(); syncDropdownHeight();
    selectorWrap.classList.add('open'); trigger.setAttribute('aria-expanded', 'true');
    await refreshDropdown();
  }
  function closeDropdown(): void {
    dropdownOpen = false; selectorWrap.classList.remove('open'); trigger.setAttribute('aria-expanded', 'false');
  }
  async function toggleDropdown(e?: Event): Promise<void> {
    if (e) e.stopPropagation();
    if (dropdownOpen) closeDropdown(); else await openDropdown();
  }

  updateTriggerLabel();
  trigger.addEventListener('click', toggleDropdown);
  document.addEventListener('click', (e: MouseEvent) => {
    if (dropdownOpen && !selectorWrap.contains(e.target as Node)) closeDropdown();
  });
  document.addEventListener('keydown', (e: KeyboardEvent) => { if (e.key === 'Escape' && dropdownOpen) closeDropdown(); });

  const refreshOpenDropdown = (): void => { if (!dropdownOpen) return; applyDropdownPosition(); syncDropdownHeight(); };
  window.addEventListener('resize', refreshOpenDropdown);
  window.addEventListener('orientationchange', () => { setTimeout(refreshOpenDropdown, 150); });
  window.visualViewport?.addEventListener('resize', refreshOpenDropdown);
  document.addEventListener('asuum:input-geometry', refreshOpenDropdown);

  selectorWrap.appendChild(trigger); selectorWrap.appendChild(dropdown);
  actionsBar.insertBefore(selectorWrap, actionsBar.firstChild);

  /* ── Close button ── */
  const closeBtn = document.createElement('button');
  closeBtn.className = 'input-close-btn'; closeBtn.type = 'button';
  closeBtn.title = 'Minimize input'; closeBtn.innerHTML = ICON_MINIMIZE;
  inputContainer.appendChild(closeBtn);

  /* ── Fixed reveal ── */
  const fixedReveal = document.createElement('div'); fixedReveal.className = 'input-fixed-reveal';
  const line = document.createElement('div'); line.className = 'input-reveal-line';
  const box = document.createElement('button');
  box.className = 'input-reveal-box'; box.type = 'button'; box.title = 'Open input';
  box.setAttribute('aria-label', 'Open input'); box.innerHTML = ICON_EXPAND;
  line.appendChild(box); fixedReveal.appendChild(line); document.body.appendChild(fixedReveal);

  const REVEAL_H = 16;

  /**
   * ⚡ SMART ANCHOR
   *  dx   = panel-centre se horizontal offset (sidebar ke saath slide)
   *  absY = desktop-welcome (vertically centred) → locked absolute Y
   *  dy   = chat / mobile (bottom-anchored) → container.bottom se offset,
   *         isliye keyboard band hone pe line container ke saath neeche glide karti hai
   */
  interface RevealAnchor { dx: number; absY: number | null; dy: number }
  let revealAnchor: RevealAnchor | null = null;

  const bottomAnchored = (): boolean => {
    const p = document.getElementById('mainPanel');
    return isMobileView() || (!!p && p.classList.contains('chat-active'));
  };

  const placeReveal = (): void => {
    if (!revealAnchor) return;
    if (mobileSidebarOpen()) { fixedReveal.style.display = 'none'; return; }
    const c = inputContainer.getBoundingClientRect();
    const x = panelCentreX() + revealAnchor.dx;
    const y = revealAnchor.absY !== null ? revealAnchor.absY : (c.bottom + revealAnchor.dy);
    if (!Number.isFinite(y) || c.width <= 0) return;
    const topValue = `max(2px, min(${Math.round(y - REVEAL_H / 2)}px, calc(100% - ${REVEAL_H}px - env(safe-area-inset-bottom, 0px))))`;
    fixedReveal.style.cssText =
      `position:fixed!important;display:flex!important;height:${REVEAL_H}px!important;` +
      `top:${topValue}!important;bottom:auto!important;left:${Math.round(x)}px!important;` +
      `right:auto!important;transform:translateX(-50%)!important;overflow:visible!important;`;
  };

  const hideReveal = (): void => {
    fixedReveal.classList.remove('settling');
    fixedReveal.style.display = 'none';
  };
  hideReveal();

  const repositionRevealIfClosed = (): void => {
    if (inputOpen) return;
    if (mobileSidebarOpen()) { fixedReveal.style.display = 'none'; return; }
    if (!revealAnchor) {
      const c = inputContainer.getBoundingClientRect();
      if (c.width <= 0) return;
      revealAnchor = bottomAnchored()
        ? { dx: 0, absY: null, dy: -(closeBtn.offsetHeight || 20) / 2 }
        : { dx: 0, absY: c.bottom - (closeBtn.offsetHeight || 20) / 2, dy: 0 };
    }
    placeReveal();
  };

  /* ⚡ Layout ticker — sidebar / keyboard settle ke dauraan har frame sync */
  let followRaf: number | null = null;
  let followUntil = 0;
  const followLayout = (ms: number, glide = false): void => {
    followUntil = Math.max(followUntil, performance.now() + ms);
    if (glide) fixedReveal.classList.add('settling');
    if (followRaf !== null) return;
    const tick = (): void => {
      inputApi.refresh();
      repositionRevealIfClosed();
      if (performance.now() < followUntil) {
        followRaf = requestAnimationFrame(tick);
      } else {
        followRaf = null;
        fixedReveal.classList.remove('settling');
        inputApi.refresh();
        repositionRevealIfClosed();
      }
    };
    followRaf = requestAnimationFrame(tick);
  };

  /* Sidebar watch → mobile pe reveal hide, desktop pe frame-sync */
  const sidebarEl = document.getElementById('sidebar');
  if (sidebarEl && typeof MutationObserver !== 'undefined') {
    new MutationObserver(() => { repositionRevealIfClosed(); followLayout(SIDEBAR_ANIM_MS); })
      .observe(sidebarEl, { attributes: true, attributeFilter: ['class', 'style'] });
  }
  const mobileOverlay = document.querySelector('.sidebar-mobile-overlay');
  if (mobileOverlay && typeof MutationObserver !== 'undefined') {
    new MutationObserver(() => repositionRevealIfClosed())
      .observe(mobileOverlay, { attributes: true, attributeFilter: ['class'] });
  }
  const sidebarToggle = document.getElementById('sidebarToggle');
  if (sidebarToggle) sidebarToggle.addEventListener('click', () => { repositionRevealIfClosed(); followLayout(SIDEBAR_ANIM_MS); });
  document.addEventListener('asuum:sidebar-toggle', () => { repositionRevealIfClosed(); followLayout(SIDEBAR_ANIM_MS); });

  /* Mode switch → anchor invalidate */
  document.addEventListener('asuum:welcome-mode', () => {
    revealAnchor = null;
    if (inputOpen) { hideReveal(); inputApi.refresh(); followLayout(220); return; }
    inputOpen = true; hideReveal(); inputApi.refresh();
    requestAnimationFrame(() => {
      inputField.style.height = ''; inputField.style.minHeight = '';
      inputField.style.maxHeight = ''; inputField.style.overflowY = '';
      inputApi.refresh();
    });
  });
  document.addEventListener('asuum:chat-mode', () => { revealAnchor = null; followLayout(220); });

  let lastToggleAt = 0;
  const toggleInput = (e?: Event): void => {
    if (e) { e.stopPropagation(); e.preventDefault(); }
    const now = Date.now(); if (now - lastToggleAt < 220) return; lastToggleAt = now;
    inputOpen = !inputOpen; closeDropdown();

    if (inputOpen) {
      /* ⚡ INSTANT OPEN */
      revealAnchor = null; hideReveal();
      inputField.style.height = ''; inputField.style.minHeight = '';
      inputField.style.maxHeight = ''; inputField.style.overflowY = '';
      inputApi.refresh();
      requestAnimationFrame(() => { inputField.focus(); inputApi.refresh(); });
    } else {
      /* ⚡ INSTANT CLOSE + keyboard foran dismiss */
      const btnR = closeBtn.getBoundingClientRect();
      const contR = inputContainer.getBoundingClientRect();
      const cx = panelCentreX();
      const btnCy = btnR.height > 0 ? btnR.top + btnR.height / 2 : contR.bottom - (closeBtn.offsetHeight || 20) / 2;
      const btnCx = btnR.width > 0 ? btnR.left + btnR.width / 2 : cx;

      revealAnchor = bottomAnchored()
        ? { dx: btnCx - cx, absY: null, dy: btnCy - contR.bottom }
        : { dx: btnCx - cx, absY: btnCy, dy: 0 };

      inputField.blur();
      const active = document.activeElement;
      if (active instanceof HTMLElement && active !== document.body) active.blur();

      inputApi.refresh();                 /* closed → resting bottom foran */
      requestAnimationFrame(placeReveal); /* line foran dikhe */
      /* Keyboard dismiss ke dauraan line container ke saath neeche glide */
      followLayout(KEYBOARD_SETTLE_MS, true);
    }
  };

  closeBtn.addEventListener('click', toggleInput);
  box.addEventListener('click', toggleInput);
  line.addEventListener('click', toggleInput);
  inputContainer.addEventListener('click', (e: MouseEvent) => {
    if (inputOpen) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.closest('.input-close-btn') || t.closest('.provider-selector-wrap'))) return;
    toggleInput(e);
  });

  window.addEventListener('resize', () => { repositionRevealIfClosed(); followLayout(200); });
  window.addEventListener('orientationchange', () => { setTimeout(() => { revealAnchor = null; repositionRevealIfClosed(); followLayout(240); }, 150); });
  window.visualViewport?.addEventListener('resize', () => { repositionRevealIfClosed(); if (!inputOpen) followLayout(180, true); });
  document.addEventListener('asuum:input-geometry', repositionRevealIfClosed);

  const autoResize = (): void => {
    if (!inputOpen) return;
    if (inputField.value.trim() === '') {
      inputField.style.height = ''; inputField.style.overflowY = 'hidden';
      if (sendBtn) sendBtn.disabled = true; emitGeometry(); return;
    }
    inputField.style.height = 'auto'; inputField.style.overflowY = 'hidden';
    const sh = inputField.scrollHeight;
    if (sh > MAX_HEIGHT) { inputField.style.height = MAX_HEIGHT + 'px'; inputField.style.overflowY = 'auto'; }
    else { inputField.style.height = sh + 'px'; inputField.style.overflowY = 'hidden'; }
    if (sendBtn) sendBtn.disabled = inputField.value.trim().length === 0;
    if (dropdownOpen) syncDropdownHeight();
    emitGeometry();
  };

  const sendMessage = (): void => {
    const text = inputField.value.trim(); if (!text) return;
    eventBus.emit('NEW_MESSAGE', { text, sender: 'user', provider: selectedProviderId, model: selectedModelId });
    document.dispatchEvent(new Event('asuum:message-sent'));
    inputField.value = ''; inputField.style.height = ''; inputField.style.overflowY = 'hidden';
    inputField.dispatchEvent(new Event('input'));
    if (sendBtn) sendBtn.disabled = true;
  };

  inputField.addEventListener('input', autoResize);
  inputField.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendMessage(); }
  });
  if (sendBtn) { sendBtn.addEventListener('click', sendMessage); sendBtn.disabled = true; }
  if (plusBtn) plusBtn.addEventListener('click', () => { console.log('➕ Plus clicked'); });
  autoResize();
  inputApi.refresh();
}