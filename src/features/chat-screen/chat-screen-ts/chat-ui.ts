/** chat-ui.ts — STREAMING + LIVE ACTIVITY TRACE + REGENERATE + INPUT-ANCHORED SCROLL */
import { eventBus } from '../../../event-bus';
import { routeChatRequestStream, ChatMessage } from '../../../core/ai-router';
import { onActivity, activityElapsed, type ActivitySnapshot, type ActivityStep } from '../../../core/ai-activity';
import { appendToCurrent, appendToSession, getCurrentSession, onSessionChange, updateMessageText, createSession, startNewChat, renameSession, deleteSession, deleteMessagesFromIndex, getMessagesUpTo, ChatSession } from '../services/chat-store';
import { getActiveTab, assignSessionToTab, createTab, setTabTitleAuto, hasUserRenamed } from '../../header/services/header-tabs-store';
import { toggleMainTheme } from '../../welcome-screen/welcome-ts/welcome-ui';

const MOBILE_BP = 768;
function isMobileVP(): boolean { return window.matchMedia(`(max-width:${MOBILE_BP}px)`).matches; }

let _openRulesModal:(()=>void)|null=null,_refreshRulesDot:(()=>void)|null=null;
function getOpenRulesModal():()=>void{if(!_openRulesModal){_openRulesModal=():void=>{const o=document.getElementById('crOverlay');if(o){o.classList.add('open');o.classList.add('active')}};}return _openRulesModal;}
function getRefreshRulesDot():()=>void{if(!_refreshRulesDot){_refreshRulesDot=():void=>{const d=document.getElementById('mmRulesDot');if(d){try{const s=localStorage.getItem('asuum-chat-rules');const on=!!s&&s!=='{"quick":[],"custom":""}';d.classList.toggle('active',on);d.classList.toggle('on',on);}catch{d.classList.remove('active');d.classList.remove('on')}}};}return _refreshRulesDot;}

const ICON_EDIT=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>`;
const ICON_COPY=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
const ICON_CHECK=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
const ICON_SAVE=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>`;
const ICON_LIKE=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></svg>`;
const ICON_DISLIKE=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17"/></svg>`;
const ICON_REGEN=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>`;
const ICON_SHARE=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>`;
const ICON_CODE_COPY=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
const ICON_UP=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>`;
const ICON_DOWN=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`;
const ICON_STOP=`<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>`;
const ICON_MOON_MENU=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
const ICON_SUN_MENU=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`;
const ICON_CHEV=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`;
const ICON_X_SM=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
const ICON_DASH=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><line x1="6" y1="12" x2="18" y2="12"/></svg>`;
const ICON_SPARK_SM=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z"/></svg>`;

const AA_ICON: Record<string, string> = {
  route: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M8.5 19h5a4 4 0 0 0 0-8h-3a4 4 0 0 1 0-8h5"/></svg>`,
  provider: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><line x1="7" y1="7.5" x2="7.01" y2="7.5"/><line x1="7" y1="16.5" x2="7.01" y2="16.5"/></svg>`,
  auth: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="10.5" width="15" height="10" rx="2.4"/><path d="M8.2 10.5V7.6a3.8 3.8 0 0 1 7.6 0v2.9"/></svg>`,
  discover: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.2" y2="16.2"/></svg>`,
  model: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="3"/><rect x="9" y="9" width="6" height="6"/></svg>`,
  endpoint: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3.2 12h17.6M12 3.2c2.5 2.8 2.5 15.2 0 17.6M12 3.2c-2.5 2.8-2.5 15.2 0 17.6"/></svg>`,
  stream: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 12 7 12 10 20 14 4 17 12 21 12"/></svg>`,
  free: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z"/></svg>`,
  info: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><line x1="12" y1="11" x2="12" y2="16.5"/><circle cx="12" cy="7.8" r="1" fill="currentColor" stroke="none"/></svg>`,
  warn: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9L2.4 17.5A1.9 1.9 0 0 0 4 20.4h16a1.9 1.9 0 0 0 1.6-2.9L13.7 3.9a1.9 1.9 0 0 0-3.4 0z"/><line x1="12" y1="9" x2="12" y2="13.5"/><circle cx="12" cy="16.8" r="1" fill="currentColor" stroke="none"/></svg>`,
};

interface PendingEdit{row:HTMLElement;bubble:HTMLElement;idx:number}
interface NewMessagePayload{text?:string;sender?:string;provider?:string;model?:string}

let pendingEdit:PendingEdit|null=null,isRegenerating=false,currentRenderedSessionId:string|null=null,userHasScrolledUp=false,newMessagesCount=0;
let scrollbarEl:HTMLElement|null=null,scrollbarThumb:HTMLElement|null=null,scrollbarTrack:HTMLElement|null=null,scrollbarHideTimeout:ReturnType<typeof setTimeout>|null=null;
let isDraggingScrollbar=false,dragStartY=0,dragStartScroll=0,rafId:number|null=null;
let systemEl:HTMLElement|null=null,pillarEl:HTMLElement|null=null,windowEl:HTMLElement|null=null;
let historyListEl:HTMLElement|null=null;
let historyScrollbarEl:HTMLElement|null=null,historyScrollbarThumb:HTMLElement|null=null,historyScrollbarTrack:HTMLElement|null=null;
let historyScrollUpBtn:HTMLElement|null=null,historyScrollDownBtn:HTMLElement|null=null,historyScrollInterval:ReturnType<typeof setInterval>|null=null,histSyncRaf:number|null=null;
let pillarItemEls:HTMLElement[]=[],pillarMessageRefs:HTMLElement[]=[],historyItemEls:HTMLElement[]=[],historyMessageRefs:HTMLElement[]=[];
let isDraggingHistory=false,historyDragStartY=0,historyDragStartScroll=0;
let thinkingRow:HTMLElement|null=null;
let lastUserBubbleEl:HTMLElement|null=null;
let menuRepositionRaf:number|null=null;
let scrollBtnEl:HTMLElement|null=null;
let scrollBtnRaf:number|null=null;
let inputResizeObs:ResizeObserver|null=null;
let inputAttrObs:MutationObserver|null=null;
let chatMutationObs:MutationObserver|null=null;
let scrollMutationObs:MutationObserver|null=null;

/* ⚡ STREAMING STATE */
let streamAbort:AbortController|null=null;
let streamRow:HTMLElement|null=null;
let streamBubble:HTMLElement|null=null;
let streamStopBtn:HTMLElement|null=null;
let streamText='';
let streamScrollRaf:number|null=null;
let isStreaming=false;

/* ⚡ LIVE ACTIVITY STATE */
let actRow:HTMLElement|null=null;
let actBox:HTMLElement|null=null;
let actHeadMeta:HTMLElement|null=null;
let actTimerEl:HTMLElement|null=null;
let actStepsEl:HTMLElement|null=null;
let actSummaryEl:HTMLElement|null=null;
let actUnsub:(()=>void)|null=null;
let actTick:ReturnType<typeof setInterval>|null=null;
const actStepEls=new Map<string,HTMLElement>();

const HIST_STRIDE=24;

function silentCopy(text:string):void{const ta=document.createElement('textarea');ta.value=text;ta.style.cssText='position:fixed;left:-9999px;top:-9999px;opacity:0;width:1px;height:1px;padding:0;border:none;outline:none;box-shadow:none;background:transparent';document.body.appendChild(ta);ta.focus();ta.select();try{document.execCommand('copy')}catch(_){}document.body.removeChild(ta)}

function appendThinkingRow():void{const l=document.getElementById('chatMessages');if(!l)return;removeThinkingRow();const row=document.createElement('div');row.className='message-row ai';row.id='aiThinkingRow';const group=document.createElement('div');group.className='message-group';const bubble=document.createElement('div');bubble.className='message-bubble';bubble.innerHTML=`<div class="thinking-indicator"><span class="thinking-dot"></span><span class="thinking-dot"></span><span class="thinking-dot"></span><span class="thinking-text">Asuum is thinking</span></div>`;group.appendChild(bubble);row.appendChild(group);const spacer=document.getElementById('chatEndSpacer');if(spacer&&spacer.parentNode===l){l.insertBefore(row,spacer)}else{l.appendChild(row)}thinkingRow=row}
function removeThinkingRow():void{const existing=document.getElementById('aiThinkingRow');if(existing)existing.remove();thinkingRow=null}

function startBubbleShimmer():void{
const ml=document.getElementById('chatMessages');
if(!ml)return;
const rows=ml.querySelectorAll('.message-row.user');
if(rows.length>0){lastUserBubbleEl=rows[rows.length-1]as HTMLElement;lastUserBubbleEl.classList.add('bubble-shimmer');}
}
function stopBubbleShimmer():void{if(lastUserBubbleEl){lastUserBubbleEl.classList.remove('bubble-shimmer');lastUserBubbleEl=null;}}

/* ==========================================================================
⚡ LIVE ACTIVITY TRACE — cinematic, niche thinking ke
========================================================================== */
function fmtMs(ms:number):string{
if(ms<1000)return `${Math.round(ms)}ms`;
return `${(ms/1000).toFixed(ms<10000?1:0)}s`;
}
function escA(s:string):string{return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}

function removeActivity():void{
actUnsub?.();actUnsub=null;
if(actTick){clearInterval(actTick);actTick=null;}
actRow?.remove();
actRow=null;actBox=null;actHeadMeta=null;actTimerEl=null;actStepsEl=null;actSummaryEl=null;
actStepEls.clear();
}

function ensureActivityRow():void{
const l=document.getElementById('chatMessages');if(!l)return;
removeActivity();

const row=document.createElement('div');
row.className='message-row ai-activity-row';
const box=document.createElement('div');
box.className='ai-activity live';

const head=document.createElement('button');
head.type='button';head.className='aa-head';
head.innerHTML=`<span class="aa-pulse"><i></i><i></i><i></i></span>`
+`<span class="aa-title">Asuum is working</span>`
+`<span class="aa-meta"></span>`
+`<span class="aa-timer">0.0s</span>`
+`<span class="aa-chev">${ICON_CHEV}</span>`;

const summary=document.createElement('div');
summary.className='aa-summary';

const steps=document.createElement('div');
steps.className='aa-steps';

box.append(head,summary,steps);
row.appendChild(box);

const think=document.getElementById('aiThinkingRow');
const spacer=document.getElementById('chatEndSpacer');
if(think&&think.parentNode===l)l.insertBefore(row,think);
else if(spacer&&spacer.parentNode===l)l.insertBefore(row,spacer);
else l.appendChild(row);

actRow=row;actBox=box;actStepsEl=steps;actSummaryEl=summary;
actHeadMeta=head.querySelector('.aa-meta');
actTimerEl=head.querySelector('.aa-timer');

head.addEventListener('click',()=>{box.classList.toggle('expanded');});

actTick=setInterval(()=>{if(actTimerEl)actTimerEl.textContent=fmtMs(activityElapsed());},100);
actUnsub=onActivity(renderActivity);
}

function stepEl(s:ActivityStep):HTMLElement{
const el=document.createElement('div');
el.className='aa-step';
el.dataset.id=s.id;
el.dataset.kind=s.kind;
el.innerHTML=`<span class="aa-ico">${AA_ICON[s.kind]??AA_ICON.info}</span>`
+`<span class="aa-body"><span class="aa-label"></span><span class="aa-detail"></span></span>`
+`<span class="aa-state"></span>`;
return el;
}

function paintStep(el:HTMLElement,s:ActivityStep):void{
el.dataset.status=s.status;
const lab=el.querySelector('.aa-label');
const det=el.querySelector('.aa-detail');
const st=el.querySelector('.aa-state');
if(lab)lab.textContent=s.label;
if(det){
const bits:string[]=[];
if(s.model)bits.push(s.model);
if(s.detail)bits.push(s.detail);
det.textContent=bits.join(' · ');
det.classList.toggle('empty',bits.length===0);
}
if(st){
if(s.status==='active')st.innerHTML=`<span class="aa-spin"></span>`;
else if(s.status==='ok')st.innerHTML=`${ICON_CHECK}${s.ms!==null?`<em>${fmtMs(s.ms)}</em>`:''}`;
else if(s.status==='fail')st.innerHTML=`${ICON_X_SM}`;
else if(s.status==='skip')st.innerHTML=`${ICON_DASH}`;
else st.innerHTML=`<span class="aa-dot"></span>`;
}
}

function renderActivity(snap:ActivitySnapshot):void{
if(!actBox||!actStepsEl)return;

if(actHeadMeta){
const src=snap.source??'';
const mdl=snap.model??'';
const mode=snap.mode==='free'?'free cloud':snap.mode==='local'?'on device':snap.mode==='cloud'?'your key':'';
const txt=[mode,src,mdl].filter(Boolean).join(' · ');
actHeadMeta.textContent=txt;
actHeadMeta.classList.toggle('empty',!txt);
}

for(const s of snap.steps){
let el=actStepEls.get(s.id);
if(!el){el=stepEl(s);actStepEls.set(s.id,el);actStepsEl.appendChild(el);}
paintStep(el,s);
}

const nearBottom=actStepsEl.scrollHeight-actStepsEl.scrollTop-actStepsEl.clientHeight<40;
if(nearBottom)actStepsEl.scrollTop=actStepsEl.scrollHeight;

if(!snap.running&&snap.endedAt!==null)collapseActivity(snap);
scheduleStreamScroll();
}

function collapseActivity(snap:ActivitySnapshot):void{
if(!actBox)return;
if(actTick){clearInterval(actTick);actTick=null;}
actBox.classList.remove('live');
actBox.classList.add('done');
actBox.classList.toggle('failed',!snap.ok);

const title=actBox.querySelector('.aa-title');
if(title)title.textContent=snap.ok?'How this answer was made':'Generation trace';

const total=snap.endedAt&&snap.startedAt?snap.endedAt-snap.startedAt:0;
if(actTimerEl)actTimerEl.textContent=fmtMs(total);

const tried=snap.steps.filter(s=>s.kind==='model').length;
const failed=snap.steps.filter(s=>s.status==='fail').length;
if(actSummaryEl){
const src=snap.source?`${snap.source}${snap.model?' · '+snap.model:''}`:'no source';
actSummaryEl.innerHTML=`<span class="aa-chip">${ICON_SPARK_SM}<span>${escA(src)}</span></span>`
+`<span class="aa-sum-txt">${tried} model${tried===1?'':'s'} tried${failed?` · ${failed} failed`:''} · ${snap.steps.length} steps</span>`;
}
}

/* ==========================================================================
⚡ STREAMING ENGINE
========================================================================== */
function beginStreamRow():void{
removeThinkingRow();
const l=document.getElementById('chatMessages');
if(!l)return;
const row=document.createElement('div');
row.className='message-row ai streaming';
const group=document.createElement('div');
group.className='message-group';
const bubble=document.createElement('div');
bubble.className='message-bubble stream-plain';
bubble.textContent='';
group.appendChild(bubble);
const stop=document.createElement('button');
stop.className='stream-stop-btn';
stop.type='button';
stop.title='Stop generating (Esc)';
stop.innerHTML=`${ICON_STOP}<span>Stop</span>`;
stop.addEventListener('click',()=>{streamAbort?.abort();});
group.appendChild(stop);
row.appendChild(group);
const spacer=document.getElementById('chatEndSpacer');
if(spacer&&spacer.parentNode===l)l.insertBefore(row,spacer);else l.appendChild(row);
streamRow=row;streamBubble=bubble;streamStopBtn=stop;streamText='';
}

function pushStreamToken(full:string):void{
if(!streamBubble)return;
streamText=full;
streamBubble.textContent=full;
scheduleStreamScroll();
}

function scheduleStreamScroll():void{
if(streamScrollRaf!==null)return;
streamScrollRaf=requestAnimationFrame(()=>{
streamScrollRaf=null;
const l=document.getElementById('chatMessages');
if(!l)return;
if(userHasScrolledUp){newMessagesCount=1;updateScrollToBottomButton();return;}
l.scrollTop=l.scrollHeight;
scheduleScrollBtn();
});
}

function cleanupStreamRow():void{
if(streamRow)streamRow.remove();
streamRow=null;streamBubble=null;streamStopBtn=null;streamText='';
}

function appendTip(text:string):void{
const l=document.getElementById('chatMessages');if(!l)return;
const row=document.createElement('div');
row.className='message-row asuum-tip-row';
const box=document.createElement('div');
box.className='asuum-tip';
box.innerHTML=`<span class="tip-ico">${ICON_SPARK_SM}</span><span class="tip-txt">${escA(text)}</span>`;
const btn=document.createElement('button');
btn.type='button';btn.className='tip-btn';btn.textContent='Open Model Hub';
btn.addEventListener('click',()=>document.getElementById('modelHubBtn')?.click());
box.appendChild(btn);
row.appendChild(box);
const spacer=document.getElementById('chatEndSpacer');
if(spacer&&spacer.parentNode===l)l.insertBefore(row,spacer);else l.appendChild(row);
}

function finalizeStreamRow(text:string,idx:number):void{
if(!streamRow||!streamBubble){
appendMessageNoScroll(text,'ai',idx);
addPermanentDivider();ensureBottomSpacer();
return;
}
const row=streamRow,bubble=streamBubble;
row.classList.remove('streaming');
row.dataset.idx=String(idx);
bubble.classList.remove('stream-plain');
bubble.innerHTML=renderMarkdown(text);
if(streamStopBtn){streamStopBtn.remove();streamStopBtn=null;}
const group=row.querySelector('.message-group')as HTMLElement|null;
if(group){
const actions=document.createElement('div');
actions.className='message-actions ai-actions';
actions.innerHTML=`<button class="msg-action-btn copy-btn" title="Copy"><span class="icon-copy">${ICON_COPY}</span><span class="icon-check">${ICON_CHECK}</span></button><button class="msg-action-btn save-btn" title="Save">${ICON_SAVE}</button><button class="msg-action-btn like-btn" title="Good">${ICON_LIKE}</button><button class="msg-action-btn dislike-btn" title="Bad">${ICON_DISLIKE}</button><button class="msg-action-btn regen-btn" title="Regenerate">${ICON_REGEN}</button><button class="msg-action-btn share-btn" title="Share">${ICON_SHARE}</button>`;
group.appendChild(actions);
wireActions(actions,bubble,text,'ai',row);
addCodeCopyButtons(bubble);
}
streamRow=null;streamBubble=null;streamText='';
addPermanentDivider();ensureBottomSpacer();
}

async function runStream(msgs:ChatMessage[],targetSessionId:string):Promise<void>{
const stillHere=():boolean=>getCurrentSession()?.id===targetSessionId;
streamAbort=new AbortController();
isStreaming=true;
let started=false;
document.dispatchEvent(new CustomEvent('asuum:ai-thinking-start'));
if(!thinkingRow)appendThinkingRow();
ensureActivityRow();
scrollToBottomSmart();
scheduleScrollBtn();
try{
const result=await routeChatRequestStream(
msgs,
(_piece,full)=>{
if(!stillHere())return;
if(!started){
started=true;
beginStreamRow();
document.dispatchEvent(new CustomEvent('asuum:ai-thinking-stop'));
}
pushStreamToken(full);
},
undefined,
undefined,
streamAbort.signal
);
removeThinkingRow();
document.dispatchEvent(new CustomEvent('asuum:ai-thinking-stop'));
const text=result?.text??streamText;
if(!text){cleanupStreamRow();return;}
if(stillHere()){
const idx=getCurrentSession()?.messages.length??0;
appendToCurrent(text,'ai');
finalizeStreamRow(text,idx);
if(result?.notice)appendTip(result.notice);
if(userHasScrolledUp){newMessagesCount+=1;updateScrollToBottomButton();}
else smartAutoScroll();
}else{
cleanupStreamRow();
appendToSession(targetSessionId,text,'ai');
}
}catch(error:unknown){
removeThinkingRow();
document.dispatchEvent(new CustomEvent('asuum:ai-thinking-stop'));
const aborted=streamAbort?.signal.aborted===true;
const partial=streamText;
if(partial&&stillHere()){
const idx=getCurrentSession()?.messages.length??0;
const finalText=aborted?partial:`${partial}\n\n⚠️ Stream interrupted.`;
appendToCurrent(finalText,'ai');
finalizeStreamRow(finalText,idx);
smartAutoScroll();
return;
}
cleanupStreamRow();
const errMsg=error instanceof Error?error.message:'Unknown error';
let em:string;
if(aborted)em='⏹️ Generation stopped.';
else if(errMsg.startsWith('NO_KEY:'))em=`⚠️ No API key for ${errMsg.replace('NO_KEY:','')}. Add it in Model Hub.`;
else if(errMsg==='LOCAL_MODEL_NOT_READY')em='⚠️ Local model not loaded yet. Select a cloud provider or wait for the model.';
else if(errMsg.includes('All providers failed'))em='⚠️ All AI providers failed. Check your API keys in Model Hub.';
else if(errMsg.includes('No base URL'))em='⚠️ No base URL configured. Reconnect in Model Hub.';
else em=`⚠️ ${errMsg}`;
if(stillHere()){
const idx=getCurrentSession()?.messages.length??0;
appendToCurrent(em,'ai');
appendMessageNoScroll(em,'ai',idx);
addPermanentDivider();ensureBottomSpacer();smartAutoScroll();
}else{
appendToSession(targetSessionId,em,'ai');
}
}finally{
isStreaming=false;
streamAbort=null;
if(streamStopBtn){streamStopBtn.remove();streamStopBtn=null;}
streamRow?.classList.remove('streaming');
}
}

export function stopStreaming():void{streamAbort?.abort();}
export function isGenerating():boolean{return isStreaming||isRegenerating;}

export function initializeChatUI():void{
console.log('💬 Chat UI (Streaming + Live Activity Trace)');
eventBus.on('NEW_MESSAGE',async(payload:NewMessagePayload)=>{
const text=payload?.text??'';if(!text)return;
if(isStreaming)return;
const panel=document.getElementById('mainPanel'),isOnWelcome=panel&&!panel.classList.contains('chat-active');
const currentSession=getCurrentSession(),isEmptySession=!currentSession||currentSession.messages.length===0;
const preview=text.length>30?`${text.slice(0,30)}…`:text;
if(isOnWelcome||isEmptySession){
const fresh=createSession();const activeTab=getActiveTab();
if(activeTab&&activeTab.sessionId===null){assignSessionToTab(activeTab.id,fresh.id);if(!hasUserRenamed(activeTab.id))setTabTitleAuto(activeTab.id,preview)}
else createTab(fresh.id,preview);
}
showChatScreen();
appendMessageNoScroll(text,'user');
appendToCurrent(text,'user');
scrollToBottomSmart();
scheduleScrollBtn();
await generateAiReply();
});
onSessionChange(()=>{
cancelEdit();stopBubbleShimmer();
const session=getCurrentSession(),newSessionId=session?.id??null;
if(newSessionId!==currentRenderedSessionId){
if(isStreaming){streamAbort?.abort();cleanupStreamRow();removeThinkingRow();}
removeActivity();
currentRenderedSessionId=newSessionId;userHasScrolledUp=false;newMessagesCount=0;
updateScrollToBottomButton();renderCurrentSession();
}
});
document.addEventListener('asuum:confirm-edit',confirmEdit);
const input=document.querySelector('.chat-input')as HTMLTextAreaElement|null;
if(input)input.addEventListener('keydown',(e:KeyboardEvent)=>{
if(e.key==='Escape'&&pendingEdit){e.preventDefault();cancelEdit();return;}
if(e.key==='Escape'&&isStreaming){e.preventDefault();stopStreaming();}
});
document.addEventListener('keydown',(e:KeyboardEvent)=>{
if(e.key==='Escape'&&isStreaming&&!pendingEdit){stopStreaming();}
});
wireMainMenu();wireScrollDetection();wireScrollToBottomButton();initializeCustomScrollbar();initializeTimelineSystem();
}

export function destroyChatUI():void{
streamAbort?.abort();
removeActivity();
inputResizeObs?.disconnect();inputResizeObs=null;
inputAttrObs?.disconnect();inputAttrObs=null;
chatMutationObs?.disconnect();chatMutationObs=null;
scrollMutationObs?.disconnect();scrollMutationObs=null;
stopHistAutoScroll();
if(scrollbarHideTimeout){clearTimeout(scrollbarHideTimeout);scrollbarHideTimeout=null;}
if(rafId!==null){cancelAnimationFrame(rafId);rafId=null;}
if(histSyncRaf!==null){cancelAnimationFrame(histSyncRaf);histSyncRaf=null;}
if(scrollBtnRaf!==null){cancelAnimationFrame(scrollBtnRaf);scrollBtnRaf=null;}
if(streamScrollRaf!==null){cancelAnimationFrame(streamScrollRaf);streamScrollRaf=null;}
if(menuRepositionRaf!==null){cancelAnimationFrame(menuRepositionRaf);menuRepositionRaf=null;}
cleanupStreamRow();removeThinkingRow();
isStreaming=false;isRegenerating=false;
}

function scrollToBottomSmart():void{const l=document.getElementById('chatMessages');if(!l||userHasScrolledUp)return;requestAnimationFrame(()=>{l.scrollTo({top:l.scrollHeight,behavior:'smooth'})})}

/* ==========================================================================
✅ SCROLL-TO-BOTTOM BUTTON
========================================================================== */
function positionScrollBtn():void{
const btn=scrollBtnEl;if(!btn)return;
const ic=document.querySelector('.input-container')as HTMLElement|null;
if(!ic)return;
const r=ic.getBoundingClientRect();
if(r.width<=0||r.height<=0)return;
const size=btn.offsetWidth||32;
const gap=8;
const vv=window.visualViewport;
const vvTop=vv?vv.offsetTop:0;
const vvH=vv?vv.height:window.innerHeight;
const vvLeft=vv?vv.offsetLeft:0;
const vvW=vv?vv.width:window.innerWidth;
let x=r.right-size-2;
let y=r.top-size-gap;
if(x+size>vvLeft+vvW-6)x=vvLeft+vvW-size-6;
if(x<vvLeft+6)x=vvLeft+6;
if(y<vvTop+6)y=vvTop+6;
if(y+size>vvTop+vvH-6)y=vvTop+vvH-size-6;
btn.style.transform=`translate3d(${Math.round(x)}px,${Math.round(y)}px,0)`;
}
function scheduleScrollBtn():void{
if(scrollBtnRaf!==null)return;
scrollBtnRaf=requestAnimationFrame(()=>{scrollBtnRaf=null;positionScrollBtn();});
}

function initializeTimelineSystem():void{
const cs=document.querySelector('.chat-screen');
if(!cs||systemEl)return;
systemEl=document.createElement('div');systemEl.className='timeline-system tl-hidden';
pillarEl=document.createElement('div');pillarEl.className='timeline-pillar';
windowEl=document.createElement('div');windowEl.className='timeline-window';
historyListEl=document.createElement('div');historyListEl.className='history-list';
historyScrollbarEl=document.createElement('div');historyScrollbarEl.className='history-scrollbar';
historyScrollUpBtn=document.createElement('button');historyScrollUpBtn.className='history-scroll-btn';historyScrollUpBtn.innerHTML=ICON_UP;historyScrollUpBtn.title='Scroll up';
historyScrollbarTrack=document.createElement('div');historyScrollbarTrack.className='history-scrollbar-track';
historyScrollbarThumb=document.createElement('div');historyScrollbarThumb.className='history-scrollbar-thumb';
historyScrollDownBtn=document.createElement('button');historyScrollDownBtn.className='history-scroll-btn';historyScrollDownBtn.innerHTML=ICON_DOWN;historyScrollDownBtn.title='Scroll down';
historyScrollbarTrack.appendChild(historyScrollbarThumb);
historyScrollbarEl.appendChild(historyScrollUpBtn);
historyScrollbarEl.appendChild(historyScrollbarTrack);
historyScrollbarEl.appendChild(historyScrollDownBtn);
windowEl.appendChild(historyListEl);
windowEl.appendChild(historyScrollbarEl);
systemEl.appendChild(pillarEl);
systemEl.appendChild(windowEl);
cs.appendChild(systemEl);
document.addEventListener('asuum:ai-thinking-start',()=>{
if(systemEl)systemEl.classList.add('laser-shimmer-active');
startBubbleShimmer();
});
document.addEventListener('asuum:ai-thinking-stop',()=>{
if(systemEl)systemEl.classList.remove('laser-shimmer-active');
stopBubbleShimmer();
});
historyScrollbarTrack.addEventListener('mousedown',startHistoryDrag);
document.addEventListener('mousemove',onHistoryDrag);
document.addEventListener('mouseup',stopHistoryDrag);
historyListEl.addEventListener('scroll',onHistoryScroll,{passive:true});
const bindHistArrow=(btn:HTMLElement|null,dir:number)=>{if(!btn)return;btn.addEventListener('mousedown',(e)=>{e.preventDefault();startHistAutoScroll(dir)});btn.addEventListener('mouseup',stopHistAutoScroll);btn.addEventListener('mouseleave',stopHistAutoScroll)};
bindHistArrow(historyScrollUpBtn,-1);
bindHistArrow(historyScrollDownBtn,1);
rebuildAll();
const ml=document.getElementById('chatMessages');
if(ml){
chatMutationObs=new MutationObserver(()=>rebuildAll());
chatMutationObs.observe(ml,{childList:true,subtree:true});
ml.addEventListener('scroll',updateActiveStates.bind(null,false),{passive:true});
}
window.addEventListener('resize',()=>{if(!isMobileVP())rebuildAll();});
}

function startHistAutoScroll(dir:number):void{stopHistAutoScroll();if(!historyListEl)return;historyListEl.scrollTop+=dir*30;historyScrollInterval=setInterval(()=>{if(historyListEl)historyListEl.scrollTop+=dir*30},80)}
function stopHistAutoScroll():void{if(historyScrollInterval){clearInterval(historyScrollInterval);historyScrollInterval=null}}
function onHistoryScroll():void{if(isMobileVP())return;updateHistoryScrollbarThumb();if(histSyncRaf!==null)return;histSyncRaf=requestAnimationFrame(()=>{histSyncRaf=null;rebuildPillar();updateActiveStates(true)})}
function updateTimelineVisibility():void{const ml=document.getElementById('chatMessages');if(!ml||!systemEl)return;const uc=ml.querySelectorAll('.message-row.user').length;if(uc>=2)systemEl.classList.remove('tl-hidden');else systemEl.classList.add('tl-hidden')}
function calcCapsuleHeight(count:number):number{const capped=Math.min(8,Math.max(2,count));return capped*24+14;}
function applyCapsuleHeight(count:number):void{const h=calcCapsuleHeight(count);if(pillarEl)pillarEl.style.height=h+'px';if(windowEl)windowEl.style.height=h+'px';if(historyListEl)historyListEl.style.height=h+'px';if(historyScrollbarEl)historyScrollbarEl.style.height=h+'px';}

function rebuildAll():void{if(isMobileVP())return;updateTimelineVisibility();rebuildHistory();rebuildPillar();updateActiveStates(false)}

function rebuildPillar():void{
if(isMobileVP())return;
if(!pillarEl||!historyListEl)return;
pillarEl.querySelectorAll('.timeline-item').forEach(el=>el.remove());
pillarItemEls=[];pillarMessageRefs=[];
const total=historyMessageRefs.length;
if(total<2)return;
let start=Math.floor(historyListEl.scrollTop/HIST_STRIDE);
const maxStart=Math.max(0,total-8);
start=Math.max(0,Math.min(start,maxStart));
const count=Math.min(8,total-start);
for(let i=0;i<count;i++){
const idx=start+i;const msg=historyMessageRefs[idx];const hItem=historyItemEls[idx];
const title=hItem?(hItem.querySelector('.history-title')?.textContent||''):'';
pillarMessageRefs.push(msg);
const item=document.createElement('div');item.className='timeline-item';item.dataset.index=String(idx);
const label=document.createElement('div');label.className='timeline-label';label.textContent=title;
const dash=document.createElement('div');dash.className='timeline-dash';
item.addEventListener('click',()=>msg.scrollIntoView({behavior:'smooth',block:'center'}));
item.appendChild(label);item.appendChild(dash);
pillarEl.appendChild(item);pillarItemEls.push(item);
}
applyCapsuleHeight(total);
}

function rebuildHistory():void{
if(isMobileVP())return;
if(!historyListEl)return;
const ml=document.getElementById('chatMessages');if(!ml)return;
historyListEl.innerHTML='';historyItemEls=[];historyMessageRefs=[];
const um=Array.from(ml.querySelectorAll('.message-row.user'))as HTMLElement[];
if(um.length<2)return;
historyMessageRefs=um;
historyMessageRefs.forEach((msg,i)=>{
const t=msg.querySelector('.message-bubble')?.textContent||'';
const p=t.length>40?t.slice(0,40)+'…':t;
const item=document.createElement('div');item.className='history-item';item.dataset.index=String(i);
const dot=document.createElement('div');dot.className='history-dot';
const title=document.createElement('div');title.className='history-title';title.textContent=p;
item.addEventListener('click',()=>msg.scrollIntoView({behavior:'smooth',block:'center'}));
item.appendChild(dot);item.appendChild(title);
historyListEl!.appendChild(item);historyItemEls.push(item);
});
historyListEl.scrollTop=historyListEl.scrollHeight;
applyCapsuleHeight(historyMessageRefs.length);
updateHistoryScrollbarThumb();
}

function updateActiveStates(noAutoScroll=false):void{
if(isMobileVP())return;
const ml=document.getElementById('chatMessages');if(!ml)return;
const st=ml.scrollTop,sh=ml.scrollHeight-ml.clientHeight;
if(sh<=0)return;
const vc=st+ml.clientHeight/2;
let pc=0,pd=Infinity;
pillarMessageRefs.forEach((m,i)=>{const d=Math.abs((m.offsetTop+m.offsetHeight/2)-vc);if(d<pd){pd=d;pc=i}});
pillarItemEls.forEach((it,i)=>it.classList.toggle('active',i===pc));
let hc=0,hd=Infinity;
historyMessageRefs.forEach((m,i)=>{const d=Math.abs((m.offsetTop+m.offsetHeight/2)-vc);if(d<hd){hd=d;hc=i}});
historyItemEls.forEach((it,i)=>it.classList.toggle('active',i===hc));
if(!noAutoScroll&&historyListEl&&historyItemEls[hc]){
const ae=historyItemEls[hc],lr=historyListEl.getBoundingClientRect(),ir=ae.getBoundingClientRect();
if(ir.top<lr.top||ir.bottom>lr.bottom)ae.scrollIntoView({behavior:'smooth',block:'nearest'});
}
updateHistoryScrollbarThumb();
}

function updateHistoryScrollbarThumb():void{
if(!historyListEl||!historyScrollbarThumb||!historyScrollbarTrack||!historyScrollbarEl)return;
const{scrollTop,scrollHeight,clientHeight}=historyListEl;
if(scrollHeight<=clientHeight){historyScrollbarEl.style.opacity='0';historyScrollbarEl.style.pointerEvents='none';return}
historyScrollbarEl.style.opacity='1';historyScrollbarEl.style.pointerEvents='auto';
const th=historyScrollbarTrack.clientHeight,r=clientHeight/scrollHeight;
const tH=Math.max(12,th*r),tT=(scrollTop/(scrollHeight-clientHeight))*(th-tH);
historyScrollbarThumb.style.height=`${tH}px`;historyScrollbarThumb.style.top=`${tT}px`;
}

function startHistoryDrag(e:MouseEvent):void{if(!historyScrollbarThumb||!historyScrollbarTrack||!historyListEl)return;e.preventDefault();isDraggingHistory=true;historyDragStartY=e.clientY;historyDragStartScroll=historyListEl.scrollTop;historyScrollbarThumb.classList.add('dragging');document.body.style.userSelect='none'}
function onHistoryDrag(e:MouseEvent):void{if(!isDraggingHistory||!historyScrollbarThumb||!historyScrollbarTrack||!historyListEl)return;const dy=e.clientY-historyDragStartY,tkH=historyScrollbarTrack.clientHeight-historyScrollbarThumb.clientHeight,scH=historyListEl.scrollHeight-historyListEl.clientHeight;if(tkH<=0)return;historyListEl.scrollTop=historyDragStartScroll+(dy/tkH)*scH}
function stopHistoryDrag():void{if(!isDraggingHistory)return;isDraggingHistory=false;historyScrollbarThumb?.classList.remove('dragging');document.body.style.userSelect=''}

function smartAutoScroll():void{const l=document.getElementById('chatMessages');if(!l||userHasScrolledUp)return;requestAnimationFrame(()=>{const rows=l.querySelectorAll('.message-row,.chat-end-marker-wrapper');if(!rows.length)return;const last=rows[rows.length-1]as HTMLElement;l.scrollTo({top:last.offsetTop+last.offsetHeight-l.clientHeight+3,behavior:'smooth'});scheduleScrollBtn();})}

function initializeCustomScrollbar():void{
const cs=document.querySelector('.chat-screen'),ml=document.getElementById('chatMessages');
if(!cs||!ml||scrollbarEl)return;
const hz=document.createElement('div');hz.className='chat-scrollbar-hover-zone';hz.addEventListener('mouseenter',showScrollbar);cs.appendChild(hz);
scrollbarEl=document.createElement('div');scrollbarEl.className='chat-scrollbar';
const au=document.createElement('div');au.className='scroll-arrow-up';au.innerHTML=ICON_UP;
let upIv:ReturnType<typeof setInterval>|null=null;
au.addEventListener('mousedown',()=>{showScrollbar();ml.scrollTo({top:0,behavior:'smooth'});upIv=setInterval(()=>{ml.scrollTop-=12},16)});
const stopUp=()=>{if(upIv){clearInterval(upIv);upIv=null}};
au.addEventListener('mouseup',stopUp);au.addEventListener('mouseleave',stopUp);
scrollbarTrack=document.createElement('div');scrollbarTrack.className='chat-scrollbar-track';
scrollbarThumb=document.createElement('div');scrollbarThumb.className='chat-scrollbar-thumb';
const ad=document.createElement('div');ad.className='scroll-arrow-down';ad.innerHTML=ICON_DOWN;
let dnIv:ReturnType<typeof setInterval>|null=null;
ad.addEventListener('mousedown',()=>{showScrollbar();ml.scrollTo({top:ml.scrollHeight,behavior:'smooth'});dnIv=setInterval(()=>{ml.scrollTop+=12},16)});
const stopDn=()=>{if(dnIv){clearInterval(dnIv);dnIv=null}};
ad.addEventListener('mouseup',stopDn);ad.addEventListener('mouseleave',stopDn);
scrollbarTrack.appendChild(scrollbarThumb);
scrollbarEl.appendChild(au);scrollbarEl.appendChild(scrollbarTrack);scrollbarEl.appendChild(ad);
cs.appendChild(scrollbarEl);
ml.addEventListener('scroll',handleScrollUpdate,{passive:true});
scrollbarTrack.addEventListener('mousedown',startScrollbarDrag);
document.addEventListener('mousemove',onScrollbarDrag,{passive:true});
document.addEventListener('mouseup',stopScrollbarDrag);
ml.addEventListener('mouseenter',showScrollbar);
setTimeout(()=>{updateScrollbarThumbSize();syncThumbPosition()},60);
scrollMutationObs=new MutationObserver(()=>{updateScrollbarThumbSize();syncThumbPosition()});
scrollMutationObs.observe(ml,{childList:true,subtree:true});
}

function showScrollbar():void{if(isMobileVP()||!scrollbarEl)return;scrollbarEl.classList.add('visible');if(scrollbarHideTimeout)clearTimeout(scrollbarHideTimeout);scrollbarHideTimeout=setTimeout(()=>{if(!isDraggingScrollbar&&scrollbarEl)scrollbarEl.classList.remove('visible')},700)}
function handleScrollUpdate():void{showScrollbar();if(rafId===null){rafId=requestAnimationFrame(()=>{rafId=null;if(!isMobileVP()){syncThumbPosition();updateActiveStates(false)}})}}
function syncThumbPosition():void{const m=document.getElementById('chatMessages');if(!m||!scrollbarThumb||!scrollbarTrack)return;const st=m.scrollTop,sh=m.scrollHeight-m.clientHeight,th=scrollbarTrack.clientHeight-scrollbarThumb.clientHeight;if(sh<=0)return;scrollbarThumb.style.top=`${(st/sh)*th}px`}
function updateScrollbarThumbSize():void{const m=document.getElementById('chatMessages');if(!m||!scrollbarThumb||!scrollbarTrack)return;if(m.scrollHeight<=m.clientHeight){scrollbarEl?.classList.remove('visible');if(scrollbarThumb){scrollbarThumb.style.height='0';scrollbarThumb.style.display='none'}return}if(scrollbarThumb)scrollbarThumb.style.display='block';scrollbarThumb.style.height=`${Math.max(16,scrollbarTrack.clientHeight*(m.clientHeight/m.scrollHeight))}px`}
function startScrollbarDrag(e:MouseEvent):void{if(!scrollbarThumb||!scrollbarTrack)return;e.preventDefault();isDraggingScrollbar=true;dragStartY=e.clientY;const m=document.getElementById('chatMessages');if(m)dragStartScroll=m.scrollTop;scrollbarThumb.classList.add('dragging');showScrollbar();document.body.style.userSelect='none'}
function onScrollbarDrag(e:MouseEvent):void{if(!isDraggingScrollbar||!scrollbarThumb||!scrollbarTrack)return;const m=document.getElementById('chatMessages');if(!m)return;const th=scrollbarTrack.clientHeight-scrollbarThumb.clientHeight,sh=m.scrollHeight-m.clientHeight;if(th<=0)return;m.scrollTop=dragStartScroll+((e.clientY-dragStartY)/th)*sh}
function stopScrollbarDrag():void{if(!isDraggingScrollbar)return;isDraggingScrollbar=false;scrollbarThumb?.classList.remove('dragging');document.body.style.userSelect='';if(scrollbarHideTimeout)clearTimeout(scrollbarHideTimeout);scrollbarHideTimeout=setTimeout(()=>{if(scrollbarEl&&!isDraggingScrollbar)scrollbarEl.classList.remove('visible')},700)}

function wireScrollDetection():void{
const l=document.getElementById('chatMessages');if(!l)return;
let d:ReturnType<typeof setTimeout>|null=null;
l.addEventListener('scroll',()=>{
if(d)clearTimeout(d);
d=setTimeout(()=>{
const{scrollTop,scrollHeight,clientHeight}=l;
if(scrollHeight-scrollTop-clientHeight<30&&userHasScrolledUp){userHasScrolledUp=false;newMessagesCount=0;updateScrollToBottomButton()}
else if(scrollHeight-scrollTop-clientHeight>=30&&!userHasScrolledUp){userHasScrolledUp=true;updateScrollToBottomButton()}
},60);
},{passive:true});
}

function wireScrollToBottomButton():void{
const b=document.getElementById('scrollToBottomBtn');if(!b)return;
scrollBtnEl=b;
b.addEventListener('click',()=>{userHasScrolledUp=false;newMessagesCount=0;smoothScrollToBottom();updateScrollToBottomButton()});
positionScrollBtn();
setTimeout(positionScrollBtn,120);
setTimeout(positionScrollBtn,400);
const ic=document.querySelector('.input-container')as HTMLElement|null;
if(ic){
if(typeof ResizeObserver!=='undefined'){
inputResizeObs=new ResizeObserver(()=>scheduleScrollBtn());
inputResizeObs.observe(ic);
}
inputAttrObs=new MutationObserver(()=>scheduleScrollBtn());
inputAttrObs.observe(ic,{attributes:true,attributeFilter:['class','style']});
}
window.addEventListener('resize',scheduleScrollBtn);
window.addEventListener('orientationchange',()=>setTimeout(scheduleScrollBtn,160));
window.visualViewport?.addEventListener('resize',scheduleScrollBtn);
window.visualViewport?.addEventListener('scroll',scheduleScrollBtn);
document.addEventListener('asuum:chat-mode',()=>setTimeout(scheduleScrollBtn,60));
document.addEventListener('asuum:welcome-mode',()=>setTimeout(scheduleScrollBtn,60));
}

function updateScrollToBottomButton():void{
const b=scrollBtnEl??document.getElementById('scrollToBottomBtn');if(!b)return;
const panel=document.getElementById('mainPanel');
const inChat=!!panel&&panel.classList.contains('chat-active');
const show=inChat&&userHasScrolledUp;
if(show)positionScrollBtn();
b.classList.toggle('visible',show);
b.title=newMessagesCount>0?`${newMessagesCount} new reply below`:'Scroll to latest';
}

function smoothScrollToBottom():void{const l=document.getElementById('chatMessages');if(!l)return;userHasScrolledUp=false;newMessagesCount=0;updateScrollToBottomButton();requestAnimationFrame(()=>{const rows=l.querySelectorAll('.message-row,.chat-end-marker-wrapper');if(rows.length>0){const last=rows[rows.length-1]as HTMLElement;l.scrollTo({top:last.offsetTop+last.offsetHeight-l.clientHeight+3,behavior:'smooth'})}else l.scrollTo({top:l.scrollHeight,behavior:'smooth'})})}

/* ─────────── THEME TOGGLE ─────────── */
function getThemeToggleHTML():string{
const isDark=document.body.classList.contains('main-dark');
return isDark?`${ICON_SUN_MENU}<span>Light Mode</span>`:`${ICON_MOON_MENU}<span>Dark Mode</span>`;
}
function updateThemeToggleIcon(btn:HTMLElement):void{btn.innerHTML=getThemeToggleHTML();}
function injectThemeToggleInMenu(menu:HTMLElement):void{
if(menu.querySelector('.mm-theme-toggle'))return;
const divider=document.createElement('div');divider.className='mm-divider mm-theme-divider';
const btn=document.createElement('button');btn.className='mm-item mm-theme-toggle';btn.type='button';
btn.innerHTML=getThemeToggleHTML();
btn.addEventListener('click',(e)=>{e.stopPropagation();toggleMainTheme();updateThemeToggleIcon(btn);requestAnimationFrame(positionMainMenu);});
menu.appendChild(divider);menu.appendChild(btn);
}
function positionMainMenu():void{
const wrap=document.getElementById('mmWrap');
const menu=document.getElementById('mmMenu');
if(!wrap||!menu)return;
menu.classList.remove('flip-up');
const r=wrap.getBoundingClientRect();
const mh=menu.offsetHeight||240;
const vv=window.visualViewport;
const vh=vv?vv.height:window.innerHeight;
const vTop=vv?vv.offsetTop:0;
const spaceBelow=vTop+vh-r.bottom-10;
const spaceAbove=r.top-vTop-10;
if(mh>spaceBelow&&spaceAbove>spaceBelow)menu.classList.add('flip-up');
}
function scheduleMenuReposition():void{
const wrap=document.getElementById('mmWrap');
if(!wrap||!wrap.classList.contains('open'))return;
if(menuRepositionRaf!==null)return;
menuRepositionRaf=requestAnimationFrame(()=>{menuRepositionRaf=null;positionMainMenu();});
}
function wireMainMenu():void{
const w=document.getElementById('mmWrap'),b=document.getElementById('mmBtn'),m=document.getElementById('mmMenu');
if(!w||!b||!m)return;
const close=():void=>{w.classList.remove('open');m.classList.remove('flip-up');b.setAttribute('aria-expanded','false');};
const open=():void=>{refreshMenuState();w.classList.add('open');b.setAttribute('aria-expanded','true');requestAnimationFrame(positionMainMenu);};
b.setAttribute('aria-haspopup','menu');
b.setAttribute('aria-expanded','false');
m.setAttribute('role','menu');
b.addEventListener('click',(e)=>{e.stopPropagation();if(w.classList.contains('open'))close();else open();});
document.addEventListener('pointerdown',(e)=>{
if(!w.classList.contains('open'))return;
if(w.contains(e.target as Node))return;
close();
},true);
document.addEventListener('click',(e)=>{if(!w.contains(e.target as Node))close()});
document.addEventListener('keydown',(e)=>{if(e.key==='Escape')close()});
m.querySelectorAll('.mm-item:not(.mm-theme-toggle)').forEach((it)=>{
(it as HTMLElement).addEventListener('click',(e)=>{
e.stopPropagation();
handleMenuAction((it as HTMLElement).dataset.action||'');
close();
});
});
injectThemeToggleInMenu(m);
window.addEventListener('resize',scheduleMenuReposition);
window.addEventListener('orientationchange',scheduleMenuReposition);
window.visualViewport?.addEventListener('resize',scheduleMenuReposition);
document.getElementById('chatMessages')?.addEventListener('scroll',scheduleMenuReposition,{passive:true});
document.addEventListener('asuum:chat-mode',scheduleMenuReposition);
document.addEventListener('asuum:welcome-mode',scheduleMenuReposition);
}
function refreshMenuState():void{const m=document.getElementById('mmMenu');if(!m)return;const p=document.getElementById('mainPanel'),ic=!!p&&p.classList.contains('chat-active');m.classList.toggle('welcome-mode',!ic);const s=getCurrentSession(),hc=ic&&!!s&&s.messages.length>0;m.querySelectorAll('.mm-item:not(.mm-theme-toggle)').forEach((it)=>{const a=(it as HTMLElement).dataset.action;it.classList.toggle('disabled',(a==='rename'||a==='export'||a==='delete')&&!hc)});getRefreshRulesDot()();const tb=m.querySelector('.mm-theme-toggle')as HTMLElement|null;if(tb)updateThemeToggleIcon(tb)}
function handleMenuAction(action:string):void{const s=getCurrentSession();switch(action){case'new-chat':if(isStreaming)stopStreaming();startNewChat();currentRenderedSessionId=null;userHasScrolledUp=false;newMessagesCount=0;updateScrollToBottomButton();const inp=document.querySelector('.chat-input')as HTMLTextAreaElement|null;if(inp){inp.value='';inp.dispatchEvent(new Event('input'));inp.focus()}break;case'rename':if(!s)return;const n=prompt('Rename:',s.title);if(n?.trim())renameSession(s.id,n.trim());break;case'export':if(!s||!s.messages.length)return;exportSession(s);break;case'rules':getOpenRulesModal()();break;case'model-hub':document.getElementById('modelHubBtn')?.click();break;case'delete':if(s&&confirm(`Delete "${s.title}"?`)){if(isStreaming)stopStreaming();deleteSession(s.id);currentRenderedSessionId=null;document.dispatchEvent(new CustomEvent('asuum:welcome-mode'));}break}}
function exportSession(s:ChatSession):void{const lines=['ASUUM EXPORT',`Title: ${s.title}`,`Date: ${new Date().toLocaleString()}`,'---',''];s.messages.forEach(m=>lines.push(`${m.sender==='user'?'You':'Asuum'}: ${m.text}`,''));const blob=new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`${(s.title||'chat').replace(/[^\w\d-_ ]/g,'').slice(0,40)}.txt`;document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url)}
function showChatScreen():void{const p=document.getElementById('mainPanel');if(p&&!p.classList.contains('chat-active')){p.classList.add('chat-active');const s=getCurrentSession();document.dispatchEvent(new CustomEvent('asuum:chat-mode',{detail:{title:s?.title||'New Chat'}}));setTimeout(()=>{smartAutoScroll();scheduleScrollBtn()},50)}}
function renderCurrentSession():void{const l=document.getElementById('chatMessages'),p=document.getElementById('mainPanel');if(!l||!p)return;l.innerHTML='';thinkingRow=null;lastUserBubbleEl=null;streamRow=null;streamBubble=null;streamStopBtn=null;actRow=null;actBox=null;actStepsEl=null;actStepEls.clear();const s=getCurrentSession();if(!s||!s.messages.length){p.classList.remove('chat-active');currentRenderedSessionId=null;document.dispatchEvent(new CustomEvent('asuum:welcome-mode'));return}p.classList.add('chat-active');currentRenderedSessionId=s.id;s.messages.forEach((m,i)=>{appendMessageNoScroll(m.text,m.sender,i,true);if(m.sender==='ai')addPermanentDivider()});ensureBottomSpacer();scrollToLastMessageProfessional();setTimeout(()=>{rebuildAll();smartAutoScroll();scheduleScrollBtn()},40)}
function enterEditMode(row:HTMLElement,bubble:HTMLElement,idx:number,text:string):void{const inp=document.querySelector('.chat-input')as HTMLTextAreaElement|null;if(!inp)return;if(pendingEdit)pendingEdit.row.classList.remove('editing');pendingEdit={row,bubble,idx};row.classList.add('editing');inp.value=text;inp.dispatchEvent(new Event('input'));inp.focus()}
function confirmEdit():void{if(!pendingEdit)return;const inp=document.querySelector('.chat-input')as HTMLTextAreaElement|null,nt=(inp?.value??'').trim();if(nt){pendingEdit.bubble.textContent=nt;updateMessageText(pendingEdit.idx,nt)}cancelEdit()}
function cancelEdit():void{if(!pendingEdit)return;pendingEdit.row.classList.remove('editing');pendingEdit=null;const inp=document.querySelector('.chat-input')as HTMLTextAreaElement|null;if(inp){inp.value='';inp.dispatchEvent(new Event('input'))}}
function renderMarkdown(text:string):string{let h=escapeHtml(text);h=h.replace(/```(\w+)?\n([\s\S]*?)```/g,(_,lang,code)=>`<pre data-lang="${lang||'code'}"><code>${code}</code></pre>`);h=h.replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/__([^_]+)__/g,'<strong>$1</strong>').replace(/\*([^*]+)\*/g,'<em>$1</em>').replace(/_([^_]+)_/g,'<em>$1</em>');h=h.replace(/^### (.+)$/gm,'<h3>$1</h3>').replace(/^## (.+)$/gm,'<h2>$1</h2>').replace(/^# (.+)$/gm,'<h1>$1</h1>').replace(/^&gt; (.+)$/gm,'<blockquote>$1</blockquote>');h=h.replace(/^[-*] (.+)$/gm,'<li>$1</li>').replace(/(<li>.*<\/li>\n?)+/g,'<ul>$&</ul>').replace(/\[([^\]]+)\]\(([^)]+)\)/g,'<a href="$2" target="_blank" rel="noopener">$1</a>');h=h.replace(/^---$/gm,'<hr>').replace(/\n/g,'</p><p>');return`<p>${h}</p>`.replace(/<p><\/p>/g,'').replace(/\n/g,'<br>')}
function escapeHtml(s:string):string{return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}

function appendMessageNoScroll(text:string,sender:'user'|'ai',idx?:number,isHistory=false):void{
const l=document.getElementById('chatMessages');if(!l)return;
const mi=idx??(getCurrentSession()?.messages.length??0);
const row=document.createElement('div');row.className=`message-row ${sender}${isHistory?' history':''}`;row.dataset.idx=String(mi);
const group=document.createElement('div');group.className='message-group';
const bubble=document.createElement('div');bubble.className='message-bubble';
if(sender==='ai'){
bubble.innerHTML=renderMarkdown(text);group.appendChild(bubble);
const actions=document.createElement('div');actions.className='message-actions ai-actions';
actions.innerHTML=`<button class="msg-action-btn copy-btn" title="Copy"><span class="icon-copy">${ICON_COPY}</span><span class="icon-check">${ICON_CHECK}</span></button><button class="msg-action-btn save-btn" title="Save">${ICON_SAVE}</button><button class="msg-action-btn like-btn" title="Good">${ICON_LIKE}</button><button class="msg-action-btn dislike-btn" title="Bad">${ICON_DISLIKE}</button><button class="msg-action-btn regen-btn" title="Regenerate">${ICON_REGEN}</button><button class="msg-action-btn share-btn" title="Share">${ICON_SHARE}</button>`;
group.appendChild(actions);wireActions(actions,bubble,text,sender,row);addCodeCopyButtons(bubble);
}else{
bubble.textContent=text;group.appendChild(bubble);
const actions=document.createElement('div');actions.className='message-actions user-actions';
actions.innerHTML=`<button class="msg-action-btn edit-btn" title="Edit">${ICON_EDIT}</button><button class="msg-action-btn copy-btn" title="Copy"><span class="icon-copy">${ICON_COPY}</span><span class="icon-check">${ICON_CHECK}</span></button>`;
group.appendChild(actions);wireActions(actions,bubble,text,sender,row);
}
row.appendChild(group);
const spacer=document.getElementById('chatEndSpacer');
if(spacer&&spacer.parentNode===l){l.insertBefore(row,spacer)}else{l.appendChild(row)}
}

function addCodeCopyButtons(bubble:HTMLElement):void{bubble.querySelectorAll('pre').forEach(pre=>{if(pre.querySelector('.code-copy-btn'))return;const cb=document.createElement('button');cb.className='code-copy-btn';cb.innerHTML=`${ICON_CODE_COPY}<span>Copy</span>`;cb.addEventListener('click',()=>{const code=pre.querySelector('code');if(code){silentCopy(code.textContent||'');cb.classList.add('copied');cb.innerHTML=`${ICON_CHECK}<span>Copied!</span>`;setTimeout(()=>{cb.classList.remove('copied');cb.innerHTML=`${ICON_CODE_COPY}<span>Copy</span>`},2000)}});pre.appendChild(cb)})}

function addPermanentDivider():void{
const l=document.getElementById('chatMessages');
if(!l)return;
const lastChild=l.lastElementChild;
if(lastChild&&lastChild.classList.contains('chat-end-marker-wrapper'))return;
const wrapper=document.createElement('div');
wrapper.className='chat-end-marker-wrapper';
const d=document.createElement('div');
d.className='chat-end-marker';
d.innerHTML=`<div class="end-line"></div>`;
wrapper.appendChild(d);
const spacer=document.getElementById('chatEndSpacer');
if(spacer&&spacer.parentNode===l){l.insertBefore(wrapper,spacer)}else{l.appendChild(wrapper)}
}

function ensureBottomSpacer():void{const l=document.getElementById('chatMessages');if(!l)return;if(!document.getElementById('chatEndSpacer')){const s=document.createElement('div');s.id='chatEndSpacer';s.className='chat-end-spacer';l.appendChild(s)}}

function wireActions(actions:HTMLElement,bubble:HTMLElement,_text:string,sender:string,row:HTMLElement):void{
const cb=actions.querySelector('.copy-btn')as HTMLButtonElement;
if(cb)cb.addEventListener('click',()=>{silentCopy(bubble.textContent??'');cb.classList.add('copied');setTimeout(()=>cb.classList.remove('copied'),2000)});
if(sender==='user'){const eb=actions.querySelector('.edit-btn')as HTMLButtonElement;if(eb)eb.addEventListener('click',()=>enterEditMode(row,bubble,Number(row.dataset.idx??0),bubble.textContent??''))}
else{
const lb=actions.querySelector('.like-btn')as HTMLButtonElement,db=actions.querySelector('.dislike-btn')as HTMLButtonElement;
if(lb&&db){lb.addEventListener('click',()=>{lb.classList.toggle('active');db.classList.remove('active')});db.addEventListener('click',()=>{db.classList.toggle('active');lb.classList.remove('active')})}
const saveBtn=actions.querySelector('.save-btn')as HTMLButtonElement|null;if(saveBtn)saveBtn.addEventListener('click',()=>{saveBtn.classList.toggle('active')});
const rb=actions.querySelector('.regen-btn')as HTMLButtonElement;
if(rb)rb.addEventListener('click',async()=>{
if(isRegenerating||isStreaming)return;
const msgIdx=Number(row.dataset.idx??-1);
if(msgIdx<0)return;
isRegenerating=true;
rb.classList.add('spinning');
try{
deleteMessagesFromIndex(msgIdx);
const chatContainer=document.getElementById('chatMessages');
if(chatContainer){
const allRows=Array.from(chatContainer.querySelectorAll('.message-row, .chat-end-marker-wrapper'));
const thisRowIdx=allRows.indexOf(row);
if(thisRowIdx>=0){for(let i=allRows.length-1;i>=thisRowIdx;i--){allRows[i].remove();}}
ensureBottomSpacer();
}
const contextMessages=getMessagesUpTo(msgIdx-1);
const msgs:ChatMessage[]=contextMessages.map(m=>({role:m.sender==='user'?'user'as const:'assistant'as const,content:m.text}));
const targetSessionId=getCurrentSession()?.id??null;
if(!targetSessionId)return;
await runStream(msgs,targetSessionId);
}finally{
isRegenerating=false;
rb.classList.remove('spinning');
}
});
}
}

async function generateAiReply():Promise<void>{
const targetSession=getCurrentSession();
if(!targetSession)return;
const targetSessionId=targetSession.id;
const msgs:ChatMessage[]=targetSession.messages.map(m=>({
role:m.sender==='user'?'user'as const:'assistant'as const,
content:m.text,
}));
await runStream(msgs,targetSessionId);
}

export function appendAiMessage(text:string):void{showChatScreen();appendMessageNoScroll(text,'ai');addPermanentDivider();ensureBottomSpacer();smartAutoScroll()}
function scrollToLastMessageProfessional():void{const c=document.getElementById('chatMessages');if(!c)return;requestAnimationFrame(()=>{const ch=c.children;if(ch.length===0)return;const last=ch[ch.length-1]as HTMLElement;c.scrollTo({top:Math.max(0,last.offsetTop+last.offsetHeight-c.clientHeight+3),behavior:'smooth'});scheduleScrollBtn();})}