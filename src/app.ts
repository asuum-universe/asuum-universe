/**
 * ============================================
 * FILE: app.ts — ULTRA OPTIMIZED ENTRY POINT
 * 3-Phase Priority Loading + Performance Monitor + SW + Splash + Brand
 * ============================================
 * CSS LAYERING RULE:
 *   har feature ka base/desktop layer pehle, mobile override layer baad mein.
 *   asuum-logo.css SABSE LAST → sidebar brand fit guaranteed.
 * ============================================
 */

// ===== CSS IMPORTS (order = cascade priority) =====
import './app.css';

/* Splash — exit layer (core splash index.html mein inline hai) */
import './features/splash-screen/splash-screen-css/splash-main.css';

/* Welcome — base/desktop, then mobile overrides */
import './features/welcome-screen/welcome-css/welcome-main.css';
import './features/welcome-screen/welcome-css/welcome-mobile.css';

/* Input box — base/desktop, then mobile overrides */
import './features/input-box/input-box-css/input-main.css';
import './features/input-box/input-box-css/input-mobile.css';

/* Chat screen — base/desktop, then mobile overrides */
import './features/chat-screen/chat-screen-css/chat-main.css';
import './features/chat-screen/chat-screen-css/chat-mobile.css';

/* Sidebar — base/desktop, then mobile overrides */
import './features/sidebar/sidebar-css/sidebar-main.css';
import './features/sidebar/sidebar-css/sidebar-mobile.css';

/* Header — base/desktop, then mobile overrides */
import './features/header/header-css/header-main.css';
import './features/header/header-css/header-mobile.css';

import './features/model-hub/model-hub-css/model-hub-main.css';
import './features/chat-rules/chat-rules-css/chat-rules-main.css';
import './features/command-palette/command-palette-css/palette-main.css';

/* ⚡ Brand mark — SABSE LAST (sidebar-main.css ko override karta hai) */
import './components/asuum-logo.css';

// ===== PERFORMANCE MONITOR =====
import { PerformanceMonitor } from './core/performance';

// ===== LOCAL AI (Universe File) =====
import { registerTestHarness } from './core/local-ai';

// ===== SPLASH CONTROLLER =====
import { dismissSplash, forceRemoveSplash } from './features/splash-screen/splash-screen-ts/splash-ui';

// ===== BRAND MARK =====
import { mountSidebarLogo } from './components/AsuumLogo';

// ===== PHASE 1: CRITICAL FEATURES =====
import { initializeWelcomeUI } from './features/welcome-screen/welcome-ts/welcome-ui';
import { runWelcomeInitServices } from './features/welcome-screen/services/welcome-init.service';
import { initializeWelcomeCollaboration } from './features/welcome-screen/collaboration';

import { initializeInputUI } from './features/input-box/input-box-ts/input-ui';
import { runInputInitServices } from './features/input-box/services/input-init.service';
import { initializeInputCollaboration } from './features/input-box/collaboration';

import { initializeChatUI } from './features/chat-screen/chat-screen-ts/chat-ui';
import { runChatInitServices } from './features/chat-screen/services/chat-init.service';
import { initializeChatCollaboration } from './features/chat-screen/collaboration';

// ===== ICONS =====
const ICON_MAXIMIZE = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <path d="M8 3H5a2 2 0 0 0-2 2v3"></path>
  <path d="M21 8V5a2 2 0 0 0-2-2h-3"></path>
  <path d="M3 16v3a2 2 0 0 0 2 2h3"></path>
  <path d="M16 21h3a2 2 0 0 0 2-2v-3"></path>
</svg>`;

console.log('🚀 Asuum Universe Starting (Ultra Optimized)...');

// ===== LAZY LOAD STATE =====
let sidebarLoaded = false;
let headerLoaded = false;
let modelHubLoaded = false;
let chatRulesLoaded = false;
let paletteLoaded = false;
let hubExitWired = false;
let swWired = false;

/**
 * ============================================
 * ⚡ SERVICE WORKER REGISTRATION
 * ============================================
 */
function registerServiceWorker(): void {
  if (swWired) return;
  swWired = true;

  if (!('serviceWorker' in navigator)) return;
  if (!import.meta.env.PROD) {
    console.log('ℹ️ SW skipped (dev mode)');
    return;
  }

  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js', { scope: '/' })
      .then((reg) => {
        console.log('✅ Service Worker registered — offline shell active');
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              nw.postMessage('SKIP_WAITING');
            }
          });
        });
      })
      .catch((err: unknown) => {
        console.warn('SW registration failed:', err);
      });
  });
}

/**
 * ============================================
 * MAIN INITIALIZATION — 3-PHASE PRIORITY LOADING
 * ============================================
 */
async function initializeApp(): Promise<void> {
  console.log('📦 3-Phase Priority Loading Started...');

  console.log('  🚀 Phase 0: Performance Monitor');
  PerformanceMonitor.initialize();

  console.log('  ⚡ Phase 1: Critical UI (immediate)');
  runWelcomeInitServices();
  initializeWelcomeUI();
  initializeWelcomeCollaboration();

  runInputInitServices();
  initializeInputUI();
  initializeInputCollaboration();

  runChatInitServices();
  initializeChatUI();
  initializeChatCollaboration();

  mountSidebarLogo();
  registerTestHarness();
  registerServiceWorker();

  requestAnimationFrame(() => {
    document.body.classList.add('app-ready');
    dismissSplash();
    console.log('✅ App Ready! (Critical UI loaded in <100ms)');
  });

  setTimeout(async () => {
    console.log('  ⏳ Phase 2: Deferred UI');
    await loadSidebar();
    await loadHeader();
    setupHubFullscreenExit();
  }, 150);

  loadHeavyFeaturesOnIdle();
}

async function loadSidebar(): Promise<void> {
  if (sidebarLoaded) return;
  try {
    console.log('    → Loading Sidebar...');
    const { initializeSidebarUI } = await import('./features/sidebar/sidebar-ts/sidebar-ui');
    initializeSidebarUI();
    mountSidebarLogo();
    sidebarLoaded = true;
  } catch (error) {
    console.error('Failed to load Sidebar:', error);
  }
}

async function loadHeader(): Promise<void> {
  if (headerLoaded) return;
  try {
    console.log('    → Loading Header...');
    const [
      { initializeHeaderUI },
      { runHeaderInitServices },
      { initializeHeaderCollaboration },
    ] = await Promise.all([
      import('./features/header/header-ts/header-ui'),
      import('./features/header/services/header-init.service'),
      import('./features/header/collaboration'),
    ]);
    runHeaderInitServices();
    initializeHeaderUI();
    initializeHeaderCollaboration();
    headerLoaded = true;
  } catch (error) {
    console.error('Failed to load Header:', error);
  }
}

function loadHeavyFeaturesOnIdle(): void {
  const loadAll = async (): Promise<void> => {
    await loadModelHub();
    await loadChatRules();
    await loadCommandPalette();
    console.log('✅ All heavy features loaded in background!');
  };

  if ('requestIdleCallback' in window) {
    (window as unknown as { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => void })
      .requestIdleCallback(() => { void loadAll(); }, { timeout: 3000 });
  } else {
    setTimeout(() => { void loadAll(); }, 2000);
  }
}

async function loadModelHub(): Promise<void> {
  if (modelHubLoaded) return;
  try {
    console.log('    → Loading Model Hub...');
    const [
      { initializeModelHubUI },
      { initializeModelHubCollaboration },
    ] = await Promise.all([
      import('./features/model-hub/model-hub-ts/model-hub-ui'),
      import('./features/model-hub/collaboration'),
    ]);
    initializeModelHubUI();
    initializeModelHubCollaboration();
    modelHubLoaded = true;
  } catch (error) {
    console.error('Failed to load Model Hub:', error);
  }
}

async function loadChatRules(): Promise<void> {
  if (chatRulesLoaded) return;
  try {
    console.log('    → Loading Chat Rules...');
    const [
      { initializeChatRulesUI },
      { runChatRulesInitServices },
      { initializeChatRulesCollaboration },
    ] = await Promise.all([
      import('./features/chat-rules/chat-rules-ts/chat-rules-ui'),
      import('./features/chat-rules/services/chat-rules-init.service'),
      import('./features/chat-rules/collaboration'),
    ]);
    runChatRulesInitServices();
    initializeChatRulesUI();
    initializeChatRulesCollaboration();
    chatRulesLoaded = true;
  } catch (error) {
    console.error('Failed to load Chat Rules:', error);
  }
}

async function loadCommandPalette(): Promise<void> {
  if (paletteLoaded) return;
  try {
    console.log('    → Loading Command Palette...');
    const [
      { initializeCommandPaletteUI },
      { initializeCommandPaletteCollaboration },
    ] = await Promise.all([
      import('./features/command-palette/command-palette-ts/palette-ui'),
      import('./features/command-palette/collaboration'),
    ]);
    initializeCommandPaletteUI();
    initializeCommandPaletteCollaboration();
    paletteLoaded = true;
  } catch (error) {
    console.error('Failed to load Command Palette:', error);
  }
}

/**
 * ============================================
 * HUB FULLSCREEN EXIT (only)
 * ============================================
 */
function setupHubFullscreenExit(): void {
  if (hubExitWired) return;
  hubExitWired = true;

  document.addEventListener('click', (e: Event) => {
    const target = e.target as HTMLElement | null;
    if (!target || !target.closest('#sidebarToggle,.sb-toggle-btn')) return;

    const sidebar = document.getElementById('sidebar');
    if (!sidebar || !sidebar.classList.contains('hub-fullscreen')) return;

    sidebar.classList.remove('hub-fullscreen');
    const fsBtn = document.getElementById('hubFullscreenBtn');
    if (fsBtn) {
      fsBtn.innerHTML = ICON_MAXIMIZE;
      fsBtn.title = 'Fullscreen';
    }
  }, true);
}

// ===== START APP =====
document.addEventListener('DOMContentLoaded', () => {
  void initializeApp().catch((err: unknown) => {
    console.error('App init failed:', err);
    forceRemoveSplash();
    document.body.classList.add('app-ready');
  });
});