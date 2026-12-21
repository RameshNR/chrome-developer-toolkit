/// <reference types="chrome" />
const STYLE_ID='__devtoolkit_style__';
let picker=false,recording=false;let selected:Element|null=null;let lastSelectedSelector='';let elementWatchSelector='';let steps:any[]=[];let lastRecordedUrl=location.href;let elementObserver:MutationObserver|null=null;
let formScanProfileId='';let formScanObserver:MutationObserver|null=null;let formScanToolbar:HTMLDivElement|null=null;let formPositionListener:(()=>void)|null=null;
const formFieldButtons=new Map<Element,HTMLButtonElement>();
let formOverlayHost:HTMLDivElement|null=null,formOverlayRoot:ShadowRoot|null=null;
type EditHistoryEntry={element:Element;kind:'html'|'text'|'attribute'|'style'|'tag';key?:string;before:string|null;after:string|null};
const editUndo:EditHistoryEntry[]=[];const editRedo:EditHistoryEntry[]=[];
function readEditValue(entry:EditHistoryEntry):string|null{
 if(entry.kind==='tag')return entry.element.tagName.toLowerCase();
 if(entry.kind==='html')return entry.element.innerHTML;
 if(entry.kind==='text')return entry.element.textContent;
 if(entry.kind==='attribute')return entry.element.getAttribute(entry.key!);
 const st=(entry.element as HTMLElement).style;const v=st.getPropertyValue(entry.key!);return v?(st.getPropertyPriority(entry.key!)==='important'?v+' !important':v):null;
}
function writeEditValue(entry:EditHistoryEntry,value:string|null){
 if(entry.kind==='tag'){
  // Renaming makes a new element: copy the attributes, move the children (they keep their listeners), swap it in.
  const old=entry.element;const tag=String(value||'').toLowerCase();if(!tag||old.tagName.toLowerCase()===tag)return;
  const next=old.namespaceURI&&old.namespaceURI!=='http://www.w3.org/1999/xhtml'?document.createElementNS(old.namespaceURI,tag):document.createElement(tag);
  for(const a of Array.from(old.attributes))next.setAttribute(a.name,a.value);
  next.append(...Array.from(old.childNodes));old.replaceWith(next);
  if(selected===old)selected=next;entry.element=next;return;
 }
 if(entry.kind==='html')entry.element.innerHTML=value??'';
 else if(entry.kind==='text')entry.element.textContent=value??'';
 else if(entry.kind==='attribute'){if(value===null)entry.element.removeAttribute(entry.key!);else entry.element.setAttribute(entry.key!,value);}
 else if(value===null||value==='')(entry.element as HTMLElement).style.removeProperty(entry.key!);
 else{const important=/\s*!important\s*$/i.test(value);(entry.element as HTMLElement).style.setProperty(entry.key!,value.replace(/\s*!important\s*$/i,''),important?'important':'');}
}
function describeEdit(entry:EditHistoryEntry,before:string|null,after:string|null,source:string){
 const kind=entry.kind==='html'?'dom':entry.kind==='style'?'css':entry.kind;const property=entry.kind==='tag'?'tagName':entry.kind==='html'?'innerHTML':entry.kind==='text'?'textContent':String(entry.key);
 try{recordUserEdit({selector:selectorFor(entry.element),kind,property,before:before??'(unset)',after:after??'(removed)',source});}catch{}
}
function applyTrackedEdit(entry:EditHistoryEntry){
 writeEditValue(entry,entry.after);discardOwnMutations();describeEdit(entry,entry.before,entry.after,'devtoolkit-editor');
 editUndo.push(entry);if(editUndo.length>100)editUndo.shift();editRedo.length=0;

}
// Content scripts can outlive a tab while the extension is being reloaded or updated.
// Chrome invalidates the old extension context in that case. Guard every extension API
// call so late DOM events/observers do not throw uncaught 'Extension context invalidated'.
function extensionContextAlive():boolean{
 try{return typeof chrome!=='undefined'&&Boolean(chrome.runtime?.id)}catch{return false;}
}
function safeSend(message:any):Promise<any>{
 try{
  if(!extensionContextAlive())return Promise.resolve(undefined);
  return Promise.resolve(chrome.runtime.sendMessage(message)).catch(()=>undefined);
 }catch{return Promise.resolve(undefined);}
}
function safeStorageGet(keys:any,callback?:(value:any)=>void):Promise<any>{
 try{
  if(!extensionContextAlive()){const empty={};callback?.(empty);return Promise.resolve(empty);}
  const result=Promise.resolve(chrome.storage.local.get(keys)).catch(()=>({}));
  if(callback)void result.then(callback).catch(()=>{});
  return result;
 }catch{const empty={};callback?.(empty);return Promise.resolve(empty);}
}
function safeStorageSet(items:any,callback?:()=>void):Promise<void>{
 try{
  if(!extensionContextAlive()){callback?.();return Promise.resolve();}
  const result=Promise.resolve(chrome.storage.local.set(items)).then(()=>{callback?.();}).catch(()=>{});
  return result;
 }catch{callback?.();return Promise.resolve();}
}
const send=(message:any)=>safeSend(message);
/** True for ids and classes that change between page loads or list items: cruise_123432, css-1x2y3z, :r5:, uuids. */
function isDynamicToken(v:string){
 if(!v)return false;
 if(/\d{3,}/.test(v))return true;
 if(/^(css|sc|jsx|svelte|emotion|tw|ng-tns|ng-star)-/i.test(v)||/^:r[0-9a-z]*:?$/i.test(v)||/^[0-9a-f-]{12,}$/i.test(v))return true;
 const last=v.split(/[-_:.]/).pop()||'';
 return last.length>=5&&/\d/.test(last)&&/[a-z]/i.test(last)&&(last.match(/\d/g)||[]).length>=2;
}
/** Stable prefix of a generated id (cruise_123432 → cruise_), or '' when there is none worth using. */
function dynamicPrefix(v:string){const m=v.match(/^(.*?[-_:])[^-_:]*\d[^-_:]*$/);return m&&m[1].length>=3&&!isDynamicToken(m[1])?m[1]:'';}
const STABLE_ATTRS=['data-testid','data-test','data-test-id','data-qa','data-cy','data-automation-id','data-id','name','aria-label','title','alt','placeholder'];
function selectorFor(el:Element){
 const esc=(v:string)=>v.replace(/\\/g,'\\\\').replace(/"/g,'\\"').replace(/[\r\n\f]/g,' ');
 const unique=(c:string)=>{try{return document.querySelectorAll(c).length===1}catch{return false}};
 const id=(el as HTMLElement).id;
 if(id&&!isDynamicToken(id)&&unique('#'+CSS.escape(id)))return '#'+CSS.escape(id);
 const tag=el.tagName.toLowerCase();
 for(const attr of STABLE_ATTRS){
  const value=el.getAttribute(attr);
  if(value&&value.length<120&&!isDynamicToken(value)){const c=`${tag}[${attr}="${esc(value)}"]`;if(unique(c))return c;}
 }
 const parts:string[]=[];let n:Element|null=el;
 while(n&&n!==document.documentElement&&parts.length<8){
  let part=n.tagName.toLowerCase();const nid=(n as HTMLElement).id;let anchored=false;
  if(nid&&!isDynamicToken(nid)&&unique('#'+CSS.escape(nid))){part='#'+CSS.escape(nid);anchored=true;}
   else if(nid&&!isDynamicToken(nid)){part+='#'+CSS.escape(nid);} // the site repeats this id: keep climbing to tell the copies apart
  else{
   const stable=STABLE_ATTRS.map(at=>[at,n!.getAttribute(at)] as const).find(([,v])=>v&&v.length<80&&!isDynamicToken(v));
   const pre=nid?dynamicPrefix(nid):'';
   if(stable)part+=`[${stable[0]}="${esc(stable[1]!)}"]`;
   else if(pre)part+=`[id^="${esc(pre)}"]`;
   else{const cls=[...n.classList].filter(c=>!c.startsWith('__devtoolkit')&&!c.startsWith('__dtk')&&!isDynamicToken(c)&&!/(^|[-_])(hover|hovered|focus|focused|active|selected|open|highlight|highlighted)$/i.test(c));if(cls.length)part+='.'+cls.slice(0,2).map(CSS.escape).join('.');}
  }
  const parent:Element|null=n.parentElement;
  if(!anchored&&parent){const siblings:Element[]=Array.from(parent.children).filter((child:Element)=>child.tagName===n!.tagName);if(siblings.length>1&&!unique([part,...parts].join(' > ')))part+=`:nth-of-type(${siblings.indexOf(n)+1})`;}
  parts.unshift(part);const candidate=parts.join(' > ');
  if(unique(candidate))return candidate;
  if(anchored)break;
  n=parent;
 }
 return parts.join(' > ');
}
/** The selector without positions, so the same kind of element can be found in another list position. */
function looseSelector(sel:string){return sel.replace(/:nth-(of-type|child)\(\d+\)/g,'');}
function resolveEditorTarget(selector:string):Element|null{
 if(selected?.isConnected&&lastSelectedSelector===selector)return selected;
 try{return document.querySelector(selector)}catch{return null}
}
function highlight(el:Element){let s=document.getElementById(STYLE_ID) as HTMLStyleElement|null;if(!s){s=document.createElement('style');s.id=STYLE_ID;document.documentElement.append(s);}s.textContent='.__devtoolkit_hover__{outline:2px solid #4f8cff!important;outline-offset:2px!important;cursor:crosshair!important}';document.querySelectorAll('.__devtoolkit_hover__').forEach(x=>x.classList.remove('__devtoolkit_hover__'));el.classList.add('__devtoolkit_hover__');}
const FORCEABLE=['hover','active','focus','focus-visible','focus-within','visited','target'];
let forcedStates:string[]=[];let forcedEl:Element|null=null;
const forceClass=(st:string)=>'__dtk_force_'+st.replace(/-/g,'_')+'__';
function rewriteForced(selector:string){if(!forcedStates.length)return selector;let out=selector;for(const st of forcedStates)out=out.replace(new RegExp(':'+st.replace('-','\\-')+'(?![\\w-])','g'),'.'+forceClass(st));return out;}
function applyForcedStates(el:Element|null,states:string[]){
 if(forcedEl)for(const st of FORCEABLE)forcedEl.classList.remove(forceClass(st));
 document.getElementById('__dtk_force_sheet__')?.remove();
 forcedStates=states.filter(x=>FORCEABLE.includes(x));forcedEl=forcedStates.length?el:null;
 if(!el||!forcedStates.length){discardOwnMutations();return;}
 forcedStates.forEach(st=>el.classList.add(forceClass(st)));
 const css:string[]=[];
 const walk=(rules:CSSRuleList,wrap:string[])=>Array.from(rules).forEach(r=>{
  if(r instanceof CSSStyleRule){const sel=rewriteForced(r.selectorText);if(sel!==r.selectorText){let text=`${sel}{${r.style.cssText}}`;for(const w of [...wrap].reverse())text=`${w}{${text}}`;css.push(text);}}
  else if(r instanceof CSSMediaRule)walk(r.cssRules,[...wrap,'@media '+r.conditionText]);
  else if(typeof CSSSupportsRule!=='undefined'&&r instanceof CSSSupportsRule)walk(r.cssRules,[...wrap,'@supports '+r.conditionText]);
  else if('cssRules' in r){try{walk((r as CSSGroupingRule).cssRules,wrap)}catch{}}
 });
 Array.from(document.styleSheets).forEach(sh=>{try{walk(sh.cssRules,[])}catch{}});
 const st=document.createElement('style');st.id='__dtk_force_sheet__';st.setAttribute('data-devtoolkit-ui','true');st.textContent=css.join('\n');document.documentElement.append(st);
 discardOwnMutations();
}
/** Asks the page-world helper (listeners.js) which listeners are attached to the element and its ancestors. */
function readEventListeners(el:Element){
 let result:any={available:false,listeners:[]};
 const onResult=(e:Event)=>{try{result=JSON.parse(String((e as CustomEvent).detail))}catch{}};
 document.addEventListener('__dtk_listeners_result__',onResult,{once:true});
 el.dispatchEvent(new CustomEvent('__dtk_listeners_query__',{bubbles:false}));
 document.removeEventListener('__dtk_listeners_result__',onResult);
 // Inline on* attributes are visible from here even if the helper is missing.
 if(!result.available){const inline:any[]=[];let n:Element|null=el;let depth=0;while(n&&depth<30){for(const a of Array.from(n.attributes))if(/^on/i.test(a.name))inline.push({type:a.name.slice(2).toLowerCase(),node:depth===0?'this element':selectorFor(n),depth,source:a.value.slice(0,300),kind:'attribute',capture:false,passive:false,once:false});n=n.parentElement;depth++;}result.listeners=inline;}
 return result;
}
function inspectorSheet():CSSStyleSheet{
 let st=document.getElementById('__dtk_inspector_sheet__') as HTMLStyleElement|null;
 if(!st){st=document.createElement('style');st.id='__dtk_inspector_sheet__';st.setAttribute('data-devtoolkit-ui','true');document.head?document.head.append(st):document.documentElement.append(st);discardOwnMutations();}
 return st.sheet as CSSStyleSheet;
}
const INHERITED_PROPS=/^(color|cursor|direction|font|font-.*|letter-spacing|line-height|list-style.*|quotes|text-align|text-indent|text-transform|text-shadow|visibility|white-space|word-spacing|word-break|overflow-wrap|tab-size|hyphens|caption-side|border-collapse|border-spacing|empty-cells|text-rendering|-webkit-font-smoothing|writing-mode|accent-color|caret-color|--.*)$/;
function describeEl(e:Element){return e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+Array.from(e.classList).slice(0,2).map(c=>'.'+c).join('');}
function collectInheritedRules(el:Element){const out:any[]=[];const seen=new Set<string>();let anc=el.parentElement,depth=0;
 const sheets=Array.from(document.styleSheets).map((s,i)=>({s,i})).filter(({s})=>(s.ownerNode as Element|null)?.id!=='__dtk_force_sheet__');
 while(anc&&depth<8){depth++;const label=describeEl(anc);const group:any[]=[];
  const style=(anc as HTMLElement).style;if(style&&style.length){const d=[];for(let i=0;i<style.length;i++){const p=style.item(i);if(INHERITED_PROPS.test(p))d.push({property:p,value:style.getPropertyValue(p).trim(),priority:style.getPropertyPriority(p)});}if(d.length)group.push({sheetIndex:-1,path:[],selector:'style attribute',source:'',conditions:[],active:true,declarations:d,inheritedFrom:label,inheritedDepth:depth,readOnly:true});}
  const visit=(rules:CSSRuleList,sheetIndex:number,source:string,path:number[]=[],conds:string[]=[])=>{Array.from(rules).forEach((rule,index)=>{const np=[...path,index];
   if(rule instanceof CSSStyleRule){let m=false;try{m=anc!.matches(rule.selectorText)}catch{}if(!m)return;const d:any[]=[];for(let i=0;i<rule.style.length;i++){const p=rule.style.item(i);if(INHERITED_PROPS.test(p))d.push({property:p,value:rule.style.getPropertyValue(p).trim(),priority:rule.style.getPropertyPriority(p)});}if(d.length)group.push({sheetIndex,path:np,selector:rule.selectorText,source,conditions:conds,active:true,declarations:d,inheritedFrom:label,inheritedDepth:depth});}
   else if(rule instanceof CSSMediaRule){if(matchMedia(rule.conditionText).matches)visit(rule.cssRules,sheetIndex,source,np,[...conds,'media '+rule.conditionText]);}
   else if('cssRules' in rule){try{visit((rule as CSSGroupingRule).cssRules,sheetIndex,source,np,conds)}catch{}}});};
  for(const {s,i} of sheets){let rules:CSSRuleList;try{rules=s.cssRules}catch{continue}visit(rules,i,s.href||'<style>');}
  group.reverse();// later rules first
  for(const r of group)for(const d of r.declarations){d.overridden=seen.has(d.property);}
  for(const r of group)for(const d of r.declarations)seen.add(d.property);
  out.push(...group);anc=anc.parentElement;}
 return out;}
/* ---------- Animations panel ---------- */
const animIds=new WeakMap<Animation,string>();const animById=new Map<string,WeakRef<Animation>>();let animSeq=0;
function animId(a:Animation){let id=animIds.get(a);if(!id){id='a'+(++animSeq);animIds.set(a,id);animById.set(id,new WeakRef(a));}return id;}
function describeTarget(t:Element|null|undefined,pseudo?:string|null){if(!t)return '';const base=t.tagName.toLowerCase()+(t.id?'#'+t.id:'')+Array.from(t.classList).slice(0,2).map(c=>'.'+c).join('');return pseudo?base+pseudo:base;}
function animInfo(a:Animation){const eff=a.effect as KeyframeEffect|null;const t=eff?.getComputedTiming?.()||{} as ComputedEffectTiming;const timing=eff?.getTiming?.()||{} as EffectTiming;
 const type=(a as any).animationName!==undefined?'CSS animation':(a as any).transitionProperty!==undefined?'CSS transition':'Web animation';
 const name=(a as any).animationName||(a as any).transitionProperty||a.id||'(unnamed)';let frames:any[]=[];try{frames=(eff?.getKeyframes?.()||[]).map((k:any)=>{const {offset,computedOffset,easing,composite,...props}=k;return {offset:computedOffset??offset,easing,props};});}catch{}
 return {id:animId(a),type,name,target:describeTarget(eff?.target,(eff as any)?.pseudoElement),playState:a.playState,currentTime:typeof a.currentTime==='number'?a.currentTime:Number(a.currentTime)||0,playbackRate:a.playbackRate,
  delay:Number(timing.delay)||0,endDelay:Number(timing.endDelay)||0,duration:typeof timing.duration==='number'?timing.duration:Number(t.duration)||0,iterations:timing.iterations===Infinity?-1:Number(timing.iterations??1),direction:timing.direction||'normal',fill:timing.fill||'auto',easing:timing.easing||'linear',progress:t.progress??null,keyframes:frames};}
function findAnim(id:string){const a=animById.get(id)?.deref();if(!a)throw new Error('That animation has finished or was removed. Refresh the list.');return a;}
let animOutline:HTMLElement|null=null;
function handleAnimationMessage(msg:any){
 const all=()=>document.getAnimations().filter(a=>!((a.effect as KeyframeEffect|null)?.target as Element|null)?.closest?.('#__dtk_root__,[data-dtk-ui]'));
 switch(msg.type){
  case 'ANIM_LIST':return {ok:true,animations:all().map(animInfo),now:document.timeline.currentTime};
  case 'ANIM_CONTROL':{const list=msg.id?[findAnim(msg.id)]:all();
   for(const a of list){if(msg.action==='pause')a.pause();else if(msg.action==='play')a.play();else if(msg.action==='replay'){a.cancel();a.play();}else if(msg.action==='rate')a.updatePlaybackRate(Number(msg.value)||1);else if(msg.action==='seek'){a.pause();a.currentTime=Math.max(0,Number(msg.value)||0);}else if(msg.action==='timing'){(a.effect as KeyframeEffect)?.updateTiming?.(msg.value||{});}}
   return {ok:true,count:list.length};}
  case 'ANIM_HIGHLIGHT':{animOutline?.remove();animOutline=null;if(!msg.id)return {ok:true};const t=(findAnim(msg.id).effect as KeyframeEffect|null)?.target as Element|null;if(!t)return {ok:true};const r=t.getBoundingClientRect();
   const o=document.createElement('div');o.setAttribute('data-dtk-ui','');Object.assign(o.style,{position:'fixed',left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',outline:'2px solid #1a73e8',background:'rgba(26,115,232,.12)',zIndex:'2147483646',pointerEvents:'none'});document.documentElement.appendChild(o);animOutline=o;setTimeout(()=>{if(animOutline===o){o.remove();animOutline=null}},1500);return {ok:true};}
 }
 return {ok:false,error:'Unknown animation action.'};
}
function collectMatchedCssRules(el:Element){
 const matched:Array<{sheetIndex:number;path:number[];selector:string;source:string;conditions:string[];active:boolean;declarations:Array<{property:string;value:string;priority:string;overridden?:boolean}>;inline?:boolean}>=[];
 let inaccessible=0,sourceOrder=0;const pseudoRules:any[]=[];
 type Winner={important:boolean;inline:boolean;specificity:[number,number,number];order:number;ruleKey:string};
 const winners=new Map<string,Winner>();
 const specificity=(selector:string):[number,number,number]=>{
  const cleaned=selector.replace(/:where\([^)]*\)/g,'');
  const ids=(cleaned.match(/#[\w-]+/g)||[]).length;
  const classes=(cleaned.match(/\.[\w-]+|\[[^\]]+\]|:(?!:)[\w-]+(?:\([^)]*\))?/g)||[]).length;
  const types=(cleaned.replace(/::[\w-]+/g,'').match(/(^|[\s>+~,(])(?:[a-zA-Z][\w-]*|\*)/g)||[]).filter(x=>!x.trim().endsWith('*')).length;
  return [ids,classes,types];
 };
 const compare=(a:Winner,b:Winner)=>Number(a.important)-Number(b.important)||Number(a.inline)-Number(b.inline)||a.specificity[0]-b.specificity[0]||a.specificity[1]-b.specificity[1]||a.specificity[2]-b.specificity[2]||a.order-b.order;
 const isActive=(rule:CSSRule):boolean=>{
  if(rule instanceof CSSMediaRule)return window.matchMedia(rule.conditionText).matches;
  if(typeof CSSSupportsRule!=='undefined'&&rule instanceof CSSSupportsRule)return CSS.supports(rule.conditionText);
  return true;
 };
 const visit=(rules:CSSRuleList,sheetIndex:number,source:string,path:number[]=[],conditions:string[]=[],parentActive=true):void=>{
  Array.from(rules).forEach((rule,index)=>{
   const nextPath=[...path,index];
   if(rule instanceof CSSStyleRule){
    let isMatch=false;try{isMatch=el.matches(rule.selectorText)||(forcedStates.length>0&&el===forcedEl&&el.matches(rewriteForced(rule.selectorText)))}catch{}
    if(!isMatch&&/::?(before|after|marker|placeholder|selection|first-line|first-letter|backdrop|file-selector-button)\b/i.test(rule.selectorText)){
     for(const part of rule.selectorText.split(',')){const pm=part.match(/::?(before|after|marker|placeholder|selection|first-line|first-letter|backdrop|file-selector-button)\b/i);if(!pm)continue;const base=part.replace(/::?(before|after|marker|placeholder|selection|first-line|first-letter|backdrop|file-selector-button)\b.*$/i,'').trim()||'*';let ok=false;try{ok=el.matches(base)}catch{}
      if(ok){const decls:Array<{property:string;value:string;priority:string}>=[];for(let i=0;i<rule.style.length;i++){const p=rule.style.item(i);decls.push({property:p,value:rule.style.getPropertyValue(p).trim(),priority:rule.style.getPropertyPriority(p)});}
       pseudoRules.push({sheetIndex,path:nextPath,selector:rule.selectorText,source,conditions:[...conditions],active:parentActive,declarations:decls,pseudo:'::'+pm[1].toLowerCase()});break;}}
    }
    if(isMatch){
     const active=parentActive,declarations:Array<{property:string;value:string;priority:string;overridden?:boolean}>=[];
     const spec=specificity(rule.selectorText),ruleId=`${sheetIndex}:${nextPath.join('.')}`;
     for(let i=0;i<rule.style.length;i++){
      const property=rule.style.item(i),value=rule.style.getPropertyValue(property).trim(),priority=rule.style.getPropertyPriority(property);
      declarations.push({property,value,priority});
      if(active){const candidate:Winner={important:priority==='important',inline:false,specificity:spec,order:sourceOrder++,ruleKey:ruleId};const previous=winners.get(property);if(!previous||compare(candidate,previous)>=0)winners.set(property,candidate);}
     }
     (matched as any[]).push({sheetIndex,path:nextPath,selector:rule.selectorText,source,conditions:[...conditions],active,declarations,_spec:spec,_order:sourceOrder++});
    }
   }else if('cssRules' in rule){
    let active=parentActive;try{active=active&&isActive(rule)}catch{active=false}
    try{const grouping=rule as CSSGroupingRule;const prefix=rule instanceof CSSMediaRule?'media ':(typeof CSSSupportsRule!=='undefined'&&rule instanceof CSSSupportsRule)?'supports ':(rule.constructor?.name==='CSSContainerRule')?'container ':(rule.constructor?.name==='CSSLayerBlockRule')?'layer ':'';const condition=prefix?prefix+((rule as any).conditionText||(rule as any).containerQuery||(rule as any).name||'').trim():rule.cssText.split('{')[0].trim().replace(/^@/,'');visit(grouping.cssRules,sheetIndex,source,nextPath,[...conditions,condition],active)}catch{}
   }
  });
 };
 Array.from(document.styleSheets).forEach((sheet,sheetIndex)=>{const owner=sheet.ownerNode as Element|null;if(owner?.id==='__dtk_force_sheet__')return;const line=owner&&!sheet.href?Array.from(document.querySelectorAll('style')).indexOf(owner as HTMLStyleElement)+1:0;const source=owner?.id==='__dtk_inspector_sheet__'?'inspector-stylesheet':sheet.href||`<style>${line?' #'+line:''}`;try{visit(sheet.cssRules,sheetIndex,source)}catch{inaccessible++}});
 // Chrome order: element.style, then most specific / latest rules first.
 matched.sort((a:any,b:any)=>(b._spec[0]-a._spec[0])||(b._spec[1]-a._spec[1])||(b._spec[2]-a._spec[2])||(b._order-a._order));
 matched.forEach((m:any)=>{delete m._spec;delete m._order;if(!m.declarations.length)m.empty=true;});
 const inline=(el as HTMLElement).style;
 if(inline){
  const declarations:Array<{property:string;value:string;priority:string;overridden?:boolean}>=[];
  for(let i=0;i<inline.length;i++){
   const property=inline.item(i),value=inline.getPropertyValue(property).trim(),priority=inline.getPropertyPriority(property);declarations.push({property,value,priority});
   const candidate:Winner={important:priority==='important',inline:true,specificity:[1,0,0],order:sourceOrder++,ruleKey:'inline'};const previous=winners.get(property);if(!previous||compare(candidate,previous)>=0)winners.set(property,candidate);
  }
  // Show what was written (e.g. "background: red"), like Chrome; the longhands it sets are listed under it.
  const written=Object.entries(parseInlineStyle(el.getAttribute('style')||''));
  const shown=written.length?written.map(([property,raw])=>{const imp=/\s*!\s*important\s*$/i.test(raw);const value=imp?raw.replace(/\s*!\s*important\s*$/i,''):raw;
    const longhands=property.startsWith('--')?[]:declarations.filter(d=>d.property!==property&&d.property.startsWith(property+'-')).map(d=>({property:d.property,value:d.value}));
    return {property,value,priority:imp?'important':'',...(longhands.length?{longhands}:{})};}):declarations;
  matched.unshift({sheetIndex:-1,path:[],selector:'element.style',source:'',conditions:[],active:true,declarations:shown,inline:true});
 }
 // Do not compare authored CSS strings with computed CSS strings: `red` and
 // `rgb(255, 0, 0)` are equivalent. Strike through only when another active
 // matching declaration wins for the same property in the author cascade.
 matched.forEach(rule=>rule.declarations.forEach(declaration=>{const winner=winners.get(declaration.property);const key=rule.inline?'inline':`${rule.sheetIndex}:${rule.path.join('.')}`;declaration.overridden=Boolean(rule.active&&winner&&winner.ruleKey!==key)}));
 return {matchedRules:[...matched,...pseudoRules.sort((a,b)=>a.pseudo.localeCompare(b.pseudo)),...collectInheritedRules(el)],inaccessibleStyleSheets:inaccessible};
}
function recordCssWatchChange(property:string,before:string,after:string,ruleSelector=''){
 if(before===after||!elementWatchSelector||!selected?.isConnected)return;
 let watched:Element|null=null;try{watched=document.querySelector(elementWatchSelector)}catch{}
 if(!watched||!(watched===selected||watched.contains(selected)||selected.contains(watched)))return;
 const event={id:crypto.randomUUID(),selector:selectorFor(selected),type:'css',property,before,after,summary:`${property}: ${before} → ${after}${ruleSelector?` (${ruleSelector})`:''}`,timestamp:Date.now()};
 void safeStorageGet({devtoolkitWatchEvents:[]}).then(data=>{const previous=Array.isArray(data.devtoolkitWatchEvents)?data.devtoolkitWatchEvents:[];return safeStorageSet({devtoolkitWatchEvents:[...previous,event].slice(-1000),devtoolkitWatchActive:true})});
}
function updateMatchedCssRule(msg:any){
 const property=String(msg.property||'').trim();if(!/^--[\w-]+$|^[a-z][a-z-]*$/i.test(property))throw new Error('Invalid CSS property name.');
 const value=String(msg.value??'');const priority=msg.priority==='important'?'important':'';
 if(msg.inline){if(!selected?.isConnected)throw new Error('The inspected element is no longer available. Pick it again.');const style=(selected as HTMLElement).style;const before=style.getPropertyValue(property)||'(unset)';if(value==='')style.removeProperty(property);else style.setProperty(property,value,priority);const after=style.getPropertyValue(property)||'(unset)';discardOwnMutations();if(before!==after){send({type:'CHANGE_RECORDED',change:{id:crypto.randomUUID(),selector:selectorFor(selected),kind:'css',property,before,after,timestamp:Date.now(),source:'devtoolkit-css-inspector'}});recordCssWatchChange(property,before,after,'element.style')}return {ok:true};}
 const sheetIndex=Number(msg.sheetIndex);const sheet=document.styleSheets[sheetIndex];if(!sheet)throw new Error('Stylesheet is no longer available. Refresh the inspector.');
 let rules:CSSRuleList;try{rules=sheet.cssRules}catch{throw new Error('This stylesheet is cross-origin or cannot be edited by the page.');}
 const path=Array.isArray(msg.path)?msg.path.map(Number):[];let target:CSSRule|undefined;
 for(let i=0;i<path.length;i++){target=rules[path[i]];if(!target)throw new Error('CSS rule changed. Refresh the inspector.');if(i<path.length-1){if(!('cssRules' in target))throw new Error('CSS rule path is no longer valid.');rules=(target as CSSGroupingRule).cssRules;}}
 if(!(target instanceof CSSStyleRule))throw new Error('Selected CSS rule is not editable.');
 const before=target.style.getPropertyValue(property)||'(unset)';if(value==='')target.style.removeProperty(property);else target.style.setProperty(property,value,priority);const after=target.style.getPropertyValue(property)||'(unset)';if(before!==after){send({type:'CHANGE_RECORDED',change:{id:crypto.randomUUID(),selector:selected?.isConnected?selectorFor(selected):target.selectorText,kind:'css',property,before,after,timestamp:Date.now(),source:'devtoolkit-css-inspector',ruleSelector:target.selectorText,stylesheet:sheet.href||'<style>'}});recordCssWatchChange(property,before,after,target.selectorText)}
 return {ok:true};
}
function onMove(e:MouseEvent){
 if(!picker)return;
 const el=document.elementFromPoint(e.clientX,e.clientY);
 if(!el||el===document.documentElement||el===document.body||el.closest('[data-devtoolkit-ui]'))return;
 highlight(el);
}
function onPick(e:MouseEvent){
 if(!picker)return;
 const el=document.elementFromPoint(e.clientX,e.clientY);
 if(!el||el===document.documentElement||el===document.body||el.closest('[data-devtoolkit-ui]'))return;
 e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
 picker=false;
 document.removeEventListener('mousemove',onMove,true);document.removeEventListener('click',onPick,true);
 document.querySelectorAll('.__devtoolkit_hover__').forEach(x=>x.classList.remove('__devtoolkit_hover__'));
 selectElement(el);
}
function selectElement(el:Element){
 selected=el;lastSelectedSelector=selectorFor(el);
 const computed=getComputedStyle(el);const computedStyles:Record<string,string>={};for(let i=0;i<computed.length;i++){const key=computed.item(i);computedStyles[key]=computed.getPropertyValue(key);}const cssMatches=collectMatchedCssRules(el);const data={listeners:readEventListeners(el),forcedStates,selector:selectorFor(el),tag:el.tagName.toLowerCase(),id:(el as HTMLElement).id,classes:[...el.classList],attributes:Object.fromEntries([...el.attributes].map(a=>[a.name,a.value])),text:(el.textContent||'').trim().slice(0,300),html:el.outerHTML.slice(0,5000),rect:el.getBoundingClientRect().toJSON(),computed:computedStyles,...cssMatches};
 (data as any).pageOrigin=location.origin;
 safeStorageSet({selectedElement:data});send({type:'ELEMENT_SELECTED',data});
}

let pageChangeObserver:MutationObserver|null=null;
/**
 * Reads a style attribute as written ("background: white" stays one entry).
 * Letting the browser parse it would expand shorthands into many longhands (background-clip, background-origin, …)
 * that the user never typed.
 */
function parseInlineStyle(styleText:string){
 const result:Record<string,string>={};
 let depth=0,quote='',cur='';const parts:string[]=[];
 for(const ch of styleText){
  if(quote){cur+=ch;if(ch===quote)quote='';continue;}
  if(ch==='"'||ch==="'"){quote=ch;cur+=ch;continue;}
  if(ch==='(')depth++;else if(ch===')')depth=Math.max(0,depth-1);
  if(ch===';'&&depth===0){parts.push(cur);cur='';continue;}
  cur+=ch;
 }
 parts.push(cur);
 for(const part of parts){const i=part.indexOf(':');if(i<1)continue;const key=part.slice(0,i).trim().toLowerCase();const value=part.slice(i+1).trim();if(key&&value)result[key]=value;}
 return result;
}
let changeCaptureMode:'user'|'all'='user';let lastPageInteraction=0;const mutationBursts=new Map<string,number[]>();const mutedKeys=new Map<string,number>();
safeStorageGet({devtoolkitChangeMode:'user'},v=>{changeCaptureMode=v?.devtoolkitChangeMode==='all'?'all':'user'});
try{chrome.storage.onChanged.addListener((c,area)=>{if(area==='local'&&c.devtoolkitChangeMode)changeCaptureMode=c.devtoolkitChangeMode.newValue==='all'?'all':'user'});}catch{}
for(const ev of ['pointerdown','keydown','input','wheel','touchstart','scroll'])window.addEventListener(ev,()=>{lastPageInteraction=Date.now()},{capture:true,passive:true});
/** In "user" mode only changes made while the user is working outside the page (DevTools, side panel) and that are not part of a repeating script loop are kept. */
// Set by listeners.js (page world) while the site's own scripts are changing the DOM.
let pageScriptWriting=false;
/** True once the page-world hook (listeners.js) has answered. Without it we cannot tell site changes from user edits. */
let writeHookReady=false;
document.addEventListener('__dtk_hook_pong__',()=>{writeHookReady=true;});
function pingWriteHook(){document.dispatchEvent(new CustomEvent('__dtk_hook_ping__'));return writeHookReady;}
// Tabs that were open before DevToolkit was installed or reloaded get this script injected later, without the hook.
// Ask the background to add it now; until it answers, "my edits only" records nothing from the page.
if(!pingWriteHook()){try{chrome.runtime.sendMessage({type:'INSTALL_WRITE_HOOK'},()=>{void chrome.runtime.lastError;pingWriteHook();});}catch{}}
document.addEventListener('__dtk_script_write__',e=>{pageScriptWriting=(e as CustomEvent).detail===1;});
let pageLoadedAt=document.readyState==='complete'?Date.now():0;
window.addEventListener('load',()=>{pageLoadedAt=Date.now();});
function isUserAuthoredMutation(key:string){
 if(changeCaptureMode==='all')return true;
 const now=Date.now();
 // Not sure who made changes (hook missing): record nothing rather than the site's own changes.
 if(!writeHookReady&&!pingWriteHook())return false;
 // The site's scripts made this change (carousels, lazy loading, live data): not a user edit.
 if(pageScriptWriting)return false;
 // The page is still loading or settling: the HTML parser and loaders are making these changes.
 if(!pageLoadedAt||now-pageLoadedAt<3000)return false;
 if(now-lastPageInteraction<2500)return false;
 if(document.hasFocus())return false;
 if(document.visibilityState!=='visible')return false;
 return true;
}
function recordUserEdit(change:{selector:string;kind:string;property:string;before:string;after:string;source:string}){
 const clip=(v:string)=>v.length>600?v.slice(0,600)+'…':v;
 if(change.before===change.after)return;
 send({type:'CHANGE_RECORDED',change:{id:crypto.randomUUID(),...change,before:clip(change.before),after:clip(change.after),timestamp:Date.now()}});
}
function discardOwnMutations(){pageChangeObserver?.takeRecords();}
function recordPageMutation(change:{selector:string;kind:string;property:string;before:string;after:string}){
 if(change.before===change.after)return;
 if(!isUserAuthoredMutation(change.selector+'|'+change.kind+'|'+change.property))return;
 const key=change.selector+'|'+change.kind+'|'+change.property;
 // While you type in DevTools it applies previews (autocomplete such as "rebeccapurple" before "red").
 // Wait until the value has been still for a moment, then record one row: original value → final value.
 const pending=pendingEdits.get(key);
 if(pending){pending.change.after=change.after;clearTimeout(pending.timer);}
 const entry=pending||{change:{...change},timer:0 as any};
 entry.timer=setTimeout(()=>{pendingEdits.delete(key);const c=entry.change;if(c.before===c.after)return;
  send({type:'CHANGE_RECORDED',change:{id:crypto.randomUUID(),...c,timestamp:Date.now(),source:changeCaptureMode==='all'?'page-observer':'devtools'}});},1500);
 pendingEdits.set(key,entry);
}
const pendingEdits=new Map<string,{change:{selector:string;kind:string;property:string;before:string;after:string};timer:any}>();
function startPageChangeObserver(){
 if(pageChangeObserver||!document.documentElement)return;
 pageChangeObserver=new MutationObserver(mutations=>{
  // A single DOM operation may create several MutationRecords. Coalesce records
  // by element/property so the tracker reports one meaningful before → after row.
  const grouped=new Map<string,{selector:string;kind:string;property:string;before:string;after:string}>();
  const merge=(key:string,change:{selector:string;kind:string;property:string;before:string;after:string})=>{
   const prior=grouped.get(key);
   if(prior)prior.after=change.after;
   else grouped.set(key,change);
  };
  for(const mutation of mutations){
   const target=mutation.target instanceof Element?mutation.target:mutation.target.parentElement;
   if(!target||target.closest('[data-devtoolkit-ui]'))continue;
   // Frames, <base>, scripts and plugins are not hooked (see listeners.ts); their attribute changes are the page's own.
   if(mutation.type==='attributes'&&/^(IFRAME|FRAME|BASE|SCRIPT|OBJECT|EMBED)$/.test(target.tagName))continue;
   if(mutation.type==='childList'){
    const ownNodes=[...Array.from(mutation.addedNodes),...Array.from(mutation.removedNodes)];
    if(ownNodes.length&&ownNodes.every(node=>node instanceof Element&&(node.hasAttribute('data-devtoolkit-ui')||Boolean(node.querySelector('[data-devtoolkit-ui]')))))continue;
   }
   const selector=selectorFor(target);
   if(mutation.type==='attributes'){
    const name=mutation.attributeName||'';
    if(name==='class'){
     const normalize=(v:string)=>v.split(/\s+/).filter(x=>x&&x!=='__devtoolkit_hover__').sort().join(' ');
     const before=normalize(mutation.oldValue||''),after=normalize(target.getAttribute('class')||'');
     if(before!==after)merge(`${selector}|class`,{selector,kind:'attribute',property:'class',before,after});
    }else if(name==='style'){
     const before=parseInlineStyle(mutation.oldValue||''),after=parseInlineStyle(target.getAttribute('style')||'');
     for(const key of new Set([...Object.keys(before),...Object.keys(after)])){
      if((before[key]||'')===(after[key]||''))continue;
      merge(`${selector}|style|${key}`,{selector,kind:'css',property:key,before:before[key]||'(unset)',after:after[key]||'(unset)'});
     }
    }else{
     const before=mutation.oldValue||'',after=target.getAttribute(name)||'';
     if(before!==after)merge(`${selector}|attribute|${name}`,{selector,kind:'attribute',property:name,before,after});
    }
   }else if(mutation.type==='characterData'){
    const before=mutation.oldValue||'',after=mutation.target.textContent||'';
    if(before!==after)merge(`${selector}|text`,{selector,kind:'text',property:'textContent',before,after});
   }else if(mutation.type==='childList'){
    const added=Array.from(mutation.addedNodes).map(n=>n.textContent||'').join(' ').trim();
    const removed=Array.from(mutation.removedNodes).map(n=>n.textContent||'').join(' ').trim();
    if(added||removed)merge(`${selector}|childList`,{selector,kind:'dom',property:'childList',before:removed,after:added});
   }
  }
  grouped.forEach(change=>recordPageMutation(change));
 });
 pageChangeObserver.observe(document.documentElement,{subtree:true,attributes:true,attributeOldValue:true,characterData:true,characterDataOldValue:true,childList:true});
}
function startPicker(){
 stopFormFieldScan();
 document.querySelectorAll('.__devtoolkit_hover__').forEach(x=>x.classList.remove('__devtoolkit_hover__'));
 picker=true;document.addEventListener('mousemove',onMove,true);document.addEventListener('click',onPick,true);
}
let lastTypedInput:HTMLInputElement|HTMLTextAreaElement|null=null;let swallowOptionClick=0;
const PICKER_POPUP='.ui-datepicker,.datepicker,.react-datepicker,.flatpickr-calendar,.pika-single,.daterangepicker,.mat-datepicker-content,.MuiPickersPopper-root,[class*="datepicker" i],[class*="calendar" i],[role="dialog"] [role="grid"]';
function snapshotInputs(){const m=new Map<Element,string>();document.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]),textarea').forEach(i=>m.set(i,(i as HTMLInputElement).value));return m;}
function recordPickerResult(before:Map<Element,string>){
 window.setTimeout(()=>{if(!recording)return;let changed=false;
  before.forEach((old,el)=>{const now=(el as HTMLInputElement).value;const dateLike=/date|calendar|picker|depart|return|check-?in|check-?out/i.test(fieldDescriptor(el))||(el as HTMLElement).classList.contains('hasDatepicker')||/^\d{1,4}[\/.-]\d{1,2}[\/.-]\d{1,4}$/.test(now);if(el.isConnected&&now!==old&&dateLike&&isShown(el)){changed=true;const selector=selectorFor(el);const last=steps.at(-1);const step={id:crypto.randomUUID(),action:'input',selector,value:now,fallbackFor:'picker',at:Date.now()};if(last?.action==='input'&&last.selector===selector)steps[steps.length-1]={...last,...step};else steps.push(step);}});
  if(changed)safeStorageSet({recordingSteps:steps,recording:true,lastRecordedUrl});
 },400);
}
/** Keyboard shortcuts and special keys: Ctrl/Alt/Meta combos, Enter, Escape, arrows, F-keys, Delete. Plain typing is recorded as "Type". */
const SPECIAL_KEYS=/^(Enter|Escape|Tab|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|PageUp|PageDown|Home|End|Delete|Backspace|F\d{1,2})$/;
function keyCodeFor(k:string){const m:Record<string,number>={Enter:13,Escape:27,Tab:9,Backspace:8,Delete:46,ArrowLeft:37,ArrowUp:38,ArrowRight:39,ArrowDown:40,PageUp:33,PageDown:34,Home:36,End:35,' ':32};if(m[k])return m[k];if(/^F\d{1,2}$/.test(k))return 111+Number(k.slice(1));return k.length===1?k.toUpperCase().charCodeAt(0):0;}
function recordKey(ev:Event){
 const e=ev as KeyboardEvent;if(!recording||!e.isTrusted||e.repeat)return;
 if(['Control','Shift','Alt','Meta'].includes(e.key))return;
 const t=e.target as HTMLElement;if(t?.closest?.('[data-devtoolkit-ui]'))return;
 const combo=e.ctrlKey||e.metaKey||e.altKey;
 const typing=t&&(t instanceof HTMLInputElement||t instanceof HTMLTextAreaElement||t.isContentEditable);
 // In a text field, plain Backspace/Delete/arrows/Home/End are part of typing; keep Enter, Escape, Tab and combos.
 if(!combo&&!SPECIAL_KEYS.test(e.key))return;
 if(!combo&&typing&&/^(Backspace|Delete|ArrowLeft|ArrowRight|Home|End)$/.test(e.key))return;
 // Ctrl+C / Ctrl+V / Ctrl+A / Ctrl+Z inside fields are editing, already captured as typing.
 if(combo&&typing&&/^[acvxyz]$/i.test(e.key)&&!e.altKey)return;
 const onPage=!t||t===document.body||t===document.documentElement;
 const currentUrl=location.href;const url=(steps.length===0||currentUrl!==lastRecordedUrl)?currentUrl:undefined;lastRecordedUrl=currentUrl;
 steps.push({id:crypto.randomUUID(),action:'key',key:e.key,code:e.code,ctrl:e.ctrlKey,shift:e.shiftKey,alt:e.altKey,meta:e.metaKey,selector:onPage?'':selectorFor(t),url,at:Date.now()});
 safeStorageSet({recordingSteps:steps,recording:true,lastRecordedUrl});
}
function record(e:Event){if(!recording)return;
 // Clicks made by page scripts (for example a temporary link the site clicks to navigate) are not the user's.
 if((e.type==='click'||e.type==='mousedown')&&!e.isTrusted)return;
let t=e.target as HTMLElement;if(!t||t.closest('[data-devtoolkit-ui]'))return;
 const inPicker=(e.type==='click'||e.type==='mousedown')&&!(t instanceof HTMLInputElement)&&Boolean(t.closest(PICKER_POPUP));
 if(e.type==='mousedown'&&inPicker){recordPickerResult(snapshotInputs());}
 if(e.type==='input'&&(t instanceof HTMLInputElement||t instanceof HTMLTextAreaElement))lastTypedInput=t;
 if(e.type==='click'&&swallowOptionClick&&Date.now()-swallowOptionClick<1500){swallowOptionClick=0;return;}
 if((e.type==='mousedown'||e.type==='click')&&lastTypedInput&&lastTypedInput.isConnected&&t!==lastTypedInput){const prev=steps.at(-1);const opts=findDropdownOptions(lastTypedInput);const opt=opts.find(o=>o===t||o.contains(t)||t.contains(o));if(opt&&prev&&prev.selector===selectorFor(lastTypedInput)){prev.action='select';prev.optionText=(opt.innerText||opt.textContent||'').trim();window.setTimeout(()=>{if(lastTypedInput)prev.value=prev.value||lastTypedInput.value;safeStorageSet({recordingSteps:steps,recording:true,lastRecordedUrl});},50);lastTypedInput=null;swallowOptionClick=Date.now();return;}}
 if(e.type==='mousedown')return;const type=e.type==='click'?'click':e.type==='input'?'input':e.type==='change'?'select':null;if(!type)return;let looseClick=false;if(type==='click'){const interactive=t.closest<HTMLElement>('a,button,input,select,textarea,label,[role="button"],[role="link"],[role="checkbox"],[role="radio"],[role="option"],[role="tab"],[role="combobox"],[onclick],[tabindex]');if(interactive)t=interactive;else looseClick=true;
 if((t instanceof HTMLInputElement&&!['checkbox','radio','button','submit','reset','image','file','range','color'].includes(t.type))||t instanceof HTMLTextAreaElement||t.isContentEditable)return;}const currentUrl=location.href;const url=(steps.length===0||currentUrl!==lastRecordedUrl)?currentUrl:undefined;lastRecordedUrl=currentUrl;const formControl=t as HTMLInputElement;const step:any={id:crypto.randomUUID(),action:type,...(type==='click'&&(inPicker||looseClick)?{optional:true}:{}),selector:selectorFor(t),...(type==='click'?clickContext(t):{}),value:type==='click'?undefined:formControl.value,checked:formControl instanceof HTMLInputElement&&['checkbox','radio'].includes(formControl.type)?formControl.checked:undefined,url,at:Date.now()};if((type==='input'||type==='select')&&steps.at(-1)?.selector===step.selector)steps[steps.length-1]={...steps[steps.length-1],...step};else steps.push(step);safeStorageSet({recordingSteps:steps,recording:true,lastRecordedUrl});}

function formFieldLabel(el:Element):string{
 const labelledBy=el.getAttribute('aria-labelledby');
 if(labelledBy){const text=labelledBy.split(/\s+/).map(id=>document.getElementById(id)?.textContent?.trim()).filter(Boolean).join(' ');if(text)return text;}
 const aria=el.getAttribute('aria-label')?.trim();if(aria)return aria;
 if((el as HTMLElement).id){const label=document.querySelector(`label[for="${CSS.escape((el as HTMLElement).id)}"]`);if(label?.textContent?.trim())return label.textContent.trim();}
 const wrapping=el.closest('label');if(wrapping?.textContent?.trim())return wrapping.textContent.trim();
 const parent=el.parentElement;
 if(parent){const labelled=parent.querySelector(':scope > label,:scope > span,:scope > legend');if(labelled?.textContent?.trim())return labelled.textContent.trim();}
 const placeholder=el.getAttribute('placeholder')?.trim();if(placeholder)return placeholder;
 const title=el.getAttribute('title')?.trim();if(title)return title;
 const name=el.getAttribute('name')?.trim();if(name)return name.replace(/[_-]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
 const id=(el as HTMLElement).id?.trim();if(id)return id.replace(/[_-]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
 return `${el.tagName.toLowerCase()} field`;
}

const sleepFor=(ms:number)=>new Promise(resolve=>window.setTimeout(resolve,ms));
function normalizePlaceText(value:string){return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,' ');}

function compactPlaceText(value:string){return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'');}
function visibleAutocompleteOptions(input:HTMLElement):HTMLElement[]{
 const controlled=input.getAttribute('aria-controls');
 const controlledList=controlled?document.getElementById(controlled):null;
 const roots:Element[]=[];
 if(controlledList)roots.push(controlledList);
 const expandedRoots=Array.from(document.querySelectorAll<HTMLElement>(
  '[role="listbox"],[role="menu"],[id$="listbox"],[class*="autocomplete" i],[class*="suggestion" i],[class*="dropdown-menu" i],[class*="select2-results" i],.pac-container,.ui-autocomplete'
 ));
 roots.push(...expandedRoots);
 const selector='[role="option"],[role="menuitem"],.pac-item,.select2-results__option,.ui-menu-item,[data-suggestion],[data-testid*="suggest" i],[data-value],li';
 const candidates=[
  ...roots.flatMap(root=>Array.from(root.querySelectorAll<HTMLElement>(selector))),
  ...Array.from(document.querySelectorAll<HTMLElement>('[role="option"],[role="menuitem"],.pac-item,.dropdown-item,.select2-results__option,.ui-menu-item,[data-suggestion],[data-value]'))
 ];
 return [...new Set(candidates)].filter(option=>{
  if(option.closest('[data-devtoolkit-ui]'))return false;
  const rect=option.getBoundingClientRect(),style=getComputedStyle(option);
  return rect.width>0&&rect.height>0&&style.display!=='none'&&style.visibility!=='hidden'&&option.getAttribute('aria-disabled')!=='true';
 });
}
function setTextWithEvents(input:HTMLInputElement,value:string){
 focusEl(input);
 const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')?.set;
 setter?.call(input,value);
 input.dispatchEvent(new InputEvent('input',{bubbles:true,composed:true,inputType:'insertText',data:value}));
 input.dispatchEvent(new Event('change',{bubbles:true,composed:true}));
}
function dispatchTypeaheadKey(target:HTMLElement,char:string){
 for(const type of ['keydown','keypress','keyup']){
  target.dispatchEvent(new KeyboardEvent(type,{key:char,code:`Key${char.toUpperCase()}`,bubbles:true,cancelable:true}));
 }
}
function chooseNativeSelectOption(select:HTMLSelectElement,value:string):boolean{
 const wanted=compactPlaceText(value);
 const options=Array.from(select.options).filter(o=>!o.disabled&&o.value!=='');
 const exact=options.find(o=>compactPlaceText(o.textContent||o.value)===wanted||compactPlaceText(o.value)===wanted);
 const partial=options.find(o=>compactPlaceText(o.textContent||o.value).includes(wanted)||wanted.includes(compactPlaceText(o.textContent||o.value)));
 const match=exact||partial;
 if(!match)return false;
 const setter=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value')?.set;
 setter?.call(select,match.value);
 select.dispatchEvent(new Event('input',{bubbles:true,composed:true}));
 select.dispatchEvent(new Event('change',{bubbles:true,composed:true}));
 return true;
}
async function fillLocationAutocomplete(input:HTMLInputElement|HTMLSelectElement|HTMLElement,value:string):Promise<boolean>{
 const wanted=compactPlaceText(value);
 if(!wanted)return false;
 const nativeSelect=input instanceof HTMLSelectElement?input:input.querySelector<HTMLSelectElement>('select');
 if(nativeSelect){
  focusEl(nativeSelect);
  // Type-ahead is attempted incrementally, while the captured full value is used
  // to resolve the exact option rather than selecting an unrelated first match.
  for(let i=0;i<wanted.length;i++){
   dispatchTypeaheadKey(nativeSelect,wanted[i]);
   await sleepFor(35);
   const exact=Array.from(nativeSelect.options).find(o=>compactPlaceText(o.textContent||o.value)===wanted);
   if(exact)return chooseNativeSelectOption(nativeSelect,value);
  }
  return chooseNativeSelectOption(nativeSelect,value);
 }
 const editable=input instanceof HTMLInputElement?input:input.querySelector<HTMLInputElement>('input[type="text"],input[type="search"],input:not([type])');
 const trigger=input instanceof HTMLInputElement?input:input;
 trigger.focus?.();
 trigger.click();
 await sleepFor(140);
 const findExact=()=>{
  const options=visibleAutocompleteOptions(input);
  return options.find(option=>{
   const text=compactPlaceText(option.innerText||option.textContent||'');
   return Boolean(text&&(text===wanted||text.includes(wanted)||wanted.includes(text)));
  });
 };
 const findByPrefix=(typed:string)=>{
  const options=visibleAutocompleteOptions(input);
  return options.find(option=>compactPlaceText(option.innerText||option.textContent||'').startsWith(typed));
 };
 let typed='';
 const firstThree=wanted.slice(0,3);
 for(const char of firstThree){
  typed+=char;
  if(editable)setTextWithEvents(editable,typed);
  dispatchTypeaheadKey(trigger, char);
  await sleepFor(130);
 }
 let match=findExact();
 if(match){match.click();await sleepFor(100);return true;}
 // Continue one character at a time. Select only when the dropdown item matches
 // the captured location, not merely because it shares the first three letters.
 for(let i=3;i<wanted.length;i++){
  const char=wanted[i];typed+=char;
  if(editable)setTextWithEvents(editable,typed);
  dispatchTypeaheadKey(trigger,char);
  await sleepFor(120);
  match=findExact();
  if(match){match.click();await sleepFor(100);return true;}
 }
 match=findExact();
 if(match){match.click();await sleepFor(100);return true;}
 if(editable)setTextWithEvents(editable,value);
 return false;
}

/* ================= Smart form filling (shared by profiles and workflows) ================= */
const autocompleteHints=new WeakSet<Element>();
const chosenOptionText=new WeakMap<Element,string>();
function isShown(el:Element){const r=el.getBoundingClientRect();if(r.width<1||r.height<1)return false;const s=getComputedStyle(el);return s.display!=='none'&&s.visibility!=='hidden'&&Number(s.opacity)>0.05;}
function normText(v:string){return String(v||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();}
function matchScore(text:string,wanted:string){
 const a=normText(text),b=normText(wanted);if(!a||!b)return 0;
 if(a===b)return 100;if(a.startsWith(b))return 92;if(a.replace(/ /g,'')===b.replace(/ /g,''))return 95;
 if(a.includes(b))return 85;if(b.includes(a)&&a.length>=3)return 65;
 const ta=new Set(a.split(' '));const tb=b.split(' ');const hit=tb.filter(t=>ta.has(t)||[...ta].some(x=>x.startsWith(t)&&t.length>=3)).length;
 return Math.round(55*hit/tb.length);
}
function fieldDescriptor(el:Element){return `${(el as HTMLElement).className||''} ${el.id||''} ${el.getAttribute('name')||''} ${el.getAttribute('placeholder')||''} ${el.parentElement?.className||''}`;}
function isAutocompleteInput(el:Element):boolean{
 if(autocompleteHints.has(el))return true;
 const g=(n:string)=>el.getAttribute(n);
 if(g('role')==='combobox')return true;
 if(g('aria-autocomplete')&&g('aria-autocomplete')!=='none')return true;
 if(g('aria-haspopup')==='listbox'||g('aria-haspopup')==='true')return true;
 if(el instanceof HTMLInputElement&&(g('list')||g('aria-expanded')!==null||g('aria-owns')||g('aria-controls')))return true;
 return /autocomplete|auto-complete|typeahead|autosuggest|suggest|combobox|select2|lookup|places|search-?input|tt-input/i.test(fieldDescriptor(el));
}
const DROPDOWN_ROOTS='[role="listbox"],[role="menu"],[role="tree"],[role="grid"],datalist,.pac-container,.ui-autocomplete,.tt-menu,.awesomplete,.select2-results,.chosen-results,.mat-autocomplete-panel,.cdk-overlay-pane,.ant-select-dropdown,.MuiAutocomplete-popper,.MuiPopover-paper,.MuiMenu-paper,[class*="__menu" i],[class*="autocomplete" i],[class*="typeahead" i],[class*="suggest" i],[class*="dropdown" i],[class*="results" i],[class*="listbox" i],[class*="popover" i],[class*="options" i],[class*="flyout" i],[class*="overlay" i]';
const OPTION_SELECTOR='[role="option"],[role="menuitem"],[role="menuitemradio"],[role="treeitem"],[role="gridcell"],li,[class*="option" i],[class*="item" i],[class*="suggest" i],[class*="result" i],[data-value],[data-option],a,button';
function optionCandidates():HTMLElement[]{
 return Array.from(document.querySelectorAll<HTMLElement>(OPTION_SELECTOR)).filter(x=>!x.closest('[data-devtoolkit-ui]'));
}
/* Elements the page adds or reveals while we type/click are tracked, so plain <div>/<span> suggestion lists are found too. */
let revealWatch:MutationObserver|null=null;const revealed=new Set<Element>();
function startRevealWatch(){revealed.clear();revealWatch?.disconnect();revealWatch=new MutationObserver(ms=>{for(const m of ms){if(m.type==="childList")m.addedNodes.forEach(n=>{if(n instanceof Element&&!n.closest("[data-devtoolkit-ui]"))revealed.add(n)});else if(m.target instanceof Element&&!m.target.closest("[data-devtoolkit-ui]"))revealed.add(m.target);}});revealWatch.observe(document.body||document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden","style","class","aria-expanded","aria-hidden","open"]});}
function stopRevealWatch(){revealWatch?.disconnect();revealWatch=null;revealed.clear();}
function revealedLeafOptions(control:Element):HTMLElement[]{
 const out:HTMLElement[]=[];
 const isLeaf=(e:HTMLElement)=>{const text=(e.innerText||"").trim();if(!text||text.length>160)return false;return Array.from(e.children).every(c=>{const d=getComputedStyle(c).display;return d.startsWith("inline")||d==="none"||d==="contents"});};
 revealed.forEach(root=>{if(!root.isConnected||root===control||root.contains(control)||control.contains(root))return;const all=[root,...Array.from(root.querySelectorAll("*"))] as HTMLElement[];for(const e of all){if(e instanceof HTMLElement&&e!==control&&!(e instanceof HTMLInputElement)&&isShown(e)&&isLeaf(e))out.push(e);if(out.length>300)break;}});
 return out;
}
function snapshotVisibleOptions():Set<HTMLElement>{return new Set(optionCandidates().filter(isShown));}
/** Finds dropdown options that belong to a control: ARIA-linked lists, known widget containers and elements that appeared after typing near the control. */
function findDropdownOptions(control:Element,before?:Set<HTMLElement>):HTMLElement[]{
 const roots=new Set<Element>();
 for(const attr of ['aria-controls','aria-owns']){for(const id of (control.getAttribute(attr)||'').split(/\s+/).filter(Boolean)){const n=document.getElementById(id);if(n)roots.add(n);}}
 const active=control.getAttribute('aria-activedescendant');if(active){const n=document.getElementById(active);if(n?.parentElement)roots.add(n.parentElement);}
 if(control instanceof HTMLInputElement&&control.list)roots.add(control.list);
 document.querySelectorAll(DROPDOWN_ROOTS).forEach(r=>{if(isShown(r)&&!r.closest('[data-devtoolkit-ui]')&&!r.contains(control))roots.add(r);});
 const cr=control.getBoundingClientRect();
 const near=(el:Element)=>{const r=el.getBoundingClientRect();return r.top>cr.top-600&&r.top<cr.bottom+700&&r.left<cr.right+500&&r.right>cr.left-500;};
 let found:HTMLElement[]=[];
 roots.forEach(root=>{found.push(...Array.from(root.querySelectorAll<HTMLElement>(OPTION_SELECTOR)));if(root.matches(OPTION_SELECTOR))found.push(root as HTMLElement);});
 // A field that names its own list box (aria-controls / aria-owns): trust only that list once it has items.
 const declared=[...roots].filter(r=>r.getAttribute("role")==="listbox"||r.tagName==="DATALIST");
 const declaredItems=declared.flatMap(r=>Array.from(r.querySelectorAll<HTMLElement>(OPTION_SELECTOR)).filter(isShown));
 if(!declaredItems.length){
  if(before){found.push(...optionCandidates().filter(x=>!before.has(x)&&isShown(x)&&near(x)));}
  if(revealWatch)found.push(...revealedLeafOptions(control));
 }else found=declaredItems;
 // Never treat promo carousels or links to other pages as suggestions.
 const PROMO="[class*=carousel i],[class*=slick i],[class*=swiper i],[class*=banner i],[class*=promo i],[role=tabpanel] [class*=hero i]";
 found=found.filter(o=>{if(o.closest(PROMO))return false;const link=o.closest("a[href]") as HTMLAnchorElement|null;if(link&&!declared.some(r=>r.contains(o))){const h=link.getAttribute("href")||"";if(h&&!h.startsWith("#")&&!h.startsWith("javascript:"))return false;}return true;});
 found=[...new Set(found)].filter(o=>o!==control&&!o.contains(control)&&isShown(o)&&o.getAttribute('aria-disabled')!=='true'&&!o.hasAttribute('disabled')&&(o.innerText||o.textContent||o.getAttribute('aria-label')||'').trim().length>0&&near(o));
 // Prefer the innermost element for each option so the click lands on the item itself.
 const set=new Set(found);
 return found.filter(o=>!Array.from(o.querySelectorAll<HTMLElement>(OPTION_SELECTOR)).some(child=>set.has(child)&&normText(child.innerText||child.textContent||'')===normText(o.innerText||o.textContent||'')));
}
function bestOption(options:HTMLElement[],wanted:string){
 let best:{el:HTMLElement;score:number}|null=null;
 for(const o of options){const text=o.getAttribute('data-value')&&normText(o.getAttribute('data-value')!)===normText(wanted)?wanted:(o.innerText||o.textContent||o.getAttribute('aria-label')||'');const s=matchScore(text,wanted);if(!best||s>best.score||(s===best.score&&(o.innerText||'').length<(best.el.innerText||'').length))best={el:o,score:s};}
 return best;
}
function realClick(el:HTMLElement){
 const r=el.getBoundingClientRect();const base={bubbles:true,cancelable:true,composed:true,view:window,clientX:r.left+Math.min(r.width/2,40),clientY:r.top+r.height/2,button:0};
 try{el.dispatchEvent(new PointerEvent('pointerover',{...base,pointerType:'mouse'}));el.dispatchEvent(new MouseEvent('mouseover',base));el.dispatchEvent(new PointerEvent('pointerdown',{...base,pointerType:'mouse',isPrimary:true}));}catch{}
 el.dispatchEvent(new MouseEvent('mousedown',base));
 if(typeof el.focus==='function')el.focus({preventScroll:true});
 try{el.dispatchEvent(new PointerEvent('pointerup',{...base,pointerType:'mouse',isPrimary:true}));}catch{}
 el.dispatchEvent(new MouseEvent('mouseup',base));
 el.click();
}
function nativeValueSetter(el:HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement){
 const proto=el instanceof HTMLInputElement?HTMLInputElement.prototype:el instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLSelectElement.prototype;
 return Object.getOwnPropertyDescriptor(proto,'value')?.set;
}
const NAMED_KEYCODES:Record<string,number>={Backspace:8,Tab:9,Enter:13,Escape:27," ":32,ArrowLeft:37,ArrowUp:38,ArrowRight:39,ArrowDown:40,Delete:46};
/** Dispatches a key event with the legacy keyCode/which/charCode that jQuery-style widgets still read. */
function key(el:Element,type:string,k:string){
 const code=k.length===1?(/[a-z]/i.test(k)?`Key${k.toUpperCase()}`:/\d/.test(k)?`Digit${k}`:k===" "?"Space":""):k;
 const keyCode=NAMED_KEYCODES[k]??(k.length===1?(/[a-z]/i.test(k)?k.toUpperCase().charCodeAt(0):/\d/.test(k)?k.charCodeAt(0):k.charCodeAt(0)):0);
 const charCode=type==="keypress"&&k.length===1?k.charCodeAt(0):0;
 el.dispatchEvent(new KeyboardEvent(type,{key:k,code,keyCode:type==="keypress"?charCode:keyCode,which:type==="keypress"?charCode:keyCode,charCode,bubbles:true,cancelable:true,composed:true} as KeyboardEventInit));
}

// When the page itself is not focused (the run is started from the side panel or popup),
// Chrome moves focus with .focus() but fires no focus/focusin events, so widgets that wake up on focus stay asleep.
// Send those events ourselves in that case.
let __dtkFocused:Element|null=null;
function focusEl(el:HTMLElement){
 const prev=__dtkFocused;
 if(prev&&prev!==el&&prev.isConnected&&!document.hasFocus()){prev.dispatchEvent(new FocusEvent('blur',{relatedTarget:el}));prev.dispatchEvent(new FocusEvent('focusout',{bubbles:true,relatedTarget:el}));}
 el.focus();__dtkFocused=el;
 if(!document.hasFocus()){el.dispatchEvent(new FocusEvent('focus',{relatedTarget:prev}));el.dispatchEvent(new FocusEvent('focusin',{bubbles:true,relatedTarget:prev}));}
}
function blurEl(el:HTMLElement){el.blur();if(!document.hasFocus()){el.dispatchEvent(new FocusEvent('blur'));el.dispatchEvent(new FocusEvent('focusout',{bubbles:true}));}if(__dtkFocused===el)__dtkFocused=null;}
// Started from the side panel, the page is not focused: :focus never matches and many widgets ignore typing.
// Ask the background to emulate page focus (the same thing DevTools does) while we fill.
let __dtkFocusInfo='';
async function ensurePageFocus(){const had=document.hasFocus();if(had){__dtkFocusInfo='page focused';return;}let ok:any=false;try{ok=(await chrome.runtime.sendMessage({type:'PAGE_FOCUS_EMULATION'}))?.ok;}catch(e){ok=String(e);}__dtkFocusInfo=`page not focused; focus emulation ${ok===true?'on':'failed ('+ok+')'}; focused now: ${document.hasFocus()}`;}
// ---- Click targets in repeated lists (search results, product cards) ----
const ctxNorm=(t:string)=>t.replace(/\s+/g,' ').trim().toLowerCase();
function ownText(el:Element){return ((el as HTMLElement).innerText||el.textContent||'').replace(/\s+/g,' ').trim().slice(0,80);}
/** The repeated card around an element: an ancestor whose siblings look alike (same tag and first class). */
function cardOf(el:Element):HTMLElement|null{
 let n:Element|null=el.parentElement;
 while(n&&n!==document.body){const p=n.parentElement;if(!p)break;const key=n.tagName+'.'+(n.classList[0]||'');
  const like=[...p.children].filter(c=>c.tagName+'.'+(c.classList[0]||'')===key);
  // A result card repeats (like siblings) and carries its own heading; small repeated parts (price boxes) do not.
  if(like.length>=2&&n.querySelector('h1,h2,h3,h4,h5,h6,[role="heading"]'))return n as HTMLElement;n=p;}
 return null;
}
function cardTitle(card:HTMLElement){const h=card.querySelector('h1,h2,h3,h4,h5,h6,[role="heading"]')||card.querySelector('[class*="title" i],[class*="name" i]');return ownText(h||card).slice(0,120);}
function clickContext(el:Element){const card=cardOf(el);return card?{text:ownText(el),context:cardTitle(card)}:{text:ownText(el)};}
/** Finds the element with the recorded text inside the card with the recorded title. */
function findByContext(s:any):HTMLElement|null{
 if(!s.context)return null;const want=ctxNorm(s.context);const last=String(s.selector||'').split('>').pop()!.trim().replace(/:nth-[a-z-]+\(\d+\)/g,'');
 let cands:HTMLElement[]=[];try{cands=[...document.querySelectorAll<HTMLElement>(last)];}catch{}
 if(s.text)cands=cands.filter(c=>ctxNorm(ownText(c))===ctxNorm(s.text));
 for(const c of cands){const card=cardOf(c);if(card&&ctxNorm(cardTitle(card))===want&&isShown(c))return c;}
 for(const c of cands){const card=cardOf(c);if(card&&ctxNorm(card.innerText||'').includes(want)&&isShown(c))return c;}
 return null;
}
function clearText(el:HTMLInputElement|HTMLTextAreaElement){
 focusEl(el);try{el.select();}catch{}
 // Only use editing commands when this field really has focus; otherwise they act on whichever field does.
 const ok=document.activeElement===el?document.execCommand?.('delete'):false;
 if(el.value!==''){nativeValueSetter(el)?.call(el,'');el.dispatchEvent(new InputEvent('input',{bubbles:true,composed:true,inputType:'deleteContentBackward'}));}
 return ok;
}
function insertChar(el:HTMLInputElement|HTMLTextAreaElement|HTMLElement,ch:string){
 key(el,'keydown',ch);key(el,'keypress',ch);
 const beforeLen=(el as HTMLInputElement).value?.length??el.textContent?.length??0;
 let inserted=false;try{inserted=document.activeElement===el&&document.execCommand('insertText',false,ch);}catch{}
 const after=(el as HTMLInputElement).value?.length??el.textContent?.length??0;
 if(!inserted||after===beforeLen){
  if(el instanceof HTMLInputElement||el instanceof HTMLTextAreaElement){el.dispatchEvent(new InputEvent('beforeinput',{bubbles:true,cancelable:true,composed:true,inputType:'insertText',data:ch}));nativeValueSetter(el)?.call(el,el.value+ch);el.dispatchEvent(new InputEvent('input',{bubbles:true,composed:true,inputType:'insertText',data:ch}));}
  else{el.textContent=(el.textContent||'')+ch;el.dispatchEvent(new InputEvent('input',{bubbles:true,composed:true,inputType:'insertText',data:ch}));}
 }
 key(el,'keyup',ch);
}
async function waitFor<T>(fn:()=>T|null|undefined|false,timeout:number,step=80):Promise<T|null>{const end=Date.now()+timeout;while(true){const v=fn();if(v)return v;if(Date.now()>end)return null;await sleepFor(step);}}
/** Types like a user (one key at a time) and picks the matching suggestion as soon as the list shows it. */
async function typeAndPick(input:HTMLInputElement|HTMLTextAreaElement|HTMLElement,typed:string,wanted:string):Promise<{picked:boolean;text?:string;sawOptions:boolean}>{
 startRevealWatch();try{return await typeAndPickInner(input,typed,wanted)}finally{stopRevealWatch()}
}
/**
 * Types like a person and waits for network-backed suggestion lists.
 * 1. Types the recorded text (for example "ORL"), checking the list as it goes.
 * 2. Waits until the list stops changing (up to 8 s for slow APIs).
 * 3. If the wanted entry is still not shown, keeps typing toward the wanted text:
 *    first the rest of the first word ("Orlando"), then one more word at a time,
 *    waiting for the list after each step.
 * 4. Picks the best close match, or reports no pick so the caller can fall back.
 */
async function typeAndPickInner(input:HTMLInputElement|HTMLTextAreaElement|HTMLElement,typed:string,wanted:string):Promise<{picked:boolean;text?:string;sawOptions:boolean}>{
 const before=snapshotVisibleOptions();
 const currentValue=()=>input instanceof HTMLInputElement||input instanceof HTMLTextAreaElement?input.value:(input.textContent||'');
 realClick(input as HTMLElement);await sleepFor(120);
 if(input instanceof HTMLInputElement||input instanceof HTMLTextAreaElement)clearText(input);else{focusEl(input);input.textContent='';}
 let sawOptions=false;
 const options=()=>{const o=findDropdownOptions(input,before);if(o.length)sawOptions=true;return o;};
 const norm=(t:string)=>t.trim().replace(/\s+/g,' ').toLowerCase();
 // Did the site register the choice? The list closes, or the site records the chosen value.
 const accepted=()=>{const exp=(input as HTMLElement).getAttribute('aria-expanded');const lsv=(input as HTMLElement).getAttribute('lastselectedvalue');
  if(lsv!==null)return lsv!=='';if(exp!==null)return exp!=='true';return true;};
 const pick=async(el:HTMLElement)=>{
  const text=(el.innerText||el.textContent||'').trim().replace(/\s*\n\s*/g,' ');
  // Lists re-render while results arrive: wait a moment, then click the live item with the same text.
  await sleepFor(250);
  const live=()=>el.isConnected&&isShown(el)?el:(options().find(o=>norm(o.innerText||o.textContent||'')===norm(text))||null);
  for(let attempt=0;attempt<3;attempt++){
   const target=live();if(!target)break;
   realClick(target);await sleepFor(350);
   if(accepted())return {picked:true,text,sawOptions:true};
  }
  // Last resort: keyboard. Arrow down to the item, then Enter.
  const opts=options();const idx=opts.findIndex(o=>norm(o.innerText||o.textContent||'')===norm(text));
  if(idx>=0){for(let i=0;i<=idx;i++){key(input as HTMLElement,'keydown','ArrowDown');key(input as HTMLElement,'keyup','ArrowDown');await sleepFor(80);}
   key(input as HTMLElement,'keydown','Enter');key(input as HTMLElement,'keyup','Enter');await sleepFor(350);
   if(accepted())return {picked:true,text,sawOptions:true};}
  return {picked:false,text,sawOptions:true} as any;
 };
 const strong=()=>{const b=bestOption(options(),wanted);return b&&b.score>=90?b:null;};
 /** Waits for a strong match, or until the list has been stable for a moment. */
 const sigOf=()=>options().map(o=>(o.innerText||'').trim()).join('|');
 const settle=async(timeout:number,startSig:string)=>{
  const end=Date.now()+timeout,start=Date.now();let sig=startSig,changed=Date.now(),fresh=!startSig;
  while(Date.now()<end){
   const opts=options();const b=bestOption(opts,wanted);if(b&&b.score>=90)return b;
   const now=opts.map(o=>(o.innerText||'').trim()).join('|');if(now!==sig){sig=now;changed=Date.now();fresh=true;}
   // Only trust a list that changed after our typing (a fresh response) and then stayed put.
   if(fresh&&opts.length&&Date.now()-changed>=900&&Date.now()-start>=1200)return null;
   await sleepFor(120);
  }
  return null;
 };
 const typeText=async(text:string)=>{for(const ch of text){insertChar(input,ch);await sleepFor(60);const hit=strong();if(hit)return hit;}return null;};
 // Typing plan: recorded text, then longer prefixes of the wanted text.
 const plan:string[]=[];const src=(typed||wanted).trim();const firstWord=src.split(/\s+/)[0]||src;
 // Start with one word ("Orlando", "32805", "(SEA)"): long text often returns nothing, and results arrive after typing has moved on.
 const first=!/\s/.test(src)?src:(firstWord.replace(/[,;]+$/,'').length>=3?firstWord.replace(/[,;]+$/,''):src);plan.push(first);
 const words=wanted.split(/\s+/).filter(Boolean);
 for(let k=1;k<=words.length;k++){const stage=words.slice(0,k).join(' ').replace(/[,;]+$/,'');if(stage.length>first.length&&!plan.includes(stage))plan.push(stage);}
 for(let step=0;step<plan.length&&step<4;step++){
  const target=plan[step];const cur=currentValue();const startSig=step===0?'':sigOf();
  let hit:any=null;
  if(target.toLowerCase().startsWith(cur.toLowerCase()))hit=await typeText(target.slice(cur.length));
  else{if(input instanceof HTMLInputElement||input instanceof HTMLTextAreaElement)clearText(input);hit=await typeText(target);}
  if(!hit)hit=await settle(step===0?8000:5000,startSig);
  if(hit)return pick(hit.el);
 }
 const finalOpts=options();const last=bestOption(finalOpts,wanted);
 if(last&&last.score>=75)return pick(last.el);
 const seen=finalOpts.slice(0,3).map(o=>`"${(o.innerText||o.textContent||'').trim().replace(/\s+/g,' ').slice(0,60)}" (${bestOption([o],wanted)?.score??0})`).join(', ');
 return {picked:false,sawOptions,diag:`typed "${currentValue()}"; ${finalOpts.length} options${seen?': '+seen:''}; ${__dtkFocusInfo}`} as any;
}
async function openAndPick(trigger:HTMLElement,wanted:string):Promise<{picked:boolean;text?:string;sawOptions:boolean}>{
 startRevealWatch();try{return await openAndPickInner(trigger,wanted)}finally{stopRevealWatch()}
}
async function openAndPickInner(trigger:HTMLElement,wanted:string):Promise<{picked:boolean;text?:string;sawOptions:boolean}>{
 const before=snapshotVisibleOptions();
 realClick(trigger);
 let opts=await waitFor(()=>{const o=findDropdownOptions(trigger,before);return o.length?o:null;},1500);
 // Some pickers open a search box inside the popup: type into it.
 const search=document.activeElement instanceof HTMLInputElement&&document.activeElement!==trigger&&!trigger.contains(document.activeElement)?document.activeElement:null;
 let best=opts?bestOption(opts,wanted):null;
 if((!best||best.score<85)&&search){const r=await typeAndPickInner(search,wanted,wanted);if(r.picked)return r;opts=findDropdownOptions(trigger,before);best=bestOption(opts,wanted);}
 if(best&&best.score>=60){const text=(best.el.innerText||'').trim();realClick(best.el);await sleepFor(180);return {picked:true,text,sawOptions:true};}
 return {picked:false,sawOptions:Boolean(opts?.length)};
}
function selectNative(select:HTMLSelectElement,value:string):boolean{
 const opts=Array.from(select.options).filter(o=>!o.disabled);
 const match=opts.find(o=>o.value===value)||opts.find(o=>(o.textContent||'').trim()===value)||opts.map(o=>({o,s:matchScore(o.textContent||o.value,value)})).filter(x=>x.s>=80).sort((a,b)=>b.s-a.s)[0]?.o;
 if(!match)return false;
 focusEl(select);nativeValueSetter(select)?.call(select,match.value);match.selected=true;
 select.dispatchEvent(new Event('input',{bubbles:true,composed:true}));select.dispatchEvent(new Event('change',{bubbles:true,composed:true}));blurEl(select);
 return true;
}
type SmartField={selector:string;value?:string;checked?:boolean;type?:string;label?:string;fieldName?:string;placeholder?:string;optionText?:string};
async function locate(selector:string,timeout=4000):Promise<Element|null>{return waitFor(()=>{try{const all=Array.from(document.querySelectorAll(selector));return all.find(isShown)||all[0]||null;}catch{throw new Error('Invalid selector: '+selector);}},timeout,150);}
/** Fills one field of any supported kind and verifies the page kept the value. */
async function forceText(el:HTMLInputElement|HTMLTextAreaElement,value:string){
 const ro=el.readOnly;if(ro)el.readOnly=false;
 const set=()=>{nativeValueSetter(el)?.call(el,value);el.setAttribute('value',value);el.dispatchEvent(new InputEvent('input',{bubbles:true,composed:true,inputType:'insertText',data:value}));el.dispatchEvent(new Event('change',{bubbles:true,composed:true}));};
 focusEl(el);set();
 // Some widgets clear the box when no suggestion was chosen; set it again after they react.
 for(let i=0;i<3;i++){await sleepFor(250);if(el.value!==value){nativeValueSetter(el)?.call(el,value);el.dispatchEvent(new Event('change',{bubbles:true,composed:true}));}}
 if(ro)el.readOnly=true;
 return el.value===value;
}
async function smartFill(f:SmartField):Promise<{ok:boolean;reason?:string;picked?:string;warning?:string}>{
 const value=String(f.value??'');const wanted=f.optionText||value;
 if(f.type==='radio-group'){
  const radios=Array.from(document.querySelectorAll<HTMLInputElement>(f.selector));if(!radios.length)return {ok:false,reason:'Radio group was not found.'};
  const chosen=radios.find(r=>r.value===value)||radios.find(r=>matchScore(formFieldLabel(r),value)>=85);
  if(!chosen)return {ok:false,reason:`Option "${value}" is not available in this radio group.`};
  if(!chosen.checked)realClick(chosen);await sleepFor(60);return chosen.checked?{ok:true}:{ok:false,reason:'The radio button did not stay selected.'};
 }
 const el=await locate(f.selector);
 if(!el)return {ok:false,reason:'No element matches the saved selector. The page structure may have changed.'};
 (el as HTMLElement).scrollIntoView?.({block:'center',inline:'nearest'});
 const h=el as HTMLElement;
 if(el instanceof HTMLInputElement&&['checkbox','radio'].includes(el.type)){
  const want=typeof f.checked==='boolean'?f.checked:(value!==''&&value!=='false');
  if(el.checked!==want)realClick(el);await sleepFor(60);
  return el.checked===want?{ok:true}:{ok:false,reason:'The checkbox state did not change. The site may use a custom control on top of it.'};
 }
 if(['checkbox','switch','radio'].includes(el.getAttribute('role')||'')||['custom-checkbox','custom-switch','custom-radio'].includes(f.type||'')){
  const want=typeof f.checked==='boolean'?f.checked:(value==='true'||value==='on');
  if((el.getAttribute('aria-checked')==='true')!==want)realClick(h);await sleepFor(80);
  return (el.getAttribute('aria-checked')==='true')===want?{ok:true}:{ok:false,reason:'The custom checkbox did not change state.'};
 }
 if(f.type==='custom-radio-group'||el.getAttribute('role')==='radiogroup'){
  const options=Array.from(el.querySelectorAll<HTMLElement>('[role="radio"]'));const b=bestOption(options,value);
  if(!b||b.score<80)return {ok:false,reason:`Radio option "${value}" is not available.`};realClick(b.el);await sleepFor(80);return {ok:true};
 }
 if(el instanceof HTMLSelectElement)return selectNative(el,value)?{ok:true}:{ok:false,reason:`Dropdown option "${value}" is not available.`};
 const inner=el instanceof HTMLInputElement||el instanceof HTMLTextAreaElement?el:el.querySelector<HTMLInputElement|HTMLTextAreaElement>('input:not([type=hidden]):not([type=checkbox]):not([type=radio]),textarea');
 const innerSelect=!inner?el.querySelector('select'):null;if(innerSelect)return selectNative(innerSelect,value)?{ok:true}:{ok:false,reason:`Dropdown option "${value}" is not available.`};
 const editableText=inner&&!inner.readOnly&&!inner.disabled&&!(inner instanceof HTMLInputElement&&['date','time','datetime-local','month','week','color','range','number'].includes(inner.type));
 if(inner instanceof HTMLInputElement&&['date','time','datetime-local','month','week','color','range'].includes(inner.type)){
  realClick(inner);nativeValueSetter(inner)?.call(inner,value);inner.dispatchEvent(new Event('input',{bubbles:true,composed:true}));inner.dispatchEvent(new Event('change',{bubbles:true,composed:true}));blurEl(inner);
  return inner.value===value?{ok:true}:{ok:false,reason:`The page rejected "${value}" for this ${inner.type} field.`};
 }
 const autocomplete=f.type==='autocomplete'||f.type==='custom-select'||isAutocompleteInput(el)||(inner?isAutocompleteInput(inner):false)||Boolean(f.optionText);
 if(editableText&&inner){
  if(autocomplete){
   const r=await typeAndPick(inner,value,wanted);
   if(r.picked)return {ok:true,picked:r.text};
   // No matching suggestion: enter the full captured value and carry on with a warning.
   const full=wanted||value;
   if(normText(inner.value)!==normText(full))await forceText(inner,full);
   return {ok:true,warning:r.sawOptions?`No suggestion matched "${full}", so the full value was entered instead.${(r as any).diag?' ['+(r as any).diag+']':''}`:`No suggestion list appeared, so "${full}" was entered as text.${(r as any).diag?' ['+(r as any).diag+']':''}`};
  }
  const before=snapshotVisibleOptions();startRevealWatch();
  try{
  realClick(inner);clearText(inner);
  let inserted=false;try{inserted=document.activeElement===inner&&document.execCommand('insertText',false,value);}catch{}
  if(!inserted||inner.value!==value){nativeValueSetter(inner)?.call(inner,value);inner.dispatchEvent(new InputEvent('input',{bubbles:true,composed:true,inputType:'insertText',data:value}));}
  inner.dispatchEvent(new Event('change',{bubbles:true,composed:true}));
  // Unmarked autocomplete: if a list appears with a strong match, choose it.
  const hit=await waitFor(()=>{const b=bestOption(findDropdownOptions(inner,before),value);return b&&b.score>=90?b:null;},350);
  if(hit){realClick(hit.el);await sleepFor(150);return {ok:true,picked:(hit.el.innerText||'').trim()};}
  inner.dispatchEvent(new FocusEvent('blur',{bubbles:false}));inner.dispatchEvent(new FocusEvent('focusout',{bubbles:true}));
  if(inner.classList.contains('hasDatepicker')||/date|calendar|picker/i.test(fieldDescriptor(inner))){key(inner,'keydown','Escape');key(inner,'keyup','Escape');document.body.dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));await sleepFor(80);}
  if(inner.value!==value){await forceText(inner,value);if(normText(inner.value)!==normText(value))return {ok:true,warning:`The page changed the value to "${inner.value}".`};}
  return {ok:true};
  }finally{stopRevealWatch()}
 }
 // Read-only inputs, comboboxes, buttons and custom dropdowns that open on click.
 if(inner||el.getAttribute('role')==='combobox'||el.getAttribute('aria-haspopup')||f.type?.startsWith('custom')||f.type==='date-picker'||el instanceof HTMLButtonElement||el.getAttribute('role')==='button'){
  const r=await openAndPick(h,wanted);
  if(r.picked)return {ok:true,picked:r.text};
  if(inner&&(wanted||value)){document.body.dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));await forceText(inner,wanted||value);return {ok:true,warning:`Could not choose "${wanted||value}" from the ${f.type==='date-picker'||/date/i.test(f.selector)?'date picker':'dropdown'}, so the stored value was entered directly.`};}
  return {ok:false,reason:r.sawOptions?`The dropdown opened but no option matched "${wanted}".`:'Clicking the control did not open a list of options.'};
 }
 if(h.isContentEditable){focusEl(h);try{document.execCommand('selectAll');document.execCommand('insertText',false,value);}catch{h.textContent=value;}h.dispatchEvent(new InputEvent('input',{bubbles:true,composed:true,inputType:'insertText',data:value}));return {ok:true};}
 return {ok:false,reason:'This element is not an editable control.'};
}

function formFieldValue(el:Element):string{
 if(el instanceof HTMLInputElement&&(el.type==='checkbox'||el.type==='radio'))return el.checked?el.value:'';
 if(el instanceof HTMLInputElement||el instanceof HTMLTextAreaElement||el instanceof HTMLSelectElement)return el.value;
 if(el.getAttribute('role')==='combobox')return el.getAttribute('aria-valuetext')||el.textContent?.trim()||'';
 return el.getAttribute('aria-checked')||el.textContent?.trim()||'';
}
function formIdentity(el:Element){
 const form=el.closest('form');
 if(form)return {formId:form.id||form.getAttribute('name')||selectorFor(form),formLabel:form.getAttribute('aria-label')||form.querySelector('legend,h1,h2,h3')?.textContent?.trim()||form.getAttribute('name')||'Form',formSelector:selectorFor(form)};
 const root=el.closest('form,[role="form"],fieldset,[data-testid*="form" i],main,section,[role="main"]')||document.body;
 return {formId:root?selectorFor(root):'document-form',formLabel:root?(root.getAttribute('aria-label')||root.querySelector('legend,h1,h2,h3')?.textContent?.trim()||'Page fields'):'Page fields',formSelector:root?selectorFor(root):'body'};
}
function formFieldOptions(el:Element){
 if(el.getAttribute('role')==='radiogroup')return Array.from(el.querySelectorAll<HTMLElement>('[role="radio"]')).map(x=>({label:formFieldLabel(x),value:x.getAttribute('data-value')||x.getAttribute('aria-label')||x.textContent?.trim()||''}));
 if(el instanceof HTMLSelectElement)return Array.from(el.options).filter(o=>!o.disabled).map(o=>({label:o.textContent?.trim()||o.value,value:o.value}));
 if(el instanceof HTMLInputElement&&el.type==='radio'){
  const name=el.name;return name?Array.from(document.querySelectorAll<HTMLInputElement>(`input[type="radio"][name="${CSS.escape(name)}"]`)).map(x=>({label:formFieldLabel(x),value:x.value})):[{label:formFieldLabel(el),value:el.value}];
 }
 const list=el.getAttribute('aria-controls')?document.getElementById(el.getAttribute('aria-controls')!):null;
 const options=list?.querySelectorAll('[role="option"],[role="radio"],[role="menuitem"]');
 if(options?.length)return Array.from(options).map(x=>({label:x.textContent?.trim()||'',value:x.getAttribute('data-value')||x.getAttribute('aria-label')||x.textContent?.trim()||''})).filter(x=>x.label);
 return [];
}
let hintListenersOn=false;
function startAutocompleteHints(){
 if(hintListenersOn)return;hintListenersOn=true;
 document.addEventListener('input',e=>{const t=e.target as Element;if(!(t instanceof HTMLInputElement||t instanceof HTMLTextAreaElement)||t.closest('[data-devtoolkit-ui]'))return;const before=snapshotVisibleOptions();window.setTimeout(()=>{if(findDropdownOptions(t,before).length||findDropdownOptions(t).length)autocompleteHints.add(t);},600);},true);
 document.addEventListener('mousedown',e=>{const active=document.activeElement;if(!(active instanceof HTMLInputElement)||!autocompleteHints.has(active))return;const opt=(e.target as Element).closest?.(OPTION_SELECTOR) as HTMLElement|null;if(opt&&findDropdownOptions(active).some(o=>o===opt||o.contains(opt)||opt.contains(o)))chosenOptionText.set(active,(opt.innerText||opt.textContent||'').trim());},true);
}
function scanFormFields(){
 startAutocompleteHints();
 const selector='input,textarea,select,[role="combobox"],[role="textbox"],[role="radiogroup"],[role="checkbox"],[role="switch"],[data-datepicker],[aria-haspopup="listbox"],[contenteditable="true"]';
 const candidates=Array.from(document.querySelectorAll<HTMLElement>(selector));
 let detected=0;const seenRadioGroups=new Set<string>();
 for(const el of candidates){
  if(el.hasAttribute('data-devtoolkit-ui')||el.closest('[data-devtoolkit-ui]'))continue;
  // Keep the actual editable input inside autocomplete widgets; skip its wrapper
  // to avoid duplicate capture buttons for the same logical field.
  const comboAncestor=el.closest('[role="combobox"],[aria-haspopup="listbox"]');
  if(comboAncestor&&comboAncestor!==el){
   const isEditableText=el instanceof HTMLInputElement&&['text','search','email','tel','url'].includes(el.type);
   if(!isEditableText)continue;
  }
  if((el.getAttribute('role')==='combobox'||el.getAttribute('aria-haspopup')==='listbox')&&el.querySelector('input[type="text"],input[type="search"],input:not([type])'))continue;
  if(el instanceof HTMLInputElement&&(el.disabled||['hidden','password','file','submit','button','reset','image'].includes(el.type)))continue;
  if(el instanceof HTMLButtonElement&&el.disabled)continue;
  const rect=el.getBoundingClientRect(),style=getComputedStyle(el);
  if(!rect.width||!rect.height||style.display==='none'||style.visibility==='hidden')continue;
  if(formFieldButtons.has(el))continue;
  const isRadio=el instanceof HTMLInputElement&&el.type==='radio';
  if(isRadio&&el.name){if(seenRadioGroups.has(el.name))continue;seenRadioGroups.add(el.name);}
  const isCustomRadioGroup=el.getAttribute('role')==='radiogroup';
  const isCustomCombo=el.getAttribute('role')==='combobox'||el.getAttribute('aria-haspopup')==='listbox';
  const isCustomCheck=['checkbox','switch'].includes(el.getAttribute('role')||'');
  const groupName=isRadio?el.getAttribute('name')||'':undefined;
  const groupSelector=isRadio&&groupName?`input[type="radio"][name="${CSS.escape(groupName)}"]`:selectorFor(el);
  const button=document.createElement('button');
  button.type='button';button.textContent='+';
  button.setAttribute('aria-label',`Add ${formFieldLabel(el)} to DevToolkit profile`);
  button.title=`Capture ${formFieldLabel(el)} · ${el.getAttribute('name')||el.id||el.tagName.toLowerCase()}`;
  button.className='__devtoolkit_form_add__';button.setAttribute('data-devtoolkit-ui','true');
  Object.assign(button.style,{position:'absolute',left:'0',top:'0',zIndex:'2',width:'27px',height:'27px',borderRadius:'9px',border:'2px solid #fff',background:'#2563eb',color:'#fff',font:'700 18px/20px Arial',padding:'0',boxShadow:'0 2px 9px rgba(15,23,42,.38)',cursor:'pointer',display:'grid',placeItems:'center',pointerEvents:'auto',outline:'2px solid rgba(37,99,235,.18)',transition:'transform .12s ease,background .12s ease'});
  button.addEventListener('mouseenter',()=>{button.style.transform='scale(1.12)';button.style.background='#1747b8';});
  button.addEventListener('mouseleave',()=>{button.style.transform='scale(1)';button.style.background=button.dataset.captured==='true'?'#059669':button.disabled?'#059669':'#2563eb';});
  const position=()=>{if(!el.isConnected){button.remove();formFieldButtons.delete(el);return;}const r=el.getBoundingClientRect();button.style.left=`${Math.max(3,Math.min(window.innerWidth-30,r.right-15))}px`;button.style.top=`${Math.max(3,Math.min(window.innerHeight-30,r.top+(r.height-27)/2))}px`;};
  position();
  button.addEventListener('click',event=>{
   event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();
   if(button.dataset.captured==='true'){
    button.disabled=true;button.textContent='…';
    safeSend({type:'FORM_FIELD_REMOVED',profileId:formScanProfileId,selector:groupSelector}).then(response=>{
     if(response?.ok===false)throw new Error(response.error||'Could not remove captured field.');
     button.dataset.captured='false';button.disabled=false;button.textContent='+';button.style.background='#2563eb';button.style.borderColor='#fff';button.style.cursor='pointer';button.title=`Capture ${formFieldLabel(el)}`;
    }).catch(error=>{button.disabled=false;button.textContent='✓';button.dataset.captured='true';button.title=String(error?.message||'Could not remove field.')});
    return;
   }
   const label=formFieldLabel(el),fieldName=el.getAttribute('name')||el.id||'';
   const identity=formIdentity(el);
   const isTypeahead=(el instanceof HTMLInputElement||el instanceof HTMLTextAreaElement)&&!el.readOnly&&isAutocompleteInput(el);
   const type=isTypeahead?'autocomplete':(el instanceof HTMLInputElement&&el.readOnly&&!['checkbox','radio'].includes(el.type))?'custom-select':isRadio?'radio-group':isCustomRadioGroup?'custom-radio-group':isCustomCombo?'custom-select':isCustomCheck?'custom-'+el.getAttribute('role'):el instanceof HTMLSelectElement?'select':el instanceof HTMLTextAreaElement?'textarea':el instanceof HTMLInputElement?el.type:(el.hasAttribute('data-datepicker')?'date-picker':'custom');
   const radioSelected=isRadio&&groupName?document.querySelector<HTMLInputElement>(`input[type="radio"][name="${CSS.escape(groupName)}"]:checked`):null;
   const customRadioSelected=isCustomRadioGroup?el.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]'):null;
   const checked=isCustomCheck?el.getAttribute('aria-checked')==='true':el instanceof HTMLInputElement&&(el.type==='checkbox'||el.type==='radio')?el.checked:undefined;
   const payload={profileId:formScanProfileId,field:{label,fieldName,selector:groupSelector,value:isRadio?(radioSelected?.value||''):isCustomRadioGroup?(customRadioSelected?.getAttribute('data-value')||customRadioSelected?.getAttribute('aria-label')||customRadioSelected?.textContent?.trim()||''):formFieldValue(el),type,tag:el.tagName.toLowerCase(),placeholder:el.getAttribute('placeholder')||'',required:(el as HTMLInputElement).required||el.getAttribute('aria-required')==='true',checked: isCustomRadioGroup?Boolean(customRadioSelected):checked,formId:identity.formId,formLabel:identity.formLabel,formSelector:identity.formSelector,groupName,options:formFieldOptions(el),min:(el as HTMLInputElement).min?Number((el as HTMLInputElement).min):undefined,max:(el as HTMLInputElement).max?Number((el as HTMLInputElement).max):undefined,minLength:(el as HTMLInputElement).minLength>=0?(el as HTMLInputElement).minLength:undefined,maxLength:(el as HTMLInputElement).maxLength>=0&&(el as HTMLInputElement).maxLength!==524288?(el as HTMLInputElement).maxLength:undefined,pattern:el.getAttribute('pattern')||undefined,optionText:chosenOptionText.get(el)||undefined}};
   button.disabled=true;button.textContent='…';button.title=`Saving ${label}…`;
   safeSend({type:'FORM_FIELD_CAPTURED',...payload}).then(response=>{
    if(response?.ok===false)throw new Error(response.error||'DevToolkit could not save this field.');
    button.textContent='✓';button.dataset.captured='true';button.disabled=false;button.style.background='#059669';button.style.borderColor='#d1fae5';
    button.title=`Captured: ${label}. Click to remove from this profile.`;button.setAttribute('aria-label',`Captured ${label}; click to remove`);
    button.style.cursor='pointer';
   }).catch(error=>{
    button.disabled=false;button.textContent='!';button.style.background='#dc2626';
    button.title=String(error?.message||'Could not save this field. Retry.');
   });
  },true);
  if(!formOverlayRoot){button.remove();continue;}
  formOverlayRoot.appendChild(button);formFieldButtons.set(el,button);detected++;
 }
 return detected;
}
function repositionFormButtons(){
 formFieldButtons.forEach((button,el)=>{
  if(!el.isConnected){button.remove();formFieldButtons.delete(el);return;}
  const r=el.getBoundingClientRect();
  button.style.left=`${Math.max(3,Math.min(window.innerWidth-30,r.right-15))}px`;
  button.style.top=`${Math.max(3,Math.min(window.innerHeight-30,r.top+(r.height-27)/2))}px`;
 });
}
function stopFormFieldScan(){
 if(formScanObserver)formScanObserver.disconnect();formScanObserver=null;
 if(formPositionListener){window.removeEventListener('scroll',formPositionListener,true);window.removeEventListener('resize',formPositionListener);formPositionListener=null;}
 formScanToolbar?.remove();formScanToolbar=null;
 formFieldButtons.forEach(button=>button.remove());formFieldButtons.clear();
 formOverlayHost?.remove();formOverlayHost=null;formOverlayRoot=null;formScanProfileId='';
}

// Messages from DevToolkit's page script (listeners.js): network bodies, dialogs.
window.addEventListener('message',e=>{
 if(e.source!==window||!e.data||e.data.__dtkHook!==1)return;const d=e.data;
 if(d.kind==='dialog'){
  if(!recording)return;
  const step:any={id:crypto.randomUUID(),action:'dialog',selector:'',dialog:d.dialog,message:String(d.message||'').slice(0,500),accept:d.accept!==false,value:d.dialog==='prompt'?d.value:undefined,at:Date.now()};
  steps.push(step);safeStorageSet({recordingSteps:steps,recording:true,lastRecordedUrl});return;
 }
 if(d.kind==='net'||d.kind==='dialog-replayed')void safeSend({type:'PAGE_HOOK_EVENT',event:d});
});
window.postMessage({__dtkCtl:1,op:'ready'},'*');
safeSend({type:'WORKFLOW_RECORDING_STATUS'}).then(status=>{
 if(status?.recording){
  safeStorageGet({recordingSteps:[],lastRecordedUrl:''},state=>{
   recording=true;steps=Array.isArray(state.recordingSteps)?state.recordingSteps:[];
   lastRecordedUrl=String(state.lastRecordedUrl||location.href);
   const nav=performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming|undefined;
   if(nav?.type==='reload'&&steps.at(-1)?.reloadOf!==performance.timeOrigin){steps.push({id:crypto.randomUUID(),action:'reload',selector:'',url:location.href,reloadOf:performance.timeOrigin,at:Date.now()});lastRecordedUrl=location.href;safeStorageSet({recordingSteps:steps,recording:true,lastRecordedUrl});}
   window.addEventListener('mousedown',record,true);window.addEventListener('click',record,true);window.addEventListener('input',record,true);window.addEventListener('change',record,true);window.addEventListener('keydown',recordKey,true);
  });
 }
}).catch(()=>{});
startPageChangeObserver();
chrome.runtime.onMessage.addListener((msg,_sender,respond)=>{
 try{
  if(msg.type==='FORM_SCAN_FIELDS'){
   stopFormFieldScan();formScanProfileId=String(msg.profileId||'');
   if(!formScanProfileId)throw new Error('Select or create an input profile first.');
   formOverlayHost=document.createElement('div');formOverlayHost.setAttribute('data-devtoolkit-ui','true');
   Object.assign(formOverlayHost.style,{position:'fixed',inset:'0',width:'100vw',height:'100vh',zIndex:'2147483646',pointerEvents:'none',overflow:'visible'});
   formOverlayRoot=formOverlayHost.attachShadow({mode:'open'});
   const overlayStyle=document.createElement('style');overlayStyle.textContent=':host{all:initial}button{box-sizing:border-box}';
   formOverlayRoot.appendChild(overlayStyle);document.documentElement.appendChild(formOverlayHost);
   formScanToolbar=document.createElement('div');
   formScanToolbar.setAttribute('data-devtoolkit-ui','true');
   Object.assign(formScanToolbar.style,{position:'fixed',top:'12px',right:'16px',zIndex:'2147483647',background:'#111827',color:'#fff',padding:'10px 12px',borderRadius:'10px',boxShadow:'0 5px 24px rgba(0,0,0,.35)',font:'12px Arial',display:'flex',alignItems:'center',gap:'12px'});
   const toolbarText=document.createElement('span');toolbarText.textContent='DevToolkit · Click + beside fields to capture';
   const done=document.createElement('button');done.type='button';done.textContent='Done';Object.assign(done.style,{border:0,borderRadius:'6px',padding:'6px 10px',background:'#2563eb',color:'#fff',font:'bold 12px Arial',cursor:'pointer'});
   done.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();stopFormFieldScan();},true);
   formScanToolbar.append(toolbarText,done);document.documentElement.appendChild(formScanToolbar);
   const count=scanFormFields();toolbarText.textContent=`DevToolkit · ${count} fields found · Click + to capture`;
   let scanQueued=false,lastDetectedCount=count;
   formScanObserver=new MutationObserver(records=>{
    const pageChanges=records.some(record=>{
     const target=record.target;
     if(target instanceof Element&&target.closest('[data-devtoolkit-ui]'))return false;
     const changed=[...Array.from(record.addedNodes),...Array.from(record.removedNodes)];
     if(changed.length&&changed.every(node=>node instanceof Element&&node.hasAttribute('data-devtoolkit-ui')))return false;
     return true;
    });
    if(!pageChanges||scanQueued)return;
    scanQueued=true;
    window.setTimeout(()=>{
     scanQueued=false;
     if(!formScanObserver)return;
     const nextCount=scanFormFields();
     if(nextCount!==lastDetectedCount){
      lastDetectedCount=nextCount;
      const label=formScanToolbar?.querySelector('span');
      if(label)label.textContent=`DevToolkit · ${nextCount} fields found · Click + to capture`;
     }
    },120);
   });
   formPositionListener=repositionFormButtons;window.addEventListener('scroll',formPositionListener,true);window.addEventListener('resize',formPositionListener);
   formScanObserver.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-expanded','aria-controls','aria-hidden','aria-checked','disabled']});
   respond({ok:true,count});return;
  }
  if(msg.type==='FORM_SCAN_STOP'){stopFormFieldScan();respond({ok:true});return;}
  if(msg.type==='DEVTOOLKIT_DOCK'){if(msg.pinned)dockPinned=true;dockPanel(msg.position,msg.url);respond({ok:true});return;}
  if(msg.type==='DEVTOOLKIT_ACTION'){if(msg.action==='pick')startPicker();
   if(msg.action==='select-context'){const t=(window as any).__dtkContextTarget as Element|undefined;const el=t instanceof Element?t:t&&(t as any).parentElement;if(!el||el===document.documentElement){respond({ok:false,error:'Nothing to select'});return;}selectElement(el);respond({ok:true,selector:lastSelectedSelector});return;}if(msg.action==='record'){recording=!recording;if(recording){steps=[];lastRecordedUrl=location.href;window.addEventListener('mousedown',record,true);window.addEventListener('click',record,true);window.addEventListener('input',record,true);window.addEventListener('change',record,true);window.addEventListener('keydown',recordKey,true);safeStorageSet({recordingSteps:[],recording:true,lastRecordedUrl});safeSend({type:'WORKFLOW_RECORDING_STARTED'})}else{window.removeEventListener('mousedown',record,true);window.removeEventListener('click',record,true);window.removeEventListener('input',record,true);window.removeEventListener('change',record,true);window.removeEventListener('keydown',recordKey,true);safeStorageSet({recordingSteps:steps,recording:false,lastRecordedUrl});safeSend({type:'WORKFLOW_RECORDING_STOPPED'})}}respond({ok:true,recording});}
  if(msg.type==='INSPECT_SELECTED'){
    const el=selected;
    if(!el){safeStorageGet('selectedElement',x=>respond(x.selectedElement||null));return true;}
    const cs=getComputedStyle(el);
    respond({
      selector:selectorFor(el),tag:el.tagName.toLowerCase(),id:(el as HTMLElement).id,
      classes:[...el.classList].filter(c=>!c.startsWith('__dtk')&&!c.startsWith('__devtoolkit')),text:(el.textContent||'').trim().slice(0,500),listeners:readEventListeners(el),forcedStates,
      html:el.outerHTML.slice(0,5000),
      attributes:Object.fromEntries([...el.attributes].map(a=>[a.name,a.value])),
      computed:(()=>{const styles:Record<string,string>={};for(let i=0;i<cs.length;i++){const key=cs.item(i);styles[key]=cs.getPropertyValue(key);}return styles;})(),
      ...collectMatchedCssRules(el)
    });
  }
  if(msg.type==='CSS_FORCE_STATE'){if(!selected?.isConnected)throw new Error('Pick an element first.');applyForcedStates(selected,Array.isArray(msg.states)?msg.states:[]);respond({ok:true,states:forcedStates});return;}
  if(msg.type==='CLASS_TOGGLE'){if(!selected?.isConnected)throw new Error('Pick an element first.');const name=String(msg.name||'').trim();if(!/^-?[_a-zA-Z][\w-]*$/.test(name))throw new Error('Enter a valid class name.');const before=selected.getAttribute('class');const list=new Set((before||'').split(/\s+/).filter(Boolean));if(msg.enabled)list.add(name);else list.delete(name);applyTrackedEdit({element:selected,kind:'attribute',key:'class',before,after:[...list].join(' ')});respond({ok:true});return;}
  if(msg.type==='CSS_ADD_RULE'){if(!selected?.isConnected)throw new Error('Pick an element first.');const sheet=inspectorSheet();const selector=String(msg.selector||selectorFor(selected));try{sheet.insertRule(`${selector} {}`,sheet.cssRules.length)}catch{throw new Error('Invalid selector: '+selector)}respond({ok:true});return;}
  if(msg.type==='CSS_VARS_RESOLVE'){try{if(!selected?.isConnected)throw new Error('The inspected element is no longer available. Pick it again.');const cs=getComputedStyle(selected as Element);const all:Record<string,string>={};for(let i=0;i<cs.length;i++){const n=cs[i];if(n.startsWith('--'))all[n]=cs.getPropertyValue(n).trim();}
   const values:Record<string,string>={};for(const n of (msg.names||[]) as string[])values[n]=cs.getPropertyValue(n).trim();respond({ok:true,values,all});}catch(error){respond({ok:false,error:String(error)})}return;}
  if(msg.type==='CSS_RULE_SELECTOR'){try{const sheet=document.styleSheets[Number(msg.sheetIndex)];if(!sheet)throw new Error('Stylesheet is no longer available.');let rules=sheet.cssRules;let t:CSSRule|undefined;const path=(msg.path||[]).map(Number);for(let i=0;i<path.length;i++){t=rules[path[i]];if(i<path.length-1)rules=(t as CSSGroupingRule).cssRules;}
   if(!(t instanceof CSSStyleRule))throw new Error('This rule cannot be edited.');const before=t.selectorText;t.selectorText=String(msg.selector||'');if(t.selectorText===before&&msg.selector!==before)throw new Error('That selector is not valid.');respond({ok:true,selector:t.selectorText});}catch(error){respond({ok:false,error:String(error instanceof Error?error.message:error)})}return;}
  if(typeof msg.type==='string'&&msg.type.startsWith('ANIM_')){try{respond(handleAnimationMessage(msg))}catch(error){respond({ok:false,error:String(error instanceof Error?error.message:error)})}return;}
  if(msg.type==='CSS_RULE_UPDATE'){try{respond(updateMatchedCssRule(msg))}catch(error){respond({ok:false,error:String(error)})}return;}
  if(msg.type==='DEVTOOLKIT_PING'){respond({ok:true});return;}
  if(msg.type==='EDITOR_INSPECT'){
    const selector=String(msg.selector||'').trim();
    let el:Element|null;
    try{el=resolveEditorTarget(selector)}catch{throw new Error('Invalid CSS selector: '+selector)}
    if(!el)throw new Error('No element matches selector: '+selector);
    selected=el;lastSelectedSelector=selectorFor(el);
    const h=el as HTMLElement;
    const cs=getComputedStyle(el);const computed:Record<string,string>={};for(let i=0;i<cs.length;i++){const key=cs.item(i);computed[key]=cs.getPropertyValue(key)}respond({ok:true,selector:selectorFor(el),tag:el.tagName.toLowerCase(),html:el.innerHTML,text:el.textContent||'',attributes:Object.fromEntries([...el.attributes].map(a=>[a.name,a.value])),listeners:readEventListeners(el),forcedStates,style:h.getAttribute('style')||'',openTag:el.outerHTML.slice(0,el.outerHTML.indexOf('>')+1),inlineStyle:Object.entries(parseInlineStyle(el.getAttribute('style')||'')).map(([property,raw])=>{const imp=/\s*!\s*important\s*$/i.test(raw);return {property,value:imp?raw.replace(/\s*!\s*important\s*$/i,''):raw,priority:imp?'important':''}}),computed,...collectMatchedCssRules(el)});
    return;
  }
  if(msg.type==='EDITOR_SET_HTML'||msg.type==='EDITOR_SET_TEXT'){
    const selector=String(msg.selector||'').trim();const el=resolveEditorTarget(selector);
    if(!el)throw new Error('The selected element is no longer available. Use Pick from page again, then Inspect.');
    const kind=msg.type==='EDITOR_SET_HTML'?'html':'text';
    const entry:EditHistoryEntry={element:el,kind,before:kind==='html'?el.innerHTML:el.textContent,after:String(msg.value??'')};
    applyTrackedEdit(entry);respond({ok:true,canUndo:editUndo.length>0,canRedo:editRedo.length>0});return;
  }
  if(msg.type==='EDITOR_RENAME_TAG'){
    const selector=String(msg.selector||'').trim();const el=resolveEditorTarget(selector);
    if(!el)throw new Error('The selected element is no longer available. Use Pick from page again, then Inspect.');
    const tag=String(msg.tag||'').trim().toLowerCase();if(!/^[a-z][a-z0-9-]*$/.test(tag))throw new Error('Enter a valid tag name.');
    if(['script','iframe','object','embed','html','head','body'].includes(tag))throw new Error(`Renaming to <${tag}> is not allowed.`);
    const entry:EditHistoryEntry={element:el,kind:'tag',before:el.tagName.toLowerCase(),after:tag};
    applyTrackedEdit(entry);respond({ok:true,selector:selectorFor(entry.element),canUndo:editUndo.length>0,canRedo:editRedo.length>0});return;
  }
  if(msg.type==='EDITOR_SET_ATTRIBUTE'){
    const selector=String(msg.selector||'').trim();const el=resolveEditorTarget(selector);
    if(!el)throw new Error('The selected element is no longer available. Use Pick from page again, then Inspect.');
    const name=String(msg.name||'').trim();if(!name||/^on/i.test(name))throw new Error('Enter a valid non-event attribute name.');
    const entry:EditHistoryEntry={element:el,kind:'attribute',key:name,before:el.getAttribute(name),after:String(msg.value??'')};
    applyTrackedEdit(entry);respond({ok:true,canUndo:editUndo.length>0,canRedo:editRedo.length>0});return;
  }
  if(msg.type==='EDITOR_REMOVE_ATTRIBUTE'){
    const selector=String(msg.selector||'').trim();const el=resolveEditorTarget(selector);
    if(!el)throw new Error('The selected element is no longer available. Use Pick from page again, then Inspect.');
    const name=String(msg.name||'').trim();if(!name)throw new Error('Enter an attribute name.');
    const entry:EditHistoryEntry={element:el,kind:'attribute',key:name,before:el.getAttribute(name),after:null};
    applyTrackedEdit(entry);respond({ok:true,canUndo:editUndo.length>0,canRedo:editRedo.length>0});return;
  }
  if(msg.type==='EDITOR_SET_STYLE'){
    const selector=String(msg.selector||'').trim();const el=resolveEditorTarget(selector) as HTMLElement|null;
    if(!el)throw new Error('The selected element is no longer available. Use Pick from page again, then Inspect.');
    const name=String(msg.name||'').trim();if(!name||name.startsWith('--')===false&&!/^[a-z-]+$/i.test(name))throw new Error('Enter a valid CSS property.');
    const rawValue=String(msg.value??'').trim();const bare=rawValue.replace(/\s*!important\s*$/i,'');if(bare&&!name.startsWith('--')&&!CSS.supports(name,bare))throw new Error(`Invalid CSS value for ${name}: ${rawValue}`);const prior=el.style.getPropertyValue(name);const entry:EditHistoryEntry={element:el,kind:'style',key:name,before:prior?(el.style.getPropertyPriority(name)==='important'?prior+' !important':prior):null,after:rawValue||null};
    applyTrackedEdit(entry);respond({ok:true});return;
  }
  if(msg.type==='EDITOR_UNDO'||msg.type==='EDITOR_REDO'){
    const undo=msg.type==='EDITOR_UNDO';const from=undo?editUndo:editRedo;const to=undo?editRedo:editUndo;const entry=from.pop();
    if(!entry){respond({ok:false,error:undo?'Nothing to undo.':'Nothing to redo.'});return;}
    const current=readEditValue(entry);writeEditValue(entry,undo?entry.before:entry.after);discardOwnMutations();describeEdit(entry,current,undo?entry.before:entry.after,undo?'devtoolkit-undo':'devtoolkit-redo');
    to.push({...entry,before:undo?entry.before:current,after:undo?current:entry.after});

    respond({ok:true,canUndo:editUndo.length>0,canRedo:editRedo.length>0});return;
  }
  if(msg.type==='EDITOR_HISTORY_STATE'){respond({canUndo:editUndo.length>0,canRedo:editRedo.length>0});return;}
  if(msg.type==='APPLY_CSS'){const el=resolveEditorTarget(String(msg.selector||'')) as HTMLElement|null;if(!el)throw new Error('Element not found: '+msg.selector);const declarations=String(msg.css||'').split(';').map((x:string)=>x.trim()).filter(Boolean);if(!declarations.length)throw new Error('Enter at least one CSS declaration.');const invalid:string[]=[];for(const d of declarations){const i=d.indexOf(':');if(i<1){invalid.push(d);continue;}const prop=d.slice(0,i).trim(),raw=d.slice(i+1).trim(),important=/\s*!important$/i.test(raw),value=raw.replace(/\s*!important$/i,'').trim();if(!/^(--[\w-]+|[a-z][a-z-]*)$/i.test(prop)||!value||(!prop.startsWith('--')&&!CSS.supports(prop,value))){invalid.push(d);continue;}const prior=el.style.getPropertyValue(prop);applyTrackedEdit({element:el,kind:'style',key:prop,before:prior?(el.style.getPropertyPriority(prop)==='important'?prior+' !important':prior):null,after:important?value+' !important':value});}if(invalid.length)throw new Error('Invalid CSS declaration(s): '+invalid.join('; '));respond({ok:true});}
  if(msg.type==='APPEND_HTML'){
    const el=document.querySelector(msg.selector);
    if(!el)throw new Error('Element not found: '+msg.selector);
    el.insertAdjacentHTML('beforeend',msg.html);
    
    respond({ok:true});
  }
  if(msg.type==='RUN_PROFILE_VALIDATION'){
    const fields=Array.isArray(msg.fields)?msg.fields:[];
    const results:any[]=[];
    for(const f of fields){
      let el:Element|null=null;
      try{el=document.querySelector(String(f.selector||''));}catch{}
      const label=String(f.label||'Field');
      if(!el){results.push({id:crypto.randomUUID(),name:'Field is present',status:'failed',details:'Saved selector did not match an element on the current page.',fieldLabel:label,selector:f.selector});continue;}
      const control=el instanceof HTMLInputElement||el instanceof HTMLTextAreaElement||el instanceof HTMLSelectElement
        ?el:el.querySelector<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>('input,textarea,select');
      const value=String(control?.value??el.getAttribute('aria-valuetext')??el.querySelector('[aria-selected="true"],[aria-checked="true"]')?.textContent??el.textContent??'').trim();
      const inputType=control instanceof HTMLInputElement?control.type:f.type||'';
      const required=Boolean(f.required||(control as HTMLInputElement|null)?.required||el.getAttribute('aria-required')==='true');
      const validity=(control as HTMLInputElement|null)?.validity;
      if(required){
        let present=value.length>0;
        if(inputType==='checkbox'||f.type==='custom-checkbox'||f.type==='custom-switch'){
          present=control instanceof HTMLInputElement?control.checked:el.getAttribute('aria-checked')==='true';
        }
        if(inputType==='radio'||f.type==='radio-group'){
          const radios=f.groupName?Array.from(document.querySelectorAll<HTMLInputElement>(`input[type="radio"][name="${CSS.escape(String(f.groupName))}"]`)):[control].filter((x):x is HTMLInputElement=>x instanceof HTMLInputElement);
          present=radios.some(r=>r.checked);
        }
        if(f.type==='custom-radio-group')present=Boolean(el.querySelector('[role="radio"][aria-checked="true"]'));
        results.push({id:crypto.randomUUID(),name:'Required field',status:present?'passed':'failed',details:present?'Required value is present.':'Required field is empty or unchecked.',fieldLabel:label,selector:f.selector});
      }
      const minLength=Number((control as HTMLInputElement|null)?.minLength??f.minLength??-1);
      const maxLength=Number((control as HTMLInputElement|null)?.maxLength??f.maxLength??-1);
      if(minLength>0){
        const ok=value.length>=minLength;
        results.push({id:crypto.randomUUID(),name:'Minimum length',status:ok?'passed':'failed',details:`Expected at least ${minLength} characters; found ${value.length}.`,fieldLabel:label,selector:f.selector});
      }
      if(maxLength>0&&maxLength<524288){
        const ok=value.length<=maxLength;
        results.push({id:crypto.randomUUID(),name:'Maximum length',status:ok?'passed':'failed',details:`Expected no more than ${maxLength} characters; found ${value.length}.`,fieldLabel:label,selector:f.selector});
      }
      const minRaw=control?.getAttribute('min')??(f.min!==undefined?String(f.min):null);
      const maxRaw=control?.getAttribute('max')??(f.max!==undefined?String(f.max):null);
      if(minRaw!==null&&value!==''&&!['date','datetime-local','month','time','week'].includes(inputType)){
        const min=Number(minRaw),numeric=Number(value),ok=Number.isFinite(min)&&Number.isFinite(numeric)&&numeric>=min;
        results.push({id:crypto.randomUUID(),name:'Minimum value',status:ok?'passed':'failed',details:`Expected a value of at least ${minRaw}; received ${value}.`,fieldLabel:label,selector:f.selector});
      }
      if(maxRaw!==null&&value!==''&&!['date','datetime-local','month','time','week'].includes(inputType)){
        const max=Number(maxRaw),numeric=Number(value),ok=Number.isFinite(max)&&Number.isFinite(numeric)&&numeric<=max;
        results.push({id:crypto.randomUUID(),name:'Maximum value',status:ok?'passed':'failed',details:`Expected a value no greater than ${maxRaw}; received ${value}.`,fieldLabel:label,selector:f.selector});
      }
      if((inputType==='email'||/email/i.test(`${label} ${f.fieldName||''}`))&&value){
        const ok=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
        results.push({id:crypto.randomUUID(),name:'Email format',status:ok?'passed':'failed',details:ok?'Email format looks valid.':'Value is not a valid email address.',fieldLabel:label,selector:f.selector});
      }
      if(/phone|mobile|tel/i.test(`${label} ${f.fieldName||''}`)&&value){
        const digits=value.replace(/\D/g,'');const ok=digits.length>=7&&digits.length<=15;
        results.push({id:crypto.randomUUID(),name:'Phone number format',status:ok?'passed':'failed',details:ok?'Phone number has a plausible digit length.':'Expected 7–15 digits after removing formatting.',fieldLabel:label,selector:f.selector});
      }
      if(inputType==='date'&&value){
        const date=new Date(`${value}T00:00:00`);const ok=!Number.isNaN(date.getTime())&&date.toISOString().slice(0,10)===value;
        results.push({id:crypto.randomUUID(),name:'Date format',status:ok?'passed':'failed',details:ok?'Date is a valid calendar date.':'Date is invalid or not in YYYY-MM-DD format.',fieldLabel:label,selector:f.selector});
      }
      if(f.pattern&&value){
        try{const ok=new RegExp(`^(?:${f.pattern})$`).test(value);results.push({id:crypto.randomUUID(),name:'Pattern constraint',status:ok?'passed':'failed',details:ok?'Value matches the field pattern.':`Value does not match pattern ${f.pattern}.`,fieldLabel:label,selector:f.selector});}
        catch{results.push({id:crypto.randomUUID(),name:'Pattern constraint',status:'skipped',details:'The page supplied a pattern that could not be evaluated safely.',fieldLabel:label,selector:f.selector});}
      }
      if(validity&&value){
        const invalidReason=validity.typeMismatch?'The value does not match the expected input type.':validity.rangeUnderflow?'The value is below the allowed minimum.':validity.rangeOverflow?'The value exceeds the allowed maximum.':validity.patternMismatch?'The value does not match the required pattern.':validity.tooShort?'The value is shorter than the allowed minimum length.':validity.tooLong?'The value is longer than the allowed maximum length.':validity.badInput?'The browser reports an invalid input value.':'';
        if(invalidReason)results.push({id:crypto.randomUUID(),name:'Browser input validity',status:'failed',details:invalidReason,fieldLabel:label,selector:f.selector});
      }
      results.push({id:crypto.randomUUID(),name:'Field target',status:'passed',details:`Found ${el.tagName.toLowerCase()}${control?' with a nested form control':''}.`,fieldLabel:label,selector:f.selector});
    }
    respond({ok:true,results,passed:results.filter(x=>x.status==='passed').length,failed:results.filter(x=>x.status==='failed').length,skipped:results.filter(x=>x.status==='skipped').length});
    return;
  }
  if(msg.type==='FILL_PROFILE'){
    void (async()=>{
    await ensurePageFocus();
    const report:Array<{label:string;selector:string;status:'success'|'warning'|'failed';reason?:string;formLabel?:string}>=[];
    const failHighlight:string[]=[];
    const wait=(ms:number)=>new Promise(resolve=>window.setTimeout(resolve,ms));
    for(const f of msg.fields as any[]){
      try{
        const result=await smartFill(f);
        if(!result.ok)throw new Error(result.reason||'Could not fill this field.');
        report.push({label:f.label,selector:f.selector,status:result.warning?'warning':'success',formLabel:f.formLabel,...(result.warning?{reason:result.warning}:result.picked?{reason:'Selected suggestion: '+result.picked}:{})} as any);
      }catch(error){
        const reason=error instanceof Error?error.message:String(error);
        report.push({label:f.label,selector:f.selector,status:'failed',reason,formLabel:f.formLabel});
        if(f.selector)failHighlight.push(f.selector);
      }
      await wait(60);
    }
    for(const selector of failHighlight){try{document.querySelectorAll(selector).forEach((target:Element)=>{(target as HTMLElement).style.setProperty('outline','3px solid #ef4444','important');(target as HTMLElement).style.setProperty('outline-offset','2px','important');});}catch{}}
    window.setTimeout(()=>{for(const selector of failHighlight){try{document.querySelectorAll(selector).forEach((target:Element)=>{(target as HTMLElement).style.removeProperty('outline');(target as HTMLElement).style.removeProperty('outline-offset');});}catch{}}},7000);
    const warned=report.filter(x=>x.status==='warning').length,done=report.filter(x=>x.status!=='failed').length,failed=report.length-done;
    respond({ok:failed===0,done,failed,warned,report,message:`Autofill completed: ${done} filled${warned?` (${warned} with warnings)`:''}, ${failed} failed. Failed fields are highlighted in red on the webpage for 7 seconds.`});return;
    })().catch(error=>respond({ok:false,error:String(error),message:`Autofill failed: ${String(error)}`}));
    return true;
  }
  if(msg.type==='WATCH_ELEMENT_START'){
    if(elementObserver)elementObserver.disconnect();
    const selector=String(msg.selector||'').trim();
    if(!selector)throw new Error('Enter a CSS selector.');
    let target:Element|null;
    try{target=document.querySelector(selector)}catch{throw new Error('Invalid CSS selector: '+selector)}
    if(!target)throw new Error('No element matches selector: '+selector);
    selected=target;lastSelectedSelector=selectorFor(target);elementWatchSelector=selector;
    elementObserver=new MutationObserver(mutations=>{
      // Collapse the multiple MutationRecords emitted by one style/class update
      // into a single before → after entry for each changed CSS property.
      const grouped=new Map<string,any>();
      const add=(key:string,event:any)=>{const prior=grouped.get(key);if(prior){prior.after=event.after;prior.summary=event.summary;prior.timestamp=event.timestamp;}else grouped.set(key,event);};
      const styleMap=(raw:string)=>parseInlineStyle(raw); // as written: "background: white" stays one entry
      for(const m of mutations){
        const el=m.target instanceof Element?m.target:m.target.parentElement;
        if(!el||el.closest('[data-devtoolkit-ui]'))continue;
        const selector=selectorFor(el),timestamp=Date.now();
        if(m.type==='attributes'){
          const attr=m.attributeName||'attribute';
          if(attr==='style'){
            const before=styleMap(m.oldValue||''),after=styleMap((el as HTMLElement).getAttribute('style')||'');
            for(const property of new Set([...Object.keys(before),...Object.keys(after)])){
              if(before[property]===after[property])continue;
              add(`${selector}|style|${property}`,{id:crypto.randomUUID(),selector,type:'style',property,before:before[property]??'(unset)',after:after[property]??'(unset)',summary:`${property}: ${before[property]??'(unset)'} → ${after[property]??'(unset)'}`,timestamp});
            }
          }else{
            const before=m.oldValue??'(unset)',after=el.getAttribute(attr)??'(unset)';
            if(before===after)continue;
            add(`${selector}|attribute|${attr}`,{id:crypto.randomUUID(),selector,type:'attribute',property:attr,before,after,summary:`${attr}: ${before} → ${after}`,timestamp});
          }
        }else if(m.type==='characterData'){
          const before=m.oldValue??'',after=m.target.textContent??'';
          if(before!==after)add(`${selector}|text`,{id:crypto.randomUUID(),selector,type:'text',property:'textContent',before,after,summary:`Text: ${before.slice(0,80)} → ${after.slice(0,80)}`,timestamp});
        }else{
          const added=Array.from(m.addedNodes).length,removed=Array.from(m.removedNodes).length;
          if(added||removed)add(`${selector}|children`,{id:crypto.randomUUID(),selector,type:'children',property:'childList',before:`${removed} removed`,after:`${added} added`,summary:`Children: ${added} added, ${removed} removed`,timestamp});
        }
      }
      const events=[...grouped.values()];
      if(!events.length)return;
      safeStorageGet({devtoolkitWatchEvents:[]},data=>{
        const previous=Array.isArray(data.devtoolkitWatchEvents)?data.devtoolkitWatchEvents:[];
        safeStorageSet({devtoolkitWatchEvents:[...previous,...events].slice(-1000),devtoolkitWatchActive:true});
      });
    });
    elementObserver.observe(target,{attributes:true,attributeOldValue:true,childList:true,characterData:true,characterDataOldValue:true,subtree:true});
    safeStorageSet({devtoolkitWatchActive:true,devtoolkitWatchSelector:selector});
    respond({ok:true,selector});return;
  }
  if(msg.type==='WATCH_ELEMENT_STOP'){
    if(elementObserver)elementObserver.disconnect();
    elementObserver=null;elementWatchSelector='';
    safeStorageSet({devtoolkitWatchActive:false});
    respond({ok:true});return;
  }
  if(msg.type==='RELOAD_CSS'){
    // Re-download every stylesheet with a fresh address; swap each in after it loads so the page never flashes unstyled.
    const links=[...document.querySelectorAll<HTMLLinkElement>('link[rel~="stylesheet"][href]')].filter(l=>!l.closest('[data-devtoolkit-ui]'));
    let done=0;const total=links.length;if(!total){respond({ok:true,count:0});return;}
    for(const old of links){const u=new URL(old.href,location.href);u.searchParams.set('_dtk',String(Date.now()));const n=old.cloneNode() as HTMLLinkElement;n.href=u.href;
     const fin=()=>{old.remove();if(++done===total)respond({ok:true,count:total});};n.onload=fin;n.onerror=()=>{n.remove();if(++done===total)respond({ok:true,count:total});};old.after(n);}
    return true;
  }
  if(msg.type==='LIST_SCRIPTS'){respond([...new Set([...document.scripts].map(s=>s.src).filter(Boolean))]);return;}
  if(msg.type==='READ_STORAGE'){const storage=msg.kind==='sessionStorage'?sessionStorage:localStorage;respond(Object.keys(storage).map(k=>[k,storage.getItem(k)]));}
  if(msg.type==='REPLAY_STEP'){
    const s=msg.step;
    if(s.action==='key'){void (async()=>{
      let target:HTMLElement=document.activeElement as HTMLElement||document.body;
      if(s.selector){const found=await waitFor(()=>{try{return [...document.querySelectorAll<HTMLElement>(s.selector)].find(isShown)||null}catch{return null}},8000,150);if(found){target=found;try{found.focus({preventScroll:false})}catch{}}}
      if(!target||target===document.documentElement)target=document.body;
      const init:KeyboardEventInit={key:s.key,code:s.code||'',ctrlKey:Boolean(s.ctrl),shiftKey:Boolean(s.shift),altKey:Boolean(s.alt),metaKey:Boolean(s.meta),bubbles:true,cancelable:true,composed:true,keyCode:keyCodeFor(s.key)} as any;
      const down=new KeyboardEvent('keydown',init);Object.defineProperty(down,'keyCode',{get:()=>keyCodeFor(s.key)});Object.defineProperty(down,'which',{get:()=>keyCodeFor(s.key)});
      const go=target.dispatchEvent(down);
      if(go&&(s.key.length===1||s.key==='Enter'))target.dispatchEvent(new KeyboardEvent('keypress',init));
      target.dispatchEvent(new KeyboardEvent('keyup',init));
      // Enter in a form field submits the form, as a real key press would, unless the page handled it.
      if(go&&s.key==='Enter'&&!s.ctrl&&!s.alt&&!s.meta&&(target instanceof HTMLInputElement)&&target.form){try{target.form.requestSubmit()}catch{}}
      if(go&&s.key==='Escape'&&document.activeElement instanceof HTMLElement)document.activeElement.blur();
      await sleepFor(250);respond({ok:true});
    })().catch(err=>respond({ok:false,error:String(err)}));return true;}
    if(s.action==='wait'){setTimeout(()=>respond({ok:true}),s.waitMs||500);return true;}
    const findTarget=async()=>{
      const deadline=Date.now()+(s.optional?12000:25000); // results pages can take a while to draw filters
      const ctxUntil=Date.now()+(s.context?10000:0);
      while(Date.now()<deadline){const byCtx=findByContext(s);if(byCtx)return byCtx;let found:HTMLElement|null=null;try{
        const mode=s.match||'auto';const same=(e:HTMLElement)=>isShown(e)&&ctxNorm(ownText(e))===ctxNorm(s.text);
        const all=[...document.querySelectorAll<HTMLElement>(s.selector)];
        if(s.text&&mode!=='position'){found=all.find(same)||[...document.querySelectorAll<HTMLElement>(looseSelector(s.selector))].find(same)||null;}
        if(!found&&(mode==='position'||!s.text)){found=all.find(e=>isShown(e))||(s.action==='click'&&all.length>1?null:all[0])||null;}

        if(!found&&mode==='auto'&&s.text&&(s as any).__textWaitUntil&&Date.now()>(s as any).__textWaitUntil){found=all.find(e=>isShown(e))||null;if(found)(s as any).__posFallback=true;}
        if(!(s as any).__textWaitUntil)(s as any).__textWaitUntil=Date.now()+6000;
       }catch{throw new Error('Invalid workflow selector: '+s.selector)}if(found&&(!s.context||Date.now()>ctxUntil)){if(s.context)(s as any).__ctxMiss=true;return found;}await sleepFor(200);}
      throw new Error('Workflow element did not appear within '+Math.round((s.optional?12000:25000)/1000)+' seconds: '+s.selector);
    };
    void (async()=>{
      if(s.action==='fillProfile'){respond({ok:false,error:'Form-fill steps are run by the background worker.'});return;}
      const looksLikePicker=s.optional||/datepicker|calendar|ui-state-default|ui-datepicker/i.test(String(s.selector||''));
      let el:HTMLElement;
      try{el=await (s.action==='click'?Promise.race([findTarget(),sleepFor(looksLikePicker?4000:s.optional?8000:25000).then(()=>{throw new Error('timeout')})]) as Promise<HTMLElement>:findTarget());}
      catch(err){if(s.action==='click'){respond({ok:true,warning:looksLikePicker?'Date picker item was not found, so this click was skipped. The date is entered by the next typing step.':`Element ${s.selector} was not found, so this click was skipped.`});return;}throw err;}
      el.scrollIntoView({block:'center'});
      if(s.action==='click'){
        const jsLink=el.closest('a[href^="javascript:" i]');
        if(jsLink){const tok=Math.random().toString(36).slice(2);el.setAttribute('data-dtk-click',tok);const r=await safeSend({type:'MAIN_WORLD_CLICK',token:tok}).catch(()=>null);if(!r?.ok){el.removeAttribute('data-dtk-click');realClick(el);}}
        else realClick(el);if((s as any).__posFallback){await sleepFor(120);respond({ok:true,warning:`No element with the text "${String(s.text).slice(0,60)}" was found, so the element in the recorded position was clicked instead ("${ownText(el).slice(0,60)}").`});return;}if((s as any).__ctxMiss){await sleepFor(120);respond({ok:true,warning:`Could not find "${s.context}" on this page, so the item in the recorded position was clicked instead.`});return;}}
      else if(s.action==='scroll'){window.scrollTo({top:Number(s.value)||0,behavior:'instant' as ScrollBehavior});}
      else if(s.action==='input'||s.action==='select'){
        if(!isShown(el)&&!(el instanceof HTMLSelectElement)&&!(el instanceof HTMLInputElement&&['checkbox','radio'].includes(el.type))){await sleepFor(60);respond({ok:true,warning:`Field ${s.selector} is hidden, so typing into it was skipped (the site fills it itself).`});return;}
        await ensurePageFocus();
        const r=await smartFill({selector:s.selector,value:s.value,checked:s.checked,optionText:s.optionText,type:s.action==='select'&&!(el instanceof HTMLSelectElement)?'autocomplete':undefined});
        if(!r.ok)throw new Error(r.reason||'Could not enter the value.');
        if(r.warning){await sleepFor(120);respond({ok:true,warning:r.warning});return;}
      }
      await sleepFor(120);respond({ok:true});
    })().catch(error=>respond({ok:false,error:String(error instanceof Error?error.message:error)}));
    return true;
  }
 }catch(e){respond({ok:false,error:String(e)});}return true;
});


/* Automation test mode bridge. Only relays when the user turned test mode on for this site (checked in the background). */
window.addEventListener('message',e=>{
 if(e.source!==window||!e.data||e.data.__dtkTest!==true)return;
 const {id,cmd,...rest}=e.data;
 const reply=(result:any)=>window.postMessage({__dtkTestResult:true,id,result},'*');
 try{chrome.runtime.sendMessage({type:'TEST_BRIDGE',cmd,...rest},(r)=>{const err=chrome.runtime.lastError;reply(err?{ok:false,error:err.message}:r)});}
 catch(err){reply({ok:false,error:String(err)})}
});

// ---- DevToolkit docked inside the page (left, right or bottom) ----
let dockBox:HTMLDivElement|null=null;let dockFrame:HTMLIFrameElement|null=null;let dockPos:'left'|'right'|'bottom'|'float'='right';
function dockSize(pos:string){const v=Number(localStorage.getItem('__dtk_dock_'+(pos==='bottom'?'h':'w')));return v>120?v:(pos==='bottom'?Math.round(innerHeight*0.42):460);}
function floatRect(){
 let r:any={};try{r=JSON.parse(localStorage.getItem('__dtk_float')||'{}')}catch{}
 const w=Math.min(Math.max(r.w||760,360),innerWidth-16),h=Math.min(Math.max(r.h||520,260),innerHeight-16);
 const x=Math.min(Math.max(r.x??innerWidth-w-24,0),innerWidth-120),y=Math.min(Math.max(r.y??80,0),innerHeight-40);
 return {x,y,w,h};
}
function saveFloat(){if(!dockBox||dockPos!=='float'||floatState!=='normal')return;const b=dockBox.getBoundingClientRect();localStorage.setItem('__dtk_float',JSON.stringify({x:b.left,y:b.top,w:b.width,h:b.height}));}
function applyDockLayout(){
 if(!dockBox)return;
 tellDock();syncPin();
 const handle=dockBox.firstElementChild as HTMLElement;
 if(dockPos==='float'){ applyFloat(); return; }
 dockBox.querySelectorAll('.__dtk_grip').forEach(g=>g.remove());if(dockFrame)dockFrame.style.display='';
 handle.innerHTML='';handle.title='Drag to resize';handle.ondblclick=null;
 const size=dockSize(dockPos);
 const base='position:fixed;z-index:2147483646;background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.18),0 4px 24px rgba(0,0,0,.18);display:flex;';
 dockBox.style.cssText=base+(dockPos==='bottom'?`left:0;right:0;bottom:0;height:${size}px;flex-direction:column;`:`top:0;bottom:0;${dockPos}:0;width:${size}px;flex-direction:${dockPos==='left'?'row-reverse':'row'};`);
 handle.style.cssText='flex:0 0 6px;background:#e3e3e3;'+(dockPos==='bottom'?'cursor:ns-resize;':'cursor:ew-resize;');
 let st=document.getElementById('__dtk_dock_style') as HTMLStyleElement|null;if(!st){st=document.createElement('style');st.id='__dtk_dock_style';document.documentElement.append(st);}
 st.textContent=dockPos==='bottom'?`body{margin-bottom:${size}px !important}`:`html{margin-${dockPos}:${size}px !important}`;
}
/** Popup state: normal, minimized (title bar only) or maximized (fills the window). */
let floatState:'normal'|'min'|'max'=(localStorage.getItem('__dtk_float_state') as any)||'normal';
function setFloatState(st:'normal'|'min'|'max'){floatState=st;localStorage.setItem('__dtk_float_state',st);applyFloat();}
function applyFloat(){
 if(!dockBox||!dockFrame)return;const handle=dockBox.firstElementChild as HTMLElement;const r=floatRect();
 const base='position:fixed;z-index:2147483647;display:flex;flex-direction:column;background:#fff;border-radius:10px;overflow:hidden;box-shadow:0 0 0 1px rgba(0,0,0,.2),0 12px 40px rgba(0,0,0,.35);';
 const geo=floatState==='max'?'left:8px;top:8px;width:calc(100vw - 16px);height:calc(100vh - 16px);'
  :floatState==='min'?`left:${Math.min(r.x,innerWidth-280)}px;top:${r.y}px;width:270px;height:34px;`
  :`left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;`;
 dockBox.style.cssText=base+geo;
 dockFrame.style.display=floatState==='min'?'none':'';
 handle.style.cssText='flex:0 0 34px;cursor:'+(floatState==='max'?'default':'move')+';background:#f1f3f4;border-bottom:1px solid #dadce0;display:flex;align-items:center;gap:2px;padding:0 4px 0 12px;font:600 13px system-ui,sans-serif;color:#202124;user-select:none;';
 handle.title=floatState==='max'?'':'Drag to move · double-click to maximize';
 const btn=(act:string,label:string,svg:string)=>`<button data-act="${act}" title="${label}" aria-label="${label}" style="all:unset;width:28px;height:28px;display:grid;place-items:center;border-radius:6px;cursor:pointer;color:#3c4043">${svg}</button>`;
 const ic=(d:string)=>`<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.6">${d}</svg>`;
 handle.innerHTML='<span style="flex:1;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;pointer-events:none">DevToolkit</span>'
  +(floatState==='min'?btn('normal','Restore',ic('<rect x="2" y="4.5" width="7.5" height="7.5" rx="1"/><path d="M4.5 4.5V2h7.5v7.5H9.5"/>')):btn('min','Minimize',ic('<path d="M3 10h8"/>')))
  +(floatState==='max'?btn('normal','Restore down',ic('<rect x="2" y="4.5" width="7.5" height="7.5" rx="1"/><path d="M4.5 4.5V2h7.5v7.5H9.5"/>')):btn('max','Maximize',ic('<rect x="2.5" y="2.5" width="9" height="9" rx="1"/>')))
  +btn('pin',dockPinned?'Unpin (stop reopening on every page)':'Pin (reopen on every page in this tab)',dockPinned?ic('<path d="M5 1.5h4l-.5 4 2 2v1h-7v-1l2-2z" fill="currentColor"/><path d="M7 8.5v4"/>'):ic('<path d="M5 1.5h4l-.5 4 2 2v1h-7v-1l2-2z"/><path d="M7 8.5v4"/>'))
  +btn('right','Dock to the right',ic('<rect x="1.5" y="2.5" width="11" height="9" rx="1"/><path d="M8.5 2.5v9"/>'))
  +btn('close','Close',ic('<path d="M3.5 3.5l7 7M10.5 3.5l-7 7"/>'));
 handle.querySelectorAll('button').forEach(b=>{b.onmouseenter=()=>{(b as HTMLElement).style.background=b.dataset.act==='close'?'#fce8e6':'#e3e5e8'};b.onmouseleave=()=>{(b as HTMLElement).style.background=''};
  b.onclick=ev=>{ev.stopPropagation();const act=b.dataset.act!;if(act==='pin'){dockPinned=!dockPinned;syncPin(true);applyFloat();return;}if(act==='close')closeDock();else if(act==='right'){dockPos='right';applyDockLayout();}else setFloatState(act as any);};});
 handle.ondblclick=e=>{if((e.target as Element).closest('button'))return;setFloatState(floatState==='max'?'normal':'max');};
 document.getElementById('__dtk_dock_style')?.remove();
 // Resize grips on the right edge, bottom edge and corner (the iframe would swallow a native resize corner).
 dockBox.querySelectorAll('.__dtk_grip').forEach(g=>g.remove());
 if(floatState==='normal')for(const [dir,css] of [['e','top:34px;right:0;width:7px;bottom:12px;cursor:ew-resize'],['s','left:0;right:12px;bottom:0;height:7px;cursor:ns-resize'],['se','right:0;bottom:0;width:16px;height:16px;cursor:nwse-resize;background:linear-gradient(135deg,transparent 50%,#9aa0a6 50%,#9aa0a6 58%,transparent 58%,transparent 70%,#9aa0a6 70%,#9aa0a6 78%,transparent 78%)']] as const){
  const g=document.createElement('div');g.className='__dtk_grip';g.style.cssText='position:absolute;z-index:2;'+css;
  g.addEventListener('mousedown',e=>{e.preventDefault();e.stopPropagation();const b=dockBox!.getBoundingClientRect();dockFrame!.style.pointerEvents='none';
   const mv=(m:MouseEvent)=>{if(dir!=='s')dockBox!.style.width=Math.max(360,Math.min(m.clientX-b.left,innerWidth-b.left))+'px';if(dir!=='e')dockBox!.style.height=Math.max(260,Math.min(m.clientY-b.top,innerHeight-b.top))+'px';};
   const up=()=>{dockFrame!.style.pointerEvents='';saveFloat();removeEventListener('mousemove',mv,true);removeEventListener('mouseup',up,true);};
   addEventListener('mousemove',mv,true);addEventListener('mouseup',up,true);});
  dockBox.append(g);
 }
 // Stay above anything the page adds later.
 if(dockBox.nextElementSibling)document.documentElement.append(dockBox);
}
/** Pinned: the background reopens the panel, in the same place, after each page load in this tab. */
let dockPinned=false;
function tellDock(){try{dockFrame?.contentWindow?.postMessage({__dtkDockPos:dockPos,__dtkPinned:dockPinned},'*')}catch{}}
function syncPin(changed=false){if(!dockFrame)return;if(dockPinned||changed){try{chrome.runtime.sendMessage({type:'DOCK_PIN',on:dockPinned,position:dockPos,url:dockFrame.src},()=>void chrome.runtime.lastError)}catch{}}tellDock();}
function closeDock(){if(dockPinned){dockPinned=false;try{chrome.runtime.sendMessage({type:'DOCK_PIN',on:false},()=>void chrome.runtime.lastError)}catch{}}dockBox?.remove();dockBox=null;dockFrame=null;document.getElementById('__dtk_dock_style')?.remove();}
function dockPanel(position:'left'|'right'|'bottom'|'float',url:string){
 dockPos=position;
 if(!dockBox){
  dockBox=document.createElement('div');dockBox.setAttribute('data-devtoolkit-ui','dock');dockBox.id='__devtoolkit_dock';
  const handle=document.createElement('div');handle.title='Drag to resize';
  dockFrame=document.createElement('iframe');dockFrame.src=url;dockFrame.allow='clipboard-read; clipboard-write';dockFrame.style.cssText='flex:1;border:0;width:100%;height:100%;background:#fff;';
  dockBox.append(handle,dockFrame);document.documentElement.append(dockBox);
  // Remember the popup size after the user resizes it from the corner.
  // Tell the panel which side it is on whenever it (re)loads, so its Layout menu marks the right option.
  dockFrame.addEventListener('load',()=>tellDock());
  handle.addEventListener('mousedown',e=>{e.preventDefault();dockFrame!.style.pointerEvents='none';
   if(dockPos==='float'){if((e.target as Element).closest('button')||floatState==='max'){dockFrame!.style.pointerEvents='';return;}const b=dockBox!.getBoundingClientRect(),dx=e.clientX-b.left,dy=e.clientY-b.top;
    const mv=(m:MouseEvent)=>{dockBox!.style.left=Math.min(Math.max(m.clientX-dx,-b.width+120),innerWidth-120)+'px';dockBox!.style.top=Math.min(Math.max(m.clientY-dy,0),innerHeight-30)+'px';};
    const upf=()=>{dockFrame!.style.pointerEvents='';saveFloat();removeEventListener('mousemove',mv,true);removeEventListener('mouseup',upf,true);};
    addEventListener('mousemove',mv,true);addEventListener('mouseup',upf,true);return;}
   const move=(m:MouseEvent)=>{const size=dockPos==='bottom'?innerHeight-m.clientY:dockPos==='right'?innerWidth-m.clientX:m.clientX;localStorage.setItem('__dtk_dock_'+(dockPos==='bottom'?'h':'w'),String(Math.max(240,Math.min(size,(dockPos==='bottom'?innerHeight:innerWidth)-120))));applyDockLayout();};
   const up=()=>{dockFrame!.style.pointerEvents='';removeEventListener('mousemove',move,true);removeEventListener('mouseup',up,true);};
   addEventListener('mousemove',move,true);addEventListener('mouseup',up,true);});
 }else if(dockFrame&&!dockFrame.src.startsWith(url.split('?')[0]))dockFrame.src=url;
 applyDockLayout();
}
// The docked DevToolkit asks to move or close itself.
window.addEventListener('message',e=>{
 if(!dockFrame||e.source!==dockFrame.contentWindow||!e.data||typeof e.data.__dtkDock!=='string')return;
 const a=e.data.__dtkDock;if(a==='pin'||a==='unpin'){dockPinned=a==='pin';syncPin(true);if(dockPos==='float')applyFloat();return;}if(a==='close')closeDock();else if(a==='left'||a==='right'||a==='bottom'||a==='float'){dockPos=a;if(a==='float'&&floatState==='min')floatState='normal';applyDockLayout();}
});

// Remember what was right-clicked (used by the "Fill UUID" menu item).
window.addEventListener('contextmenu',e=>{(window as any).__dtkContextTarget=e.target;(window as any).__dtkContextPoint={x:e.clientX,y:e.clientY};},true);
