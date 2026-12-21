/// <reference types="chrome" />
import { all } from './lib/db';

type WorkflowStep = {
  action: 'click' | 'input' | 'select' | 'wait' | 'scroll' | 'fillProfile';
  optionText?: string;
  fields?: any[];
  label?: string;
  continueOnError?: boolean;
  selector?: string;
  value?: string;
  checked?: boolean;
  waitMs?: number;
  url?: string;
};
type WorkflowMessage = {
  type: string;
  workflow?: { id: string; steps: WorkflowStep[] };
  environment?: { baseUrl?: string; apiBaseUrl?: string; variables?: Record<string,string> };
  change?: Record<string, unknown>;
  data?: Record<string, unknown>;
};

// ---- Right-click menu on websites ----
function createMenus(){
  chrome.contextMenus.removeAll(()=>{
    const page={documentUrlPatterns:['http://*/*','https://*/*']};
    // In a text box only "Fill UUID" applies, so Chrome shows it directly on the menu (not inside a submenu).
    const notEditable:chrome.contextMenus.ContextType[]=['page','frame','selection','link','image','video','audio'];
    chrome.contextMenus.create({id:'dtk-fill-uuid',title:'Fill UUID',contexts:['editable'],...page});
    chrome.contextMenus.create({id:'dtk-root',title:'DevToolkit',contexts:notEditable,...page});
    chrome.contextMenus.create({id:'dtk-fill-uuid-any',parentId:'dtk-root',title:'Fill UUID',contexts:notEditable,...page});
    chrome.contextMenus.create({id:'dtk-inspect',parentId:'dtk-root',title:'Inspect this element',contexts:notEditable,...page});
    chrome.contextMenus.create({id:'dtk-watch',parentId:'dtk-root',title:'Watch this element for changes',contexts:notEditable,...page});
    chrome.contextMenus.create({id:'dtk-pick',parentId:'dtk-root',title:'Pick an element…',contexts:notEditable,...page});
    chrome.contextMenus.create({id:'dtk-sep',parentId:'dtk-root',type:'separator',contexts:notEditable,...page});
    chrome.contextMenus.create({id:'dtk-open-side',parentId:'dtk-root',title:'Open in side panel',contexts:notEditable,...page});
    chrome.contextMenus.create({id:'dtk-dock-right',parentId:'dtk-root',title:'Open docked right',contexts:notEditable,...page});
    chrome.contextMenus.create({id:'dtk-dock-left',parentId:'dtk-root',title:'Open docked left',contexts:notEditable,...page});
    chrome.contextMenus.create({id:'dtk-dock-bottom',parentId:'dtk-root',title:'Open docked bottom',contexts:notEditable,...page});
    chrome.contextMenus.create({id:'dtk-dock-float',parentId:'dtk-root',title:'Open as popup on the page',contexts:notEditable,...page});
    chrome.contextMenus.create({id:'dtk-open-window',parentId:'dtk-root',title:'Open in new window',contexts:notEditable,...page});
    chrome.contextMenus.create({id:'dtk-open-tab',parentId:'dtk-root',title:'Open in new tab',contexts:notEditable,...page});
  });
}
// The side panel belongs to the tab it was opened in: off by default, enabled per tab when opened.
const panelOffByDefault=()=>{void chrome.sidePanel.setOptions({enabled:false}).catch(()=>{});void (chrome.sidePanel as any).setPanelBehavior?.({openPanelOnActionClick:false})?.catch?.(()=>{});};
panelOffByDefault();
chrome.runtime.onInstalled.addListener(panelOffByDefault);
chrome.runtime.onStartup.addListener(panelOffByDefault);
chrome.runtime.onInstalled.addListener(createMenus);
chrome.runtime.onStartup.addListener(createMenus);

/**
 * Fills a UUID into the field the user right-clicked (runs inside that frame).
 * Uses the element under the right-click (recorded by the content script), then the focused field.
 * If a wrapper or label was clicked, the text field inside or linked to it is used.
 */
function fillUuidAtRightClick(uuid:string){
  const w=window as any;const isField=(e:any)=>e&&((e instanceof HTMLInputElement&&!['hidden','checkbox','radio','button','submit','reset','file','image','range','color'].includes(e.type))||e instanceof HTMLTextAreaElement||e.isContentEditable);
  const from=(t:any):HTMLElement|null=>{if(!t||!(t instanceof Element))return null;
    const own=t.closest('input,textarea,[contenteditable=""],[contenteditable="true"]');if(isField(own))return own as HTMLElement;
    if(t instanceof HTMLLabelElement&&isField(t.control))return t.control as HTMLElement;
    // A wrapper around one field (e.g. a styled input box): use that field. Never pick from a whole page or form.
    if(t===document.body||t===document.documentElement||t.tagName==='FORM')return null;
    const inner=Array.from(t.querySelectorAll('input,textarea,[contenteditable="true"]')).filter(isField);return inner.length===1?inner[0] as HTMLElement:null;};
  const at=w.__dtkContextPoint;const pointed=at?document.elementFromPoint(at.x,at.y):null;
  const el=from(w.__dtkContextTarget)||from(pointed)||(isField(document.activeElement)?document.activeElement as HTMLElement:null);
  if(!el)return 'no-field';
  el.focus();
  if(el instanceof HTMLInputElement||el instanceof HTMLTextAreaElement){
    if((el as HTMLInputElement).readOnly||el.disabled)return 'read-only';
    const proto=el instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
    try{el.select();}catch{}
    if(!document.execCommand('insertText',false,uuid)||el.value!==uuid){Object.getOwnPropertyDescriptor(proto,'value')?.set?.call(el,uuid);el.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:uuid}));}
    el.dispatchEvent(new Event('change',{bubbles:true}));
  }else{const range=document.createRange();range.selectNodeContents(el);const s=getSelection();s?.removeAllRanges();s?.addRange(range);if(!document.execCommand('insertText',false,uuid))el.textContent=uuid;}
  el.style.transition='box-shadow .2s';const old=el.style.boxShadow;el.style.boxShadow='0 0 0 3px rgba(26,115,232,.55)';setTimeout(()=>{el.style.boxShadow=old;},900);
  return 'ok';
}
/** Remembers what was right-clicked in this frame, so "Fill UUID" can use it. */
function watchRightClicks(){const w=window as any;if(w.__dtkContextWatch)return;w.__dtkContextWatch=true;
  addEventListener('contextmenu',e=>{w.__dtkContextTarget=e.target;w.__dtkContextPoint={x:e.clientX,y:e.clientY};},true);}

chrome.contextMenus.onClicked.addListener((info: chrome.contextMenus.OnClickData, tab?: chrome.tabs.Tab) => {
  if (!tab?.id || !tab.url || !/^https?:\/\//i.test(tab.url)) return;
  const tabId=tab.id;const id=String(info.menuItemId);
  // The side panel must be opened right away, inside the click, or Chrome refuses it.
  if(id==='dtk-open-side'){void chrome.sidePanel.setOptions({tabId,path:'index.html',enabled:true}).catch(()=>{});void chrome.sidePanel.open({tabId}).catch(()=>{});return;}
  if(id==='dtk-fill-uuid'||id==='dtk-fill-uuid-any'){
    void chrome.scripting.executeScript({target:{tabId,frameIds:[info.frameId??0]},func:fillUuidAtRightClick,args:[crypto.randomUUID()]}).then(([res])=>{
      if(res?.result!=='ok')void chrome.scripting.executeScript({target:{tabId,frameIds:[info.frameId??0]},func:(msg:string)=>{const d=document.createElement('div');d.textContent=msg;d.style.cssText='position:fixed;z-index:2147483647;left:50%;top:16px;transform:translateX(-50%);background:#202124;color:#fff;padding:8px 14px;border-radius:6px;font:13px system-ui;box-shadow:0 4px 14px rgba(0,0,0,.3)';document.documentElement.append(d);setTimeout(()=>d.remove(),2600);},args:[res?.result==='read-only'?'DevToolkit: this field is read-only.':'DevToolkit: right-click inside a text field to fill a UUID.']});
    }).catch(()=>{});
    return;
  }
  const url=(extra:string)=>chrome.runtime.getURL(`index.html?${extra.slice(1)}`);
  if(id==='dtk-open-window'){void chrome.windows.create({url:url('&window=1'),type:'popup',width:1280,height:860,focused:true});return;}
  if(id==='dtk-open-tab'){void chrome.tabs.create({url:url('&window=1'),index:(tab.index??0)+1});return;}
  if(id.startsWith('dtk-dock-')){const position=id.slice(9);void chrome.tabs.sendMessage(tabId,{type:'DEVTOOLKIT_DOCK',position,url:url(`&dock=${position}`)},{frameId:0}).catch(()=>{});return;}
  // Element tools: open the side panel on the right page (inside the click), then act on the page.
  const openTool=(tool:string)=>{void chrome.sidePanel.setOptions({tabId,path:`index.html?tool=${encodeURIComponent(tool)}`,enabled:true}).catch(()=>{});void chrome.sidePanel.open({tabId}).catch(()=>{});};
  if(id==='dtk-pick'){openTool('Elements');void chrome.tabs.sendMessage(tabId,{type:'DEVTOOLKIT_ACTION',action:'pick'},{frameId:0}).catch(()=>{});return;}
  if(id==='dtk-inspect'||id==='dtk-watch'){
    openTool(id==='dtk-watch'?'Element Watcher':'Elements');
    void chrome.tabs.sendMessage(tabId,{type:'DEVTOOLKIT_ACTION',action:'select-context'},{frameId:0}).then((r:any)=>{
      if(id==='dtk-watch'&&r?.selector)return chrome.tabs.sendMessage(tabId,{type:'WATCH_ELEMENT_START',selector:r.selector},{frameId:0});
    }).catch(()=>{});
  }
});

chrome.runtime.onMessage.addListener((rawMessage: unknown, sender, sendResponse) => {
  const message = rawMessage as WorkflowMessage;
  if(message.type==='WORKFLOW_RECORDING_STARTED'&&sender.tab?.id!==undefined){
    const recTab=sender.tab.id;void chrome.storage.local.set({workflowRecordingTabId:recTab,recording:true}).then(()=>pushHookFlags(recTab));
    sendResponse({ok:true});return;
  }
  if(message.type==='WORKFLOW_RECORDING_STOPPED'&&sender.tab?.id!==undefined){
    void chrome.storage.local.get('workflowRecordingTabId').then(state=>{
      if(state.workflowRecordingTabId===sender.tab!.id)return chrome.storage.local.remove('workflowRecordingTabId');
    }).then(()=>chrome.storage.local.set({recording:false})).then(()=>pushHookFlags(sender.tab!.id!));
    sendResponse({ok:true});return;
  }
  if(message.type==='WORKFLOW_RECORDING_STATUS'){
    void chrome.storage.local.get('workflowRecordingTabId').then(state=>{
      sendResponse({recording:sender.tab?.id!==undefined&&state.workflowRecordingTabId===sender.tab.id});
    });
    return true;
  }
  if (message.type === 'CHANGE_RECORDED' && message.change) {
    chrome.storage.local.get({ devtoolkitChanges: [] }, result => {
      const current = Array.isArray(result.devtoolkitChanges) ? result.devtoolkitChanges : [];
      const updated = [...current, message.change].slice(-1000);
      chrome.storage.local.set({ devtoolkitChanges: updated });
    });
    sendResponse({ ok: true });
    return;
  }
  if (message.type === 'ELEMENT_SELECTED' && message.data) {
    chrome.storage.local.set({ selectedElement: message.data });
    sendResponse({ ok: true });
    return;
  }
  if (message.type === 'TEST_BRIDGE') {
    void handleTestBridge(message, sender).then(sendResponse).catch((error: unknown) => sendResponse({ ok: false, error: String(error instanceof Error ? error.message : error) }));
    return true;
  }
  if (message.type !== 'RUN_WORKFLOW' || !message.workflow) return;
  runWorkflow(message.workflow, message.environment)
    .then(() => sendResponse({ ok: true }))
    .catch((error: unknown) => sendResponse({ ok: false, error: String(error) }));
  return true;
});

// Flags for DevToolkit's page script (src/listeners.ts): record responses, record dialogs, answer dialogs during a replay.
const hookReplay=new Map<number,{queue:any[];unexpected:string[]}>();
async function pushHookFlags(tabId:number):Promise<boolean>{
 const st=await chrome.storage.local.get({devtoolkitNetworkCaptureActive:false,devtoolkitNetworkCaptureTab:null,workflowRecordingTabId:null});
 const rp=hookReplay.get(tabId);
 const flags={net:Boolean(st.devtoolkitNetworkCaptureActive&&st.devtoolkitNetworkCaptureTab===tabId),rec:st.workflowRecordingTabId===tabId,replay:Boolean(rp),queue:rp?rp.queue.slice():[]};
 try{
  await chrome.scripting.executeScript({target:{tabId,allFrames:true},world:'MAIN',injectImmediately:true,args:[flags],
   func:(f:any)=>{(window as any).__dtkFlags=f;window.postMessage({__dtkCtl:1,op:'flags'},'*');}});
  return true;
 }catch{return false;}
}
async function hookWanted(tabId:number){
 if(hookReplay.has(tabId))return true;
 const st=await chrome.storage.local.get({devtoolkitNetworkCaptureActive:false,devtoolkitNetworkCaptureTab:null,workflowRecordingTabId:null});
 return (st.devtoolkitNetworkCaptureActive&&st.devtoolkitNetworkCaptureTab===tabId)||st.workflowRecordingTabId===tabId;
}
chrome.tabs.onUpdated.addListener((tabId,change)=>{
 if(change.status!=='loading'&&change.status!=='complete')return;
 void hookWanted(tabId).then(want=>{if(want)return pushHookFlags(tabId);});
});
chrome.tabs.onRemoved.addListener(tabId=>{void chrome.storage.local.get('devtoolkitNetworkCaptureTab').then(st=>{if(st.devtoolkitNetworkCaptureTab===tabId)return chrome.storage.local.set({devtoolkitNetworkCaptureActive:false,devtoolkitNetworkCaptureTab:null});});});

async function waitForTabComplete(tabId:number,timeoutMs=20000):Promise<void>{
 const tab=await chrome.tabs.get(tabId);if(tab.status==='complete')return;
 await new Promise<void>((resolve,reject)=>{
  let settled=false;
  const finish=(error?:Error)=>{if(settled)return;settled=true;clearTimeout(timer);chrome.tabs.onUpdated.removeListener(listener);error?reject(error):resolve();};
  // Busy sites keep loading ads, images and trackers long after they are usable.
  // On timeout, continue if the document itself is ready (interactive or complete).
  const timer=setTimeout(()=>{void chrome.scripting.executeScript({target:{tabId},func:()=>document.readyState}).then(([r])=>finish(r?.result==='loading'?new Error('Timed out waiting for the website to load.'):undefined)).catch(()=>finish(new Error('Timed out waiting for the website to load.')));},timeoutMs);
  const listener=(updatedId:number,change:chrome.tabs.TabChangeInfo)=>{
   if(updatedId===tabId&&change.status==='complete')finish();
  };
  chrome.tabs.onUpdated.addListener(listener);
  // Close the race where the page finishes between the initial get() and listener registration.
  void chrome.tabs.get(tabId).then(latest=>{if(latest.status==='complete')finish();}).catch(error=>finish(new Error(String(error))));
 });
}

async function settleAfterWorkflowClick(tabId:number,previousUrl:string):Promise<void>{
 const started=Date.now();let navigated=false;
 while(Date.now()-started<1800){
  const tab=await chrome.tabs.get(tabId);
  if(tab.url!==previousUrl||tab.status==='loading'){navigated=true;break;}
  await new Promise(resolve=>setTimeout(resolve,90));
 }
 if(navigated){
  await waitForTabComplete(tabId,25000);
  await ensureWorkflowContent(tabId);
 }else{
  // Allow click-triggered SPA rendering and network handlers to begin.
  await new Promise(resolve=>setTimeout(resolve,350));
 }
}
async function ensureWorkflowContent(tabId:number):Promise<void>{
 try{const ping=await chrome.tabs.sendMessage(tabId,{type:'DEVTOOLKIT_PING'});if(ping?.ok)return;}catch{}
 await chrome.scripting.executeScript({target:{tabId},files:['content.js']});
 const ping=await chrome.tabs.sendMessage(tabId,{type:'DEVTOOLKIT_PING'});
 if(!ping?.ok)throw new Error('Could not initialize DevToolkit on the workflow tab. Reload the page and grant site access.');
}
async function runWorkflow(
  workflow: { id: string; steps: WorkflowStep[] },
  environment?: { baseUrl?: string; apiBaseUrl?: string; variables?: Record<string,string> },
  preferredTabId?: number
): Promise<void> {
  const variables=environment?.variables||{};
  const interpolate=(value:string|undefined)=>value===undefined?undefined:value.replace(/\$\{([A-Z0-9_]+)\}|\{\{([A-Z0-9_]+)\}\}/gi,(_match,keyA,keyB)=>{const key=keyA||keyB;if(key==='BASE_URL')return environment?.baseUrl||'';if(key==='API_BASE_URL')return environment?.apiBaseUrl||environment?.baseUrl||'';return variables[key]??variables[key.toUpperCase()]??''});
  const steps = (workflow.steps ?? []).map(step=>({...step,selector:interpolate(step.selector),value:interpolate(step.value),url:interpolate(step.url)}));
  if(!steps.length)throw new Error('This workflow has no steps to replay. Record browser interactions first.');
  const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  let tabId = preferredTabId ?? tabs[0]?.id;
  if (preferredTabId === undefined && environment?.baseUrl) {
    const tab = await chrome.tabs.create({ url: environment.baseUrl, active: true });
    tabId = tab.id;
  }
  if (tabId === undefined) throw new Error('No active tab available.');
  await waitForTabComplete(tabId);
  await ensureWorkflowContent(tabId);
  await chrome.storage.local.set({ workflowRun: { workflowId: workflow.id, index: 0, tabId, steps, environment, status:'running' } });
  const warnings:string[]=[];
  hookReplay.set(tabId,{queue:[],unexpected:[]});await pushHookFlags(tabId);
  try{
   for (let index = 0; index < steps.length; index += 1) {
    const step = steps[index];
    await chrome.storage.local.set({ workflowRun: { workflowId: workflow.id, index, tabId, steps, environment, status:'running' } });
    // Calendar clicks act on whichever date picker happens to be open, which can set the wrong field.
    // When a later step types the date directly, the clicks are not needed, so skip them.
    if (step.action === 'click' && /datepicker|calendar|ui-state-default/i.test(String(step.selector||''))) {
      const typedLater = steps.slice(index + 1, index + 5).some((n: any) => n.action === 'input' && (n.fallbackFor === 'picker' || /date|depart|return|check/i.test(String(n.selector||''))));
      if (typedLater) continue;
    }
    if ((step as any).action === 'dialog') {
      // The step before this one opened the dialog; its answer was queued in advance.
      const st=hookReplay.get(tabId)!;const until=Date.now()+5000;
      while(st.queue.length&&Date.now()<until)await new Promise(r=>setTimeout(r,150));
      if(st.queue.length){warnings.push(`Step ${index+1}: the page did not show the expected ${(step as any).dialog||'alert'} "${String((step as any).message||'').slice(0,60)}".`);st.queue.length=0;await pushHookFlags(tabId);}
      continue;
    }
    if ((step as any).action === 'reload') {
      await chrome.tabs.reload(tabId);
      await new Promise(r=>setTimeout(r,400));
      await waitForTabComplete(tabId,25000);
      await ensureWorkflowContent(tabId);
      await pushHookFlags(tabId);
      continue;
    }
    {
      // Queue the answers for dialogs this step will open, so the page is never blocked by one.
      const answers:any[]=[];for(let j=index+1;j<steps.length&&(steps[j] as any).action==='dialog';j++){const d:any=steps[j];answers.push({accept:d.accept!==false,value:d.value});}
      const st=hookReplay.get(tabId)!;
      if(answers.length||st.queue.length){st.queue=answers;await pushHookFlags(tabId);}
    }
    if (step.action === 'wait') {
      await new Promise<void>(resolve => setTimeout(resolve, step.waitMs ?? 500));
      continue;
    }
    if (step.action === 'fillProfile') {
      if(!step.fields?.length)throw new Error(`Step ${index+1}: the form profile has no enabled fields.`);
      const fill=await chrome.tabs.sendMessage(tabId,{type:'FILL_PROFILE',fields:step.fields}).catch(async()=>{await ensureWorkflowContent(tabId!);return chrome.tabs.sendMessage(tabId!,{type:'FILL_PROFILE',fields:step.fields});});
      if(!fill||Number(fill.failed)>0){
        const failedList=(fill?.report||[]).filter((r:any)=>r.status==='failed').map((r:any)=>`${r.label}: ${r.reason}`).join('; ');
        if(!step.continueOnError)throw new Error(`Step ${index+1} (fill form "${step.label||'profile'}") failed: ${failedList||fill?.error||'no response'}`);
        warnings.push(`Step ${index+1}: ${failedList}`);
      }
      (fill?.report||[]).filter((r:any)=>r.status==='warning').forEach((r:any)=>warnings.push(`Step ${index+1} · ${r.label}: ${r.reason}`));
      continue;
    }
    if (step.url) {
      const currentTab=await chrome.tabs.get(tabId);
      // A recorded URL is where the step happened. Earlier steps (a Search click) normally lead there by themselves,
      // and the recorded address may hold an expired session. Only open it directly for the first step
      // or when the run is on a different site.
      let sameSite=false;try{sameSite=new URL(currentTab.url||'').origin===new URL(step.url).origin}catch{}
      if(currentTab.url!==step.url&&(index===0||!sameSite)){
        await chrome.tabs.update(tabId, { url: step.url });
        await waitForTabComplete(tabId);
        await ensureWorkflowContent(tabId);
      }
    }
    const beforeActionTab=await chrome.tabs.get(tabId);
    let result:any;
    try{
      result=await chrome.tabs.sendMessage(tabId,{type:'REPLAY_STEP',step});
    }catch(firstError){
      // A previous click may have navigated while the next step was being sent.
      await waitForTabComplete(tabId,25000);
      await ensureWorkflowContent(tabId);
      try{result=await chrome.tabs.sendMessage(tabId,{type:'REPLAY_STEP',step});}
      catch(secondError){throw new Error(`Step ${index+1} could not reach the new page: ${String(secondError||firstError)}`);}
    }
    if(!result?.ok){
      const latestTab=await chrome.tabs.get(tabId);
      if(latestTab.url!==beforeActionTab.url){
        await waitForTabComplete(tabId,25000);await ensureWorkflowContent(tabId);
        result=await chrome.tabs.sendMessage(tabId,{type:'REPLAY_STEP',step});
      }
    }
    if(!result?.ok)throw new Error(`Step ${index+1} (${step.action}) failed: ${result?.error||'No response from page.'}`);
    if(result.warning)warnings.push(`Step ${index+1} (${step.action} ${step.selector}): ${result.warning}`);
    if(step.action==='click'||(step as any).action==='key')await settleAfterWorkflowClick(tabId,beforeActionTab.url||'');
   }
   const unexpected=hookReplay.get(tabId)?.unexpected||[];
   if(unexpected.length)warnings.push(`Answered ${unexpected.length} dialog(s) that were not recorded: ${unexpected.join('; ')}`);
   const completed={workflowId:workflow.id,tabId,status:warnings.length?'completed-with-warnings':'completed',completedAt:Date.now(),stepCount:steps.length,warnings};
   await chrome.storage.local.set({workflowRun:completed,workflowLastRun:completed});
   await chrome.storage.local.remove('workflowRun');
  }catch(error){
   const failed={workflowId:workflow.id,tabId,status:'failed',error:String(error),failedAt:Date.now(),stepsCompleted:(await chrome.storage.local.get('workflowRun')).workflowRun?.index??0};
   await chrome.storage.local.set({workflowRun:failed,workflowLastRun:failed});
   throw error;
  }finally{hookReplay.delete(tabId);await pushHookFlags(tabId).catch(()=>false);}
}


// Network Inspector: webRequest metadata plus opt-in DevTools Protocol details.
type NetworkEntry = {
  requestId:string; url:string; method:string; type:string; timeStamp:number; startedAt:number;
  statusCode?:number; statusLine?:string; durationMs?:number; error?:string; tabId:number;
  fileName?:string; mimeType?:string; requestHeaders?:Record<string,string>;
  responseHeaders?:Record<string,string>; requestBody?:string; responseBody?:string;
  bodyEncoding?:string; bodyTruncated?:boolean; fromPage?:boolean; responseSize?:number; initiator?:string; remoteIPAddress?:string; remotePort?:number; referrerPolicy?:string;
};
type CdpRequest = {
  requestId:string; url:string; method:string; type:string; startedAt:number; wallTime:number; tabId:number;
  requestHeaders?:Record<string,string>; responseHeaders?:Record<string,string>;
  requestBody?:string; statusCode?:number; statusText?:string; mimeType?:string;
  fileName?:string; initiator?:string; responseSize?:number; durationMs?:number; remoteIPAddress?:string; remotePort?:number; referrerPolicy?:string;
};
const networkPending = new Map<string, NetworkEntry>();
const cdpPending = new Map<string,CdpRequest>();
const debuggerTabs = new Set<number>();
let networkWriteQueue:Promise<void>=Promise.resolve();
function normalizeNetworkType(type:string, method:string):string {
  if (method.toUpperCase()==='OPTIONS') return 'preflight';
  const value=String(type||'other').toLowerCase();
  const aliases:Record<string,string>={xmlhttprequest:'xhr',xhr:'xhr',main_frame:'document',sub_frame:'document',image:'image',script:'script',stylesheet:'stylesheet',font:'font',media:'media',websocket:'websocket',ping:'ping',other:'other'};
  return aliases[value]||value;
}
let networkCache:NetworkEntry[]|null=null;let networkFlushTimer:ReturnType<typeof setTimeout>|undefined;let networkSelfWrite=false;
const NETWORK_LIMIT=400;
async function networkEntries():Promise<NetworkEntry[]>{
  if(networkCache)return networkCache;
  const result=await chrome.storage.local.get({ devtoolkitNetwork: [] });
  networkCache=Array.isArray(result.devtoolkitNetwork)?result.devtoolkitNetwork as NetworkEntry[]:[];
  return networkCache;
}
function scheduleNetworkFlush(){
  clearTimeout(networkFlushTimer);
  networkFlushTimer=setTimeout(()=>{
    if(!networkCache)return;
    networkCache=networkCache.slice(-NETWORK_LIMIT);
    networkSelfWrite=true;
    chrome.storage.local.set({devtoolkitNetwork:networkCache}).catch(async()=>{
      // Storage full: drop the oldest response bodies and try again.
      networkCache=(networkCache||[]).map((e,i,a)=>i<a.length-50?{...e,responseBody:e.responseBody?'(body dropped to save space)':e.responseBody}:e);
      await chrome.storage.local.set({devtoolkitNetwork:networkCache}).catch(()=>{});
    }).finally(()=>{networkSelfWrite=false});
  },250);
}
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area!=='local'||!changes.devtoolkitNetwork||networkSelfWrite)return;
  const next=changes.devtoolkitNetwork.newValue;
  networkCache=Array.isArray(next)?next:[];
});
function persistNetwork(entry: NetworkEntry) {
  networkWriteQueue=networkWriteQueue.then(async()=>{
    const existing = await networkEntries();
    const normalized={...entry,type:normalizeNetworkType(entry.type,entry.method),initiator:entry.method.toUpperCase()==='OPTIONS'?'Preflight':entry.initiator,fileName:entry.fileName||responseFileName(entry.url,entry.responseHeaders)};
    // webRequest and CDP use different request IDs. Coalesce their records by tab, URL,
    // method and a short start-time window so the table remains one row per request.
    let match=-1,nearest=Number.POSITIVE_INFINITY;
    for(let i=existing.length-1;i>=0;i--){
      const prior=existing[i];
      const delta=Math.abs((normalized.timeStamp||Date.now())-(prior.timeStamp||0));
      if(prior.tabId===normalized.tabId&&prior.url===normalized.url&&prior.method===normalized.method&&delta<5000&&delta<nearest){
        match=i;nearest=delta;
      }
    }
    if(match>=0&&normalized.fromPage){const p=existing[match];existing[match]={...p,responseBody:normalized.responseBody??p.responseBody,bodyEncoding:normalized.bodyEncoding??p.bodyEncoding,bodyTruncated:normalized.bodyTruncated??p.bodyTruncated,
      requestBody:p.requestBody??normalized.requestBody,mimeType:p.mimeType||normalized.mimeType,statusCode:p.statusCode??normalized.statusCode,statusLine:p.statusLine||normalized.statusLine,
      responseHeaders:p.responseHeaders&&Object.keys(p.responseHeaders).length?p.responseHeaders:normalized.responseHeaders,durationMs:p.durationMs??normalized.durationMs,fromPage:true};}
    else if(match>=0)existing[match]={...existing[match],...normalized,
      requestHeaders:normalized.requestHeaders||existing[match].requestHeaders,
      responseHeaders:normalized.responseHeaders||existing[match].responseHeaders,
      requestBody:normalized.requestBody??existing[match].requestBody,
      responseBody:normalized.responseBody??existing[match].responseBody};
    else existing.push(normalized);
    scheduleNetworkFlush();
  }).catch(()=>{});
}
const networkFilters={urls:['http://*/*','https://*/*']};
chrome.webRequest.onBeforeRequest.addListener(details => {
  if (details.tabId < 0) return;
  const requestBody=details.requestBody;
  let bodyText:string|undefined;
  if(requestBody?.raw?.length){
    try{bodyText=requestBody.raw.map(part=>part.bytes?new TextDecoder().decode(part.bytes):'').join('')}catch{}
  }else if(requestBody?.formData){bodyText=JSON.stringify(requestBody.formData)}
  networkPending.set(details.requestId, {
    requestId: details.requestId, url: details.url, method: details.method,
    type: details.type, timeStamp: details.timeStamp, startedAt: details.timeStamp, tabId: details.tabId,
    requestBody:bodyText,fileName:responseFileName(details.url)
  });
}, networkFilters, ['requestBody']);
chrome.webRequest.onBeforeSendHeaders.addListener(details=>{
  const entry=networkPending.get(details.requestId);if(entry)entry.requestHeaders=headerMap(details.requestHeaders);
},networkFilters,['requestHeaders','extraHeaders']);
chrome.webRequest.onHeadersReceived.addListener(details=>{
  const entry=networkPending.get(details.requestId);if(entry){entry.responseHeaders=headerMap(details.responseHeaders);entry.fileName=responseFileName(details.url,entry.responseHeaders);entry.mimeType=entry.responseHeaders['content-type'];}
},networkFilters,['responseHeaders','extraHeaders']);
chrome.webRequest.onCompleted.addListener(details => {
  const entry = networkPending.get(details.requestId);
  if (!entry) return;
  networkPending.delete(details.requestId);
  persistNetwork({ ...entry, statusCode: details.statusCode, statusLine: details.statusLine,
    durationMs: Math.max(0, details.timeStamp - entry.startedAt), remoteIPAddress:(details as any).ip });
}, networkFilters);
chrome.webRequest.onErrorOccurred.addListener(details => {
  const entry = networkPending.get(details.requestId);
  if (!entry) return;
  networkPending.delete(details.requestId);
  persistNetwork({ ...entry, error: details.error, durationMs: Math.max(0, details.timeStamp - entry.startedAt), remoteIPAddress:(details as any).ip });
}, { urls: ['http://*/*', 'https://*/*'] });

function headerMap(headers: any): Record<string,string> {
  const out: Record<string,string> = {};
  if (Array.isArray(headers)) {
    for (const h of headers) {
      if (h?.name) out[String(h.name).toLowerCase()] = String(h.value ?? '');
    }
  } else if (headers && typeof headers === 'object') {
    for (const [key,value] of Object.entries(headers)) {
      out[key.toLowerCase()] = Array.isArray(value) ? value.join(', ') : String(value ?? '');
    }
  }
  return out;
}
function responseFileName(url:string,headers?:Record<string,string>):string {
  const cd=headers?.['content-disposition']||'';
  const match=cd.match(/filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i);
  const fromHeader=match?.[1]||match?.[2];
  if(fromHeader){try{return decodeURIComponent(fromHeader.replace(/^"|"$/g,''));}catch{return fromHeader;}}
  try{return decodeURIComponent(new URL(url).pathname.split('/').filter(Boolean).pop()||'(document)');}catch{return '(unknown)';}
}
function persistDetailed(entry:NetworkEntry){persistNetwork(entry);}

// Emulated page focus for fills and workflow runs started from the side panel. Turned off after 60 s without use.
const focusTabs=new Map<number,{ownAttach:boolean;timer:ReturnType<typeof setTimeout>}>();
async function enablePageFocus(tabId:number):Promise<boolean>{
 const cur=focusTabs.get(tabId);
 const arm=(ownAttach:boolean)=>{if(cur)clearTimeout(cur.timer);focusTabs.set(tabId,{ownAttach,timer:setTimeout(()=>void disablePageFocus(tabId),60000)});};
 if(cur){arm(cur.ownAttach);return true;}
 let ownAttach=false;
 try{
  if(!debuggerTabs.has(tabId)){await chrome.debugger.attach({tabId},'1.3');ownAttach=true;}
  await chrome.debugger.sendCommand({tabId},'Emulation.setFocusEmulationEnabled',{enabled:true});
  arm(ownAttach);return true;
 }catch{if(ownAttach){try{await chrome.debugger.detach({tabId});}catch{}}return false;}
}
async function disablePageFocus(tabId:number){
 const cur=focusTabs.get(tabId);if(!cur)return;focusTabs.delete(tabId);clearTimeout(cur.timer);
 try{await chrome.debugger.sendCommand({tabId},'Emulation.setFocusEmulationEnabled',{enabled:false});}catch{}
 if(cur.ownAttach&&!debuggerTabs.has(tabId)){try{await chrome.debugger.detach({tabId});}catch{}}
}
chrome.debugger.onDetach.addListener(src=>{if(src.tabId!==undefined){const c=focusTabs.get(src.tabId);if(c){clearTimeout(c.timer);focusTabs.delete(src.tabId);}}});
chrome.runtime.onMessage.addListener((raw:unknown,sender,sendResponse)=>{
 const msg=raw as {type?:string;tabId?:number};
 if(msg.type==='DOCK_PIN'){const tabId=sender.tab?.id;if(tabId!==undefined){void (async()=>{const {dockPins={}}=await chrome.storage.session.get('dockPins') as any;if((msg as any).on)dockPins[tabId]={position:(msg as any).position,url:(msg as any).url};else delete dockPins[tabId];await chrome.storage.session.set({dockPins});sendResponse({ok:true});})();return true;}sendResponse({ok:false});return;}
 if(msg.type==='RUN_SNIPPET'){void runSnippet((msg as any).tabId,(msg as any).code,(msg as any).language).then(r=>sendResponse(r)).catch(e=>sendResponse({ok:false,error:String(e instanceof Error?e.message:e)}));return true;}
 if(msg.type==='NO_CACHE_STATE'){sendResponse({ok:true,on:noCacheTabs.has((msg as any).tabId)});return;}
 if(msg.type==='NO_CACHE_SET'){void setNoCache((msg as any).tabId,!!(msg as any).on).then(r=>sendResponse(r));return true;}
 if(msg.type==='RELOAD_STAY'){void reloadAndStay((msg as any).tabId).then(r=>sendResponse(r)).catch(e=>sendResponse({ok:false,error:String(e instanceof Error?e.message:e)}));return true;}
 if(msg.type==='RERUN_SCRIPT'){void chrome.scripting.executeScript({target:{tabId:(msg as any).tabId},world:'MAIN',func:(src:string)=>new Promise<string>(res=>{const s=document.createElement('script');const u=new URL(src,location.href);u.searchParams.set('_dtk',String(Date.now()));s.src=u.href;s.onload=()=>{s.remove();res('ok')};s.onerror=()=>{s.remove();res('Could not load the file (blocked by the site, or not found).')};document.head.append(s);}),args:[(msg as any).src]}).then(([r])=>sendResponse({ok:r?.result==='ok',error:r?.result==='ok'?'':r?.result})).catch(e=>sendResponse({ok:false,error:String(e)}));return true;}
 if(msg.type==='INSTALL_WRITE_HOOK'){
  const tabId=sender.tab?.id;if(tabId===undefined){sendResponse({ok:false});return;}
  void chrome.scripting.executeScript({target:{tabId,frameIds:[sender.frameId??0]},files:['listeners.js'],world:'MAIN'}).then(()=>sendResponse({ok:true})).catch(e=>sendResponse({ok:false,error:String(e)}));return true;
 }
 if(msg.type==='PAGE_FOCUS_EMULATION'){
  const tabId=sender.tab?.id;if(tabId===undefined){sendResponse({ok:false});return;}
  void enablePageFocus(tabId).then(ok=>sendResponse({ok}));return true;
 }
 if(msg.type==='NETWORK_CAPTURE_START'){
  const tabId=msg.tabId??sender.tab?.id;
  if(tabId===undefined){sendResponse({ok:false,error:'No active website tab.'});return;}
  // Response bodies come from DevToolkit's page script (fetch and XHR), so no debugger and no reload.
  void (async()=>{
   const prev=(await chrome.storage.local.get('devtoolkitNetworkCaptureTab')).devtoolkitNetworkCaptureTab;
   await chrome.storage.local.set({devtoolkitNetworkCaptureTab:tabId,devtoolkitNetworkCaptureActive:true});
   if(typeof prev==='number'&&prev!==tabId)await pushHookFlags(prev);
   const ok=await pushHookFlags(tabId);
   sendResponse(ok?{ok:true,tabId}:{ok:false,error:'DevToolkit cannot record responses on this page (Chrome pages and the Web Store are blocked).'});
  })();return true;
 }
 if(msg.type==='NETWORK_CAPTURE_STOP'){
  const tabId=msg.tabId;
  void (async()=>{
   await chrome.storage.local.set({devtoolkitNetworkCaptureActive:false,devtoolkitNetworkCaptureTab:null});
   if(typeof tabId==='number')await pushHookFlags(tabId);
   sendResponse({ok:true});
  })();return true;
 }
 if(msg.type==='NETWORK_CLEAR'){
  // Clear inside the write queue so a pending save cannot bring the old requests back.
  networkWriteQueue=networkWriteQueue.then(async()=>{
   clearTimeout(networkFlushTimer);networkPending.clear();networkCache=[];
   networkSelfWrite=true;try{await chrome.storage.local.set({devtoolkitNetwork:[]});}finally{networkSelfWrite=false;}
  }).catch(()=>{});
  void networkWriteQueue.then(()=>sendResponse({ok:true}));return true;
 }
 if(msg.type==='MAIN_WORLD_CLICK'){
  // javascript: links run only when the click comes from the page's own world, not a content script.
  const tabId=sender.tab?.id;if(tabId===undefined){sendResponse({ok:false});return;}
  void chrome.scripting.executeScript({target:{tabId,frameIds:[sender.frameId??0]},world:'MAIN',args:[String((msg as any).token||'')],func:(tok:string)=>{
   const el=document.querySelector('[data-dtk-click="'+tok+'"]') as HTMLElement|null;if(!el)return false;el.removeAttribute('data-dtk-click');
   const o={bubbles:true,cancelable:true,composed:true,view:window};
   el.dispatchEvent(new PointerEvent('pointerdown',o));el.dispatchEvent(new MouseEvent('mousedown',o));el.dispatchEvent(new PointerEvent('pointerup',o));el.dispatchEvent(new MouseEvent('mouseup',o));el.click();return true;
  }}).then(([r])=>sendResponse({ok:Boolean(r?.result)})).catch(e=>sendResponse({ok:false,error:String(e)}));
  return true;
 }
 if(msg.type==='PAGE_HOOK_EVENT'){
  const tabId=sender.tab?.id;const d=(msg as any).event||{};
  if(tabId!==undefined&&d.kind==='net'){
   void chrome.storage.local.get({devtoolkitNetworkCaptureActive:false,devtoolkitNetworkCaptureTab:null}).then(st=>{
    if(!st.devtoolkitNetworkCaptureActive||st.devtoolkitNetworkCaptureTab!==tabId)return;
    persistNetwork({requestId:'page-'+Math.random().toString(36).slice(2),url:String(d.url||''),method:String(d.method||'GET'),type:d.via==='xhr'?'xhr':'fetch',
     timeStamp:Number(d.startedAt)||Date.now(),startedAt:Number(d.startedAt)||Date.now(),tabId,statusCode:d.status||undefined,statusLine:d.statusText||undefined,
     mimeType:d.mimeType,responseHeaders:d.responseHeaders,requestBody:d.requestBody,responseBody:d.responseBody,bodyEncoding:'text',bodyTruncated:Boolean(d.bodyTruncated),
     durationMs:d.durationMs,error:d.error,fromPage:true} as NetworkEntry);
   });
  }
  if(tabId!==undefined&&d.kind==='dialog-replayed'){
   const st=hookReplay.get(tabId);
   if(st){if(d.planned)st.queue.shift();else st.unexpected.push(`${d.dialog}: "${String(d.message||'').slice(0,80)}"`);}
  }
  sendResponse({ok:true});return;
 }
});
chrome.debugger.onEvent.addListener((source,method,params:any)=>{
 const tabId=source.tabId;if(tabId===undefined||!debuggerTabs.has(tabId))return;
 if(method==='Network.requestWillBeSent'){
  const q=params.request||{};
  const previous=cdpPending.get(params.requestId);
  if(params.redirectResponse&&previous){
    previous.statusCode=params.redirectResponse.status;
    previous.statusText=params.redirectResponse.statusText;
    previous.responseHeaders=headerMap(params.redirectResponse.headers);
    persistDetailed({requestId:previous.requestId,url:previous.url,method:previous.method,type:previous.type,
      timeStamp:Date.now(),startedAt:previous.wallTime,tabId:previous.tabId,statusCode:previous.statusCode,
      statusLine:previous.statusText,responseHeaders:previous.responseHeaders,requestHeaders:previous.requestHeaders,
      requestBody:previous.requestBody,fileName:previous.fileName||responseFileName(previous.url,previous.responseHeaders)});
  }
  cdpPending.set(params.requestId,{
    requestId:params.requestId,url:q.url||'',method:q.method||'GET',type:params.type||'other',
    startedAt:params.timestamp||0,wallTime:Date.now(),tabId,
    requestHeaders:headerMap(q.headers),
    requestBody:typeof q.postData==='string'?q.postData:undefined,
    initiator:(()=>{const i=params.initiator||{};const frame=i.stack?.callFrames?.[0];if(frame)return `${frame.functionName||'(anonymous)'} @ ${frame.url}:${(frame.lineNumber??0)+1}`;if(i.url)return `${i.type} @ ${i.url}${i.lineNumber!==undefined?':'+(i.lineNumber+1):''}`;return i.type||undefined})()
  });
 }else if(method==='Network.requestWillBeSentExtraInfo'){
  const e=cdpPending.get(params.requestId);if(e)e.requestHeaders={...e.requestHeaders,...headerMap(params.headers)};
 }else if(method==='Network.responseReceived'){
  const e=cdpPending.get(params.requestId);if(!e)return;const r=params.response||{};
  e.statusCode=r.status;e.statusText=r.statusText;e.mimeType=r.mimeType;e.remoteIPAddress=r.remoteIPAddress;e.remotePort=r.remotePort;
  e.responseHeaders=headerMap(r.headers);e.referrerPolicy=e.responseHeaders['referrer-policy'];e.fileName=responseFileName(e.url,e.responseHeaders);
  e.responseSize=Number(r.encodedDataLength||0);
 }else if(method==='Network.responseReceivedExtraInfo'){
  const e=cdpPending.get(params.requestId);if(e){
    e.responseHeaders={...e.responseHeaders,...headerMap(params.headers)};
    if(params.statusCode)e.statusCode=params.statusCode;
    e.fileName=responseFileName(e.url,e.responseHeaders);
  }
 }else if(method==='Network.loadingFinished'){
  const e=cdpPending.get(params.requestId);if(!e)return;cdpPending.delete(params.requestId);
  e.durationMs=Math.max(0,((params.timestamp||e.startedAt)-e.startedAt)*1000);
  e.responseSize=Number(params.encodedDataLength||e.responseSize||0);
  const binary=/^(image|font|media)$/i.test(e.type)||/^(image|font|audio|video)\//i.test(e.mimeType||'');
  const bodyPromise=binary?Promise.resolve({body:`(${e.mimeType||e.type} body not stored)`,base64Encoded:false}):chrome.debugger.sendCommand({tabId},'Network.getResponseBody',{requestId:params.requestId});
  const postPromise=e.requestBody!==undefined?Promise.resolve(e.requestBody):
    chrome.debugger.sendCommand({tabId},'Network.getRequestPostData',{requestId:params.requestId})
      .then((data:any)=>data.postData as string).catch(()=>undefined);
  void Promise.all([bodyPromise,postPromise]).then(([body,postData]:[any,any])=>{
   let content=String(body.body??'');const truncated=content.length>500000;if(truncated)content=content.slice(0,500000);
   persistDetailed({requestId:e.requestId,url:e.url,method:e.method,type:e.type,timeStamp:e.wallTime,startedAt:e.wallTime,
    statusCode:e.statusCode,statusLine:e.statusText,tabId:e.tabId,fileName:e.fileName||responseFileName(e.url,e.responseHeaders),
    mimeType:e.mimeType,requestHeaders:e.requestHeaders,responseHeaders:e.responseHeaders,
    requestBody:postData??e.requestBody,responseBody:content,bodyEncoding:body.base64Encoded?'base64':'text',
    bodyTruncated:truncated,responseSize:e.responseSize,durationMs:e.durationMs,initiator:e.initiator,remoteIPAddress:e.remoteIPAddress,remotePort:e.remotePort,referrerPolicy:e.referrerPolicy});
  }).catch((error:any)=>{
   const postData=e.requestBody;
   persistDetailed({requestId:e.requestId,url:e.url,method:e.method,type:e.type,timeStamp:e.wallTime,startedAt:e.wallTime,
    statusCode:e.statusCode,statusLine:e.statusText,tabId:e.tabId,fileName:e.fileName||responseFileName(e.url,e.responseHeaders),
    mimeType:e.mimeType,requestHeaders:e.requestHeaders,responseHeaders:e.responseHeaders,requestBody:postData,
    responseBody:`Response body unavailable: ${String(error?.message||error)}`,bodyEncoding:'text',
    responseSize:e.responseSize,durationMs:e.durationMs,initiator:e.initiator,remoteIPAddress:e.remoteIPAddress,remotePort:e.remotePort,referrerPolicy:e.referrerPolicy});
  });
 }else if(method==='Network.loadingFailed'){
  const e=cdpPending.get(params.requestId);if(!e)return;cdpPending.delete(params.requestId);
  persistDetailed({requestId:e.requestId,url:e.url,method:e.method,type:e.type,timeStamp:e.wallTime,startedAt:e.wallTime,
   statusCode:e.statusCode,error:params.errorText,tabId,fileName:e.fileName||responseFileName(e.url,e.responseHeaders),
   mimeType:e.mimeType,requestHeaders:e.requestHeaders,responseHeaders:e.responseHeaders,requestBody:e.requestBody,
   durationMs:Math.max(0,((params.timestamp||e.startedAt)-e.startedAt)*1000),initiator:e.initiator});
 }
});
chrome.debugger.onDetach.addListener(source=>{
 if(source.tabId!==undefined){
  debuggerTabs.delete(source.tabId);
  for(const [id,request] of cdpPending) if(request.tabId===source.tabId) cdpPending.delete(id);
  void chrome.storage.local.set({devtoolkitNetworkCaptureActive:false,devtoolkitNetworkCaptureTab:null});
 }
});


/* ---------- Automation test mode (off by default) ---------- */
type TestMode = { enabled: boolean; sites: string[]; expiresAt: number };
async function testModeAllows(url?: string): Promise<string | null> {
  const { devtoolkitTestMode: m } = await chrome.storage.local.get('devtoolkitTestMode') as { devtoolkitTestMode?: TestMode };
  if (!m?.enabled) return 'Automation test mode is off. Turn it on in DevToolkit Settings.';
  if (Date.now() > m.expiresAt) { await chrome.storage.local.set({ devtoolkitTestMode: { ...m, enabled: false } }); return 'Automation test mode expired. Turn it on again in Settings.'; }
  let host = ''; try { host = new URL(url || '').hostname; } catch {}
  const ok = m.sites.some(s => { const d = s.trim().toLowerCase().replace(/^\*\./, ''); return d && (host === d || host.endsWith('.' + d)); });
  return ok ? null : `Test mode is not allowed on ${host || 'this page'}. Add it to the allowed sites in Settings.`;
}
async function handleTestBridge(message: any, sender: chrome.runtime.MessageSender) {
  const tabId = sender.tab?.id;
  const denied = await testModeAllows(sender.tab?.url);
  if (denied || tabId === undefined) return { ok: false, error: denied || 'No tab.' };
  const cmd = String(message.cmd || '');
  const workflows = await all<any>('workflows');
  const profiles = await all<any>('profiles');
  const findBy = (list: any[], key: string) => list.find(x => x.id === key) || list.find(x => String(x.name).toLowerCase() === String(key).toLowerCase());
  if (cmd === 'list') return { ok: true, workflows: workflows.map(w => ({ id: w.id, name: w.name, steps: (w.steps || []).length })), profiles: profiles.map(p => ({ id: p.id, name: p.name, datasets: (p.datasets || []).map((d: any) => d.name) })) };
  if (cmd === 'steps') { const w = findBy(workflows, message.workflow); if (!w) return { ok: false, error: 'Workflow not found.' }; return { ok: true, steps: w.steps }; }
  if (cmd === 'lastRun') { const r = await chrome.storage.local.get(['workflowRun', 'workflowLastRun']); return { ok: true, run: r.workflowRun || r.workflowLastRun || null }; }
  if (cmd === 'fillProfile') {
    const p = findBy(profiles, message.profile); if (!p) return { ok: false, error: 'Profile not found.' };
    const ds = message.dataset ? (p.datasets || []).find((d: any) => d.id === message.dataset || String(d.name).toLowerCase() === String(message.dataset).toLowerCase()) : undefined;
    const fields = (p.fields || []).filter((f: any) => f.included !== false).map((f: any) => ({ ...f, ...(ds?.values?.[f.id] || {}) }));
    return await chrome.tabs.sendMessage(tabId, { type: 'FILL_PROFILE', fields }, { frameId: sender.frameId ?? 0 });
  }
  if (cmd === 'runWorkflow') {
    const w = findBy(workflows, message.workflow); if (!w) return { ok: false, error: 'Workflow not found.' };
    const steps = (w.steps || []).map((st: any) => {
      if (st.action !== 'fillProfile') return st;
      const p = profiles.find(x => x.id === st.profileId); if (!p) throw new Error(`Step "${st.label || 'Fill form'}" uses a profile that no longer exists.`);
      const ds = (p.datasets || []).find((d: any) => d.id === st.datasetId);
      return { ...st, fields: (p.fields || []).filter((f: any) => f.included !== false).map((f: any) => ({ ...f, ...(ds?.values?.[f.id] || {}) })) };
    });
    await runWorkflow({ ...w, steps }, undefined, tabId);
    const r = await chrome.storage.local.get('workflowLastRun');
    return { ok: true, run: r.workflowLastRun };
  }
  return { ok: false, error: 'Unknown command. Use list, steps, fillProfile, runWorkflow or lastRun.' };
}

// Track right-click targets in all frames, so "Fill UUID" fills the field the user right-clicked.
chrome.tabs.onUpdated.addListener((tabId,change,tab)=>{if(change.status==='complete'&&/^https?:/i.test(tab.url||''))void chrome.scripting.executeScript({target:{tabId,allFrames:true},func:watchRightClicks}).catch(()=>{});});

// ---- Fresh code without losing the page ----
/** Tabs where DevToolkit turned the browser cache off (Chrome's debugger "Disable cache"). */
const noCacheTabs=new Map<number,{ownAttach:boolean}>();
async function setNoCache(tabId:number,on:boolean):Promise<{ok:boolean;on:boolean;error?:string}>{
 try{
  if(on){
   let ownAttach=false;
   if(!debuggerTabs.has(tabId)&&!noCacheTabs.has(tabId)){await chrome.debugger.attach({tabId},'1.3');ownAttach=true;}
   await chrome.debugger.sendCommand({tabId},'Network.enable',{});
   await chrome.debugger.sendCommand({tabId},'Network.setCacheDisabled',{cacheDisabled:true});
   if(!noCacheTabs.has(tabId))noCacheTabs.set(tabId,{ownAttach});
   return {ok:true,on:true};
  }
  const cur=noCacheTabs.get(tabId);noCacheTabs.delete(tabId);
  try{await chrome.debugger.sendCommand({tabId},'Network.setCacheDisabled',{cacheDisabled:false});}catch{}
  if(cur?.ownAttach&&!debuggerTabs.has(tabId)){try{await chrome.debugger.detach({tabId});}catch{}}
  return {ok:true,on:false};
 }catch(e){return {ok:false,on:noCacheTabs.has(tabId),error:String(e instanceof Error?e.message:e)};}
}
chrome.debugger.onDetach.addListener(src=>{if(src.tabId!==undefined)noCacheTabs.delete(src.tabId);});
chrome.tabs.onRemoved.addListener(id=>noCacheTabs.delete(id));

function capturePageState(){
 const key=(el:Element)=>{const e=el as HTMLInputElement;if(e.id)return '#'+CSS.escape(e.id);if(e.name){const same=[...document.getElementsByName(e.name)];return `[name="${CSS.escape(e.name)}"]|${same.indexOf(e)}`;}return '';};
 const fields=[...document.querySelectorAll('input,select,textarea')].filter(el=>{const t=(el as HTMLInputElement).type;return !['password','hidden','file','submit','button','reset','image'].includes(t)}).map(el=>{const e=el as HTMLInputElement;return {k:key(el),v:e.value,c:e.checked}}).filter(f=>f.k);
 return {url:location.href,x:scrollX,y:scrollY,fields};
}
function restorePageState(st:{x:number;y:number;fields:{k:string;v:string;c:boolean}[]}){
 let n=0;
 for(const f of st.fields){const [sel,idx]=f.k.split('|');const el=(idx!==undefined?document.querySelectorAll(sel)[Number(idx)]:document.querySelector(sel)) as HTMLInputElement|null;if(!el)continue;
  if(el.type==='checkbox'||el.type==='radio'){if(el.checked!==f.c){el.checked=f.c;el.dispatchEvent(new Event('change',{bubbles:true}));n++;}}
  else if(el.value!==f.v&&f.v){const proto=el instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:el instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value')?.set?.call(el,f.v);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));n++;}}
 setTimeout(()=>scrollTo(st.x,st.y),300);return n;
}
/** Reloads without cache, then comes back to the same address and puts form values and scroll back. */
async function reloadAndStay(tabId:number){
 const [cap]=await chrome.scripting.executeScript({target:{tabId},func:capturePageState});const st=cap?.result as any;
 if(!st)throw new Error('Could not read this page.');
 await chrome.tabs.reload(tabId,{bypassCache:true});
 await new Promise(r=>setTimeout(r,400));await waitForTabComplete(tabId,30000);
 let tab=await chrome.tabs.get(tabId);const redirected=tab.url!==st.url;let returned=false;
 if(redirected){await chrome.tabs.update(tabId,{url:st.url});await new Promise(r=>setTimeout(r,400));await waitForTabComplete(tabId,30000);tab=await chrome.tabs.get(tabId);returned=tab.url===st.url;}
 await new Promise(r=>setTimeout(r,600));
 let restored=0;try{const [res]=await chrome.scripting.executeScript({target:{tabId},func:restorePageState,args:[st]});restored=Number(res?.result)||0;}catch{}
 return {ok:true,redirected,returned,restored,url:tab.url};
}

// Pinned docked panels come back after the page in that tab reloads or navigates.
chrome.tabs.onUpdated.addListener((tabId,change,tab)=>{
 if(change.status!=='complete'||!/^https?:/i.test(tab.url||''))return;
 void chrome.storage.session.get('dockPins').then((r:any)=>{const pin=r.dockPins?.[tabId];if(!pin)return;
  const send=(n:number)=>chrome.tabs.sendMessage(tabId,{type:'DEVTOOLKIT_DOCK',position:pin.position,url:pin.url,pinned:true},{frameId:0}).catch(()=>{if(n>0)setTimeout(()=>void send(n-1),500);});
  void send(4);});
});
chrome.tabs.onRemoved.addListener(tabId=>{void chrome.storage.session.get('dockPins').then((r:any)=>{if(r.dockPins?.[tabId]){delete r.dockPins[tabId];void chrome.storage.session.set({dockPins:r.dockPins});}});});

// ---- Code snippets ----
/** Runs in the page: evaluates the code, waits for promises, collects console output. */
async function evalInPage(code:string){
 const logs:string[]=[];const fmt=(v:any)=>{if(typeof v==='string')return v;try{const s=JSON.stringify(v,(k,x)=>x instanceof Element?'<'+x.tagName.toLowerCase()+(x.id?'#'+x.id:'')+'>':x,2);return s===undefined?String(v):s}catch{return String(v)}};
 const c=console as any;const orig:any={};
 for(const k of ['log','info','warn','error','debug']){orig[k]=c[k];c[k]=(...args:any[])=>{logs.push((k==='log'?'':k+': ')+args.map(fmt).join(' '));orig[k].apply(console,args);};}
 const ev=(src:string)=>(0,eval)(src);
 try{
  let r:any;
  try{r=ev(code);}
  catch(e:any){
   // Top-level await: run inside an async function, keeping the value of a single expression when possible.
   if(!(e instanceof SyntaxError)||!/await/.test(String(e.message)))throw e;
   try{r=ev('(async()=>('+code.replace(/;\s*$/,'')+'\n))()');}catch{r=ev('(async()=>{'+code+'\n})()');}
  }
  if(r&&typeof r.then==='function')r=await r;
  return {ok:true,result:fmt(r),logs};
 }
 catch(e:any){const msg=e?.name?e.name+': '+e.message:String(e);const blocked=e instanceof EvalError||/unsafe-eval|Content Security Policy/i.test(msg);return {ok:false,error:msg,logs,blocked};}
 finally{for(const k of Object.keys(orig))c[k]=orig[k];}
}
// Snippets with "Run on every page load": the UI mirrors them into chrome.storage.local.
function snippetUrlMatches(url:string,pattern?:string){
 const pats=String(pattern||'').split(/[\n,]+/).map(s=>s.trim()).filter(Boolean);if(!pats.length)return true;
 const bare=url.replace(/^[a-z]+:\/\//i,'');
 const esc=(p:string)=>p.split('').map(c=>'.+?^${}()|[]\\/'.includes(c)?'\\'+c:c==='*'?'.*':c).join('');
 return pats.some(p=>{const re=new RegExp('^'+esc(p)+'$','i');return re.test(url)||re.test(bare)||re.test(bare.replace(/\/$/,''))||(!p.includes('/')&&!p.includes('*')&&(()=>{try{const h=new URL(url).hostname;return h===p||h.endsWith('.'+p)}catch{return false}})());});
}
const autoRanFor=new Map<number,string>();
chrome.tabs.onUpdated.addListener((tabId,change,tab)=>{
 // A new document starts with 'loading'; 'complete' can repeat for the same document (iframes), so run once per load.
 if(change.status==='loading'){autoRanFor.delete(tabId);return;}
 if(change.status!=='complete'||!/^https?:/.test(tab.url||''))return;
 if(autoRanFor.has(tabId))return;autoRanFor.set(tabId,tab.url||'');
 void chrome.storage.local.get({devtoolkitAutoSnippets:[],devtoolkitAutoSnippetLog:[]}).then(async st=>{
  const list=(st.devtoolkitAutoSnippets as any[]).filter(s=>s&&s.code&&snippetUrlMatches(tab.url!,s.urlPattern));if(!list.length)return;
  const log:any[]=Array.isArray(st.devtoolkitAutoSnippetLog)?st.devtoolkitAutoSnippetLog:[];
  for(const s of list){
   const lang=String(s.language||'javascript').toLowerCase();
   let r:any;try{r=await runSnippet(tabId,s.code,lang==='css'?'css':'javascript',false);}catch(e){r={ok:false,error:String(e instanceof Error?e.message:e)}}
   log.unshift({id:s.id,name:s.name,url:tab.url,ok:Boolean(r?.ok),error:r?.ok?undefined:String(r?.error||'Failed'),at:Date.now()});
  }
  await chrome.storage.local.set({devtoolkitAutoSnippetLog:log.slice(0,40)});
 });
});
chrome.tabs.onRemoved.addListener(tabId=>autoRanFor.delete(tabId));
async function runSnippet(tabId:number,code:string,language:string,allowDebugger=true){
 if(language==='css'){await chrome.scripting.insertCSS({target:{tabId,allFrames:false},css:code});return {ok:true};}
 if(language==='css-remove'){await chrome.scripting.removeCSS({target:{tabId,allFrames:false},css:code});return {ok:true};}
 const [res]=await chrome.scripting.executeScript({target:{tabId},world:'MAIN',func:evalInPage,args:[code]});
 const r:any=res?.result;if(r&&!r.blocked)return r;
 // The site's Content-Security-Policy forbids eval: use the debugger, which is not subject to the page's policy.
 let own=false;
 try{
  if(!debuggerTabs.has(tabId)&&!noCacheTabs.has(tabId)&&!focusTabs.has(tabId)){await chrome.debugger.attach({tabId},'1.3');own=true;}
  const out:any=await chrome.debugger.sendCommand({tabId},'Runtime.evaluate',{expression:code,awaitPromise:true,returnByValue:true,replMode:true,userGesture:true});
  if(out?.exceptionDetails)return {ok:false,error:out.exceptionDetails.exception?.description||out.exceptionDetails.text||'Error',via:'debugger'};
  const v=out?.result;let text:string;try{text=v?.value!==undefined?(typeof v.value==='string'?v.value:JSON.stringify(v.value,null,2)):(v?.description??String(v?.type))}catch{text=String(v?.description)}
  return {ok:true,result:text,via:'debugger'};
 }finally{if(own){try{await chrome.debugger.detach({tabId})}catch{}}}
}
