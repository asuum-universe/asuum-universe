/** welcome-ui.ts — V2 · ATOMIC THEME SWAP (zero flicker) */
import{PerformanceMonitor}from'../../../core/performance';

const TEXTS={welcome:{line1:'Welcome to Asuum',line2:'Your personal AI assistant & workspace',final:'How can I help you today?'}};
const MAIN_THEME_KEY='asuum_main_theme';
let seqId=0,lastMode='',jellyInjected=false,updating=false;
let themeSwapToken=0;

export function setExplicitNewTabClicked(_v:boolean):void{}
export function injectNewTabColor(_dot:string,_hover:string,_active:string):void{}
export function clearInjectedColor():void{}

function getStoredMainTheme():'light'|'dark'|null{try{return localStorage.getItem(MAIN_THEME_KEY) as 'light'|'dark'|null}catch{return null}}
function getSystemTheme():'light'|'dark'{return window.matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'}

function applyMainTheme(theme:'light'|'dark'):void{
  const root=document.documentElement;
  if(theme==='dark'){document.body.classList.add('main-dark');root.classList.add('asuum-dark')}
  else{document.body.classList.remove('main-dark');root.classList.remove('asuum-dark')}
  /* Native scrollbars / form controls bhi instantly match karein */
  root.style.colorScheme=theme;
}

/**
 * ⚡ ATOMIC THEME SWAP
 * 1. Freeze class → saari transitions 0 (animations chalti rehti hain)
 * 2. Theme class swap + colorScheme
 * 3. EK forced reflow (50-element getComputedStyle loop nahi)
 * 4. Do frame baad freeze hatao → koi mid-flight transition restart nahi
 * Token guard: rapid toggles pe purana cleanup naye swap ko tod nahi sakta.
 */
function swapTheme(theme:'light'|'dark'):void{
  const root=document.documentElement;
  const token=++themeSwapToken;
  root.classList.add('theme-switching');
  applyMainTheme(theme);
  /* Single layout flush — poore document ka, per-element nahi */
  void root.offsetHeight;
  const release=():void=>{
    if(token!==themeSwapToken)return;
    root.classList.remove('theme-switching');
  };
  requestAnimationFrame(()=>{
    void root.offsetHeight;
    requestAnimationFrame(release);
  });
  /* Background tab / throttled rAF fallback */
  setTimeout(release,140);
}

function initMainTheme():void{
  const stored=getStoredMainTheme();
  const theme=stored||getSystemTheme();
  /* First paint bhi freeze ke andar → initial flash nahi */
  document.documentElement.classList.add('theme-switching');
  applyMainTheme(theme);
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    document.documentElement.classList.remove('theme-switching');
  }));
  window.matchMedia('(prefers-color-scheme:dark)').addEventListener('change',e=>{
    if(!getStoredMainTheme())swapTheme(e.matches?'dark':'light');
  });
}

/** ✅ EXPORTED for three-line menu toggle */
export function toggleMainTheme():void{
  const isDark=document.body.classList.contains('main-dark');
  const newTheme=isDark?'light':'dark';
  swapTheme(newTheme);
  try{localStorage.setItem(MAIN_THEME_KEY,newTheme)}catch{}
}

export function initializeWelcomeUI():void{
  console.log('✨ Welcome UI (V2 · atomic theme swap · shadow-free hero)');
  initMainTheme();
  injectJelly();injectHero();watchPanel();
  PerformanceMonitor.getQualityManager().onChange((q:string)=>console.log(`✨ Quality: ${q}`));
  PerformanceMonitor.getCleanupManager().onCleanup(()=>{});
  setTimeout(()=>refresh(),150);
  setTimeout(()=>{const ic=document.querySelector('.main-panel:not(.chat-active) .input-container');if(ic)ic.classList.add('visible')},800);
}

function injectJelly():void{
  if(jellyInjected)return;
  const p=document.getElementById('mainPanel');
  if(!p||p.querySelector('.jelly-canvas')){jellyInjected=true;return}
  const c=document.createElement('div');c.className='jelly-canvas';c.setAttribute('aria-hidden','true');
  c.innerHTML='<div class="jelly-blob jelly-blob-1"></div><div class="jelly-blob jelly-blob-2"></div><div class="jelly-blob jelly-blob-3"></div>';
  const hero=p.querySelector('.welcome-hero-container');
  hero?p.insertBefore(c,hero):p.insertBefore(c,p.firstChild);
  jellyInjected=true;
}

function injectHero():void{
  const p=document.getElementById('mainPanel');if(!p)return;
  p.querySelector('.welcome-hero-container')?.remove();
  const hc=document.createElement('div');hc.className='welcome-hero-container';hc.id='welcomeContainer';
  hc.appendChild(Object.assign(document.createElement('div'),{className:'welcome-line',id:'welcomeLine1'}));
  hc.appendChild(Object.assign(document.createElement('div'),{className:'welcome-line subtitle-line',id:'welcomeLine2'}));
  p.appendChild(hc);
}

function getMode():'welcome'|'none'{const panel=document.getElementById('mainPanel');if(!panel)return'none';if(panel.classList.contains('chat-active'))return'none';return'welcome'}

function refresh():void{
  if(updating)return;updating=true;
  try{
    const panel=document.getElementById('mainPanel');if(!panel)return;
    const mode=getMode();
    if(mode!=='none'&&mode!==lastMode){lastMode=mode;runText(mode)}
    else if(mode==='none'){lastMode='none'}
    if(mode!=='none'){setTimeout(()=>{const ic=panel.querySelector('.input-container') as HTMLElement|null;if(ic)ic.classList.add('visible')},300)}
  }finally{requestAnimationFrame(()=>{updating=false})}
}

function watchPanel():void{const p=document.getElementById('mainPanel');if(!p)return;new MutationObserver(()=>refresh()).observe(p,{attributes:true,attributeFilter:['class']})}

function runText(mode:'welcome'):void{
  seqId++;const myId=seqId;const alive=()=>myId===seqId;
  const l1=document.getElementById('welcomeLine1'),l2=document.getElementById('welcomeLine2'),ct=document.getElementById('welcomeContainer');
  if(!l1||!l2||!ct)return;
  const t=TEXTS[mode];l1.textContent='';l2.textContent='';ct.classList.remove('cursor-hidden');
  (async()=>{
    await wait(1200);if(!alive())return;
    await type(l1,t.line1,65,alive);if(!alive())return;
    await wait(400);if(!alive())return;
    await type(l2,t.line2,35,alive);if(!alive())return;
    await wait(2500);if(!alive())return;
    await del(l2,25,alive);if(!alive())return;
    await del(l1,25,alive);if(!alive())return;
    ct.classList.add('cursor-hidden');await wait(600);if(!alive())return;ct.classList.remove('cursor-hidden');
    await type(l1,t.final,55,alive);
  })();
}

async function type(el:HTMLElement,text:string,speed:number,alive:()=>boolean):Promise<void>{
  document.querySelectorAll('.typewriter-cursor').forEach(c=>c.remove());el.textContent='';
  const cur=document.createElement('span');cur.className='typewriter-cursor';
  for(const ch of text){if(!alive())return;el.textContent+=ch;el.appendChild(cur);const jitter=Math.floor(speed*0.15);await wait(Math.max(15,speed+Math.floor(Math.random()*jitter*2)-jitter))}
  if(alive())el.appendChild(cur);
}

async function del(el:HTMLElement,speed:number,alive:()=>boolean):Promise<void>{
  document.querySelectorAll('.typewriter-cursor').forEach(c=>c.remove());
  const cur=document.createElement('span');cur.className='typewriter-cursor';el.appendChild(cur);
  let t=el.textContent||'';
  while(t.length>0){if(!alive())return;const jitter=Math.floor(speed*0.2);await wait(Math.max(10,speed+Math.floor(Math.random()*jitter*2)-jitter));t=t.slice(0,-1);el.textContent=t;el.appendChild(cur)}
}

function wait(ms:number):Promise<void>{return new Promise(r=>setTimeout(r,ms))}