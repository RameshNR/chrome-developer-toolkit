/// <reference types="chrome" />
import React,{useEffect,useLayoutEffect,useMemo,useRef,useState}from'react';import{createPortal}from'react-dom';
import{SquareArrowOutUpRight,ListChecks,MoreHorizontal,Pin,X,Ban,Eraser,SlidersHorizontal,Activity,Braces,ChevronLeft,ChevronRight,Code2,Command,Database,FileCode2,FolderKanban,Globe,LayoutDashboard,MousePointer2,Network,Palette,Play,Plus,Search,Settings,ShieldCheck,Terminal,Workflow,WandSparkles,Download,Upload,Trash2,Copy,Save,RefreshCw,Eye,Sun,Moon,ScanSearch,SquareStop,Undo2,Redo2,PanelLeftClose,PanelLeftOpen,PanelRightClose,PanelRightOpen,ChevronDown,ChevronUp,ExternalLink,Info,Bookmark,BookmarkPlus,Pencil}from'lucide-react';
import{allOrCreate,all,put,remove}from'../lib/db';import{uid}from'../lib/id';import{activeTab,sendToPage,openInWindow,openInTab,dockInPage,isExtension}from'../lib/chrome';import type{DockPosition}from'../lib/chrome';import type{Project,Environment,InputProfile,InputField,TestDataSet,Snippet,Workflow as Flow,ChangeRecord,TestRun,ValidationResult}from'../types';
const LEGACY_PAGES:Record<string,string>={'Element & Style Inspector':'Elements','DOM & Code Editor':'Elements'};
const navGroups:[string,string[]][]=[["Overview",["Dashboard"]],["Page tools",["Form & Data Manager","Elements","Change Tracker","Element Watcher"]],["Network & automation",["Network & API Tools","Workflow Automation"]],["Data & utilities",["Browser Data Manager","Developer Utilities","Code Snippet Library"]],["Browser",["Site Controls","Cache & Reset"]],["Workspace",["Project & Environment Manager","Settings"]]];
const nav=[['Dashboard',LayoutDashboard],['Form & Data Manager',Braces],['Elements',MousePointer2],['Change Tracker',Activity],['Element Watcher',Eye],['Network & API Tools',Network],['Browser Data Manager',Database],['Workflow Automation',Workflow],['Project & Environment Manager',FolderKanban],['Developer Utilities',WandSparkles],['Code Snippet Library',Code2],['Site Controls',SlidersHorizontal],['Cache & Reset',Eraser],['Settings',Settings]] as const;
const now=()=>Date.now();
const APP_VERSION=(()=>{try{return chrome.runtime.getManifest().version}catch{return ''}})();
export default function App(){
 const [page,setPageRaw]=useState(()=>{const p=new URLSearchParams(window.location.search).get('tool')||localStorage.getItem('dtk-page')||'Dashboard';return LEGACY_PAGES[p]||p});
 const setPage=(p:string)=>setPageRaw(LEGACY_PAGES[p]||p),[dark,setDark]=useState(()=>{const saved=localStorage.getItem('dtk-theme');return saved?saved==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches}),[query,setQuery]=useState(''),[projects,setProjects]=useState<Project[]>([]),[envs,setEnvs]=useState<Environment[]>([]),[profiles,setProfiles]=useState<InputProfile[]>([]),[snippets,setSnippets]=useState<Snippet[]>([]),[flows,setFlows]=useState<Flow[]>([]),[changes,setChanges]=useState<ChangeRecord[]>([]),[activeProject,setActiveProject]=useState(''),[toast,setToast]=useState('');
 const [tabInfo,setTabInfo]=useState<chrome.tabs.Tab|undefined>();
 const [profileModalOpen,setProfileModalOpen]=useState(false),[profileName,setProfileName]=useState('');
 const [workspaceDialog,setWorkspaceDialog]=useState<{title:string;value:string;multiline?:boolean}|null>(null);
 const workspaceDialogResolver=useRef<((value:string|null)=>void)|null>(null);
 const askInput=(title:string,defaultValue='',multiline=false)=>new Promise<string|null>(resolve=>{workspaceDialogResolver.current=resolve;setWorkspaceDialog({title,value:defaultValue,multiline});});
 const finishInput=(value:string|null)=>{setWorkspaceDialog(null);const resolve=workspaceDialogResolver.current;workspaceDialogResolver.current=null;resolve?.(value);};
 const [expandedProfileIds,setExpandedProfileIds]=useState<Record<string,boolean>>({});
 const [selectedProfileId,setSelectedProfileId]=useState('');
 const [workflowRecording,setWorkflowRecording]=useState(false),[recordingWorkflowId,setRecordingWorkflowId]=useState(''),[recordedSteps,setRecordedSteps]=useState<any[]>([]);
 const [workflowRunState,setWorkflowRunState]=useState<any>(null),[workflowBusyId,setWorkflowBusyId]=useState('');


 const [sidebarCollapsed,setSidebarCollapsed]=useState(()=>localStorage.getItem('dtk-sidebar')==='collapsed'),[sidebarWidth,setSidebarWidth]=useState(()=>Number(localStorage.getItem('dtk-sidebar-width'))||220);
 const navSearchRef=useRef<HTMLInputElement>(null);
 useEffect(()=>{
  const headSel='.panel > .panel-head, .panel > .section-heading, .panel > .workflow-recorder-head, .panel > .utility-workbench-head, .panel > .workflow-item-head';
  const keyFor=(head:Element)=>'dtk-collapse:'+(head.querySelector('b,h3')?.textContent||head.textContent||'').trim().slice(0,48);
  const apply=()=>document.querySelectorAll(headSel).forEach(head=>{const panel=head.parentElement as HTMLElement;head.classList.add('collapsible-head');const closed=localStorage.getItem(keyFor(head))==='1';if(closed)panel.dataset.collapsed='true';else delete panel.dataset.collapsed;
   // A real, keyboard-reachable toggle at the start of the heading (DevTools-style disclosure triangle).
   if(!head.classList.contains('workflow-item-head')){let t=head.querySelector(':scope > .collapse-toggle') as HTMLButtonElement|null;if(!t){t=document.createElement('button');t.type='button';t.className='collapse-toggle';head.prepend(t);}const label=(head.querySelector('b,h3')?.textContent||'section').trim();t.setAttribute('aria-expanded',String(!closed));t.title=(closed?'Expand ':'Collapse ')+label;t.setAttribute('aria-label',t.title);}});
  const onClick=(e:MouseEvent)=>{const t=e.target as HTMLElement;if(!t.closest('.collapse-toggle')&&t.closest('button,input,select,textarea,a,label,summary,code'))return;const head=t.closest(headSel);if(!head||head.classList.contains('workflow-item-head'))return;const panel=head.parentElement as HTMLElement;const next=panel.dataset.collapsed!=='true';if(next)panel.dataset.collapsed='true';else delete panel.dataset.collapsed;localStorage.setItem(keyFor(head),next?'1':'');;apply();};
  apply();const mo=new MutationObserver(()=>apply());const root=document.querySelector('.main');if(root)mo.observe(root,{childList:true,subtree:true});
  document.addEventListener('click',onClick);return()=>{document.removeEventListener('click',onClick);mo.disconnect()};
 },[page]);
 useEffect(()=>{localStorage.setItem('dtk-theme',dark?'dark':'light');document.documentElement.style.colorScheme=dark?'dark':'light'},[dark]);
 useEffect(()=>{if(nav.some(([n])=>n===page))localStorage.setItem('dtk-page',page);else setPage('Dashboard')},[page]);
 useEffect(()=>{localStorage.setItem('dtk-sidebar',sidebarCollapsed?'collapsed':'open');localStorage.setItem('dtk-sidebar-width',String(sidebarWidth))},[sidebarCollapsed,sidebarWidth]);
 useEffect(()=>{const onKey=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setSidebarCollapsed(false);setTimeout(()=>navSearchRef.current?.focus())}};window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey)},[]);
 const [selectedDatasetIds,setSelectedDatasetIds]=useState<Record<string,string>>({});
 const [fillReports,setFillReports]=useState<Record<string,{done:number;failed:number;report:Array<{label:string;selector:string;status:'success'|'warning'|'failed';reason?:string;formLabel?:string}>;message:string}>>({});
 const [validationReports,setValidationReports]=useState<Record<string,{results:ValidationResult[];passed:number;failed:number;skipped:number}>>({});
 const [suiteBusy,setSuiteBusy]=useState<Record<string,boolean>>({});
 const [suiteProgress,setSuiteProgress]=useState<Record<string,string>>({});
 useEffect(()=>{
  const listener=(message:{type?:string;page?:string;profileId?:string;field?:any},_sender?:chrome.runtime.MessageSender,sendResponse?:(response:any)=>void)=>{
    if(message?.type==='DEVTOOLKIT_OPEN_TOOL'&&message.page)setPage(message.page);
    if((message as any)?.type==='FORM_FIELD_REMOVED'&&(message as any).profileId&&(message as any).selector){
      void (async()=>{
        const profile=(await all<InputProfile>('profiles')).find(x=>x.id===(message as any).profileId);
        if(!profile){sendResponse?.({ok:false,error:'The selected input profile no longer exists.'});return;}
        const removed=profile.fields.find(f=>f.selector===(message as any).selector);
        if(!removed){sendResponse?.({ok:true});return;}
        profile.fields=profile.fields.filter(f=>f.id!==removed.id);
        profile.datasets=(profile.datasets||[]).map(d=>{const values={...d.values};delete values[removed.id];return {...d,values}});
        profile.updatedAt=now();await put('profiles',profile);await refresh();
        notify(`Removed “${removed.label}” from ${profile.name}.`);sendResponse?.({ok:true});
      })().catch(error=>sendResponse?.({ok:false,error:String(error)}));
      return true;
    }
    if(message?.type==='FORM_FIELD_CAPTURED'&&message.profileId&&message.field){
      void (async()=>{
        const profile=await (await all<InputProfile>('profiles')).find(x=>x.id===message.profileId);
        if(!profile){sendResponse?.({ok:false,error:'The selected input profile is no longer available.'});return;}
        const duplicate=profile.fields.some(f=>f.selector===message.field.selector);
        if(duplicate){notify('This field is already in the profile.');sendResponse?.({ok:true,duplicate:true});return;}
        profile.fields.push({id:uid(),label:String(message.field.label||'Unnamed field'),fieldName:String(message.field.fieldName||''),selector:String(message.field.selector||''),value:String(message.field.value??''),type:String(message.field.type||'text'),placeholder:String(message.field.placeholder||''),required:Boolean(message.field.required),included:true,checked:typeof message.field.checked==='boolean'?message.field.checked:undefined,formId:String(message.field.formId||'document-form'),formLabel:String(message.field.formLabel||'Page fields'),formSelector:String(message.field.formSelector||'body'),groupName:message.field.groupName?String(message.field.groupName):undefined,options:Array.isArray(message.field.options)?message.field.options:[]});
        profile.updatedAt=now();await put('profiles',profile);await refresh();
        notify(`Added “${message.field.label||'Field'}” to ${profile.name}.`);
        sendResponse?.({ok:true});
      })().catch(error=>sendResponse?.({ok:false,error:String(error)}));
      return true;
    }
  };
  chrome.runtime.onMessage.addListener(listener);
  return()=>chrome.runtime.onMessage.removeListener(listener);
 },[]);
 useEffect(()=>{const load=()=>chrome.storage.local.get(['workflowRun','workflowLastRun'],x=>setWorkflowRunState(x.workflowRun||x.workflowLastRun||null));load();const listener=(changes:{[key:string]:chrome.storage.StorageChange},area:string)=>{if(area==='local'&&(changes.workflowRun||changes.workflowLastRun))load()};chrome.storage.onChanged.addListener(listener);return()=>chrome.storage.onChanged.removeListener(listener)},[]);
 useEffect(()=>{(async()=>{const [p,e,f,s,w,c,t]=await Promise.all([all<Project>('projects'),all<Environment>('environments'),all<InputProfile>('profiles'),all<Snippet>('snippets'),all<Flow>('workflows'),all<ChangeRecord>('changes'),activeTab()]);let ps=p;if(!ps.length){const id=uid();ps=await allOrCreate<Project>('projects',{id,name:'My First Project',createdAt:now(),updatedAt:now(),activeEnvironmentId:''})}setProjects(ps);setActiveProject(ps[0].id);setEnvs(e);setProfiles(f);setSnippets(s);setFlows(w);setChanges(c);setTabInfo(t)})()},[]);
 const project=projects.find(p=>p.id===activeProject);const projectEnvs=envs.filter(e=>e.projectId===activeProject);const activeEnv=projectEnvs.find(e=>e.id===project?.activeEnvironmentId)||projectEnvs[0];
 const notify=(s:string)=>{setToast(s);setTimeout(()=>setToast(''),2400)};
 const refresh=async()=>{setProfiles(await all('profiles'));const sn=await all<Snippet>('snippets');setSnippets(sn);void syncAutoSnippets(sn);setFlows(await all('workflows'));setChanges(await all('changes'));setProjects(await all('projects'));setEnvs(await all('environments'))};
 const createProject=async()=>{const name=await askInput('Create project','');if(!name?.trim())return;const p={id:uid(),name:name.trim(),createdAt:now(),updatedAt:now(),activeEnvironmentId:''};await put('projects',p);await refresh();setActiveProject(p.id);notify('Project created')};
 const createEnv=async()=>{if(!project)return;const name=await askInput('Environment name','QA1');if(!name?.trim())return;const baseUrlInput=await askInput('Application base URL (optional)','http://localhost:3000');if(baseUrlInput===null)return;const baseUrl=baseUrlInput.trim();const e={id:uid(),projectId:project.id,name,baseUrl,apiBaseUrl:baseUrl,variables:{}};await put('environments',e);await put('projects',{...project,activeEnvironmentId:e.id,updatedAt:now()});await refresh();notify('Environment saved')};
 const [dataRev,setDataRev]=useState(0);
 const importData=async(file:File)=>{try{const d=JSON.parse(await file.text());for(const [key,store] of [['projects','projects'],['envs','environments'],['profiles','profiles'],['snippets','snippets'],['flows','workflows'],['changes','changes']] as const){if(Array.isArray(d[key]))for(const item of d[key])if(item&&typeof item.id==='string')await put(store,item)}await refresh();notify('Import completed')}catch{notify('Invalid backup file')}};
 const addProfile=async()=>{setProfileName('');setProfileModalOpen(true)};
 const saveProfile=async()=>{const name=profileName.trim();if(!name){notify('Enter a profile name.');return;}const f:InputProfile={id:uid(),projectId:activeProject,name,updatedAt:now(),fields:[]};await put('profiles',f);setSelectedProfileId(f.id);await refresh();setProfileModalOpen(false);setProfileName('');notify('Profile created.')};
 const scanProfile=async(profile:InputProfile)=>{try{const result=await sendToPage({type:'FORM_SCAN_FIELDS',profileId:profile.id});notify(`Detected ${(result as any)?.count??0} supported controls. Dynamic fields will be detected while scanning remains active.`)}catch(e){notify(`Could not scan page: ${String(e)}`)}};
 const addDataSet=async(p:InputProfile)=>{const id=uid(),current=p.datasets?.find(d=>d.id===selectedDatasetIds[p.id]);const values:TestDataSet['values']={};for(const f of p.fields){const prior=current?.values[f.id];values[f.id]={value:prior?.value??f.value,checked:prior?.checked??f.checked};}const ds:TestDataSet={id,name:`Test data ${(p.datasets?.length||0)+1}`,values,updatedAt:now()};const next={...p,datasets:[...(p.datasets||[]),ds],updatedAt:now()};await put('profiles',next);setSelectedDatasetIds(x=>({...x,[p.id]:id}));await refresh();notify(`${ds.name} created.`)};
 const deleteDataSet=async(p:InputProfile)=>{const id=selectedDatasetIds[p.id];if(!id)return;const target=p.datasets?.find(d=>d.id===id);if(!target)return;if(!window.confirm(`Delete test data set “${target.name}”? This cannot be undone.`))return;const next={...p,datasets:(p.datasets||[]).filter(d=>d.id!==id),updatedAt:now()};await put('profiles',next);setSelectedDatasetIds(x=>({...x,[p.id]:''}));await refresh();notify(`Deleted ${target.name}.`)};
 const updateProfileField=async(p:InputProfile,f:InputField,patch:{value?:string;checked?:boolean})=>{const datasetId=selectedDatasetIds[p.id],dataset=p.datasets?.find(d=>d.id===datasetId);let next:InputProfile;if(dataset){const current=dataset.values[f.id]||{value:f.value,checked:f.checked};next={...p,datasets:p.datasets!.map(d=>d.id===dataset.id?{...d,values:{...d.values,[f.id]:{...current,...patch}},updatedAt:now()}:d),updatedAt:now()};}else{next={...p,fields:p.fields.map(x=>x.id===f.id?{...x,...patch}:x),updatedAt:now()};}await put('profiles',next);await refresh()};
 const fillProfile=async(p:InputProfile)=>{try{const dataset=p.datasets?.find(d=>d.id===selectedDatasetIds[p.id]);const fields=p.fields.filter(f=>f.included!==false).map(f=>({...f,...(dataset?.values[f.id]||{})}));if(!fields.length){notify('Enable at least one field before filling.');return;}const result=await sendToPage({type:'FILL_PROFILE',fields}) as any;if(result?.report)setFillReports(x=>({...x,[p.id]:result}));notify(result?.message||'Autofill report received.')}catch(e){notify(String(e))}};
 const makeTestValue=(f:InputField,kind:'valid'|'boundary'|'invalid',index:number)=>{
  const label=`${f.label} ${f.fieldName||''} ${f.type}`.toLowerCase();
  if(['checkbox','custom-checkbox','custom-switch'].includes(f.type))return {value:kind==='invalid'?'':(f.value||'on'),checked:kind!=='invalid'};
  if(f.type==='radio-group'||f.type==='custom-radio-group'||f.type==='select'||f.type==='custom-select')return {value:f.options?.[kind==='invalid'?999:0]?.value||''};
  if(f.type==='email'||/email/.test(label))return {value:kind==='invalid'?'not-an-email':`qa.user${index}@example.test`};
  if(f.type==='tel'||/phone|mobile/.test(label))return {value:kind==='invalid'?'12':kind==='boundary'?'1234567':'+1 202 555 0147'};
  if(f.type==='date')return {value:kind==='invalid'?'2026-02-30':kind==='boundary'?'2026-01-01':'2026-12-15'};
  if(f.type==='number'||/age|quantity|count|amount|price/.test(label))return {value:kind==='invalid'?'abc':kind==='boundary'?String(f.min??0):String(Math.max(f.min??1,25))};
  if(f.type==='checkbox'||f.type==='radio')return {value:f.value||'on',checked:kind!=='invalid'};
  if(kind==='invalid')return {value:''};
  const base=kind==='boundary'?'A':`QA ${f.label} ${index}`;
  const max=f.maxLength&&f.maxLength>0?f.maxLength:undefined;
  return {value:max?base.slice(0,max):base};
 };
 const generateTestData=async(p:InputProfile)=>{
  const specs=[['Valid data','valid'],['Boundary data','boundary'],['Invalid data','invalid']] as const;
  const enabledFields=p.fields.filter(f=>f.included!==false);if(!enabledFields.length){notify('Enable at least one field before generating test data.');return;}const created:TestDataSet[]=specs.map(([name,kind],setIndex)=>({id:uid(),name,updatedAt:now(),values:Object.fromEntries(enabledFields.map((f,i)=>[f.id,makeTestValue(f,kind,i+1)]))}));
  const next={...p,datasets:[...(p.datasets||[]),...created],updatedAt:now()};await put('profiles',next);setSelectedDatasetIds(x=>({...x,[p.id]:created[0].id}));await refresh();notify('Generated Valid, Boundary and Invalid test-data sets.');
 };
 const runValidation=async(p:InputProfile,fields?:InputField[])=>{
  try{const result=await sendToPage({type:'RUN_PROFILE_VALIDATION',fields:fields||p.fields.filter(f=>f.included!==false)}) as any;const report={results:(result?.results||[]) as ValidationResult[],passed:Number(result?.passed||0),failed:Number(result?.failed||0),skipped:Number(result?.skipped||0)};setValidationReports(x=>({...x,[p.id]:report}));notify(`Validation completed: ${report.passed} passed, ${report.failed} failed.`);return report;}catch(e){notify(`Validation failed: ${String(e)}`);return null;}
 };
 const captureFailureScreenshot=async()=>{
  try{const tabs=await chrome.tabs.query({active:true,lastFocusedWindow:true});if(tabs[0]?.windowId===undefined) return undefined;return await chrome.tabs.captureVisibleTab(tabs[0].windowId,{format:'png'});}catch{return undefined;}
 };
 const runAllDataSets=async(p:InputProfile)=>{
  const sets=p.datasets||[];if(!sets.length){notify('Generate or add test data sets first.');return;}
  setSuiteBusy(x=>({...x,[p.id]:true}));
  const datasetReports:TestRun['datasetReports']=[];const allValidationResults:ValidationResult[]=[];
  let screenshotDataUrl:string|undefined;
  try{
   for(let i=0;i<sets.length;i++){
    const ds=sets[i];setSuiteProgress(x=>({...x,[p.id]:`Running ${i+1}/${sets.length}: ${ds.name}`}));
    const fields=p.fields.filter(f=>f.included!==false).map(f=>({...f,...(ds.values[f.id]||{})}));
    const fill=await sendToPage({type:'FILL_PROFILE',fields}) as any;
    const validation=await sendToPage({type:'RUN_PROFILE_VALIDATION',fields}) as any;
    const results=(validation?.results||[]) as ValidationResult[];allValidationResults.push(...results.map(r=>({...r,details:`[${ds.name}] ${r.details}`})));
    const fillFailed=Number(fill?.failed??fields.length),validationFailed=Number(validation?.failed||0);
    datasetReports.push({datasetName:ds.name,done:Number(fill?.done||0),failed:fillFailed+validationFailed,details:`Fill failures: ${fillFailed}. Validation: ${Number(validation?.passed||0)} passed, ${validationFailed} failed, ${Number(validation?.skipped||0)} skipped.`});
    if(fillFailed>0||validationFailed>0){screenshotDataUrl??=await captureFailureScreenshot();}
   }
   const results:ValidationResult[]=allValidationResults.concat(datasetReports.map(d=>({id:uid(),name:`Dataset execution: ${d.datasetName}`,status:d.failed===0?'passed':'failed',details:`${d.done} fields filled; ${d.failed} combined fill/validation failures. ${d.details}`} as ValidationResult)));
   const run:TestRun={id:uid(),profileId:p.id,profileName:p.name,startedAt:now(),finishedAt:now(),results,datasetReports,screenshotDataUrl};
   const next={...p,testRuns:[run,...(p.testRuns||[])].slice(0,20),updatedAt:now()};await put('profiles',next);await refresh();
   notify(`Test suite finished: ${sets.length} datasets executed.`);
  }catch(e){notify(`Test suite stopped: ${String(e)}`);}
  finally{setSuiteBusy(x=>({...x,[p.id]:false}));setSuiteProgress(x=>({...x,[p.id]:''}));}
 };
 const saveScenario=async(p:InputProfile)=>{
  const ds=p.datasets?.find(d=>d.id===selectedDatasetIds[p.id]);if(!ds){notify('Select a test-data set before saving a scenario.');return;}
  const name=await askInput('Save reusable scenario',`Scenario – ${ds.name}`);if(!name?.trim())return;
  const next={...p,scenarios:[...(p.scenarios||[]),{id:uid(),name:name.trim(),datasetId:ds.id,createdAt:now()}],updatedAt:now()};await put('profiles',next);await refresh();notify('Reusable scenario saved.');
 };
 const runScenario=async(p:InputProfile,scenario:any)=>{
  const ds=p.datasets?.find(d=>d.id===scenario.datasetId);if(!ds){notify('The scenario data set no longer exists.');return;}
  setSuiteBusy(x=>({...x,[p.id]:true}));setSuiteProgress(x=>({...x,[p.id]:`Running scenario: ${scenario.name}`}));
  try{const fields=p.fields.filter(f=>f.included!==false).map(f=>({...f,...(ds.values[f.id]||{})}));const fill=await sendToPage({type:'FILL_PROFILE',fields}) as any;const validation=await sendToPage({type:'RUN_PROFILE_VALIDATION',fields}) as any;
   const results=(validation?.results||[]) as ValidationResult[];const run:TestRun={id:uid(),profileId:p.id,profileName:p.name,startedAt:now(),finishedAt:now(),results,datasetReports:[{datasetName:scenario.name,done:Number(fill?.done||0),failed:Number(fill?.failed||0),details:`${Number(validation?.passed||0)} passed, ${Number(validation?.failed||0)} failed, ${Number(validation?.skipped||0)} skipped.`}]};
   await put('profiles',{...p,testRuns:[run,...(p.testRuns||[])].slice(0,20),updatedAt:now()});await refresh();notify(`Scenario "${scenario.name}" completed.`);
  }catch(e){notify(String(e));}finally{setSuiteBusy(x=>({...x,[p.id]:false}));setSuiteProgress(x=>({...x,[p.id]:''}));}
 };
 const exportTestReport=(p:InputProfile,run:TestRun,format:'html'|'pdf')=>{
  const esc=(v:string)=>v.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
  const body=`<!doctype html><html><head><meta charset="utf-8"><title>DevToolkit Test Report</title><style>body{font:14px Arial,sans-serif;margin:36px;color:#172033}h1{margin-bottom:4px}small{color:#64748b}.summary{padding:12px;background:#f1f5f9;border-radius:8px}table{width:100%;border-collapse:collapse;margin-top:18px}td,th{text-align:left;padding:9px;border-bottom:1px solid #ddd;vertical-align:top}.pass{color:#16845b}.fail{color:#c43d3d}@media print{button{display:none}}</style></head><body><h1>DevToolkit Test Report</h1><p>${esc(p.name)} · ${new Date(run.startedAt).toLocaleString()}</p><div class="summary"><b>${run.results.filter(r=>r.status==='passed').length} passed · ${run.results.filter(r=>r.status==='failed').length} failed</b></div><h2>Dataset execution</h2><table><tr><th>Dataset</th><th>Filled</th><th>Fill failures</th><th>Details</th></tr>${run.datasetReports.map(d=>`<tr><td>${esc(d.datasetName)}</td><td>${d.done}</td><td>${d.failed}</td><td>${esc(d.details)}</td></tr>`).join('')}</table><h2>Validation results</h2><table><tr><th>Test</th><th>Status</th><th>Field</th><th>Details</th></tr>${run.results.map(r=>`<tr><td>${esc(r.name)}</td><td class="${r.status==='passed'?'pass':'fail'}">${r.status}</td><td>${esc(r.fieldLabel||'—')}</td><td>${esc(r.details)}</td></tr>`).join('')}</table>${run.screenshotDataUrl?`<h2>Failure screenshot</h2><img style="max-width:100%" src="${run.screenshotDataUrl}">`:''}<script>window.onload=()=>{if(location.hash==='#print')window.print()}</script></body></html>`;
  const blob=new Blob([body],{type:'text/html'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`devtoolkit-${p.name.replace(/[^a-z0-9]+/gi,'-')}-report.html`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  if(format==='pdf')notify('HTML report downloaded. Open it in Chrome and choose Print → Save as PDF.');
 };

 const [snippetQuery,setSnippetQuery]=useState(''),[snippetLang,setSnippetLang]=useState<'all'|'js'|'css'|'auto'>('all'),[newSnippetId,setNewSnippetId]=useState('');
 const addSnippet=async()=>{const s:Snippet={id:uid(),projectId:activeProject,name:'',code:'',language:snippetLang==='css'?'css':'javascript',updatedAt:now()};await put('snippets',s);setNewSnippetId(s.id);refresh();};
 const [autoLog,setAutoLog]=useState<any[]>([]);
 useEffect(()=>{const read=()=>chrome.storage.local.get({devtoolkitAutoSnippetLog:[]},x=>setAutoLog(Array.isArray(x.devtoolkitAutoSnippetLog)?x.devtoolkitAutoSnippetLog:[]));read();const l=(c:any,area:string)=>{if(area==='local'&&c.devtoolkitAutoSnippetLog)read()};chrome.storage.onChanged.addListener(l);return()=>chrome.storage.onChanged.removeListener(l)},[]);
 const exportSnippets=()=>{const list=snippets.filter(s=>s.projectId===activeProject);download('devtoolkit-snippets.json',JSON.stringify({type:'devtoolkit-snippets',version:1,snippets:list},null,2));notify(`Exported ${list.length} snippet${list.length===1?'':'s'}`)};
 const importSnippets=()=>{const inp=document.createElement('input');inp.type='file';inp.accept='.json,application/json,.js,.css';inp.onchange=async()=>{const file=inp.files?.[0];if(!file)return;const text=await file.text();let list:any[]=[];
  if(/\.(js|css)$/i.test(file.name))list=[{name:file.name.replace(/\.(js|css)$/i,''),language:/\.css$/i.test(file.name)?'css':'javascript',code:text}];
  else{try{const j=JSON.parse(text);list=Array.isArray(j)?j:Array.isArray(j?.snippets)?j.snippets:[]}catch{notify('That file is not a DevToolkit snippets export.');return}}
  list=list.filter(s=>s&&typeof s.code==='string');for(const s of list)await put('snippets',{id:uid(),projectId:activeProject,name:String(s.name||'Imported snippet'),language:String(s.language||'javascript'),code:s.code,autoRun:Boolean(s.autoRun),urlPattern:s.urlPattern||'',description:s.description||'',updatedAt:now()});
  await refresh();notify(`Imported ${list.length} snippet${list.length===1?'':'s'}`)};inp.click()};
 const duplicateSnippet=async(s:Snippet)=>{await put('snippets',{...s,id:uid(),name:(s.name||'Untitled')+' copy',autoRun:false,updatedAt:now()});await refresh();notify('Snippet duplicated')};
 const addSnippetOld=async()=>{const name=await askInput('New snippet name','');if(!name?.trim())return;const code=await askInput('Snippet code','',true);if(code===null)return;const languageInput=await askInput('Programming language','javascript');if(languageInput===null)return;const language=languageInput.trim()||'javascript';await put('snippets',{id:uid(),projectId:activeProject,name,code,language,updatedAt:now()});await refresh()};
 const addWorkflow=async()=>{const name=await askInput('Name the new workflow','');if(!name?.trim())return;await put('workflows',{id:uid(),projectId:activeProject,environmentId:activeEnv?.id||'',name,steps:[],updatedAt:now()});await refresh()};
 const runFlow=async(w:Flow)=>{try{if(!w.steps?.length)throw new Error('This workflow has no recorded steps. Start recording and save browser actions first.');setWorkflowBusyId(w.id);const steps=w.steps.map((st:any)=>{if(st.action!=='fillProfile')return st;const p=profiles.find(x=>x.id===st.profileId);if(!p)throw new Error(`Workflow step “${st.label||'Fill form'}” uses a profile that no longer exists.`);const ds=p.datasets?.find(d=>d.id===st.datasetId);return {...st,label:st.label||p.name,fields:p.fields.filter(f=>f.included!==false).map(f=>({...f,...(ds?.values[f.id]||{})}))};});
  const result=await chrome.runtime.sendMessage({type:'RUN_WORKFLOW',workflow:{...w,steps},environment:activeEnv});if(!result?.ok)throw new Error(result?.error||'Workflow replay failed.');notify(`Workflow completed: ${w.steps.length} steps.`)}catch(e){notify(String(e))}finally{setWorkflowBusyId('')}};
 const startWorkflowRecording=async()=>{
  try{
   let workflow=flows.find(x=>x.id===recordingWorkflowId);
   if(!workflow){const name=await askInput('Name your recorded workflow','Costco Travel search');if(!name?.trim())return;workflow={id:uid(),projectId:activeProject,environmentId:activeEnv?.id||'',name,steps:[],updatedAt:now()};await put('workflows',workflow);await refresh();setRecordingWorkflowId(workflow.id);}
   const result=await sendToPage<{ok:boolean;recording?:boolean}>({type:'DEVTOOLKIT_ACTION',action:'record'});
   if(!result?.ok||!result.recording)throw new Error('The page did not start recording.');
   setWorkflowRecording(true);setRecordedSteps([]);notify('Recording browser actions. Interact with the webpage, then stop and save.');
  }catch(e){notify(String(e))}
 };
 const stopWorkflowRecording=async()=>{
  try{
   const result=await sendToPage<{ok:boolean;recording?:boolean}>({type:'DEVTOOLKIT_ACTION',action:'record'});
   if(!result?.ok||result.recording)throw new Error('Could not stop browser recording.');
   const data=await chrome.storage.local.get({recordingSteps:[]});
   const steps=Array.isArray(data.recordingSteps)?data.recordingSteps:[];
   const workflow=flows.find(x=>x.id===recordingWorkflowId);
   if(!workflow)throw new Error('Choose or create a workflow before recording.');
   const updated={...workflow,steps,updatedAt:now()};
   await put('workflows',updated);await refresh();setWorkflowRecording(false);setRecordedSteps(steps);
   notify(`Saved ${steps.length} recorded browser actions to ${workflow.name}.`);
  }catch(e){notify(String(e))}
 };
 const projectProfiles=profiles.filter(x=>x.projectId===activeProject);
 const activeProfileId=projectProfiles.some(x=>x.id===selectedProfileId)?selectedProfileId:(projectProfiles[0]?.id||'');
 const filteredProfiles=projectProfiles.filter(x=>x.id===activeProfileId&&x.name.toLowerCase().includes(query.toLowerCase()));
 const profileGroups=(p:InputProfile)=>Object.entries(p.fields.reduce<Record<string,InputField[]>>((groups,f)=>{const key=f.formId||'document-form';(groups[key]??=[]).push(f);return groups;},{}));
 const valueFor=(p:InputProfile,f:InputField)=>p.datasets?.find(d=>d.id===selectedDatasetIds[p.id])?.values[f.id]?.value??f.value;
 const checkedFor=(p:InputProfile,f:InputField)=>p.datasets?.find(d=>d.id===selectedDatasetIds[p.id])?.values[f.id]?.checked??f.checked;const filteredSnippets=snippets.filter(x=>x.projectId===activeProject&&(x.name+' '+x.code).toLowerCase().includes((snippetQuery||query).toLowerCase())&&(snippetLang==='all'||(snippetLang==='auto'?Boolean(x.autoRun):snippetLang==='css'?(x.language||'').toLowerCase()==='css':(x.language||'').toLowerCase()!=='css')));const projectSnippetCount=snippets.filter(x=>x.projectId===activeProject).length;const filteredFlows=flows.filter(x=>x.projectId===activeProject&&x.name.toLowerCase().includes(query.toLowerCase()));
 const title=page;
 const horizontal=useHorizontalLayout();
 return <div className={`app-frame ${dark?'dark':'light'}`}><FrameHeader/><div className={`${dark?'app dark':'app light'} ${sidebarCollapsed?'sidebar-collapsed':''} ${horizontal?'app-horizontal':''} density-wide`}>
 {horizontal&&<header className="hbar"><span className="brand-mark" title="DevToolkit">D</span><HScroll className="hnav"><nav aria-label="Tools" className="hnav-items">{nav.map(([name,Icon])=><button key={name} title={name} aria-current={page===name?'page':undefined} data-tool={toolKey(name)} className={page===name?'hnav-item active':'hnav-item'} onClick={()=>setPage(name)}><Icon size={14}/><span>{name.replace(' & API Tools','').replace(' Manager','').replace('Code Snippet Library','Snippets').replace('Project & Environment','Projects')}</span></button>)}</nav></HScroll><select className="hbar-select" value={activeProject} onChange={e=>setActiveProject(e.target.value)} title="Workspace">{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select><select className="hbar-select" value={activeEnv?.id||''} title="Environment" onChange={async e=>{if(project){await put('projects',{...project,activeEnvironmentId:e.target.value,updatedAt:now()});await refresh()}}}><option value="">No environment</option>{projectEnvs.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select><button className="icon-btn" title={`Switch to ${dark?'light':'dark'} theme`} onClick={()=>setDark(!dark)}>{dark?<Sun size={15}/>:<Moon size={15}/>}</button></header>}
 <aside className="sidebar" style={{width:sidebarCollapsed?48:sidebarWidth}}><div className="brand"><span className="brand-mark">D</span><div><b>DevToolkit</b>{APP_VERSION&&<small>v{APP_VERSION}</small>}</div><button className="icon-btn sidebar-toggle" title={sidebarCollapsed?"Expand navigation":"Collapse navigation"} onClick={()=>setSidebarCollapsed(!sidebarCollapsed)}>{sidebarCollapsed?<ChevronRight size={17}/>:<ChevronLeft size={17}/>}</button></div>
 <div className="workspace-switch"><label>Workspace</label><select value={activeProject} onChange={e=>setActiveProject(e.target.value)}>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select><button className="icon-btn" onClick={createProject} title="New project"><Plus size={16}/></button></div>
 <div className="workspace-switch"><label>Environment</label><select value={activeEnv?.id||''} onChange={async e=>{if(project){await put('projects',{...project,activeEnvironmentId:e.target.value,updatedAt:now()});await refresh()}}}><option value="">No environment</option>{projectEnvs.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select><button className="icon-btn" onClick={createEnv} title="Add environment"><Plus size={16}/></button></div>
 <div className="nav-search"><Search size={15}/><input ref={navSearchRef} value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')setQuery('');if(e.key==='Enter'){const first=nav.find(([n])=>n.toLowerCase().includes(query.toLowerCase()));if(first)setPage(first[0])}}} placeholder="Search tools" aria-label="Search tools"/><kbd>Ctrl K</kbd></div>
 <nav aria-label="Tools">{navGroups.map(([group,names])=>{const items=nav.filter(([n])=>names.includes(n)&&(!query||n.toLowerCase().includes(query.toLowerCase())));return items.length?<div className="nav-group" key={group}><div className="nav-group-label">{group}</div>{items.map(([name,Icon])=><button key={name} title={name} aria-current={page===name?'page':undefined} data-tool={toolKey(name)} className={page===name?'nav-item active':'nav-item'} onClick={()=>setPage(name)}><Icon size={15}/><span>{name}</span></button>)}</div>:null})}</nav>
 <div className="sidebar-bottom"><div className="privacy"><ShieldCheck size={16}/><span>Your data stays in this browser</span></div><button className="theme-toggle" type="button" title={`Switch to ${dark?'light':'dark'} theme`} aria-label={`Switch to ${dark?'light':'dark'} theme`} onClick={()=>setDark(!dark)}>{dark?<Sun size={15}/>:<Moon size={15}/>}<span>{dark?'Light theme':'Dark theme'}</span></button></div></aside>
 {!sidebarCollapsed&&<div className="sidebar-resize-handle" role="separator" aria-label="Resize navigation sidebar" title="Drag to resize navigation" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId)}} onPointerMove={e=>{if(e.buttons===1)setSidebarWidth(w=>Math.max(190,Math.min(300,w+e.movementX)))}}/>}
 <main key={dataRev} data-tool={toolKey(page)} className={`main ${['Elements','Change Tracker','Element Watcher'].includes(page)?'main-fill':''}`}><header className="topbar"><div><h1 title={title}>{title}</h1></div><div className="top-actions">{isExtension&&<PanelPlacement page={page} notify={notify}/>}<span className="env-pill"><i/> {activeEnv?.name||'No environment'}</span><PageDataButtons page={page} project={activeProject} projectName={projects.find(p=>p.id===activeProject)?.name||'this project'} notify={notify} onImported={async()=>{await refresh();setDataRev(v=>v+1)}}/></div></header><TargetStrip tab={tabInfo}/>
 {page==='Dashboard'&&<div className="dash">
  <section className="pane"><h3 className="pane-title">Start with this page</h3>
   <div className="action-list">{([['Pick an element','Hover and click to inspect it in Elements',MousePointer2,()=>sendToPage({type:'DEVTOOLKIT_ACTION',action:'pick'}).then(()=>{notify('Click an element on the page');setPage('Elements')}).catch(()=>notify('Reload the page, then try again'))],
    ['Fill a form','Fill the fields on this page from a saved profile',Braces,()=>setPage('Form & Data Manager')],
    ['Record a workflow','Capture clicks and typing, then replay them',Workflow,()=>setPage('Workflow Automation')],
    ['Watch network requests','See requests, payloads and responses',Network,()=>setPage('Network & API Tools')],
    ['Track my edits','Keep a list of the CSS and DOM changes you make',Activity,()=>setPage('Change Tracker')],
    ['See code changes','Reload CSS or skip the cache without losing the page',Eraser,()=>setPage('Cache & Reset')]] as any[]).map(([t,d,I,fn])=><button className="action-row" key={t} data-tool={toolKey(({'Pick an element':'Elements','Fill a form':'Form & Data Manager','Record a workflow':'Workflow Automation','Watch network requests':'Network & API Tools','Track my edits':'Change Tracker','See code changes':'Cache & Reset'} as any)[t]||'')} onClick={fn}><I size={16}/><span><b>{t}</b><small>{d}</small></span><ChevronRight size={14} className="action-go"/></button>)}</div>
  </section>
  <section className="pane"><h3 className="pane-title">In {project?.name||'this project'}</h3>
   <div className="count-row">{([['Profiles',profiles.filter(p=>p.projectId===activeProject).length,'Form & Data Manager'],['Workflows',filteredFlows.length,'Workflow Automation'],['Snippets',filteredSnippets.length,'Code Snippet Library'],['Projects',projects.length,'Project & Environment Manager']] as any[]).map(([l,v,p])=><button key={l} className="count" data-tool={toolKey(p)} onClick={()=>setPage(p)}><b>{v}</b><span>{l}</span></button>)}</div>
  </section>
 </div>}
 {page==='Project & Environment Manager'&&<ProjectEnvironmentManager projects={projects} environments={envs} activeProjectId={activeProject} onProjectChange={setActiveProject} onRefresh={refresh} notify={notify}/>}
 {page==='Form & Data Manager'&&<><div className="profile-selector-bar"><div><label className="field-label" htmlFor="active-input-profile">Selected input profile</label><select id="active-input-profile" value={activeProfileId} onChange={e=>setSelectedProfileId(e.target.value)}><option value="">Select a profile…</option>{projectProfiles.map(profile=><option key={profile.id} value={profile.id}>{profile.name}</option>)}</select></div><button className="primary" onClick={addProfile}><Plus size={15}/> New profile</button></div><div className="section-heading"><div><h3>Input profiles <Tip text="Detect fields, group them by form and manage reusable test-data sets. Click Detect fields, then the blue + beside each field you need; a green ✓ removes it. Switch fields Off to leave them out of autofill and validation."/></h3></div></div>{projectProfiles.length===0&&<div className="dt-empty-state"><Braces size={24}/><b>No input profiles yet</b><span>A profile stores values for a form so you can fill it again in one click. Create one, then use Detect fields to add the inputs on this page.</span></div>}
 
 {filteredProfiles.map(p=>{const activeSet=p.datasets?.find(d=>d.id===selectedDatasetIds[p.id]);const report=fillReports[p.id];return <div className="panel profile" key={p.id}>
  <div className="panel-head"><div><b>{p.name}</b><small>{p.fields.length} saved fields · {(p.datasets?.length||0)+1} data set(s)</small></div><div className="profile-head-actions"><button className="primary" onClick={()=>fillProfile(p)} disabled={!p.fields.length} title={p.fields.length?'Fill this page with the selected test data':'Detect fields first'}><Play size={14}/> Fill page</button>
   <MoreMenu label={`More actions for ${p.name}`} items={[['Run all data sets',()=>runAllDataSets(p),!p.fields.length||!(p.datasets?.length)||Boolean(suiteBusy[p.id])],['Delete profile',async()=>{if(window.confirm(`Delete the profile "${p.name}"?`)){await remove('profiles',p.id);refresh()}},false,true]]}/></div></div>
  <div className="profile-tools"><button className="tool-btn" onClick={()=>scanProfile(p)} title="Find the fields on this page"><ScanSearch size={14}/> Detect fields</button><button className="tool-btn" onClick={()=>generateTestData(p)} disabled={!p.fields.length} title="Make up realistic values for every field"><WandSparkles size={14}/> Generate data</button><button className="tool-btn" onClick={()=>runValidation(p)} disabled={!p.fields.length} title="Check the page's required fields and formats"><ShieldCheck size={14}/> Validate</button></div>
  <div className="dataset-toolbar"><label htmlFor={`ds-${p.id}`}>Test data</label><select id={`ds-${p.id}`} value={activeSet?.id||''} onChange={e=>setSelectedDatasetIds(x=>({...x,[p.id]:e.target.value}))}><option value="">Default values</option>{(p.datasets||[]).map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select><button className="icon-btn" onClick={()=>addDataSet(p)} title="Add a data set" aria-label="Add a data set"><Plus size={15}/></button><button className="icon-btn" onClick={()=>saveScenario(p)} disabled={!activeSet} title={activeSet?'Save the page values into this data set':'Choose a data set to save into'} aria-label="Save scenario"><Save size={15}/></button><button className="icon-btn danger-text" onClick={()=>void deleteDataSet(p)} disabled={!activeSet} title={activeSet?'Delete this data set':'Default values cannot be deleted'} aria-label="Delete data set"><Trash2 size={15}/></button></div>{suiteBusy[p.id]&&<div className="callout dismissible"><DismissButton/><Activity size={15}/>{suiteProgress[p.id]||"Test suite running…"}</div>}
  {p.fields.length===0?<div className="empty-fields"><ScanSearch size={22}/><b>No fields captured yet</b><span>Click Detect fields, capture only the controls you need, then turn fields On or Off to control autofill and validation.</span></div>:!expandedProfileIds[p.id]?<button className="saved-fields-summary" onClick={()=>setExpandedProfileIds(x=>({...x,[p.id]:true}))}><span><b>{p.fields.length} saved fields</b></span><span>Show fields <ChevronRight size={15}/></span></button>:<><button className="saved-fields-summary expanded" onClick={()=>setExpandedProfileIds(x=>({...x,[p.id]:false}))}><span><b>{p.fields.length} saved fields</b><small>Review and edit captured field details.</small></span><span>Hide fields <ChevronLeft size={15}/></span></button>{profileGroups(p).map(([groupId,fields])=><section className="form-group-card" key={groupId}><div className="form-group-heading"><b>{fields[0]?.formLabel||'Form fields'}</b><small>{fields.length} field(s) · {fields[0]?.formSelector||'Page fields'}</small></div><div className="captured-fields-head"><span>Use</span><span>Label</span><span>HTML name / selector</span><span>Value / state</span></div>{fields.map(f=><div className={`field-row captured-field-row ${f.included===false?'field-excluded':''}`} key={f.id}>
   <label className="field-include-toggle" title="Include this field in autofill and validation"><input type="checkbox" aria-label={`Include ${f.label} in tests`} checked={f.included!==false} onChange={async e=>{const next={...p,fields:p.fields.map(x=>x.id===f.id?{...x,included:e.target.checked}:x),updatedAt:now()};await put('profiles',next);await refresh()}}/><span>{f.included===false?'Off':'On'}</span></label>
   <input aria-label="Field label" title="Editable field label" value={f.label} onChange={async e=>{const next={...p,fields:p.fields.map(x=>x.id===f.id?{...x,label:e.target.value}:x),updatedAt:now()};await put('profiles',next);await refresh()}}/>
   <div className="field-identity"><span className="field-type">{f.type}</span>{f.required&&<span className="field-req">required</span>}{f.fieldName&&<code title={`name="${f.fieldName}"`}>{f.fieldName}</code>}{f.selector&&f.selector!=='#'+f.fieldName&&<code className="field-sel" title={f.selector}>{f.selector}</code>}</div>
   {(f.type==='checkbox'||f.type==='radio'||f.type==='custom-checkbox'||f.type==='custom-switch')?<label className="captured-check"><input type="checkbox" aria-label={`${f.label} checked state`} checked={Boolean(checkedFor(p,f))} onChange={e=>void updateProfileField(p,f,{checked:e.target.checked,value:e.target.checked?(f.value||'on'):''})}/><span>{checkedFor(p,f)?'Checked':'Unchecked'}</span></label>:((f.type==='select'||f.type==='radio-group'||f.type==='custom-radio-group'||f.type==='custom-select')&&f.options?.length)?<select aria-label={`${f.label} value`} value={valueFor(p,f)} onChange={e=>void updateProfileField(p,f,{value:e.target.value})}><option value="">Choose…</option>{f.options.map(o=><option key={`${o.value}-${o.label}`} value={o.value}>{o.label}</option>)}</select>:<input aria-label="Value to fill" title="Value to fill on the webpage" type={['date','datetime-local','month','time','week'].includes(f.type)?f.type:'text'} value={valueFor(p,f)} onChange={e=>void updateProfileField(p,f,{value:e.target.value})}/>}
   <div className="field-actions"><button className="icon-btn" title="Copy value" aria-label="Copy value" onClick={()=>navigator.clipboard.writeText(valueFor(p,f))}><Copy size={14}/></button><button className="icon-btn" title="Remove field" aria-label="Remove field" onClick={async()=>{const next={...p,fields:p.fields.filter(x=>x.id!==f.id),datasets:(p.datasets||[]).map(d=>{const values={...d.values};delete values[f.id];return {...d,values}}),updatedAt:now()};await put('profiles',next);await refresh()}}><Trash2 size={14}/></button></div>
  </div>)}</section>)}</>}
  {validationReports[p.id]&&<section className="autofill-report"><div className="panel-head"><div><b>Validation results</b><small>{validationReports[p.id].passed} passed · {validationReports[p.id].failed} failed · {validationReports[p.id].skipped} skipped</small></div><button className="icon-btn" onClick={()=>setValidationReports(x=>{const n={...x};delete n[p.id];return n})}>×</button></div>{validationReports[p.id].results.map((r,i)=><div className="autofill-report-row" key={r.id||i}><span className={`report-dot ${r.status==='passed'?'success':r.status==='failed'?'failed':''}`}></span><div className="grow"><b>{r.name} · {r.fieldLabel||'Profile'}</b><small>{r.details}</small></div><strong className={r.status==='passed'?'status-good':r.status==='failed'?'status-bad':'muted'}>{r.status}</strong></div>)}</section>}
  {(p.scenarios||[]).length>0&&<section className="autofill-report"><div className="panel-head"><div><b>Reusable test scenarios</b><small>{p.scenarios!.length} saved scenario(s)</small></div></div>{p.scenarios!.map(sc=><div className="list-row" key={sc.id}><div className="grow"><b>{sc.name}</b><small>{p.datasets?.find(d=>d.id===sc.datasetId)?.name||'Missing dataset'}</small></div><button className="secondary" onClick={()=>runScenario(p,sc)} disabled={Boolean(suiteBusy[p.id])}><Play size={13}/> Run scenario</button><button className="icon-btn" title="Delete scenario" onClick={async()=>{await put('profiles',{...p,scenarios:p.scenarios!.filter(x=>x.id!==sc.id),updatedAt:now()});await refresh()}}><Trash2 size={13}/></button></div>)}</section>}
  {(p.testRuns||[]).length>0&&<section className="autofill-report"><div className="panel-head"><div><b>Test run history</b><small>Latest {p.testRuns!.length} run(s) retained</small></div></div>{p.testRuns!.map(run=><div className="autofill-report-row" key={run.id}><span className={`report-dot ${run.results.some(r=>r.status==='failed')?'failed':'success'}`}></span><div className="grow"><b>{new Date(run.startedAt).toLocaleString()}</b><small>{run.datasetReports.map(d=>`${d.datasetName}: ${d.done} filled, ${d.failed} fill failures`).join(' · ')}</small>{run.screenshotDataUrl&&<a href={run.screenshotDataUrl} download={`devtoolkit-failure-${run.id}.png`}>Download failure screenshot</a>}</div><button className="secondary" onClick={()=>exportTestReport(p,run,'html')}><Download size={13}/> HTML</button><button className="secondary" onClick={()=>exportTestReport(p,run,'pdf')}><FileCode2 size={13}/> PDF</button></div>)}</section>}
  {report&&<section className="autofill-report"><div className="panel-head"><div><b>Autofill execution report</b><small>{report.done} filled{(report as any).warned?` · ${(report as any).warned} with warnings`:''} · {report.failed} failed</small></div><button className="icon-btn" onClick={()=>setFillReports(x=>{const n={...x};delete n[p.id];return n})} title="Dismiss report">×</button></div><div className="report-summary"><span className="status-good">{report.done} successful</span><span className={report.failed?'status-bad':''}>{report.failed} failed</span></div>{report.report.map((r,i)=><div className="autofill-report-row" key={`${r.selector}-${i}`}><span className={`report-dot ${r.status==='success'?'success':r.status==='warning'?'warning':'failed'}`}></span><div className="grow"><b>{r.label}</b><small>{r.formLabel||'Form field'} · {r.selector}</small>{r.reason&&<p className={r.status==='warning'?'report-warning':r.status==='success'?'report-note':''}>{r.reason}</p>}</div><strong className={r.status==='success'?'status-good':r.status==='warning'?'status-warn':'status-bad'}>{r.status==='success'?'Filled':r.status==='warning'?'Filled (typed)':'Failed'}</strong></div>)}</section>}
 </div>})}</>}
 {page==='Developer Utilities'&&<Utilities notify={notify}/>}
 {page==='Code Snippet Library'&&<><div className="snippet-toolbar"><label className="snippet-search"><Search size={14}/><input value={snippetQuery} onChange={e=>setSnippetQuery(e.target.value)} placeholder="Find a snippet" aria-label="Find a snippet"/></label><div className="seg" role="group" aria-label="Language">{([['all','All'],['js','JavaScript'],['css','CSS'],['auto','Auto-run']] as const).map(([k,l])=><button key={k} className={snippetLang===k?'on':''} aria-pressed={snippetLang===k} onClick={()=>setSnippetLang(k)}>{l}</button>)}</div><button className="icon-btn" title="Import snippets (.json export, or a .js / .css file)" aria-label="Import snippets" onClick={importSnippets}><Upload size={15}/></button><button className="icon-btn" title="Export this project's snippets" aria-label="Export snippets" disabled={!projectSnippetCount} onClick={exportSnippets}><Download size={15}/></button><button className="primary" onClick={()=>void addSnippet()}><Plus size={15}/> New snippet</button></div>
 {projectSnippetCount>0&&filteredSnippets.length===0&&<p className="muted snippet-nomatch">No snippets match. <button className="link-btn" onClick={()=>{setSnippetQuery('');setSnippetLang('all')}}>Show all</button></p>}{projectSnippetCount===0&&<div className="dt-empty-state"><Code2 size={24}/><b>No snippets yet</b><span>Save JavaScript or CSS you use often, then run it on any page with one click.</span></div>}{filteredSnippets.map(s=><SnippetCard key={s.id} startEditing={s.id===newSnippetId||!s.code} snippet={s} tab={tabInfo} notify={notify} lastAuto={autoLog.find(l=>l.id===s.id)} onDuplicate={()=>void duplicateSnippet(s)} onSave={async x=>{await put('snippets',{...x,updatedAt:now()});refresh()}} onDelete={async()=>{if(!s.code&&!s.name||window.confirm(`Delete the snippet "${s.name||'Untitled'}"?`)){await remove('snippets',s.id);refresh()}}}/>)}</>}
 {page==='Workflow Automation'&&<><div className="section-heading"><div><h3>Browser workflows <Tip text="Record real browser interactions and replay them in sequence."/></h3></div><button className="primary" onClick={addWorkflow}><Plus size={15}/> New workflow</button></div><section className="panel workflow-recorder"><div className="workflow-recorder-head"><div><b>Record a browser workflow</b><Tip text="Start recording, interact with the active website, then stop and save the steps to a workflow. Clicks, typing and selections are captured, also across page navigation. Keep DevToolkit open while recording."/></div><span className={`recording-indicator ${workflowRecording?'active':''}`}>{workflowRecording?'● Recording':'Ready'}</span></div><div className="workflow-recorder-controls"><select value={recordingWorkflowId} onChange={e=>setRecordingWorkflowId(e.target.value)} disabled={workflowRecording}><option value="">Select workflow to record into…</option>{filteredFlows.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select>{!workflowRecording?<button className="primary" onClick={()=>void startWorkflowRecording()}><span className="record-dot"/> Start recording</button>:<button className="secondary" onClick={()=>void stopWorkflowRecording()}><SquareStop size={14}/> Stop & save steps</button>}</div>{workflowRunState&&<div className={`workflow-run-status dismissible ${workflowRunState.status||'running'}`}>{workflowRunState.status!=='running'&&<DismissButton id={`run-${workflowRunState.workflowId||''}-${workflowRunState.completedAt||workflowRunState.failedAt||''}`}/>}<b>Last workflow run: {workflowRunState.status==='completed-with-warnings'?'completed with warnings':workflowRunState.status||'running'}</b><span>{workflowRunState.status==='failed'?workflowRunState.error:String(workflowRunState.status||'').startsWith('completed')?`${workflowRunState.stepCount||0} steps completed${workflowRunState.warnings?.length?`\n${workflowRunState.warnings.join('\n')}`:''}`:`Executing step ${(workflowRunState.index||0)+1} of ${(workflowRunState.steps||[]).length}`}</span></div>}{recordedSteps.length>0&&<div className="workflow-recorded-summary dismissible"><DismissButton id={`rec-${recordedSteps.length}-${(recordedSteps[0] as any)?.id||''}-${(recordedSteps.at(-1) as any)?.id||''}`}/><b>Latest recording · {recordedSteps.length} steps</b><span>{recordedSteps.slice(0,5).map((step:any,i)=>`${i+1}. ${step.action} · ${step.selector}`).join('  |  ')}{recordedSteps.length>5?' …':''}</span></div>}</section>{filteredFlows.length===0&&<div className="dt-empty-state"><Workflow size={24}/><b>No workflows yet</b><span>Create a workflow, select it above, then click Start recording and use the page as you normally would.</span></div>}{filteredFlows.map(w=><WorkflowItem run={workflowRunState} key={w.id} workflow={w} profiles={projectProfiles} busy={Boolean(workflowBusyId)} running={workflowBusyId===w.id} notify={notify} onRun={()=>void runFlow(w)} onSave={async next=>{await put('workflows',next);await refresh()}} onDelete={async()=>{if(!window.confirm(`Delete workflow “${w.name}”?`))return;await remove('workflows',w.id);if(recordingWorkflowId===w.id)setRecordingWorkflowId('');refresh()}}/>)}</>}
 {page==='Elements'&&<DomEditor notify={notify}/>}
 {page==='Change Tracker'&&<ChangeTracker changes={changes} refresh={refresh}/>}
 {page==='Element Watcher'&&<ElementWatcher notify={notify} openElements={()=>setPage('Elements')}/>}
 {page==='Browser Data Manager'&&<BrowserData/>}
 {page==='Network & API Tools'&&<NetworkTools notify={notify} environment={activeEnv}/>}
 {page==='Site Controls'&&<SiteControls notify={notify} tab={tabInfo}/>}{page==='Cache & Reset'&&<CacheReset notify={notify} tab={tabInfo}/>}{page==='Settings'&&<FullBackupPanel notify={notify} onImported={async()=>{await refresh();setDataRev(v=>v+1)}}/>}{page==='Settings'&&<TestModePanel notify={notify}/>}
 {page==='Settings'&&<div className="panel"><h3>Privacy & permissions</h3><p>DevToolkit stores project data in IndexedDB and Chrome local storage. It does not send page content to a server.</p><p>Requests you send from the API request runner go directly to the address you enter.</p></div>}
 </main>{workspaceDialog&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)finishInput(null)}}><section className="modal workspace-dialog" role="dialog" aria-modal="true" aria-labelledby="workspace-dialog-title"><div className="modal-heading"><div><b id="workspace-dialog-title">{workspaceDialog.title}</b></div><button className="icon-btn" onClick={()=>finishInput(null)} aria-label="Close"><X size={15}/></button></div>{workspaceDialog.multiline?<textarea autoFocus rows={10} value={workspaceDialog.value} onChange={e=>setWorkspaceDialog(x=>x?{...x,value:e.target.value}:x)} onKeyDown={e=>{if(e.key==="Escape")finishInput(null)}} aria-labelledby="workspace-dialog-title"/>:<input autoFocus value={workspaceDialog.value} onChange={e=>setWorkspaceDialog(x=>x?{...x,value:e.target.value}:x)} onKeyDown={e=>{if(e.key==="Enter"&&(workspaceDialog.value.trim()||/optional/.test(workspaceDialog.title)))finishInput(workspaceDialog.value);if(e.key==="Escape")finishInput(null)}} aria-labelledby="workspace-dialog-title"/>}<div className="modal-actions"><button className="secondary" onClick={()=>finishInput(null)}>Cancel</button><button className="primary" disabled={!workspaceDialog.value.trim()&&!/optional/.test(workspaceDialog.title)} onClick={()=>finishInput(workspaceDialog.value)}>Save</button></div></section></div>}{profileModalOpen&&<div className="modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setProfileModalOpen(false)}}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="profile-modal-title"><div className="modal-heading"><div><b id="profile-modal-title">Create input profile</b><small>Give this reusable form-data profile a name.</small></div><button className="icon-btn" onClick={()=>setProfileModalOpen(false)} aria-label="Close"><X size={15}/></button></div><label className="field-label" htmlFor="profile-name">Profile name</label><input id="profile-name" autoFocus value={profileName} onChange={e=>setProfileName(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')void saveProfile();if(e.key==='Escape')setProfileModalOpen(false)}} placeholder="e.g. VP Booking Test"/><div className="modal-actions"><button className="secondary" onClick={()=>setProfileModalOpen(false)}>Cancel</button><button className="primary" onClick={()=>void saveProfile()}>Create profile</button></div></section></div>}{toast&&<div className="toast">{toast}</div>}</div></div>
}
function ProjectEnvironmentManager({projects,environments,activeProjectId,onProjectChange,onRefresh,notify}:{projects:Project[];environments:Environment[];activeProjectId:string;onProjectChange:(id:string)=>void;onRefresh:()=>Promise<void>;notify:(s:string)=>void}){
 const [mode,setMode]=useState<'project'|'environment'|null>(null);
 const [editingId,setEditingId]=useState('');
 const [name,setName]=useState('');const [description,setDescription]=useState('');
 const [baseUrl,setBaseUrl]=useState('');const [apiBaseUrl,setApiBaseUrl]=useState('');
 const [variablesText,setVariablesText]=useState('{}');const [headersText,setHeadersText]=useState('{}');
 const [authType,setAuthType]=useState<'none'|'bearer'|'basic'|'custom'>('none');const [authToken,setAuthToken]=useState('');const [notes,setNotes]=useState('');
 const [saving,setSaving]=useState(false);const [deleteTarget,setDeleteTarget]=useState<{kind:'project'|'environment';id:string;name:string}|null>(null);
 const selectedProject=projects.find(p=>p.id===activeProjectId)||projects[0];
 const projectEnvironments=environments.filter(e=>e.projectId===selectedProject?.id);
 const activeEnvironment=projectEnvironments.find(e=>e.id===selectedProject?.activeEnvironmentId)||projectEnvironments[0];
 const reset=()=>{setMode(null);setEditingId('');setName('');setDescription('');setBaseUrl('');setApiBaseUrl('');setVariablesText('{}');setHeadersText('{}');setAuthType('none');setAuthToken('');setNotes('')};
 const openProject=(p?:Project)=>{setEditingId(p?.id||'');setName(p?.name||'');setDescription(p?.description||'');setMode('project')};
 const openEnvironment=(e?:Environment)=>{setEditingId(e?.id||'');setName(e?.name||'');setBaseUrl(e?.baseUrl||'');setApiBaseUrl(e?.apiBaseUrl||e?.baseUrl||'');setVariablesText(JSON.stringify(e?.variables||{},null,2));setHeadersText(JSON.stringify(e?.headers||{},null,2));setAuthType(e?.authType||'none');setAuthToken(e?.authToken||'');setNotes(e?.notes||'');setMode('environment')};
 const save=async()=>{
  if(!name.trim()){notify('Enter a name before saving.');return;}setSaving(true);
  try{
   if(mode==='project'){
    if(editingId){const old=projects.find(p=>p.id===editingId);if(!old)throw new Error('Project no longer exists.');await put('projects',{...old,name:name.trim(),description:description.trim(),updatedAt:Date.now()});}
    else{const project:Project={id:uid(),name:name.trim(),description:description.trim(),createdAt:Date.now(),updatedAt:Date.now(),activeEnvironmentId:''};await put('projects',project);onProjectChange(project.id);}
   }else if(mode==='environment'){
    let parsedVariables:Record<string,string>;let parsedHeaders:Record<string,string>;
    try{const v=JSON.parse(variablesText||'{}');if(!v||Array.isArray(v)||typeof v!=='object')throw new Error();parsedVariables=Object.fromEntries(Object.entries(v).map(([k,val])=>[k,String(val)]));}catch{throw new Error('Environment variables must be a valid JSON object.');}
    try{const h=JSON.parse(headersText||'{}');if(!h||Array.isArray(h)||typeof h!=='object')throw new Error();parsedHeaders=Object.fromEntries(Object.entries(h).map(([k,val])=>[k,String(val)]));}catch{throw new Error('Custom headers must be a valid JSON object.');}
    let parsedBase:URL;try{parsedBase=new URL(baseUrl.trim());if(!['http:','https:'].includes(parsedBase.protocol))throw new Error();}catch{throw new Error('Enter a valid HTTP or HTTPS application URL.');}
    const api=(apiBaseUrl.trim()||baseUrl.trim());try{const u=new URL(api);if(!['http:','https:'].includes(u.protocol))throw new Error();}catch{throw new Error('Enter a valid HTTP or HTTPS API base URL.');}
    if(!selectedProject)throw new Error('Create or select a project first.');
    const env:Environment={id:editingId||uid(),projectId:selectedProject.id,name:name.trim(),baseUrl:parsedBase.toString().replace(/\/$/,''),apiBaseUrl:api.replace(/\/$/,''),variables:parsedVariables,headers:parsedHeaders,authType,authToken:authType==='none'?'':authToken,notes:notes.trim()};
    await put('environments',env);
    if(!selectedProject.activeEnvironmentId||selectedProject.activeEnvironmentId===editingId||!editingId)await put('projects',{...selectedProject,activeEnvironmentId:env.id,updatedAt:Date.now()});
   }
   await onRefresh();reset();notify(mode==='project'?'Project saved.':'Environment saved.');
  }catch(error){notify(String(error instanceof Error?error.message:error));}finally{setSaving(false)}
 };
 const setActive=async(id:string)=>{if(!selectedProject)return;await put('projects',{...selectedProject,activeEnvironmentId:id,updatedAt:Date.now()});await onRefresh();notify('Active environment updated.');};
 const removeTarget=async()=>{if(!deleteTarget)return;const target=deleteTarget;
  if(target.kind==='environment'){
   await remove('environments',target.id);
   if(selectedProject?.activeEnvironmentId===target.id){const fallback=projectEnvironments.find(e=>e.id!==target.id);await put('projects',{...selectedProject,activeEnvironmentId:fallback?.id||'',updatedAt:Date.now()});}
  }else{
   const projectId=target.id;const [envs,profiles,snippets,workflows]=await Promise.all([all<Environment>('environments'),all<InputProfile>('profiles'),all<Snippet>('snippets'),all<Flow>('workflows')]);
   await Promise.all([remove('projects',projectId),...envs.filter(x=>x.projectId===projectId).map(x=>remove('environments',x.id)),...profiles.filter(x=>x.projectId===projectId).map(x=>remove('profiles',x.id)),...snippets.filter(x=>x.projectId===projectId).map(x=>remove('snippets',x.id)),...workflows.filter(x=>x.projectId===projectId).map(x=>remove('workflows',x.id))]);
   if(activeProjectId===projectId){const fallback=projects.find(x=>x.id!==projectId);if(fallback)onProjectChange(fallback.id);}
  }
  setDeleteTarget(null);await onRefresh();notify(`${target.kind==='project'?'Project':'Environment'} deleted.`);
 };
 return <div className="project-manager">
  <section className="project-manager-hero"><div><h2>Projects and environments</h2><Tip text="Organize projects, switch between deployment environments and reuse environment-specific endpoints, variables and headers across DevToolkit."/></div><div className="project-manager-actions"><button className="secondary" onClick={()=>openProject()}><Plus size={15}/> New project</button></div></section>
  <div className="project-manager-stats"><div><small>Projects</small><b>{projects.length}</b></div><div><small>Environments</small><b>{environments.length}</b></div><div><small>Selected project</small><b>{selectedProject?.name||'None'}</b></div><div><small>Active environment</small><b>{activeEnvironment?.name||'Not set'}</b></div></div>
  <div className="project-manager-layout"><section className="panel project-list-panel"><div className="panel-head"><div><b>Projects</b><small>Choose a project to manage its environments.</small></div></div>
   {projects.map(p=><div className={`project-card ${p.id===selectedProject?.id?'selected':''}`} key={p.id}><button className="project-card-main" onClick={()=>onProjectChange(p.id)}><FolderKanban size={18}/><span><b>{p.name}</b><small>{environments.filter(e=>e.projectId===p.id).length} environments · Updated {new Date(p.updatedAt).toLocaleDateString()}</small>{p.description&&<small className="project-description">{p.description}</small>}</span>{p.id===selectedProject?.id&&<span className="project-current">Selected</span>}</button><div className="project-card-actions"><button className="icon-btn" title="Edit project" onClick={()=>openProject(p)}><FileCode2 size={14}/></button>{projects.length>1&&<button className="icon-btn danger-text" title="Delete project and its project-specific profiles, workflows, snippets and environments" onClick={()=>setDeleteTarget({kind:'project',id:p.id,name:p.name})}><Trash2 size={14}/></button>}</div></div>)}
  </section><section className="project-environments"><div className="section-heading project-env-heading"><div><h3>{selectedProject?`${selectedProject.name} environments`:'Environments'}</h3><Tip text="Environment settings are shared with API tools and workflow automation."/></div><button className="primary" disabled={!selectedProject} onClick={()=>openEnvironment()}><Plus size={14}/> Add environment</button></div>
   {!selectedProject?<div className="panel project-empty">Create a project to start configuring environments.</div>:!projectEnvironments.length?<div className="panel project-empty"><Globe size={25}/><b>No environments configured</b><span>Add DEV, QA, staging or production endpoints for this project.</span><button className="primary" onClick={()=>openEnvironment()}><Plus size={14}/> Add first environment</button></div>:projectEnvironments.map(e=><article className={`environment-card ${activeEnvironment?.id===e.id?'active':''}`} key={e.id}><div className="environment-card-head"><div className="environment-title"><span className="environment-icon"><Globe size={17}/></span><div><b>{e.name}</b><small>{e.baseUrl}</small></div></div><div className="environment-actions">{activeEnvironment?.id===e.id?<span className="active-environment-tag">Active</span>:<button className="secondary" onClick={()=>void setActive(e.id)}>Set active</button>}<button className="icon-btn" title="Open application" onClick={()=>chrome.tabs.create({url:e.baseUrl})}><ChevronRight size={16}/></button><button className="icon-btn" title="Edit environment" onClick={()=>openEnvironment(e)}><FileCode2 size={14}/></button><button className="icon-btn danger-text" title="Delete environment" onClick={()=>setDeleteTarget({kind:'environment',id:e.id,name:e.name})}><Trash2 size={14}/></button></div></div>
    <div className="environment-endpoints"><div><small>APPLICATION URL</small><code>{e.baseUrl}</code></div><div><small>API BASE URL</small><code>{e.apiBaseUrl||e.baseUrl}</code></div></div>
    <div className="environment-meta"><span>{Object.keys(e.variables||{}).length} variables</span><span>{Object.keys(e.headers||{}).length} custom headers</span><span>Auth: {e.authType||'none'}</span></div>{e.notes&&<p className="environment-notes">{e.notes}</p>}
   </article>)}
  </section></div>

  {mode&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)reset()}}><section className="modal project-editor-modal" role="dialog" aria-modal="true"><div className="modal-heading"><div><b>{editingId?'Edit':'Create'} {mode==='project'?'project':'environment'}</b><small>{mode==='project'?'Project identity and workspace description.':'Endpoints and request configuration for this environment.'}</small></div><button className="icon-btn" onClick={reset} aria-label="Close"><X size={15}/></button></div>
   <label className="field-label">{mode==='project'?'Project name':'Environment name'}</label><input autoFocus value={name} onChange={e=>setName(e.target.value)} placeholder={mode==='project'?'e.g. Costco Travel':'e.g. QA1'}/>
   {mode==='project'?<><label className="field-label">Description</label><textarea rows={3} value={description} onChange={e=>setDescription(e.target.value)} placeholder="What are you building or testing?"/></>:<>
    <label className="field-label">Application base URL</label><input value={baseUrl} onChange={e=>setBaseUrl(e.target.value)} placeholder="https://qa1.example.com"/>
    <label className="field-label">API base URL</label><input value={apiBaseUrl} onChange={e=>setApiBaseUrl(e.target.value)} placeholder="https://api-qa1.example.com"/>
    <label className="field-label">Environment variables (JSON object)</label><textarea rows={4} spellCheck={false} value={variablesText} onChange={e=>setVariablesText(e.target.value)} placeholder={'{\n  "DOMAIN_CODE": "USA"\n}'}/>
    <label className="field-label">Custom request headers (JSON object)</label><textarea rows={3} spellCheck={false} value={headersText} onChange={e=>setHeadersText(e.target.value)} placeholder={'{\n  "X-Environment": "QA1"\n}'}/>
    <label className="field-label">Authentication type</label><select value={authType} onChange={e=>setAuthType(e.target.value as any)}><option value="none">None</option><option value="bearer">Bearer token</option><option value="basic">Basic / credential string</option><option value="custom">Custom</option></select>
    {authType!=='none'&&<><label className="field-label">Credential / token</label><input type="password" autoComplete="new-password" value={authToken} onChange={e=>setAuthToken(e.target.value)} placeholder="Stored locally; never display in page UI"/></>}
    <label className="field-label">Notes</label><textarea rows={2} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Optional environment notes"/>
    <p className="muted dismissible"><DismissButton id="note-credentials"/>Credentials and environment configuration are stored in local extension storage. Do not use a shared browser profile for secrets.</p>
   </>}
   <div className="modal-actions"><button className="secondary" onClick={reset}>Cancel</button><button className="primary" disabled={saving||!name.trim()} onClick={()=>void save()}>{saving?'Saving…':'Save changes'}</button></div>
  </section></div>}
  {deleteTarget&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setDeleteTarget(null)}}><section className="modal" role="dialog" aria-modal="true"><div className="modal-heading"><div><b>Delete {deleteTarget.kind}?</b><small>{deleteTarget.name}</small></div><button className="icon-btn" onClick={()=>setDeleteTarget(null)}>×</button></div><p className="muted">{deleteTarget.kind==='project'?'This also deletes its environments, input profiles, workflows and snippets. This cannot be undone.':'This removes the environment configuration. Existing profiles and workflows are kept.'}</p><div className="modal-actions"><button className="secondary" onClick={()=>setDeleteTarget(null)}>Cancel</button><button className="primary danger-button" onClick={()=>void removeTarget()}>Delete</button></div></section></div>}
 </div>;
}

function Utilities({notify}:{notify:(s:string)=>void}){
 const [tool,setTool]=useState('UUID Generator'),[input,setInput]=useState(''),[output,setOutput]=useState(''),[search,setSearch]=useState(''),[regexSample,setRegexSample]=useState(''),[category,setCategory]=useState('Generators');
 const descriptions:Record<string,string>={
  'UUID Generator':'Create a unique RFC 4122 identifier.','Bulk UUID Generator':'Generate up to 500 identifiers in one operation.',
  'JSON Formatter':'Format JSON with readable indentation.','JSON Validator':'Check JSON syntax and report parse errors.',
  'JSON Minifier':'Remove unnecessary JSON whitespace.','Base64 Encoder / Decoder':'Encode text or decode Base64 input.',
  'URL Encoder / Decoder':'Safely encode or decode URL components.','Timestamp Converter':'Convert Unix timestamps and date strings.',
  'Regex Tester':'Test a regular expression against sample text.','JWT Decoder':'Inspect JWT header and payload locally.',
  'SHA-256 Hash':'Calculate a SHA-256 digest in this browser.','Random Data Generator':'Create sample names, emails and identifiers.',
  'Lorem Ipsum':'Generate placeholder copy for layouts.','Case Converter':'Convert text between common naming styles.'
 };
 const categories=[{name:'Data & JSON',items:['JSON Formatter','JSON Validator','JSON Minifier']},{name:'Encoding & Security',items:['Base64 Encoder / Decoder','URL Encoder / Decoder','JWT Decoder','SHA-256 Hash']},{name:'Generators',items:['UUID Generator','Bulk UUID Generator','Random Data Generator','Lorem Ipsum']},{name:'Developer helpers',items:['Timestamp Converter','Regex Tester','Case Converter']}];
 const tools=categories.flatMap(x=>x.items);
 const run=async()=>{try{let o='';switch(tool){
  case'UUID Generator':o=crypto.randomUUID();break;
  case'Bulk UUID Generator':o=Array.from({length:Math.min(500,Math.max(1,Number(input)||10))},()=>crypto.randomUUID()).join('\n');break;
  case'JSON Formatter':o=JSON.stringify(JSON.parse(input),null,2);break;
  case'JSON Validator':JSON.parse(input);o='Valid JSON — syntax check passed.';break;
  case'JSON Minifier':o=JSON.stringify(JSON.parse(input));break;
  case'Base64 Encoder / Decoder':o=input.startsWith('decode:')?decodeURIComponent(escape(atob(input.slice(7)))):btoa(unescape(encodeURIComponent(input)));break;
  case'URL Encoder / Decoder':o=input.startsWith('decode:')?decodeURIComponent(input.slice(7)):encodeURIComponent(input);break;
  case'Timestamp Converter':{const n=Number(input);const d=/^\d{10,13}$/.test(input)?new Date(input.length===10?n*1000:n):new Date(input);if(Number.isNaN(d.getTime()))throw new Error('Enter a valid Unix timestamp or date string.');o=JSON.stringify({iso:d.toISOString(),local:d.toLocaleString(),unixSeconds:Math.floor(d.getTime()/1000),unixMilliseconds:d.getTime()},null,2);break;}
  case'Regex Tester':{const [pattern,flags='']=input.split('\n');if(!pattern)throw new Error('Enter a regular expression.');const re=new RegExp(pattern,flags.includes('g')?flags:flags+'g');const matches=[...regexSample.matchAll(re)].map(x=>x[0]);o=matches.length?matches.join('\n'):'No matches';break;}
  case'JWT Decoder':{const parts=input.trim().split('.');if(parts.length<2)throw new Error('JWT must contain a header and payload.');const decode=(v:string)=>JSON.parse(decodeURIComponent(Array.from(atob(v.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(v.length/4)*4,'='))).map(c=>'%'+c.charCodeAt(0).toString(16).padStart(2,'0')).join('')));o=JSON.stringify({header:decode(parts[0]),payload:decode(parts[1]),signaturePresent:Boolean(parts[2])},null,2);break;}
  case'SHA-256 Hash':o=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(input)))).map(x=>x.toString(16).padStart(2,'0')).join('');break;
  case'Random Data Generator':o=Array.from({length:10},()=>({name:['Alex','Jordan','Taylor','Morgan'][Math.floor(Math.random()*4)],email:crypto.randomUUID().slice(0,8)+'@example.test',id:crypto.randomUUID()})).map(x=>JSON.stringify(x)).join('\n');break;
  case'Lorem Ipsum':o='Lorem ipsum dolor sit amet, consectetur adipiscing elit. '.repeat(8).trim();break;
  case'Case Converter':o=input.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[_-]+/g,' ').toLowerCase().replace(/\b\w/g,c=>c.toUpperCase());break;
 }setOutput(o)}catch(e){setOutput('Error: '+String(e))}};
 const filtered=tools.filter(x=>x.toLowerCase().includes(search.toLowerCase()));
 const selectedCategory=categories.find(x=>x.name===category)||categories[0];
 const categoryTools=selectedCategory.items.filter(x=>filtered.includes(x));
 return <div className="utilities-page">
    <div className="utilities-browser">
   <div className="utilities-catalog"><div className="utilities-search"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder={`Find one of ${tools.length} utilities`} aria-label="Find a utility"/><Tip text="Everyday formatting, encoding, validation and generation tools. Processing runs locally in this browser."/></div>
    <div className="utilities-pickers"><div>
    <label className="field-label" htmlFor="utility-category">Category</label><select id="utility-category" value={category} onChange={e=>{const nextCategory=e.target.value;setCategory(nextCategory);const first=categories.find(c=>c.name===nextCategory)?.items[0];if(first){setTool(first);setOutput('');setInput('')}}}>{categories.map(cat=><option key={cat.name} value={cat.name}>{cat.name}</option>)}</select></div>
    <div><label className="field-label" htmlFor="utility-select">Utility</label><select id="utility-select" value={categoryTools.includes(tool)?tool:(categoryTools[0]||'')} onChange={e=>{setTool(e.target.value);setOutput('');setInput('');setRegexSample('')}}>{categoryTools.map(t=><option key={t} value={t}>{t}</option>)}</select></div></div>
    {!categoryTools.length&&<p className="muted">No utilities match this search in the selected category.</p>}
   </div>
   <section className="panel utility-workbench"><div className="utility-workbench-head"><div><h3>{tool}</h3><p>{descriptions[tool]}</p></div><button className="secondary" onClick={()=>{setInput('');setOutput('');setRegexSample('')}}><RefreshCw size={14}/> Reset</button></div>
    {tool!=='UUID Generator'&&tool!=='Lorem Ipsum'&&<><label className="field-label">{tool==='Bulk UUID Generator'?'Quantity':tool==='Regex Tester'?'Pattern and flags (separate lines)':'Input'}</label>{tool==='Bulk UUID Generator'?<input className="utility-input" type="number" min="1" max="500" value={input||'10'} onChange={e=>setInput(e.target.value)} placeholder="Number of UUIDs (1–500)"/>:<textarea className="utility-input" value={input} onChange={e=>setInput(e.target.value)} placeholder={tool.includes('JSON')?'Paste JSON here…':tool==='Regex Tester'?'Regular expression on line 1; flags on line 2 (optional)…':tool==='JWT Decoder'?'Paste a JWT…':'Enter or paste text…'} rows={7}/>}</>}
    {tool==='Regex Tester'&&<><label className="field-label">Sample text</label><textarea className="utility-input" value={regexSample} onChange={e=>setRegexSample(e.target.value)} placeholder="Paste the text you want to test…" rows={6}/></>}
    <div className="utility-actions"><button className="primary" onClick={run}><Play size={14}/> Run {tool}</button><span className="muted">No data is sent to a server.</span></div>
    <div className="utility-output-head"><b>Output</b><button className="secondary" disabled={!output||output.startsWith('Error:')} onClick={()=>{navigator.clipboard.writeText(output);notify('Output copied')}}><Copy size={14}/> Copy</button></div>
    <pre className={`utility-output ${output.startsWith('Error:')?'error':''}`}>{output||'Your result will appear here.'}</pre>
   </section>
  </div>
 </div>
}
/* ---------- DevTools-style shared pieces ---------- */
const shortSource=(source:string)=>{if(!source)return '';if(!/^[a-z-]+:\/\//i.test(source))return source;try{const u=new URL(source);const last=decodeURIComponent(u.pathname.split('/').filter(Boolean).pop()||u.host);return last+(u.search.length>24?u.search.slice(0,12)+'…'+u.search.slice(-8):u.search)}catch{return source}};
function DtTabs({tabs,value,onChange,right}:{tabs:string[];value:string;onChange:(t:string)=>void;right?:React.ReactNode}){
 return <div className="dt-tabs" role="tablist">{tabs.map(t=><button key={t} role="tab" aria-selected={value===t} className={value===t?'dt-tab active':'dt-tab'} onClick={()=>onChange(t)}>{t}</button>)}<span className="dt-tabs-spacer"/>{right}</div>;
}
function ElementBadge({data}:{data:any}){
 if(!data)return null;const classes:string[]=Array.isArray(data.classes)?data.classes:[];
 return <code className="dt-element-badge" title={data.selector}><span className="hl-tag">{data.tag||'element'}</span>{data.id&&<span className="hl-val">#{data.id}</span>}{classes.slice(0,3).map(c=><span className="hl-attr" key={c}>.{c}</span>)}{classes.length>3&&<span className="muted">…</span>}</code>;
}
function BoxValue({prop,v,onEdit,title}:{prop:string;v:number;onEdit?:(p:string,v:string)=>void;title?:string}){
 const [edit,setEdit]=useState(false);const [text,setText]=useState('');
 if(!onEdit)return <span className="bm-v">{v===0?'–':v}</span>;
 if(edit)return <input className="bm-input" autoFocus value={text} aria-label={prop} size={Math.max(2,text.length)} onChange={e=>setText(e.target.value)} onFocus={e=>e.target.select()}
  onKeyDown={e=>{const step=e.shiftKey?10:e.altKey?0.1:1;if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();const n=(parseFloat(text)||0)+(e.key==='ArrowUp'?step:-step);const t=String(Math.round(n*10)/10);setText(t);onEdit(prop,/^-?[\d.]+$/.test(t)?t+'px':t);}
   else if(e.key==='Enter'||e.key==='Tab'){e.preventDefault();const t=text.trim();onEdit(prop,t===''||t==='-'||t==='–'?'':/^-?[\d.]+$/.test(t)?t+'px':t);setEdit(false);}else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setEdit(false);}}}
  onBlur={()=>{const t=text.trim();if(t!==String(v))onEdit(prop,t===''||t==='–'?'':/^-?[\d.]+$/.test(t)?t+'px':t);setEdit(false);}}/>;
 return <button type="button" className="bm-v" title={title||`${prop}: click to edit (↑/↓ to nudge)`} onClick={()=>{setText(v===0?'0':String(v));setEdit(true);}}>{v===0?'–':v}</button>;
}
function BoxModel({computed,onEdit}:{computed:Record<string,string>;onEdit?:(p:string,v:string)=>void}){
 const n=(k:string)=>{const v=parseFloat(computed?.[k]||'0');return Number.isFinite(v)?(Math.round(v*100)/100):0};
 const sides=['top','right','bottom','left'] as const;
 const Layer=({cls,label,p,suffix='',children}:{cls:string;label:string;p:string;suffix?:string;children:React.ReactNode})=>{const V=(sd:typeof sides[number])=><BoxValue prop={`${p}-${sd}${suffix}`} v={n(`${p}-${sd}${suffix}`)} onEdit={onEdit}/>;
  return <div className={`bm ${cls}`}><span className="bm-label">{label}</span><span className="bm-t">{V('top')}</span><div className="bm-row"><span>{V('left')}</span>{children}<span>{V('right')}</span></div><span className="bm-b">{V('bottom')}</span></div>};
 return <div className="box-model">{computed?.position&&computed.position!=='static'&&<span className="bm-pos">position: {computed.position}</span>}<Layer cls="bm-margin" label="margin" p="margin"><Layer cls="bm-border" label="border" p="border" suffix="-width"><Layer cls="bm-padding" label="padding" p="padding">
  <div className="bm-content"><BoxValue prop="width" v={n('width')} onEdit={onEdit}/> × <BoxValue prop="height" v={n('height')} onEdit={onEdit}/></div></Layer></Layer></Layer>
  {onEdit&&<p className="bm-hint">Click a number to change it on this element. ↑/↓ nudge (Shift ×10), Enter applies, empty removes.</p>}</div>;
}
function ComputedList({computed,rules=[]}:{computed:Record<string,string>;rules?:any[]}){
 const [open,setOpen]=useState<Record<string,boolean>>({});
 const trace=(k:string)=>rules.filter((r:any)=>!r.pseudo).flatMap((r:any)=>(r.declarations||[]).filter((d:any)=>d.property===k||(k.startsWith(d.property+'-')&&!d.property.startsWith('--'))).map((d:any)=>({r,d})));
 const [filter,setFilter]=useState(''),[grouped,setGrouped]=useState(true);
 const groups:[string,RegExp][]=[['Layout',/^(display|position|top|right|bottom|left|float|clear|visibility|overflow|z-index|box-sizing|width|height|min-|max-|aspect-ratio|inset)/],['Box model',/^(margin|padding|border|outline|gap|row-gap|column-gap)/],['Typography',/^(font|line-height|letter-spacing|word-spacing|text-|white-space|direction|color$)/],['Background',/^background/],['Effects',/^(box-shadow|text-shadow|opacity|filter|backdrop-filter|transform|transition|animation)/],['Flexbox & Grid',/^(flex|align-|justify-|place-|grid|order)/]];
 const entries=Object.entries(computed||{}).filter(([k,v])=>!filter||`${k} ${v}`.toLowerCase().includes(filter.toLowerCase())).sort(([a],[b])=>a.localeCompare(b));
 const row=([k,v]:[string,string])=>{const t=rules.length?trace(k):[];return <div key={k} className="computed-item"><div className={`computed-row ${t.length?'traceable':''}`} onClick={()=>t.length&&setOpen(o=>({...o,[k]:!o[k]}))} title={t.length?'Show the rules that set this':undefined}>{t.length?<span className={`css-expand ${open[k]?'open':''}`}/>:<span className="css-expand-gap"/>}<span className="css-property-name">{k}</span><span className="computed-value">{colorTokens(v).map((c,i)=><span key={i} className="css-swatch-static" style={{background:c.text}}/>)}{v}</span></div>
  {open[k]&&<div className="computed-trace">{t.map(({r,d}:any,i:number)=><div key={i} className={d.overridden?'overridden':''}><span className="ct-val">{d.value}</span><span className="ct-sel">{r.inheritedFrom?`inherited from ${r.inheritedFrom} · `:''}{r.selector}</span>{r.source&&<span className="ct-src">{shortSource(r.source)}</span>}</div>)}</div>}</div>};
 let body:React.ReactNode;
 if(!grouped)body=entries.map(row);
 else{const used=new Set<string>();body=<>{groups.map(([name,re])=>{const rows=entries.filter(([k])=>re.test(k));rows.forEach(([k])=>used.add(k));return rows.length?<details className="computed-group" key={name} open><summary>{name}<span>{rows.length}</span></summary>{rows.map(row)}</details>:null})}{(()=>{const rest=entries.filter(([k])=>!used.has(k));return rest.length?<details className="computed-group"><summary>Other<span>{rest.length}</span></summary>{rest.map(row)}</details>:null})()}</>}
 return <div className="computed-pane"><div className="dt-toolbar"><input className="dt-filter" value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Filter" aria-label="Filter computed properties"/><label className="dt-check"><input type="checkbox" checked={grouped} onChange={e=>setGrouped(e.target.checked)}/> Group</label></div><div className="dt-scroll">{entries.length?body:<div className="dt-empty">No matching properties</div>}</div></div>;
}

function EventListenersView({info}:{info:any}){
 const [ancestors,setAncestors]=useState(true),[frameworks,setFrameworks]=useState(true),[filter,setFilter]=useState('');
 const all:any[]=Array.isArray(info?.listeners)?info.listeners:[];
 const list=all.filter(l=>(ancestors||l.depth===0)&&(frameworks||!/^(React|jQuery)/.test(l.kind))&&(!filter||`${l.type} ${l.name} ${l.node}`.toLowerCase().includes(filter.toLowerCase())));
 const groups=Object.entries(list.reduce<Record<string,any[]>>((g,l)=>{(g[l.type]??=[]).push(l);return g},{})).sort(([a],[b])=>a.localeCompare(b));
 return <div className="computed-pane"><div className="dt-toolbar"><input className="dt-filter" value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Filter" aria-label="Filter listeners"/><label className="dt-check"><input type="checkbox" checked={ancestors} onChange={e=>setAncestors(e.target.checked)}/> Ancestors</label><label className="dt-check"><input type="checkbox" checked={frameworks} onChange={e=>setFrameworks(e.target.checked)}/> Framework listeners</label></div>
  <div className="dt-scroll">{!info?.available&&<div className="dt-note dismissible"><DismissButton id="note-listeners"/>Only inline <code>on…</code> handlers are visible. Reload the page once after installing or updating DevToolkit to track every <code>addEventListener</code> call.</div>}
  {!groups.length?<div className="dt-empty">No event listeners{ancestors?'':' on this element'}.</div>:groups.map(([type,items])=><details className="computed-group listener-group" key={type} open={groups.length<=6}><summary><span><b>{type}</b></span><span>{items.length}</span></summary>{items.map((l,i)=><details className="listener" key={i}><summary><span className={l.depth===0?'hl-tag':'hl-attr'}>{l.node}</span><span className="listener-fn">{l.name||l.kind}</span><span className="listener-flags">{l.kind!=='addEventListener'&&<em>{l.kind}</em>}{l.capture&&<em>capture</em>}{l.passive&&<em>passive</em>}{l.once&&<em>once</em>}</span></summary>{l.source&&<pre className="dt-code">{l.source}</pre>}</details>)}</details>)}</div></div>;
}
/* ---------- Chrome-style typing helpers ---------- */
const CSS_PROPERTY_NAMES:string[]=(()=>{try{const s=document.documentElement.style as any;const out=new Set<string>();for(const k in s){if(typeof s[k]==='string'&&!/^\d/.test(k)&&k!=='cssText'){out.add(k.replace(/[A-Z]/g,m=>'-'+m.toLowerCase()).replace(/^webkit-/,'-webkit-'))}}return [...out].sort()}catch{return []}})();
const CSS_VALUE_KEYWORDS=['auto','none','inherit','initial','unset','revert','block','inline','inline-block','flex','inline-flex','grid','inline-grid','contents','hidden','visible','scroll','clip','relative','absolute','fixed','sticky','static','center','start','end','flex-start','flex-end','space-between','space-around','space-evenly','stretch','baseline','row','column','wrap','nowrap','bold','normal','italic','underline','uppercase','lowercase','pointer','default','transparent','currentcolor','solid','dashed','dotted','border-box','content-box','cover','contain','no-repeat','ease','ease-in-out','linear','100%','0','1px solid'];
function CssDatalists(){return <><datalist id="dtk-css-props">{CSS_PROPERTY_NAMES.map(p=><option key={p} value={p}/>)}</datalist><datalist id="dtk-css-values">{CSS_VALUE_KEYWORDS.map(p=><option key={p} value={p}/>)}</datalist></>;}
const CSS_NAMED_COLORS='aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkturquoise darkviolet deeppink deepskyblue dimgray dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightpink lightsalmon lightseagreen lightskyblue lightslategray lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen'.split(' ');
function isColorProperty(p:string){return /^(color|background-color|border(-(top|right|bottom|left|block|inline)(-(start|end))?)?-color|outline-color|text-decoration-color|column-rule-color|caret-color|accent-color|fill|stroke|stop-color|flood-color|lighting-color|scrollbar-color|text-emphasis-color)$/.test(p);}
const CSS_COLOR_WORDS=['transparent','currentcolor','black','white','red','green','blue','gray','orange','purple','yellow','pink','teal','navy'];
const CSS_COMMON_PROPS=['display','color','background','background-color','font-size','font-weight','font-family','line-height','margin','margin-top','margin-right','margin-bottom','margin-left','padding','padding-top','padding-right','padding-bottom','padding-left','width','height','max-width','min-width','max-height','min-height','border','border-radius','border-color','border-width','border-style','border-top','border-bottom','position','top','right','bottom','left','z-index','opacity','overflow','overflow-x','overflow-y','text-align','text-decoration','text-transform','letter-spacing','white-space','flex','flex-direction','flex-wrap','justify-content','align-items','align-self','gap','grid-template-columns','box-shadow','box-sizing','cursor','transform','transition','visibility','outline','content','font-style','vertical-align','word-break','background-image','background-size','background-position','background-repeat','pointer-events','user-select','float','clear','object-fit','filter'];
const CSS_ALIASES:Record<string,string>={bg:'background',bgc:'background-color',bgi:'background-image',c:'color',d:'display',fs:'font-size',fw:'font-weight',ff:'font-family',lh:'line-height',ta:'text-align',td:'text-decoration',tt:'text-transform',zi:'z-index',z:'z-index',op:'opacity',w:'width',h:'height',m:'margin',p:'padding',mt:'margin-top',mb:'margin-bottom',ml:'margin-left',mr:'margin-right',pt:'padding-top',pb:'padding-bottom',pl:'padding-left',pr:'padding-right',br:'border-radius',bd:'border',bs:'box-shadow',jc:'justify-content',ai:'align-items',fd:'flex-direction',pos:'position',ws:'white-space',ov:'overflow',cur:'cursor',tf:'transform',tr:'transition'};
const CSS_PROP_VALUES:Record<string,string[]>={
 'font-size':['12px','13px','14px','16px','18px','20px','24px','32px','0.875rem','1rem','1.25rem','1.5rem','2rem','small','medium','large','x-large','smaller','larger','inherit'],
 'font-weight':['100','200','300','400','500','600','700','800','900','normal','bold','bolder','lighter'],
 'animation':['none','spin 1s linear infinite','fade-in 0.3s ease-out','pulse 2s ease-in-out infinite','bounce 1s ease infinite'],
 'animation-name':['none'],
 'animation-duration':['0.15s','0.2s','0.3s','0.5s','1s','2s','150ms','300ms'],
 'animation-delay':['0s','0.1s','0.2s','0.5s','1s'],
 'animation-timing-function':['ease','ease-in','ease-out','ease-in-out','linear','step-start','step-end','steps(4, end)','cubic-bezier(0.4, 0, 0.2, 1)'],
 'animation-iteration-count':['infinite','1','2','3'],
 'animation-direction':['normal','reverse','alternate','alternate-reverse'],
 'animation-fill-mode':['none','forwards','backwards','both'],
 'animation-play-state':['running','paused'],
 'transition':['all 0.2s ease','all 0.3s ease-in-out','opacity 0.2s ease','transform 0.3s ease-out','color 0.15s linear','none'],
 'transition-property':['all','none','opacity','transform','color','background-color','width','height'],
 'transition-duration':['0.15s','0.2s','0.3s','0.5s','1s','150ms','300ms'],
 'transition-delay':['0s','0.1s','0.2s','0.5s'],
 'transition-timing-function':['ease','ease-in','ease-out','ease-in-out','linear','step-start','step-end','cubic-bezier(0.4, 0, 0.2, 1)'],
 'box-shadow':['none','0 1px 2px rgba(0, 0, 0, 0.1)','0 2px 8px rgba(0, 0, 0, 0.15)','0 4px 16px rgba(0, 0, 0, 0.2)','0 10px 30px rgba(0, 0, 0, 0.25)','inset 0 1px 3px rgba(0, 0, 0, 0.2)','0 0 0 3px rgba(26, 115, 232, 0.4)'],
 'text-shadow':['none','0 1px 2px rgba(0, 0, 0, 0.3)','1px 1px 0 #000','0 0 8px rgba(255, 255, 255, 0.8)'],
 'filter':['none','blur(4px)','brightness(1.2)','contrast(1.2)','grayscale(1)','saturate(1.5)','sepia(1)','invert(1)','hue-rotate(90deg)','opacity(0.5)','drop-shadow(0 2px 4px rgba(0, 0, 0, 0.3))'],
 'backdrop-filter':['none','blur(4px)','blur(8px)','blur(16px)','brightness(0.8)','saturate(1.8)','blur(10px) saturate(1.5)','grayscale(1)'],
 'transform':['none','translate(0, 0)','translateX(10px)','translateY(-50%)','translate(-50%, -50%)','scale(1.05)','scale(0.95)','rotate(45deg)','rotate(-90deg)','skew(10deg)','matrix(1, 0, 0, 1, 0, 0)'],
 'transform-origin':['center','top left','top','bottom','50% 50%','left center'],
 'mix-blend-mode':['normal','multiply','screen','overlay','darken','lighten','color-dodge','difference','exclusion','luminosity'],
 'will-change':['auto','transform','opacity','scroll-position'],
 'object-fit':['fill','contain','cover','none','scale-down'],
 'pointer-events':['auto','none'],
 'user-select':['auto','none','text','all'],
 'opacity':['0','0.25','0.5','0.75','1'],
 'z-index':['auto','0','1','10','100','999','9999','-1'],
 'line-height':['1','1.2','1.4','1.5','1.6','2','normal','20px','24px'],
 'display':['block','inline','inline-block','flex','inline-flex','grid','inline-grid','none','contents','table','list-item'],
 'position':['static','relative','absolute','fixed','sticky'],
 'text-align':['left','center','right','justify','start','end'],
 'cursor':['pointer','default','text','move','not-allowed','grab','wait','help','crosshair'],
 'overflow':['visible','hidden','auto','scroll','clip'],
 'box-sizing':['border-box','content-box'],
 'flex-direction':['row','column','row-reverse','column-reverse'],
 'justify-content':['flex-start','center','flex-end','space-between','space-around','space-evenly','start','end'],
 'align-items':['stretch','flex-start','center','flex-end','baseline','start','end'],
 'white-space':['normal','nowrap','pre','pre-wrap','pre-line','break-spaces'],
 'visibility':['visible','hidden','collapse'],
 'border-style':['solid','dashed','dotted','double','none','hidden'],
 'text-decoration':['none','underline','line-through','overline'],
 'text-transform':['none','uppercase','lowercase','capitalize'],
 'font-family':['system-ui','Arial, sans-serif','Helvetica, sans-serif','"Segoe UI", sans-serif','Georgia, serif','monospace','inherit'],
};
const CSS_SIZE_VALUES=['auto','0','100%','50%','fit-content','max-content','min-content','4px','8px','12px','16px','24px','32px','1rem','2rem','100vh','100vw'];
const CSS_MORE_COLORS=['transparent','currentcolor','black','white','red','green','blue','gray','grey','silver','orange','purple','yellow','pink','teal','navy','maroon','olive','lime','aqua','fuchsia','gold','tomato','coral','crimson','indigo','violet','salmon','khaki','beige','#000','#fff','#333','#666','#999','#ccc','#eee','rgba(0, 0, 0, 0.5)'];
function cssSuggestions(kind:'prop'|'value',text:string,property=''):string[]{
 const token=kind==='prop'?text.trim().toLowerCase():(text.split(/\s+/).pop()||'').toLowerCase();
 if(kind==='prop'){if(!token)return CSS_COMMON_PROPS.slice(0,12);
  const rank=(p:string)=>{const i=CSS_COMMON_PROPS.indexOf(p);return i<0?999:i};
  const starts=CSS_PROPERTY_NAMES.filter(p=>p.startsWith(token)).sort((x,y)=>rank(x)-rank(y)||x.length-y.length||x.localeCompare(y));
  // also match each word: "fs" → font-size, "bgc" → background-color
  const alias=CSS_ALIASES[token]?[CSS_ALIASES[token]]:[];
  const initials=token.length>1&&!token.includes('-')?CSS_PROPERTY_NAMES.filter(p=>!p.startsWith(token)&&p.split('-').map(w=>w[0]).join('')===token).sort((x,y)=>rank(x)-rank(y)):[];
  const inner=token.length>1?CSS_PROPERTY_NAMES.filter(p=>!p.startsWith(token)&&!initials.includes(p)&&p.includes(token)).sort((x,y)=>rank(x)-rank(y)):[];
  // Common properties win: aliases, then common matches (by popularity), then the rest.
  // Order: exact name, shortcut, names starting with the text (common first), first-letter matches, then names that only contain it.
  const exact=CSS_PROPERTY_NAMES.includes(token)?[token]:[];
  const byRank=(l:string[])=>[...l].sort((x,y)=>rank(x)-rank(y)||x.length-y.length||x.localeCompare(y));
  const prefix=byRank(starts.filter(p=>p!==token&&!p.startsWith('-')));
  const vendor=starts.filter(p=>p.startsWith('-'));
  const innerPlain=byRank(inner.filter(p=>!p.startsWith('-'))),innerVendor=inner.filter(p=>p.startsWith('-'));
  return [...new Set([...exact,...alias,...prefix,...initials,...innerPlain,...vendor,...innerVendor])].slice(0,40);}
 if(/^(var\(--|--)/.test(token)){const q=token.replace(/^var\(/,'');return Object.keys(CURRENT_STYLE.vars).filter(n=>n.startsWith(q)||(q.length>2&&n.includes(q.slice(2)))).sort().slice(0,60).map(n=>`var(${n})`);}
 if(token==='var('||token==='var')return Object.keys(CURRENT_STYLE.vars).sort().slice(0,60).map(n=>`var(${n})`);
 const specific=CSS_PROP_VALUES[property]||(/(^|-)(width|height|top|left|right|bottom|gap|margin|padding|inset|radius|size)$/.test(property)||/^(margin|padding)/.test(property)?CSS_SIZE_VALUES:[]);
 if(isColorProperty(property)){
  const pool=[...new Set([...specific,...CSS_NAMED_COLORS,'transparent','currentcolor','inherit','initial','unset'])];
  if(!token)return pool.slice(0,40);
  const starts=pool.filter(k=>k.startsWith(token)&&k!==token),inner=token.length>1?pool.filter(k=>!k.startsWith(token)&&k.includes(token)):[];
  return [...starts,...inner].slice(0,60);}
 let pool=[...specific,...CSS_VALUE_KEYWORDS];
 if(property)pool=pool.filter(k=>{try{return CSS.supports(property,k)}catch{return true}});
 return [...new Set(pool)].filter(k=>k.toLowerCase().startsWith(token)&&k!==token).slice(0,40);
}
/** Text input with a Chrome-style suggestion list. onKeys receives the value after any suggestion was accepted. */
function CssAutoInput({value,onChange,kind,property,className,inputRef,onKeys,onBlur,disabled,placeholder,label,autoFocus}:{value:string;onChange:(v:string)=>void;kind:'prop'|'value';property?:string;className:string;inputRef?:React.RefObject<HTMLInputElement>;onKeys?:(e:React.KeyboardEvent<HTMLInputElement>,value:string)=>void;onBlur?:(e:React.FocusEvent<HTMLInputElement>)=>void;disabled?:boolean;placeholder?:string;label:string;autoFocus?:boolean}){
 const [open,setOpen]=useState(false),[active,setActive]=useState(-1);const chose=useRef(false);
 const items=open?cssSuggestions(kind,value,property):[];
 const accept=(item:string)=>{const next=kind==='prop'?item:value.replace(/(\S*)$/,item);onChange(next);setOpen(false);setActive(-1);return next;};
 return <span className="css-ac">
  <input ref={inputRef} autoFocus={autoFocus} className={className} spellCheck={false} autoComplete="off" disabled={disabled} placeholder={placeholder} aria-label={label} aria-autocomplete="list" aria-expanded={items.length>0} value={value}
   onChange={e=>{onChange(e.target.value);setOpen(true);setActive(0);chose.current=false}}
   onFocus={()=>{if(!value){setOpen(true);setActive(-1)}}}
   onBlur={e=>{setOpen(false);onBlur?.(e)}}
   onKeyDown={e=>{
    let current=value;
    if(items.length){
     if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();chose.current=true;setActive(a=>(a+(e.key==='ArrowDown'?1:-1)+items.length)%items.length);return;}
     if(e.key==='Escape'){setOpen(false);}
     else if((e.key==='Enter'||e.key==='Tab'||(kind==='prop'&&e.key===':')||(kind==='value'&&e.key===';'))&&active>=0&&items[active]&&(chose.current||(kind==='prop'&&!CSS_PROPERTY_NAMES.includes(value.trim().toLowerCase()))))current=accept(items[active]);
     else if(e.key==='ArrowRight'&&active>=0&&items[active]&&e.currentTarget.selectionStart===value.length){e.preventDefault();accept(items[active]);return;}
    }
    if(e.key==='Escape'||e.key==='Enter'||e.key==='Tab')setOpen(false);
    onKeys?.(e,current);
   }}/>
  {items.length>0&&<span className="css-ac-list" role="listbox" onMouseDown={e=>e.preventDefault()}>{items.map((it,i)=>{const tok=(kind==='prop'?value.trim():(value.split(/\s+/).pop()||'')).toLowerCase();const hit=tok&&it.toLowerCase().startsWith(tok);return <span role="option" aria-selected={i===active} key={it} ref={i===active?(el=>el?.scrollIntoView({block:'nearest'})):undefined} className={i===active?'on':''} onMouseEnter={()=>setActive(i)} onClick={()=>{accept(it);inputRef?.current?.focus()}}>{kind==='value'&&isColorProperty(property||'')&&!/^(inherit|initial|unset)$/.test(it)&&<i className="ac-sw" style={{['--c' as any]:it}}/>}{hit?<><b>{it.slice(0,tok.length)}</b>{it.slice(tok.length)}</>:(()=>{const i=tok?it.toLowerCase().indexOf(tok):-1;return i>0?<>{it.slice(0,i)}<b>{it.slice(i,i+tok.length)}</b>{it.slice(i+tok.length)}</>:it})()}</span>})}<span className="css-ac-hint">↑↓ choose · Tab/Enter accept · Esc close</span></span>}
 </span>;
}
/** ArrowUp/ArrowDown change the number under the caret like Chrome: ±1, Shift ±10, Alt ±0.1. */
function nudgeCssNumber(value:string,e:React.KeyboardEvent<HTMLInputElement>):string|null{
 if(e.key!=='ArrowUp'&&e.key!=='ArrowDown')return null;
 const step=(e.shiftKey?10:e.altKey?0.1:1)*(e.key==='ArrowUp'?1:-1);
 const caret=e.currentTarget.selectionStart??value.length;const re=/-?\d*\.?\d+/g;let m:RegExpExecArray|null;let target:RegExpExecArray|null=null;
 while((m=re.exec(value))){if(!target||m.index<=caret)target=m;if(m.index>caret)break;}
 if(!target)return null;
 const n=Math.round((parseFloat(target[0])+step)*1000)/1000;
 return value.slice(0,target.index)+String(n)+value.slice(target.index+target[0].length);
}
function highlightHtml(html:string):React.ReactNode[]{
 const parts:React.ReactNode[]=[];const re=/(<\/?)([\w:-]+)|([\w:@.-]+)(=)("[^"]*"|'[^']*')|(\/?>)|(<!--[\s\S]*?-->)/g;let last=0,m:RegExpExecArray|null,k=0;
 while((m=re.exec(html))){if(m.index>last)parts.push(<span key={k++} className="hl-text">{html.slice(last,m.index)}</span>);
  if(m[2])parts.push(<span key={k++} className="hl-tag">{m[1]}{m[2]}</span>);
  else if(m[4])parts.push(<React.Fragment key={k++}><span className="hl-attr">{m[3]}</span>=<span className="hl-val">{m[5]}</span></React.Fragment>);
  else if(m[6])parts.push(<span key={k++} className="hl-tag">{m[6]}</span>);
  else parts.push(<span key={k++} className="hl-comment">{m[7]}</span>);
  last=re.lastIndex;}
 if(last<html.length)parts.push(<span key={k++} className="hl-text">{html.slice(last)}</span>);
 return parts;
}
function highlightCss(css:string):React.ReactNode[]{
 const out:React.ReactNode[]=[];let k=0;
 css.split(/(\n)/).forEach(line=>{
  if(line==='\n'){out.push('\n');return;}
  const comment=line.match(/^(\s*)(\/\*.*\*\/)\s*$/);if(comment){out.push(<span key={k++} className="hl-comment">{line}</span>);return;}
  const decl=line.match(/^(\s*)(--[\w-]+|-?[a-zA-Z][\w-]*)(\s*:\s*)([^;]*)(;?)(.*)$/);
  if(decl&&!line.includes('{')){out.push(decl[1],<span key={k++} className="css-property-name">{decl[2]}</span>,decl[3],<span key={k++} className="hl-cssval">{decl[4]}</span>,decl[5],decl[6]);return;}
  out.push(<span key={k++} className="hl-tag">{line}</span>);
 });
 return out;
}
function CodeEditor({value,onChange,language,onSubmit,placeholder,className}:{value:string;onChange:(v:string)=>void;language:'html'|'css'|'text';onSubmit?:()=>void;placeholder?:string;className?:string}){
 const preRef=useRef<HTMLPreElement>(null);
 const sync=(t:HTMLTextAreaElement)=>{if(preRef.current){preRef.current.scrollTop=t.scrollTop;preRef.current.scrollLeft=t.scrollLeft;}};
 return <div className={`code-editor ${className||''}`}>
  <pre ref={preRef} className="code-editor-highlight" aria-hidden="true">{language==='html'?highlightHtml(value):language==='css'?highlightCss(value):value}{'\n'}</pre>
  <textarea spellCheck={false} autoCapitalize="off" autoComplete="off" value={value} placeholder={placeholder} onScroll={e=>sync(e.currentTarget)} onChange={e=>{onChange(e.target.value);sync(e.target)}} onKeyDown={e=>{
   if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();onSubmit?.();return;}
   if(e.key==='Tab'&&!e.shiftKey){e.preventDefault();const t=e.currentTarget,start=t.selectionStart,end=t.selectionEnd;const next=value.slice(0,start)+'  '+value.slice(end);onChange(next);requestAnimationFrame(()=>{t.selectionStart=t.selectionEnd=start+2});}
  }}/>
 </div>;
}
function HtmlCode({html}:{html:string}){
 const nodes=React.useMemo(()=>{const t=document.createElement('template');t.innerHTML=html;return Array.from(t.content.childNodes)},[html]);
 const [sel,setSel]=useState<Node|null>(null);
 if(!html)return <div className="dom-tree"><span className="muted">No markup available.</span></div>;
 return <div className="dom-tree" role="tree">{nodes.map((n,i)=><DomNode key={i} node={n} depth={0} sel={sel} onSel={setSel}/>)}</div>;
}
const VOID_TAGS=new Set(['area','base','br','col','embed','hr','img','input','link','meta','source','track','wbr']);
function DomAttrs({el}:{el:Element}){return <>{Array.from(el.attributes).map(a=><React.Fragment key={a.name}> <span className="hl-attr">{a.name}</span>{a.value!==''&&<>=<span className="hl-punct">"</span><span className="hl-val">{a.value.length>200?a.value.slice(0,200)+'…':a.value}</span><span className="hl-punct">"</span></>}</React.Fragment>)}</>;}
function DomNode({node,depth,sel,onSel}:{node:Node;depth:number;sel:Node|null;onSel:(n:Node)=>void}){
 const kids=Array.from(node.childNodes).filter(c=>c.nodeType===1||c.nodeType===8||(c.nodeType===3&&c.textContent!.trim()));
 const [open,setOpen]=useState(depth<2&&kids.length<40);
 const pad={paddingLeft:depth*14+14};
 const rowProps=(extra='')=>({className:`dom-row ${sel===node?'selected':''} ${extra}`,style:pad,onClick:(e:React.MouseEvent)=>{e.stopPropagation();onSel(node)},role:'treeitem'});
 if(node.nodeType===3)return <div {...rowProps()}><span className="hl-text">"{node.textContent!.trim()}"</span></div>;
 if(node.nodeType===8)return <div {...rowProps()}><span className="hl-comment">{'<!--'}{node.textContent}{'-->'}</span></div>;
 if(node.nodeType!==1)return null;
 const el=node as Element;const tag=el.tagName.toLowerCase();
 const open_=<><span className="hl-tag">{'<'}{tag}</span><DomAttrs el={el}/><span className="hl-tag">{'>'}</span></>;
 const close=<span className="hl-tag">{'</'}{tag}{'>'}</span>;
 if(VOID_TAGS.has(tag)||!kids.length)return <div {...rowProps()}>{open_}{!VOID_TAGS.has(tag)&&close}</div>;
 const onlyText=kids.length===1&&kids[0].nodeType===3&&kids[0].textContent!.trim().length<=80;
 if(onlyText)return <div {...rowProps()}>{open_}<span className="hl-text">{kids[0].textContent!.trim()}</span>{close}</div>;
 const toggle=<span className="dom-toggle" onClick={e=>{e.stopPropagation();setOpen(!open)}} aria-label={open?'Collapse':'Expand'}>{open?'▾':'▸'}</span>;
 if(!open)return <div {...rowProps()} onDoubleClick={()=>setOpen(true)}>{toggle}{open_}<span className="dom-ellipsis" onClick={e=>{e.stopPropagation();setOpen(true)}}>…</span>{close}</div>;
 return <div role="group"><div {...rowProps()} aria-expanded="true">{toggle}{open_}</div>{kids.map((c,i)=><DomNode key={i} node={c} depth={depth+1} sel={sel} onSel={onSel}/>)}<div className={`dom-row ${sel===node?'selected':''}`} style={pad}>{close}</div></div>;
}
function useDtLayout(key:string){
 const [hidden,setHidden]=useState<''|'left'|'right'>(()=>(localStorage.getItem('dtk-layout:'+key) as any)||'');
 useEffect(()=>{localStorage.setItem('dtk-layout:'+key,hidden)},[key,hidden]);
 return [hidden,setHidden] as const;
}
function PaneToggles({hidden,setHidden,left,right}:{hidden:''|'left'|'right';setHidden:(v:''|'left'|'right')=>void;left:string;right:string}){
 return <span className="pane-toggles">
  <button className={`icon-btn ${hidden==='left'?'off':''}`} title={hidden==='left'?`Show ${left} pane`:`Hide ${left} pane`} aria-pressed={hidden!=='left'} onClick={()=>setHidden(hidden==='left'?'':'left')}>{hidden==='left'?<PanelLeftOpen size={15}/>:<PanelLeftClose size={15}/>}</button>
  <button className={`icon-btn ${hidden==='right'?'off':''}`} title={hidden==='right'?`Show ${right} pane`:`Hide ${right} pane`} aria-pressed={hidden!=='right'} onClick={()=>setHidden(hidden==='right'?'':'right')}>{hidden==='right'?<PanelRightOpen size={15}/>:<PanelRightClose size={15}/>}</button>
 </span>;
}

type CssUpdater=(rule:any,property:string,value:string,priority?:string)=>Promise<void>;
function CssStylesPanel({data,onRefresh,notify,embedded,updater,hideToolbar,boxEdit}:{data:any;onRefresh:()=>Promise<void>;notify:(s:string)=>void;embedded?:boolean;updater?:CssUpdater;hideToolbar?:boolean;boxEdit?:(p:string,v:string)=>void}){
 const rules=Array.isArray(data?.matchedRules)?data.matchedRules:[];
 const [disabledDeclarations,setDisabledDeclarations]=useState<Record<string,{value:string;priority:string}>>({});
 const [filter,setFilter]=useState(''),[adding,setAdding]=useState(''),[picked,setPicked]=useState<Map<string,{rule:any;declaration:any}>>(new Map()),[copiedFlash,setCopiedFlash]=useState(false),[anchor,setAnchor]=useState(''),[tool,setTool]=useState<''|'hov'|'cls'>(''),[newClass,setNewClass]=useState(''),[offClasses,setOffClasses]=useState<string[]>([]),[focusNewRule,setFocusNewRule]=useState(false);
 const stylesheetMode=!updater;
 const forced:string[]=Array.isArray(data?.forcedStates)?data.forcedStates:[];
 const classes:string[]=Array.isArray(data?.classes)?data.classes:String(data?.attributes?.class||'').split(/\s+/).filter((c:string)=>c&&!c.startsWith('__dtk')&&!c.startsWith('__devtoolkit'));
 const pageCall=async(msg:any)=>{try{const r=await sendToPage<any>(msg);if(r?.ok===false||r?.error)throw new Error(r.error||'The page rejected this change.');await onRefresh();}catch(e){notify(String(e instanceof Error?e.message:e))}};
 const toggleState=(st:string,on:boolean)=>void pageCall({type:'CSS_FORCE_STATE',states:on?[...forced,st]:forced.filter(x=>x!==st)});
 const toggleClass=async(c:string,on:boolean)=>{await pageCall({type:'CLASS_TOGGLE',name:c,enabled:on});setOffClasses(x=>on?x.filter(y=>y!==c):[...new Set([...x,c])]);};
 useEffect(()=>{if(!focusNewRule)return;const r=[...rules].reverse().find((x:any)=>x.source==='inspector-stylesheet');if(r){setAdding(`${r.sheetIndex}:${(r.path||[]).join('.')}`);setFocusNewRule(false);}},[rules,focusNewRule]);
 const ruleKey=(rule:any)=>`${rule.sheetIndex}:${(rule.path||[]).join('.')}${rule.inheritedFrom?'@'+rule.inheritedDepth+rule.inheritedFrom:''}${rule.pseudo?'~'+rule.pseudo:''}`;
 const declarationKey=(rule:any,property:string)=>`${ruleKey(rule)}|${property}`;
 const update=async(rule:any,property:string,value:string,priority='')=>{
  try{
   if(updater){await updater(rule,property,value,priority);return;}
   const result=await sendToPage<any>({type:'CSS_RULE_UPDATE',sheetIndex:rule.sheetIndex,path:rule.path,inline:Boolean(rule.inline),property,value,priority});if(!result?.ok)throw new Error(result?.error||'Could not update CSS declaration.');await onRefresh();
  }catch(error){notify(String(error instanceof Error?error.message:error));}
 };
 const rename=async(rule:any,from:string,to:string,value:string,priority:string)=>{if(!to.trim()||to===from)return;await update(rule,from,'');await update(rule,to.trim(),value,priority);};
 const toggleDeclaration=(rule:any,declaration:any,enabled:boolean)=>{
  const key=declarationKey(rule,declaration.property);
  if(enabled){const previous=disabledDeclarations[key]||{value:declaration.value,priority:declaration.priority||''};setDisabledDeclarations(current=>{const next={...current};delete next[key];return next});void update(rule,declaration.property,previous.value,previous.priority)}
  else{setDisabledDeclarations(current=>({...current,[key]:{value:declaration.value,priority:declaration.priority||''}}));void update(rule,declaration.property,'',declaration.priority||'')}
 };
 const hex=(value:string)=>{if(/^#[0-9a-f]{6}$/i.test(value))return value;if(/^#[0-9a-f]{3}$/i.test(value))return '#'+value.slice(1).split('').map(x=>x+x).join('');const m=value.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);return m?'#'+m.slice(1,4).map(x=>Math.max(0,Math.min(255,Number(x))).toString(16).padStart(2,'0')).join(''):''};
 const scrollRef=useRef<HTMLDivElement>(null);const dragSel=useRef<{start:string;moved:boolean}|null>(null);
 const copyPicked=()=>{const byRule=new Map<string,{selector:string;lines:string[]}>();for(const {rule,declaration:d} of picked.values()){const k=String(rule.selector);if(!byRule.has(k))byRule.set(k,{selector:k,lines:[]});byRule.get(k)!.lines.push(`${d.property}: ${d.value}${d.priority==='important'?' !important':''};`);}
  const groups=[...byRule.values()];const txt=groups.length===1?groups[0].lines.join('\n'):groups.map(g=>`${g.selector==='element.style'?'/* element.style */':g.selector} {\n  ${g.lines.join('\n  ')}\n}`).join('\n\n');
  void navigator.clipboard.writeText(txt).then(()=>{setCopiedFlash(true);setTimeout(()=>setCopiedFlash(false),1200)});};
 CURRENT_STYLE.computed=data?.computed||{};
 CURRENT_STYLE.pageColors=useMemo(()=>{const set=new Set<string>();for(const r of rules)for(const d of r.declarations||[])for(const t of colorTokens(String(d.value||'')))set.add(t.text.toLowerCase());return [...set].slice(0,40);},[data]);
 useEffect(()=>{void sendToPage<any>({type:'CSS_VARS_RESOLVE',names:[]}).then(r=>{if(r?.ok)CURRENT_STYLE.vars=r.all||{}}).catch(()=>{})},[data]);
 const [editSel,setEditSel]=useState('');const [selText,setSelText]=useState('');
 const saveSelector=async(rule:any)=>{const next=selText.trim();setEditSel('');if(!next||next===rule.selector)return;try{const r=await sendToPage<any>({type:'CSS_RULE_SELECTOR',sheetIndex:rule.sheetIndex,path:rule.path,selector:next});if(!r?.ok)throw new Error(r?.error||'Could not change the selector.');notify(r.selector===rule.selector?'Selector unchanged':'Selector changed');await onRefresh();}catch(e){notify(String(e instanceof Error?e.message:e))}};
 const q=filter.trim().toLowerCase();
 const prepared=rules.map((rule:any)=>{
  const key=ruleKey(rule);const declarations=[...(rule.declarations||[])];
  Object.entries(disabledDeclarations).forEach(([entry,stored])=>{if(entry.startsWith(`${key}|`)){const property=entry.slice(key.length+1);if(!declarations.some((d:any)=>d.property===property))declarations.push({property,value:stored.value,priority:stored.priority})}});
  const selectorHit=!q||String(rule.selector||'').toLowerCase().includes(q);
  const shown=selectorHit?declarations:declarations.filter((d:any)=>`${d.property}: ${d.value}`.toLowerCase().includes(q));
  return {rule,key,declarations:shown,visible:selectorHit||shown.length>0};
 }).filter((x:any)=>x.visible);
 return <section className={`css-styles-panel ${embedded?'embedded':''}`}>
  {!hideToolbar&&<div className="dt-toolbar"><input className="dt-filter" value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Filter" aria-label="Filter styles"/>
   {stylesheetMode&&<><button className={`dt-tool ${tool==='hov'||forced.length?'on':''}`} title="Force element state" aria-pressed={tool==='hov'} onClick={()=>setTool(tool==='hov'?'':'hov')}>:hov</button><button className={`dt-tool ${tool==='cls'?'on':''}`} title="Element classes" aria-pressed={tool==='cls'} onClick={()=>setTool(tool==='cls'?'':'cls')}>.cls</button><button className="icon-btn" title="New style rule" onClick={()=>{setFocusNewRule(true);void pageCall({type:'CSS_ADD_RULE'})}}><Plus size={14}/></button></>}
   <button className="icon-btn" title="Refresh matched styles" onClick={()=>void onRefresh()}><RefreshCw size={13}/></button></div>}
  {stylesheetMode&&tool==='hov'&&<div className="dt-subpanel"><div className="dt-subpanel-title">Force element state</div><div className="state-grid">{['hover','active','focus','focus-visible','focus-within','visited','target'].map(st=><label key={st} className="dt-check"><input type="checkbox" checked={forced.includes(st)} onChange={e=>toggleState(st,e.target.checked)}/> :{st}</label>)}</div></div>}
  {stylesheetMode&&tool==='cls'&&<div className="dt-subpanel"><input className="cls-input" value={newClass} spellCheck={false} placeholder="Add new class" onChange={e=>setNewClass(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&newClass.trim()){newClass.trim().split(/\s+/).forEach(c=>void toggleClass(c,true));setNewClass('')}}} aria-label="Add new class"/><div className="cls-list">{[...new Set([...classes,...offClasses])].map(c=><label key={c} className="dt-check"><input type="checkbox" checked={classes.includes(c)} onChange={e=>void toggleClass(c,e.target.checked)}/> <code>.{c}</code></label>)}{!classes.length&&!offClasses.length&&<span className="muted">No classes</span>}</div></div>}
  {picked.size>0&&<div className="css-selbar" role="toolbar" aria-label="Selected properties" title="Ctrl+C copy · Delete remove · Ctrl+A select all · Esc clear">
   <b>{copiedFlash?'Copied':`${picked.size} selected`}</b>
   <button className="dt-tool" title="Copy the selected properties (Ctrl+C)" onClick={copyPicked}><Copy size={13}/> Copy</button>
   {(()=>{const anyOn=[...picked.values()].some(({rule,declaration})=>!disabledDeclarations[declarationKey(rule,declaration.property)]);return <button className="dt-tool" aria-pressed={!anyOn} title={anyOn?'Switch the selected properties off':'Switch the selected properties back on'} onClick={()=>{for(const {rule,declaration} of picked.values())toggleDeclaration(rule,declaration,!anyOn)}}><span className={`css-sel-switch ${anyOn?'on':''}`}/> {anyOn?'Turn off':'Turn on'}</button>})()}
   <button className="dt-tool danger-text" title="Delete the selected properties" onClick={async()=>{for(const {rule,declaration} of picked.values())await update(rule,declaration.property,'');setPicked(new Map())}}><Trash2 size={13}/> Delete</button>
   <button className="icon-btn" title="Clear selection (Esc)" aria-label="Clear selection" onClick={()=>setPicked(new Map())}><X size={13}/></button>
  </div>}
  <div className="dt-scroll" tabIndex={-1} ref={scrollRef}
   onMouseDown={e=>{if(e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey)return;const t=e.target as HTMLElement;if(t.closest('input[type=checkbox],.css-swatch,.css-vtool,.css-expand,.css-important,button'))return;const row=t.closest('[data-dk]') as HTMLElement|null;dragSel.current=row?{start:row.dataset.dk!,moved:false}:null;}}
   onMouseMove={e=>{const d=dragSel.current;if(!d||e.buttons!==1)return;const row=(e.target as HTMLElement).closest('[data-dk]') as HTMLElement|null;if(!row)return;const k=row.dataset.dk!;if(k===d.start&&!d.moved)return;
    if(!d.moved){d.moved=true;(document.activeElement as HTMLElement)?.blur?.();scrollRef.current?.classList.add('drag-selecting');}
    e.preventDefault();window.getSelection()?.removeAllRanges();const flat=(prepared as any[]).flatMap((p:any)=>p.declarations.map((x:any)=>({rule:p.rule,declaration:x,k:declarationKey(p.rule,x.property)})));
    const i1=flat.findIndex(x=>x.k===d.start),i2=flat.findIndex(x=>x.k===k);if(i1<0||i2<0)return;const [lo,hi]=i1<i2?[i1,i2]:[i2,i1];const next=new Map<string,{rule:any;declaration:any}>();for(const x of flat.slice(lo,hi+1))next.set(x.k,{rule:x.rule,declaration:x.declaration});setPicked(next);setAnchor(d.start);}}
   onMouseUp={()=>{const d=dragSel.current;dragSel.current=null;if(d?.moved){scrollRef.current?.classList.remove('drag-selecting');(document.activeElement as HTMLElement)?.blur?.();scrollRef.current?.focus({preventScroll:true});}}}
   onMouseLeave={e=>{if(e.buttons!==1&&dragSel.current){dragSel.current=null;scrollRef.current?.classList.remove('drag-selecting')}}}
   onPaste={e=>{if((e.target as HTMLElement).closest('input,textarea'))return;const decls=parseCssDeclarations(e.clipboardData.getData('text'));if(!decls.length)return;e.preventDefault();
    const target=(anchor&&picked.get(anchor)?.rule)||[...picked.values()][0]?.rule||rules.find((r:any)=>r.inline)||rules.find((r:any)=>!r.inheritedFrom&&!r.pseudo);if(!target){notify('Pick an element first.');return;}
    void (async()=>{for(const d of decls)await update(target,d.property,d.value,d.priority);notify(`Pasted ${decls.length} propert${decls.length===1?'y':'ies'} into ${target.inline?'element.style':target.selector}`);})();}} onKeyDown={e=>{const inField=(e.target as HTMLElement).closest('input,textarea');if(inField)return;
    if(e.key==='Escape'&&picked.size){e.preventDefault();setPicked(new Map());}
    else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='c'&&picked.size){e.preventDefault();copyPicked();}
    else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='a'){e.preventDefault();const next=new Map<string,{rule:any;declaration:any}>();for(const p of prepared as any[])for(const d of p.declarations)next.set(declarationKey(p.rule,d.property),{rule:p.rule,declaration:d});setPicked(next);}
    else if((e.key==='Delete'||e.key==='Backspace')&&picked.size){e.preventDefault();void (async()=>{for(const {rule,declaration} of picked.values())await update(rule,declaration.property,'');setPicked(new Map())})();}}}>
  {!rules.length?<div className="dt-empty">No accessible matched CSS rules. Inline styles and same-origin stylesheets are inspected; cross-origin stylesheets may be blocked by the browser.</div>:!prepared.length?<div className="dt-empty">No rules match “{filter}”.</div>:prepared.map(({rule,key,declarations}:any,idx:number)=>{
   const conditions:string[]=rule.conditions||[];const prev=(prepared as any[])[idx-1]?.rule;
   const header=rule.pseudo&&prev?.pseudo!==rule.pseudo?<div className="css-section-head">Pseudo {rule.pseudo} element</div>:rule.inheritedFrom&&(prev?.inheritedFrom!==rule.inheritedFrom||prev?.inheritedDepth!==rule.inheritedDepth)?<div className="css-section-head">Inherited from <code>{rule.inheritedFrom}</code></div>:null;
   return <React.Fragment key={key}>{header}<div className={`css-rule-block ${rule.inheritedFrom?'inherited':''} ${rule.readOnly?'readonly':''} ${rule.active===false?'inactive':''}`} key={key} onClick={e=>{const t=e.target as HTMLElement;if(e.ctrlKey||e.metaKey||e.shiftKey)return;if(picked.size)return;if(t.closest('input,button,label,.css-declaration,a'))return;if(window.getSelection()?.toString())return;setAdding(key)}}>
    {conditions.map((c,i)=><div className="css-rule-condition" key={i}>@{c} <span className="css-brace">{'{'}</span></div>)}
    <div className="css-rule-head"><span className="css-rule-selector">{editSel===key?<input className="css-inline-input css-sel-input" autoFocus value={selText} aria-label="Edit selector" size={Math.max(4,selText.length)} onChange={e=>setSelText(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();void saveSelector(rule)}if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setEditSel('')}}} onBlur={()=>void saveSelector(rule)}/>
      :<span className={rule.inline||rule.readOnly||rule.sheetIndex<0?'':'css-sel-edit'} title={rule.inline||rule.readOnly||rule.sheetIndex<0?undefined:'Double-click to edit the selector'} onDoubleClick={()=>{if(rule.inline||rule.readOnly||rule.sheetIndex<0)return;setSelText(rule.selector);setEditSel(key)}}>{rule.selector}</span>}<span className="css-brace"> {'{'}</span>{rule.active===false&&<em className="css-inactive-label">inactive</em>}</span><span className="css-rule-actions"><button className="css-add" title="Add a new property (or click the empty space in the rule)" onClick={()=>setAdding(adding===key?'':key)}><Plus size={12}/></button>{rule.source&&<span className="css-rule-source" title={rule.source}>{shortSource(rule.source)}</span>}</span></div>
    <div className="css-declarations">{declarations.map((declaration:any)=>{
     const disabled=Boolean(disabledDeclarations[declarationKey(rule,declaration.property)]);
     const dk=declarationKey(rule,declaration.property);return <CssDeclarationRow key={`${key}-${declaration.property}`} dk={dk} selected={picked.has(dk)} onSelect={(e:React.MouseEvent)=>{setPicked(prev=>{const next=new Map(e.ctrlKey||e.metaKey||e.shiftKey?prev:[]);if(e.shiftKey&&anchor){const list=prepared.flatMap((p:any)=>p.declarations.map((d:any)=>({rule:p.rule,declaration:d,k:declarationKey(p.rule,d.property)})));const i1=list.findIndex((x:any)=>x.k===anchor),i2=list.findIndex((x:any)=>x.k===dk);if(i1>=0&&i2>=0){const [lo,hi]=i1<i2?[i1,i2]:[i2,i1];for(const x of list.slice(lo,hi+1))next.set(x.k,{rule:x.rule,declaration:x.declaration});return next;}}if((e.ctrlKey||e.metaKey)&&next.has(dk))next.delete(dk);else next.set(dk,{rule,declaration});return next;});if(!e.shiftKey)setAnchor(dk);setTimeout(()=>{if(!(document.activeElement as HTMLElement)?.closest?.('input,textarea'))scrollRef.current?.focus({preventScroll:true})});}} rule={rule} declaration={declaration} enabled={!disabled} overridden={declaration.overridden===true} colorValue={hex(String(declaration.value||''))} onUpdate={update} onRename={rename} onEnabledChange={(enabled:boolean)=>toggleDeclaration(rule,declaration,enabled)}/>;
    })}
    {!declarations.length&&adding!==key&&rule.empty&&!rule.inline&&<div className="css-empty-note" title="Chrome removes disabled (unchecked) properties from the stylesheet, so DevToolkit cannot read them.">/* no active properties: they may be switched off in DevTools */</div>}
    {adding===key&&<NewDeclaration onCancel={()=>setAdding('')} onSubmit={async(p,v,next)=>{await update(rule,p,v.replace(/\s*!important\s*$/i,''),/!important\s*$/i.test(v)?'important':'');if(!next)setAdding('');}}/>}
    </div>
    <div className="css-brace css-close" title="Click to add a property">{'}'}</div>
    {conditions.map((_,i)=><div className="css-brace" key={i}>{'}'}</div>)}
   </div></React.Fragment>
  })}
  {boxEdit&&data?.computed&&!q&&<div className="css-box-section"><BoxModel computed={data.computed} onEdit={boxEdit}/></div>}
  {data?.inaccessibleStyleSheets>0&&<div className="css-access-warning">{data.inaccessibleStyleSheets} cross-origin stylesheet(s) could not be read. Their rules are not shown.</div>}
  {!hideToolbar&&<div className="css-panel-footer"><Tip text="Click a name or value to edit. Drag across rows, or Ctrl+click (⌘ on Mac) / Shift+click, to select several; Ctrl+A selects all, Ctrl+C copies, Ctrl+V pastes CSS, Delete removes, Esc clears. Right-click a property for copy options; double-click a selector to edit it. Tab moves to the next field, ↑/↓ change numbers (Shift ×10, Alt ×0.1), Enter commits, Esc cancels. Edits are lost on reload."/></div>}
  </div>
 </section>;
}
function NewDeclaration({onSubmit,onCancel}:{onSubmit:(p:string,v:string,keepOpen:boolean)=>Promise<void>;onCancel:()=>void}){
 const [p,setP]=useState(''),[v,setV]=useState('');const nameRef=useRef<HTMLInputElement>(null),valueRef=useRef<HTMLInputElement>(null);const done=useRef(false);
 const cancel=()=>{done.current=true;onCancel();};
 const submit=async(prop:string,val:string,keepOpen:boolean)=>{if(prop.trim()&&val.trim()){await onSubmit(prop.trim(),val.trim(),keepOpen);setP('');setV('');if(keepOpen)setTimeout(()=>nameRef.current?.focus());}else if(!keepOpen)cancel();};
 const leaving=(e:React.FocusEvent)=>{const to=e.relatedTarget as HTMLElement|null;if(done.current||(to&&to.closest('.css-new-declaration')))return;if(p.trim()&&v.trim())void submit(p,v,false);else cancel();};
 return <div className="css-declaration css-new-declaration" onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();cancel()}}}><span className="css-checkbox-slot"/>
  <span className="css-paste-wrap" onPaste={e=>{const t=e.clipboardData.getData('text');const decls=parseCssDeclarations(t);if(decls.length>1||(decls.length===1&&t.includes(':'))){e.preventDefault();void (async()=>{for(const d of decls)await onSubmit(d.property,d.value+(d.priority?' !important':''),true);setP('');setV('');setTimeout(()=>nameRef.current?.focus());})();}}}><CssAutoInput kind="prop" inputRef={nameRef} autoFocus label="New property name" className="css-inline-input css-property-name" value={p} placeholder="property" onChange={setP} onBlur={leaving}
   onKeys={(e,cur)=>{if(e.key==='Enter'||e.key===':'||(e.key==='Tab'&&!e.shiftKey)){e.preventDefault();if(cur.trim())valueRef.current?.focus();else cancel()}else if(e.key==='Backspace'&&!cur&&!v){e.preventDefault();cancel()}}}/>
  </span><span className="css-colon">:</span>
  <CssAutoInput kind="value" property={p.trim()} inputRef={valueRef} label="New property value" className="css-inline-input css-property-value" value={v} placeholder="value" onChange={setV} onBlur={leaving}
   onKeys={(e,cur)=>{const n=nudgeCssNumber(cur,e);if(n!==null){e.preventDefault();setV(n);return;}if(e.key==='Enter'||e.key===';'||(e.key==='Tab'&&!e.shiftKey)){e.preventDefault();if(cur.trim())void submit(p,cur,true);}else if(e.key==='Tab'&&e.shiftKey){e.preventDefault();nameRef.current?.focus()}else if(e.key==='Backspace'&&!cur){e.preventDefault();nameRef.current?.focus()}}}/>
  <span className="css-semi">;</span><span className="css-new-hint">{p.trim()?'Enter to add':'Type a property'} · Esc to cancel</span></div>;
}
function CssDeclarationRow({rule,declaration,enabled,overridden,colorValue,onUpdate,onRename,onEnabledChange,selected=false,onSelect,dk}:{dk?:string;selected?:boolean;onSelect?:(e:React.MouseEvent)=>void;rule:any;declaration:any;enabled:boolean;overridden:boolean;colorValue:string;onUpdate:CssUpdater;onRename:(rule:any,from:string,to:string,value:string,priority:string)=>Promise<void>;onEnabledChange:(enabled:boolean)=>void}){
 const [value,setValue]=useState(String(declaration.value||''));const [name,setName]=useState(String(declaration.property));const [priority,setPriority]=useState(String(declaration.priority||''));const [color,setColor]=useState(colorValue);
 const liveTimer=useRef<number>();
 useEffect(()=>{setValue(String(declaration.value||''));setName(String(declaration.property));setPriority(String(declaration.priority||''));setColor(colorValue)},[declaration.value,declaration.property,declaration.priority,colorValue]);
 const skip=useRef(false);const [expanded,setExpanded]=useState(false);const [menu,setMenu]=useState<{x:number;y:number}|null>(null);
 const decl=`${declaration.property}: ${value}${priority==='important'?' !important':''};`;
 const ruleText=()=>`${rule.inline?'element.style':rule.selector} {\n${(rule.declarations||[]).map((d:any)=>`  ${d.property}: ${d.value}${d.priority==='important'?' !important':''};`).join('\n')}\n}`;
 const copy=(t:string)=>{void navigator.clipboard.writeText(t);setMenu(null)};
 const commit=(next=value)=>{if(skip.current){skip.current=false;return;}if(enabled&&next!==String(declaration.value||''))void onUpdate(rule,declaration.property,next,priority)};
 const cancelEdit=(t:HTMLInputElement)=>{window.clearTimeout(liveTimer.current);skip.current=true;setName(String(declaration.property));if(value!==String(declaration.value||'')){setValue(String(declaration.value||''));void onUpdate(rule,declaration.property,String(declaration.value||''),String(declaration.priority||''));}t.blur();};
 const live=(next:string)=>{setValue(next);window.clearTimeout(liveTimer.current);liveTimer.current=window.setTimeout(()=>{if(enabled)void onUpdate(rule,declaration.property,next,priority)},250)};
 return <><div data-dk={dk} className={`css-declaration ${overridden?'overridden':''} ${enabled?'':'declaration-disabled'} ${selected?'css-selected':''}`} aria-selected={selected} title={overridden?'Overridden by a rule with higher specificity':undefined}
   onMouseDownCapture={e=>{if(!onSelect)return;const t=e.target as HTMLElement;if(e.ctrlKey||e.metaKey||e.shiftKey){if(t.closest('input[type=checkbox],input[type=color],.css-swatch'))return;e.preventDefault();e.stopPropagation();(document.activeElement as HTMLElement)?.blur?.();window.getSelection()?.removeAllRanges();onSelect(e);}}}
   onClickCapture={e=>{const t=e.target as HTMLElement;if((e.ctrlKey||e.metaKey||e.shiftKey)&&!t.closest('input[type=checkbox],input[type=color],.css-swatch')){e.preventDefault();e.stopPropagation();}}}
   onMouseUpCapture={e=>{if(e.ctrlKey||e.metaKey||e.shiftKey){e.preventDefault();e.stopPropagation();}}}
   onContextMenu={e=>{if((e.target as HTMLElement).closest('input:focus'))return;e.preventDefault();setMenu({x:e.clientX,y:e.clientY});}}>
  <input tabIndex={-1} className="css-declaration-enabled" type="checkbox" checked={enabled} aria-label={`Toggle ${declaration.property}`} onChange={e=>onEnabledChange(e.target.checked)}/>
  <CssAutoInput kind="prop" className="css-inline-input css-property-name" disabled={!enabled} value={name} onChange={setName} label={`${declaration.property} property name`} onBlur={()=>{if(skip.current){skip.current=false;return;}if(name!==declaration.property){if(!name.trim()){void onUpdate(rule,declaration.property,'');}else void onRename(rule,declaration.property,name,value,priority)}}} onKeys={(e,cur)=>{if(e.key==='Enter'||e.key===':'){e.preventDefault();setName(cur);(e.currentTarget.closest('.css-declaration')?.querySelector('.css-property-value') as HTMLInputElement|null)?.focus()}if(e.key==='Escape'){e.preventDefault();cancelEdit(e.currentTarget)}}}/>
  <span className="css-colon">:</span>{Array.isArray(declaration.longhands)&&declaration.longhands.length>0&&<button tabIndex={-1} type="button" className={`css-expand ${expanded?'open':''}`} aria-expanded={expanded} title={expanded?'Hide the properties this sets':'Show the properties this sets'} onClick={()=>setExpanded(x=>!x)}/>}
  {colorTokens(value).slice(0,6).map((tk,i)=>enabled?<CssValueTool key={i+':'+tk.index} forceKind="color" property={declaration.property} swatch={tk.text} value={tk.text} onChange={c=>{setColor(c);live(value.slice(0,tk.index)+c+value.slice(tk.index+tk.text.length))}}/>:<span key={i} className="css-swatch" style={{background:tk.text}}/>)}
  {enabled&&ANGLE_RE.test(value)&&<CssValueTool forceKind="angle" property={declaration.property} value={value} onChange={live}/>}
  {enabled&&valueToolKind(declaration.property,value)&&<CssValueTool property={declaration.property} value={value} onChange={live} siblings={rule.declarations||[]} onSetOther={(p,v)=>onUpdate(rule,p,v,'')}/>}
  <CssAutoInput kind="value" property={declaration.property} className="css-inline-input css-property-value" value={value} disabled={!enabled} onChange={setValue} label={`${declaration.property} value`} onBlur={()=>commit()} onKeys={(e,cur)=>{const n=nudgeCssNumber(cur,e);if(n!==null){e.preventDefault();live(n);return;}if(e.key==='Enter'||e.key===';'){e.preventDefault();window.clearTimeout(liveTimer.current);commit(cur);skip.current=true;e.currentTarget.blur();}if(e.key==='Escape'){e.preventDefault();cancelEdit(e.currentTarget)}}}/>
  <button tabIndex={-1} type="button" className={`css-important ${priority==='important'?'on':''}`} disabled={!enabled} title="Toggle !important" onClick={()=>{const next=priority==='important'?'':'important';setPriority(next);void onUpdate(rule,declaration.property,value,next)}}>!important</button><span className="css-semi">;</span>
 </div>{menu&&createPortal(<RowMenu x={menu.x} y={menu.y} onClose={()=>setMenu(null)} items={[
   ['Copy declaration',()=>copy(decl)],['Copy property',()=>copy(String(declaration.property))],['Copy value',()=>copy(value)],['Copy rule',()=>copy(ruleText())],
   ['Copy all declarations',()=>copy((rule.declarations||[]).map((d:any)=>`${d.property}: ${d.value}${d.priority==='important'?' !important':''};`).join('\n'))],null,
   [enabled?'Turn off':'Turn on',()=>{onEnabledChange(!enabled);setMenu(null)}],['Toggle !important',()=>{const next=priority==='important'?'':'important';setPriority(next);void onUpdate(rule,declaration.property,value,next);setMenu(null)}],
   ['Delete',()=>{void onUpdate(rule,declaration.property,'');setMenu(null)}]]}/>,document.querySelector('.app')||document.body)}{expanded&&Array.isArray(declaration.longhands)&&<div className="css-longhands">{declaration.longhands.map((l:any)=><div key={l.property} className="css-longhand"><span className="css-longhand-name">{l.property}</span><span className="css-colon">:</span> <span className="css-longhand-value">{l.value}</span><span className="css-semi">;</span></div>)}</div>}</>;
}

/* ---------- Chrome-like value editors: shadow, easing, filter ---------- */
const CURRENT_STYLE:{computed:Record<string,string>;pageColors:string[];vars:Record<string,string>}={computed:{},pageColors:[],vars:{}};
/** "a: b; c: d !important" or a whole rule → [{property,value,priority}] */
function parseCssDeclarations(text:string){const body=text.includes('{')?text.slice(text.indexOf('{')+1,text.lastIndexOf('}')>0?text.lastIndexOf('}'):undefined):text;
 return body.replace(/\/\*[\s\S]*?\*\//g,'').split(/;(?![^(]*\))|\n/).map(l=>l.trim()).filter(l=>/^(--[\w-]+|-?[a-z][a-z-]*)\s*:/i.test(l)).map(l=>{const i=l.indexOf(':');let v=l.slice(i+1).trim();const imp=/!\s*important\s*$/i.test(v);if(imp)v=v.replace(/\s*!\s*important\s*$/i,'');return {property:l.slice(0,i).trim().toLowerCase(),value:v,priority:imp?'important':''};}).filter(d=>d.value);}
type AnimRow={id:string;type:string;name:string;target:string;playState:string;currentTime:number;playbackRate:number;delay:number;endDelay:number;duration:number;iterations:number;direction:string;fill:string;easing:string;keyframes:{offset:number;easing:string;props:Record<string,string>}[];gone?:boolean};
function fmtMs(ms:number){return ms>=1000?`${Math.round(ms/10)/100}s`:`${Math.round(ms)}ms`;}
function AnimationsPanel({notify}:{notify:(s:string)=>void}){
 const [rows,setRows]=useState<AnimRow[]>([]);const [live,setLive]=useState(true);const [rate,setRate]=useState(1);const [sel,setSel]=useState('');const [err,setErr]=useState('');const [filter,setFilter]=useState('');
 const ruler=useRef<HTMLDivElement>(null);const [scrub,setScrub]=useState<number|null>(null);
 const load=async()=>{try{const r=await sendToPage<any>({type:'ANIM_LIST'});if(!r?.ok)throw new Error(r?.error||'Could not read animations.');setErr('');const now:AnimRow[]=r.animations||[];
   setRows(prev=>{const ids=new Set(now.map(x=>x.id));const kept=prev.filter(p=>!ids.has(p.id)).map(p=>({...p,gone:true,playState:'finished'}));return [...now,...kept].slice(0,200);});}catch(e){setErr(String(e instanceof Error?e.message:e))}};
 useEffect(()=>{void load();if(!live)return;const t=setInterval(()=>void load(),700);return()=>clearInterval(t)},[live]);
 const ctl=async(action:string,id?:string,value?:any)=>{try{const r=await sendToPage<any>({type:'ANIM_CONTROL',action,id,value});if(!r?.ok)throw new Error(r?.error||'Could not control the animation.');await load();}catch(e){notify(String(e instanceof Error?e.message:e))}};
 const shown=rows.filter(r=>!filter||`${r.name} ${r.target} ${r.type}`.toLowerCase().includes(filter.toLowerCase()));
 const span=Math.max(1000,...shown.map(r=>r.delay+(r.iterations<0?r.duration*3:r.duration*Math.max(1,r.iterations))+r.endDelay));
 const scale=(ms:number)=>`${Math.min(100,ms/span*100)}%`;
 const ticks=(()=>{const step=[50,100,200,250,500,1000,2000,5000,10000].find(s=>span/s<=8)||20000;const out=[];for(let t=0;t<=span;t+=step)out.push(t);return out;})();
 const seekAt=(clientX:number)=>{const r=ruler.current!.getBoundingClientRect();const ms=Math.max(0,Math.min(span,(clientX-r.left)/r.width*span));setScrub(ms);return ms;};
 const onRuler=(e:React.PointerEvent<HTMLDivElement>)=>{const el=e.currentTarget;el.setPointerCapture(e.pointerId);void ctl('seek',undefined,seekAt(e.clientX));let last=0;el.onpointermove=ev=>{const ms=seekAt(ev.clientX);const now=Date.now();if(now-last>60){last=now;void ctl('seek',undefined,ms)}};el.onpointerup=()=>{el.onpointermove=null};};
 const cur=rows.find(r=>r.id===sel);const allPaused=shown.length>0&&shown.filter(r=>!r.gone).every(r=>r.playState==='paused');
 return <div className="anim-panel">
  <div className="dt-toolbar anim-bar">
   <button className="icon-btn" title={allPaused?'Resume all':'Pause all'} aria-label={allPaused?'Resume all':'Pause all'} onClick={()=>void ctl(allPaused?'play':'pause')}>{allPaused?'▶':'❚❚'}</button>
   <button className="icon-btn" title="Replay all" aria-label="Replay all" onClick={()=>{setScrub(null);void ctl('replay')}}>↻</button>
   <div className="vt-seg anim-speed" role="group" aria-label="Playback speed">{[1,0.25,0.1].map(s=><button key={s} className={rate===s?'on':''} onClick={()=>{setRate(s);void ctl('rate',undefined,s)}}>{s*100}%</button>)}</div>
   <label className="dt-check"><input type="checkbox" checked={live} onChange={e=>setLive(e.target.checked)}/> Live</label>
   <input className="dt-filter" placeholder="Filter" aria-label="Filter animations" value={filter} onChange={e=>setFilter(e.target.value)}/>
   <button className="dt-tool" onClick={()=>{setRows([]);setSel('');setScrub(null);void load()}}>Clear</button>
   <span className="anim-count">{shown.filter(r=>!r.gone).length} running</span>
  </div>
  {err&&<div className="vt-err anim-err">{err}</div>}
  <div className="anim-grid">
   <div className="anim-head"><span>Animation</span><div className="anim-ruler" ref={ruler} onPointerDown={onRuler} title="Drag to scrub all animations">{ticks.map(t=><span key={t} style={{left:scale(t)}}>{fmtMs(t)}</span>)}{scrub!==null&&<i className="anim-playhead" style={{left:scale(scrub)}}/>}</div></div>
   <div className="anim-rows">{!shown.length&&<div className="dt-empty">No animations yet. Trigger one on the page (hover, click, load) and it shows up here while Live is on.</div>}
    {shown.map(r=>{const reps=r.iterations<0?Math.max(3,Math.ceil((span-r.delay)/Math.max(1,r.duration))):Math.max(1,Math.ceil(r.iterations));const pos=r.delay+Math.min(r.currentTime,r.iterations<0?Infinity:r.duration*Math.max(1,r.iterations))%(span+1);
     return <div key={r.id} className={`anim-row ${sel===r.id?'on':''} ${r.gone?'gone':''}`} onClick={()=>setSel(r.id)} onMouseEnter={()=>!r.gone&&void sendToPage({type:'ANIM_HIGHLIGHT',id:r.id}).catch(()=>{})}>
      <div className="anim-label"><b title={r.name}>{r.name}</b><span title={r.target}>{r.target}</span><em className={`anim-state s-${r.playState}`}>{r.type==='CSS transition'?'transition':r.type==='Web animation'?'WAAPI':'css'} · {r.playState}</em></div>
      <div className="anim-track">
       {r.delay>0&&<i className="anim-delay" style={{left:0,width:scale(r.delay)}} title={`Delay ${fmtMs(r.delay)}`}/>}
       {Array.from({length:Math.min(reps,40)},(_,k)=><i key={k} className={`anim-iter ${k>0?'rep':''}`} style={{left:scale(r.delay+k*r.duration),width:scale(r.duration)}} title={`${r.name}: ${fmtMs(r.duration)} ${r.easing}`}>{k===0&&r.keyframes.map((f,j)=><b key={j} className="anim-kf" style={{left:`${(f.offset??0)*100}%`}}/>)}</i>)}
       {!r.gone&&<i className="anim-now" style={{left:scale(r.delay+(r.currentTime%(r.duration*Math.max(1,reps)||1)))}}/>}
      </div></div>})}</div>
  </div>
  {cur&&<div className="anim-detail">
   <div className="anim-detail-head"><b>{cur.name}</b><span>{cur.type} on <code>{cur.target}</code></span>
    {!cur.gone&&<span className="anim-detail-actions"><button className="dt-tool" onClick={()=>void ctl(cur.playState==='paused'?'play':'pause',cur.id)}>{cur.playState==='paused'?'Play':'Pause'}</button><button className="dt-tool" onClick={()=>void ctl('replay',cur.id)}>Replay</button></span>}</div>
   {!cur.gone&&<div className="anim-timing">{([['duration','Duration'],['delay','Delay']] as const).map(([k,l])=><label key={k}><span>{l} (ms)</span><input type="number" min={0} value={Math.round(cur[k])} onChange={e=>void ctl('timing',cur.id,{[k]:Number(e.target.value)})}/></label>)}
    <label><span>Repeats</span><input type="number" min={0} value={cur.iterations<0?'':cur.iterations} placeholder="∞" onChange={e=>void ctl('timing',cur.id,{iterations:e.target.value===''?Infinity:Number(e.target.value)})}/></label>
    <label><span>Easing</span><input value={cur.easing} onChange={e=>void ctl('timing',cur.id,{easing:e.target.value})}/></label>
    <label><span>Direction</span><select value={cur.direction} onChange={e=>void ctl('timing',cur.id,{direction:e.target.value})}>{['normal','reverse','alternate','alternate-reverse'].map(d=><option key={d}>{d}</option>)}</select></label></div>}
   <div className="anim-kfs">{cur.keyframes.map((f,i)=><div key={i} className="anim-kf-row"><span className="anim-kf-off">{Math.round((f.offset??0)*100)}%</span><code>{Object.entries(f.props).map(([p,v])=>`${p.replace(/[A-Z]/g,m=>'-'+m.toLowerCase())}: ${v}`).join('; ')||'—'}</code></div>)}</div>
   <p className="anim-note">Timing changes apply to this run in the page only; edit the CSS in Styles to keep them.</p>
  </div>}
 </div>;
}
function VtRange(props:React.InputHTMLAttributes<HTMLInputElement>){const min=Number(props.min??0),max=Number(props.max??100),v=Number(props.value??min);const p=Math.max(0,Math.min(100,(v-min)/((max-min)||1)*100));return <input type="range" {...props} className={`vt-range ${props.className||''}`} style={{...(props.style||{}),['--p' as any]:p+'%'}}/>;}
/* color helpers */
const COLOR_IN_VALUE=/(#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)|\b(?:transparent|currentcolor|[a-z]{3,20})\b)/i;
function cssToRgba(c:string):[number,number,number,number]|null{const ctx=document.createElement('canvas').getContext('2d');if(!ctx)return null;ctx.fillStyle='#010203';ctx.fillStyle=c;const f=String(ctx.fillStyle);if(f==='#010203'&&!/^#010203$/i.test(c.trim()))return null;
 if(f.startsWith('#')){const n=parseInt(f.slice(1),16);return [n>>16&255,n>>8&255,n&255,1];}const m=f.match(/[\d.]+/g);return m?[+m[0],+m[1],+m[2],m[3]!==undefined?+m[3]:1]:null;}
function colorTokens(v:string):{text:string;index:number}[]{const out:{text:string;index:number}[]=[];if(/^\s*(inherit|initial|unset|revert|none)\s*$/i.test(v))return out;
 const re=/(#[0-9a-f]{3,8}\b|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*\)|[a-z]+)/gi;let m:RegExpExecArray|null;
 while((m=re.exec(v))){const t=m[0],i=m.index;const prev=v[i-1]||'';if(/[-\w(]/.test(prev)&&!/^(#|rgb|hsl|hwb|lab|lch|oklab|oklch|color)/i.test(t))continue;if(/[\w-]/.test(v[i+t.length]||'')&&/^[a-z]+$/i.test(t))continue;
  if(/^(url|var|calc|env|attr)$/i.test(t))continue;if(/^[a-z]+$/i.test(t)&&!CSS_NAMED_COLORS.includes(t.toLowerCase())&&!/^(transparent|currentcolor)$/i.test(t))continue;
  if(cssToRgba(t))out.push({text:t,index:i});}
 return out;}
function colorSwatchFor(v:string):string{for(const m of v.matchAll(new RegExp(COLOR_IN_VALUE.source,'gi'))){if(cssToRgba(m[0]))return m[0];}return '';}
function replaceColorIn(v:string,c:string):string{const cur=colorSwatchFor(v);return cur?v.replace(cur,c):c;}
function rgbToHsv(r:number,g:number,b:number){r/=255;g/=255;b/=255;const mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;let h=0;if(d){h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;h*=60;if(h<0)h+=360;}return {h,s:mx?d/mx:0,v:mx};}
function hsvToRgb(h:number,s:number,v:number):[number,number,number]{const f=(n:number)=>{const k=(n+h/60)%6;return Math.round((v-v*s*Math.max(0,Math.min(k,4-k,1)))*255)};return [f(5),f(3),f(1)];}
function rgbToHsl(r:number,g:number,b:number){r/=255;g/=255;b/=255;const mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2,d=mx-mn;let h=0,s=0;if(d){s=d/(1-Math.abs(2*l-1));h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;h*=60;if(h<0)h+=360;}return [Math.round(h),Math.round(s*100),Math.round(l*100)];}
function formatColor(rgb:[number,number,number],a:number,fmt:'hex'|'rgb'|'hsl'){const al=Math.round(a*100)/100;if(fmt==='hex'){const h=rgb.map(n=>n.toString(16).padStart(2,'0')).join('');return '#'+h+(al<1?Math.round(al*255).toString(16).padStart(2,'0'):'');}
 if(fmt==='hsl'){const [h,s,l]=rgbToHsl(...rgb);return al<1?`hsl(${h} ${s}% ${l}% / ${al})`:`hsl(${h}, ${s}%, ${l}%)`;}return al<1?`rgba(${rgb.join(', ')}, ${al})`:`rgb(${rgb.join(', ')})`;}
function luminance([r,g,b]:number[]){const f=(c:number)=>{c/=255;return c<=0.03928?c/12.92:Math.pow((c+0.055)/1.055,2.4)};return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b);}
function contrastRatio(fg:number[],bg:number[]){const a=fg[3]??1;const mix=[0,1,2].map(i=>fg[i]*a+bg[i]*(1-a));const l1=luminance(mix),l2=luminance(bg);return (Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05);}
const MATERIAL_COLORS=['#f44336','#e91e63','#9c27b0','#673ab7','#3f51b5','#2196f3','#03a9f4','#00bcd4','#009688','#4caf50','#8bc34a','#cddc39','#ffeb3b','#ffc107','#ff9800','#ff5722','#795548','#9e9e9e','#607d8b','#000000','#ffffff'];
function ColorEditor({value,onChange,contrastWith}:{value:string;onChange:(v:string)=>void;contrastWith?:string}){
 const [palette,setPalette]=useState<'page'|'material'|'recent'>(CURRENT_STYLE.pageColors.length?'page':'material');
 const start=cssToRgba(value)||[0,0,0,1];const [hsv,setHsv]=useState(()=>rgbToHsv(start[0],start[1],start[2]));const [alpha,setAlpha]=useState(start[3]);
 const [fmt,setFmt]=useState<'hex'|'rgb'|'hsl'>(/^#/.test(value.trim())?'hex':/^hsl/i.test(value.trim())?'hsl':'rgb');
 const rgb=hsvToRgb(hsv.h,hsv.s,hsv.v);const text=formatColor(rgb,alpha,fmt);const [typed,setTyped]=useState<string|null>(null);
 const emit=(h:typeof hsv,a:number,f=fmt)=>{setHsv(h);setAlpha(a);setTyped(null);onChange(formatColor(hsvToRgb(h.h,h.s,h.v),a,f));};
 const sv=(e:React.PointerEvent<HTMLDivElement>)=>{const el=e.currentTarget;const f=(ev:{clientX:number;clientY:number})=>{const r=el.getBoundingClientRect();emit({h:hsv.h,s:Math.max(0,Math.min(1,(ev.clientX-r.left)/r.width)),v:Math.max(0,Math.min(1,1-(ev.clientY-r.top)/r.height))},alpha)};el.setPointerCapture(e.pointerId);f(e);el.onpointermove=f;el.onpointerup=()=>{el.onpointermove=null};};
 const pageColors=useMemo(()=>{try{return JSON.parse(sessionStorage.getItem('dtk-recent-colors')||'[]') as string[]}catch{return []}},[]);
 useEffect(()=>()=>{try{const list=[text,...pageColors.filter(c=>c!==text)].slice(0,16);sessionStorage.setItem('dtk-recent-colors',JSON.stringify(list))}catch{}},[text]);
 const eye=async()=>{const E=(window as any).EyeDropper;if(!E)return;try{const r=await new E().open();const c=cssToRgba(r.sRGBHex);if(c)emit(rgbToHsv(c[0],c[1],c[2]),alpha)}catch{}};
 return <div className="vt-body vt-color">
  <div className="cp-sv" style={{background:`hsl(${hsv.h} 100% 50%)`}} onPointerDown={sv} role="slider" aria-label="Saturation and brightness"><span style={{left:`${hsv.s*100}%`,top:`${(1-hsv.v)*100}%`,background:`rgb(${rgb.join(',')})`}}/></div>
  <div className="cp-row">{'EyeDropper' in window&&<button className="cp-eye" title="Pick a colour from the screen" aria-label="Pick a colour from the screen" onClick={()=>void eye()}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m2 22 1-1h3l9-9"/><path d="M3 21v-3l9-9"/><path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z"/></svg></button>}
   <span className="cp-chip" style={{['--c' as any]:text}}/>
   <div className="cp-bars"><VtRange className="cp-hue" min={0} max={360} step={1} value={Math.round(hsv.h)} aria-label="Hue" onChange={e=>emit({...hsv,h:Number(e.target.value)},alpha)}/>
    <VtRange className="cp-alpha" min={0} max={1} step={0.01} value={alpha} aria-label="Opacity" style={{['--c' as any]:`rgb(${rgb.join(',')})`}} onChange={e=>emit(hsv,Number(e.target.value))}/></div></div>
  <div className="cp-row"><input className="vt-text cp-text" aria-label="Colour value" value={typed??text} spellCheck={false} onChange={e=>{setTyped(e.target.value);const c=cssToRgba(e.target.value);if(c){setHsv(rgbToHsv(c[0],c[1],c[2]));setAlpha(c[3]);onChange(e.target.value.trim())}}}/>
   <div className="vt-seg cp-fmt" role="group" aria-label="Colour format">{(['hex','rgb','hsl'] as const).map(f=><button key={f} className={fmt===f?'on':''} onClick={()=>{setFmt(f);emit(hsv,alpha,f)}}>{f.toUpperCase()}</button>)}</div></div>
  {contrastWith&&(()=>{let bg=cssToRgba(contrastWith);const clear=!bg||bg[3]===0;if(clear)bg=[255,255,255,1];const r=contrastRatio([...rgb,alpha],bg!);const big=parseFloat(CURRENT_STYLE.computed['font-size']||'16')>=24||(parseFloat(CURRENT_STYLE.computed['font-size']||'16')>=18.66&&Number(CURRENT_STYLE.computed['font-weight'])>=700);const aa=big?3:4.5,aaa=big?4.5:7;
   return <div className="cp-contrast"><span className="cp-cbg" style={{background:clear?'#fff':contrastWith}}><b style={{color:text}}>Aa</b></span><div><div>Contrast ratio <b>{r.toFixed(2)}</b>{clear&&<em> (background is transparent, checked against white)</em>}</div>
    <div className="cp-badges"><span className={r>=aa?'ok':'bad'}>{r>=aa?'✓':'✕'} AA {aa}</span><span className={r>=aaa?'ok':'bad'}>{r>=aaa?'✓':'✕'} AAA {aaa}</span></div></div></div>})()}
  <div className="cp-pal-head"><select aria-label="Palette" value={palette} onChange={e=>setPalette(e.target.value as any)}>{CURRENT_STYLE.pageColors.length>0&&<option value="page">Page colors</option>}<option value="material">Material</option>{pageColors.length>0&&<option value="recent">Recent</option>}</select></div>
  <div className="cp-recent">{(palette==='page'?CURRENT_STYLE.pageColors:palette==='material'?MATERIAL_COLORS:pageColors).slice(0,24).map(c=><button key={c} title={c} aria-label={`Use ${c}`} style={{['--c' as any]:c}} onClick={()=>{const x=cssToRgba(c);if(x)emit(rgbToHsv(x[0],x[1],x[2]),x[3])}}/>)}</div>
  {false&&pageColors.length>0&&<div className="cp-recent"><span>Recent</span>{pageColors.slice(0,12).map(c=><button key={c} title={c} aria-label={`Use ${c}`} style={{['--c' as any]:c}} onClick={()=>{const x=cssToRgba(c);if(x)emit(rgbToHsv(x[0],x[1],x[2]),x[3])}}/>)}</div>}
 </div>;
}
const ANGLE_RE=/-?\d*\.?\d+(deg|grad|rad|turn)\b/i;
function angleToDeg(t:string){const m=t.match(/(-?\d*\.?\d+)(deg|grad|rad|turn)/i);if(!m)return 0;const n=parseFloat(m[1]);const u=m[2].toLowerCase();return u==='deg'?n:u==='rad'?n*180/Math.PI:u==='grad'?n*0.9:n*360;}
function degToUnit(d:number,u:string){const v=u==='deg'?d:u==='rad'?d*Math.PI/180:u==='grad'?d/0.9:d/360;return Math.round(v*(u==='deg'?1:u==='grad'?10:1000))/(u==='deg'?1:u==='grad'?10:1000);}
function AngleEditor({value,onChange}:{value:string;onChange:(v:string)=>void}){
 const all=[...value.matchAll(new RegExp(ANGLE_RE.source,'gi'))];const [idx,setIdx]=useState(0);const cur=all[Math.min(idx,all.length-1)];
 const unit=(cur?.[1]||'deg').toLowerCase();const deg=angleToDeg(cur?.[0]||'0deg');const [text,setText]=useState<string|null>(null);
 const put=(d:number,u=unit)=>{if(!cur)return;const t=`${degToUnit(d,u)}${u}`;const at=cur.index!;onChange(value.slice(0,at)+t+value.slice(at+cur[0].length));setText(null);};
 const dial=(e:React.PointerEvent<HTMLDivElement>)=>{const el=e.currentTarget;const f=(ev:PointerEvent|React.PointerEvent)=>{const r=el.getBoundingClientRect();let d=Math.atan2(ev.clientY-(r.top+r.height/2),ev.clientX-(r.left+r.width/2))*180/Math.PI+90;if(d<0)d+=360;d=ev.shiftKey?Math.round(d/15)*15:Math.round(d);
   // keep the turn count of the current value (e.g. 400deg stays past one turn)
   const turns=Math.floor(deg/360);put(d+turns*360)};el.setPointerCapture(e.pointerId);f(e);el.onpointermove=f as any;el.onpointerup=()=>{el.onpointermove=null};};
 return <div className="vt-body vt-angle">
  {all.length>1&&<div className="vt-seg" role="group" aria-label="Which angle">{all.map((m,i)=><button key={i} className={i===idx?'on':''} onClick={()=>setIdx(i)}>{m[0]}</button>)}</div>}
  <div className="ang-wrap"><div className="ang-dial" onPointerDown={dial} role="slider" aria-label="Angle" aria-valuenow={Math.round(deg)} tabIndex={0} onKeyDown={e=>{const s=e.shiftKey?15:1;if(e.key==='ArrowRight'||e.key==='ArrowUp'){e.preventDefault();put(deg+s)}if(e.key==='ArrowLeft'||e.key==='ArrowDown'){e.preventDefault();put(deg-s)}}}>
   {[0,45,90,135,180,225,270,315].map(t=><i key={t} className="ang-tick" style={{transform:`rotate(${t}deg)`}}/>)}
   <span className="ang-sector" style={{['--a' as any]:`${((deg%360)+360)%360}deg`}}/><span className="ang-hand" style={{transform:`rotate(${deg}deg)`}}/></div>
   <div className="ang-side"><div className="ang-num"><input className="vt-text" aria-label="Angle value" value={text??String(degToUnit(deg,unit))} onChange={e=>{setText(e.target.value);const n=parseFloat(e.target.value);if(isFinite(n))put(angleToDeg(n+unit))}} onKeyDown={e=>{const s=e.shiftKey?15:1;if(e.key==='ArrowUp'){e.preventDefault();put(deg+s)}if(e.key==='ArrowDown'){e.preventDefault();put(deg-s)}}}/>
    <select aria-label="Angle unit" value={unit} onChange={e=>put(deg,e.target.value)}>{['deg','rad','grad','turn'].map(u=><option key={u}>{u}</option>)}</select></div>
    <div className="ang-presets">{[0,45,90,180,270].map(d=><button key={d} type="button" onClick={()=>put(d)}>{d}°</button>)}</div></div></div>
  <div className="vt-code">Drag the dial (Shift snaps to 15°) or use ↑/↓.</div>
 </div>;
}
function splitTop(s:string){const out:string[]=[];let d=0,cur='';for(const ch of s){if(ch==='(')d++;if(ch===')')d--;if(ch===','&&d===0){out.push(cur.trim());cur='';}else cur+=ch;}if(cur.trim())out.push(cur.trim());return out;}
type GStop={color:string;pos:number};
function parseGradient(v:string){const m=v.match(/((?:repeating-)?(linear|radial|conic)-gradient)\(/i);if(!m)return null;const start=m.index!+m[0].length;let d=1,i=start;for(;i<v.length&&d;i++){if(v[i]==='(')d++;if(v[i]===')')d--;}
 const inner=v.slice(start,i-1);const parts=splitTop(inner);let head='';if(parts.length&&!colorTokens(parts[0]).length||(parts[0]&&/^(to |at |from |circle|ellipse|closest|farthest|-?[\d.]+(deg|turn|rad|grad))/i.test(parts[0]))){head=parts.shift()!;}
 const stops:GStop[]=parts.map((p,k)=>{const c=colorTokens(p)[0];const rest=c?p.replace(c.text,'').trim():p;const pos=parseFloat(rest);return {color:c?.text||'black',pos:isFinite(pos)&&/%/.test(rest)?pos:NaN};});
 const n=stops.length;stops.forEach((s,k)=>{if(!isFinite(s.pos))s.pos=n>1?Math.round(k/(n-1)*100):0});
 return {fn:m[1].toLowerCase(),type:m[2].toLowerCase(),head,stops,start:m.index!,end:i};}
function GradientEditor({value,onChange}:{value:string;onChange:(v:string)=>void}){
 const g0=parseGradient(value);const [g,setG]=useState(()=>g0||{fn:'linear-gradient',type:'linear',head:'90deg',stops:[{color:'#ffffff',pos:0},{color:'#000000',pos:100}],start:0,end:0});const [sel,setSel]=useState(0);const bar=useRef<HTMLDivElement>(null);
 const text=(x:typeof g)=>{const st=[...x.stops].sort((p,q)=>p.pos-q.pos).map(s=>`${s.color} ${Math.round(s.pos*10)/10}%`);return `${x.fn}(${x.head?x.head+', ':''}${st.join(', ')})`;};
 const put=(x:typeof g)=>{setG(x);const t=text(x);const cur=parseGradient(value);onChange(cur?value.slice(0,cur.start)+t+value.slice(cur.end):t);};
 const setStop=(k:number,s:Partial<GStop>)=>put({...g,stops:g.stops.map((o,j)=>j===k?{...o,...s}:o)});
 const posAt=(x:number)=>{const r=bar.current!.getBoundingClientRect();return Math.max(0,Math.min(100,Math.round((x-r.left)/r.width*1000)/10));};
 const dragStop=(k:number)=>(e:React.PointerEvent)=>{e.stopPropagation();setSel(k);const el=e.currentTarget as HTMLElement;el.setPointerCapture(e.pointerId);let last=g;el.onpointermove=ev=>{last={...last,stops:last.stops.map((o,j)=>j===k?{...o,pos:posAt(ev.clientX)}:o)};setG(last);};el.onpointerup=()=>{el.onpointermove=null;put(last)};};
 const addStop=(e:React.PointerEvent)=>{const pos=posAt(e.clientX);const sorted=[...g.stops].sort((p,q)=>p.pos-q.pos);const near=sorted.reduce((b,s)=>Math.abs(s.pos-pos)<Math.abs(b.pos-pos)?s:b,sorted[0]);put({...g,stops:[...g.stops,{color:near?.color||'#888888',pos}]});setSel(g.stops.length);};
 const s=g.stops[Math.min(sel,g.stops.length-1)];const angle=g.type==='linear'?(/^-?[\d.]+(deg|turn|rad|grad)$/.test(g.head)?angleToDeg(g.head):({'to top':0,'to right':90,'to bottom':180,'to left':270} as any)[g.head||'to bottom']??180):0;
 const preview=`${g.fn.startsWith('repeating')?'':''}linear-gradient(90deg, ${[...g.stops].sort((p,q)=>p.pos-q.pos).map(x=>`${x.color} ${x.pos}%`).join(', ')})`;
 return <div className="vt-body vt-gradient">
  <div className="vt-seg" role="group" aria-label="Gradient type">{(['linear','radial','conic'] as const).map(t=><button key={t} className={g.type===t?'on':''} onClick={()=>put({...g,type:t,fn:(g.fn.startsWith('repeating-')?'repeating-':'')+t+'-gradient',head:t==='linear'?'90deg':t==='radial'?'circle':'from 0deg'})}>{t[0].toUpperCase()+t.slice(1)}</button>)}</div>
  <div className="gr-preview" style={{background:text(g)}}/>
  <div className="gr-bar" ref={bar} onPointerDown={addStop} title="Click to add a colour stop"><div className="gr-fill" style={{background:preview}}/>
   {g.stops.map((x,k)=><button key={k} type="button" className={`gr-stop ${k===sel?'on':''}`} style={{left:x.pos+'%',['--c' as any]:x.color}} aria-label={`Stop ${k+1}: ${x.color} at ${x.pos}%`} onPointerDown={dragStop(k)}/>)}</div>
  <div className="gr-row"><span>Stop</span><input className="vt-text" aria-label="Stop position" type="number" min={0} max={100} value={s?.pos??0} onChange={e=>setStop(sel,{pos:Number(e.target.value)})}/><i>%</i>
   <button className="vt-link" disabled={g.stops.length<=2} onClick={()=>{put({...g,stops:g.stops.filter((_,j)=>j!==sel)});setSel(0)}}>Remove stop</button></div>
  {s&&<ColorEditor key={sel+':'+g.stops.length} value={s.color} onChange={c=>setStop(sel,{color:c})}/>}
  {g.type==='linear'?<label className="vt-row"><span>Angle</span><VtRange min={0} max={360} value={angle} onChange={e=>put({...g,head:e.target.value+'deg'})}/><input type="number" value={angle} onChange={e=>put({...g,head:e.target.value+'deg'})}/><span/></label>
   :<label className="vt-row"><span>{g.type==='radial'?'Shape':'Start'}</span><input className="vt-text" style={{gridColumn:'2 / -1'}} value={g.head} placeholder={g.type==='radial'?'circle at center':'from 0deg'} onChange={e=>put({...g,head:e.target.value})}/></label>}
  <label className="vt-check"><input type="checkbox" checked={g.fn.startsWith('repeating-')} onChange={e=>put({...g,fn:(e.target.checked?'repeating-':'')+g.type+'-gradient'})}/> Repeating</label>
 </div>;
}
function RowMenu({x,y,items,onClose}:{x:number;y:number;items:([string,()=>void]|null)[];onClose:()=>void}){
 const ref=useRef<HTMLDivElement>(null);const [p,setP]=useState({x,y});
 useLayoutEffect(()=>{const el=ref.current;if(!el)return;setP({x:Math.min(x,innerWidth-el.offsetWidth-6),y:y+el.offsetHeight>innerHeight-6?Math.max(6,y-el.offsetHeight):y});
  el.querySelector('button')?.focus();const off=(e:MouseEvent)=>{if(!el.contains(e.target as Node))onClose()};const k=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.stopPropagation();onClose()}};document.addEventListener('mousedown',off,true);document.addEventListener('keydown',k,true);return()=>{document.removeEventListener('mousedown',off,true);document.removeEventListener('keydown',k,true)}},[]);
 return <div ref={ref} className="row-menu" role="menu" style={{left:p.x,top:p.y}} onKeyDown={e=>{const b=[...ref.current!.querySelectorAll('button')];const i=b.indexOf(document.activeElement as HTMLButtonElement);if(e.key==='ArrowDown'){e.preventDefault();b[(i+1)%b.length].focus()}if(e.key==='ArrowUp'){e.preventDefault();b[(i-1+b.length)%b.length].focus()}}}>
  {items.map((it,i)=>it?<button key={i} role="menuitem" onClick={it[1]}>{it[0]}</button>:<hr key={i}/>)}</div>;
}
function FloatList({anchor,children,onClose}:{anchor:React.RefObject<HTMLElement>;children:React.ReactNode;onClose:()=>void}){
 const [r,setR]=useState<DOMRect|null>(null);
 useLayoutEffect(()=>{const upd=()=>anchor.current&&setR(anchor.current.getBoundingClientRect());upd();addEventListener('resize',upd);addEventListener('scroll',upd,true);
  const off=(e:MouseEvent)=>{const t=e.target as Node;if(!anchor.current?.contains(t)&&!(t as HTMLElement).closest?.('.vt-float'))onClose()};document.addEventListener('mousedown',off,true);
  return()=>{removeEventListener('resize',upd);removeEventListener('scroll',upd,true);document.removeEventListener('mousedown',off,true)}},[]);
 if(!r)return null;const max=220;const below=innerHeight-r.bottom-8;const up=below<140&&r.top>below;
 return createPortal(<div className="vt-float ff-list" role="listbox" onMouseDown={e=>e.preventDefault()} style={{left:r.left,width:r.width,maxHeight:Math.min(max,(up?r.top:below)-6),...(up?{bottom:innerHeight-r.top+3}:{top:r.bottom+3})}}>{children}</div>,document.querySelector('.app')||document.body);
}
function VarsEditor({value,onChange}:{value:string;onChange:(v:string)=>void}){
 const used=[...new Set([...value.matchAll(/var\(\s*(--[\w-]+)/g)].map(m=>m[1]))];
 const [res,setRes]=useState<{values:Record<string,string>;all:Record<string,string>}|null>(null);const [err,setErr]=useState('');
 const [edit,setEdit]=useState<Record<string,string>>({});const [q,setQ]=useState('');const [swap,setSwap]=useState<string|null>(null);
 const load=async()=>{try{const r=await sendToPage<any>({type:'CSS_VARS_RESOLVE',names:used});if(!r?.ok)throw new Error(r?.error||'Could not read variables.');setRes({values:r.values||{},all:r.all||{}});}catch(e){setErr(String(e instanceof Error?e.message:e))}};
 useEffect(()=>{void load()},[value]);
 const setVar=async(name:string,v:string)=>{try{const r=await sendToPage<any>({type:'CSS_RULE_UPDATE',inline:true,property:name,value:v,priority:''});if(!r?.ok)throw new Error(r?.error||'Could not set it.');await load();}catch(e){setErr(String(e instanceof Error?e.message:e))}};
 const isColor=(v:string)=>!!v&&!!cssToRgba(v)&&!/^-?[\d.]+[a-z%]*$/i.test(v);
 const allNames=Object.keys(res?.all||{}).sort();const list=allNames.filter(n=>!q||n.includes(q.toLowerCase())).slice(0,200);
 return <div className="vt-body vt-vars">
  {err&&<div className="vt-err">{err}</div>}
  <div className="vars-head">Used in this value</div>
  {used.map(n=>{const cur=res?.values[n]??'';const missing=res&&!cur;return <div key={n} className="var-item">
   <div className="var-name"><code>{n}</code><button className="vt-link" onClick={()=>setSwap(swap===n?null:n)} aria-expanded={swap===n}>{swap===n?'Cancel':'Swap'}</button></div>
   <div className="var-val">{isColor(cur)&&<span className="var-sw" style={{['--c' as any]:cur}}/>}<input className="vt-text" aria-label={`Value of ${n} on this element`} value={edit[n]??cur} placeholder={missing?'Not defined here':''} onChange={e=>setEdit(x=>({...x,[n]:e.target.value}))} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();void setVar(n,(edit[n]??cur).trim())}}} onBlur={()=>{if(edit[n]!==undefined&&edit[n]!==cur)void setVar(n,edit[n].trim())}}/></div>
   {missing&&<div className="var-note">Not defined for this element: the fallback in var(…) is used, if any.</div>}
   {swap===n&&<div className="var-swap"><input className="vt-text" autoFocus placeholder={`Search ${allNames.length} variables`} value={q} onChange={e=>setQ(e.target.value)}/>
    <div className="var-list">{list.map(v=><button key={v} type="button" className={v===n?'on':''} onClick={()=>{onChange(value.replace(new RegExp('var\\(\\s*'+n.replace(/[-]/g,'\\-')+'(?![\\w-])','g'),'var('+v));setSwap(null);setQ('')}}><code>{v}</code>{isColor(res!.all[v])&&<span className="var-sw" style={{['--c' as any]:res!.all[v]}}/>}<span>{res!.all[v]}</span></button>)}{!list.length&&<div className="var-note">No matching variables.</div>}</div></div>}
  </div>})}
  <div className="vt-code">Editing a value sets it on this element only (element.style), so other elements keep theirs.</div>
 </div>;
}
function valueToolKind(prop:string,value=''):''|'shadow'|'easing'|'filter'|'transform'|'flex'|'grid'|'font'|'vars'|'gradient'{if(/(repeating-)?(linear|radial|conic)-gradient\(/i.test(value))return 'gradient';if(/var\(\s*--/.test(value))return 'vars';if(/^(font-family|font-size|font-weight|line-height|letter-spacing)$/.test(prop))return 'font';if(prop==='display'){const v=value.trim();if(/^(inline-)?flex$/.test(v))return 'flex';if(/^(inline-)?grid$/.test(v))return 'grid';return '';}if(prop==='transform')return 'transform';if(/^(box|text)-shadow$/.test(prop))return 'shadow';if(/^(animation|transition)(-timing-function)?$/.test(prop))return 'easing';if(/^(backdrop-)?filter$/.test(prop))return 'filter';return '';}
const EASING_PRESETS:[string,number[]][]=[['ease',[0.25,0.1,0.25,1]],['linear',[0,0,1,1]],['ease-in',[0.42,0,1,1]],['ease-out',[0,0,0.58,1]],['ease-in-out',[0.42,0,0.58,1]],['in-out-sine',[0.45,0.05,0.55,0.95]],['out-back',[0.18,0.89,0.32,1.28]],['in-back',[0.6,-0.28,0.74,0.05]],['standard',[0.4,0,0.2,1]]];
const EASING_RE=/cubic-bezier\([^)]*\)|\b(ease-in-out|ease-in|ease-out|ease|linear)\b/;
function parseEasing(v:string):number[]{const m=v.match(EASING_RE);if(!m)return [0.25,0.1,0.25,1];if(m[0].startsWith('cubic')){const n=m[0].slice(13,-1).split(',').map(Number);if(n.length===4&&n.every(isFinite))return n;}return (EASING_PRESETS.find(p=>p[0]===m[0])||EASING_PRESETS[0])[1];}
function easingText(p:number[]):string{const r=p.map(n=>Math.round(n*100)/100);const named=EASING_PRESETS.slice(0,5).find(([,q])=>q.every((x,i)=>x===r[i]));return named?named[0]:`cubic-bezier(${r.join(', ')})`;}
function parseShadow(v:string){const first=(v.split(/,(?![^(]*\))/)[0]||'').trim();const inset=/\binset\b/.test(first);const color=(first.match(/(rgba?\([^)]*\)|hsla?\([^)]*\)|#[0-9a-f]{3,8}\b|\b[a-z]+\b(?<!inset))/i)||[])[0]||'rgba(0, 0, 0, 0.25)';const nums=(first.replace(color,'').match(/-?\d*\.?\d+(px)?/g)||[]).map(n=>parseFloat(n));return {inset,x:nums[0]??0,y:nums[1]??2,blur:nums[2]??8,spread:nums[3]??0,color};}
const FILTERS:[string,number,number,number,string][]=[['blur',0,40,0,'px'],['brightness',0,3,1,''],['contrast',0,3,1,''],['saturate',0,3,1,''],['grayscale',0,1,0,''],['sepia',0,1,0,''],['invert',0,1,0,''],['opacity',0,1,1,''],['hue-rotate',0,360,0,'deg']];
function parseFilters(v:string){const out:Record<string,number>={};for(const [n,,,d] of FILTERS){const m=v.match(new RegExp(n+'\\(\\s*(-?[\\d.]+)'));out[n]=m?parseFloat(m[1]):d;}return out;}
function CssValueTool({property,value,onChange,siblings=[],onSetOther,forceKind,swatch}:{property:string;value:string;onChange:(v:string)=>void;siblings?:any[];onSetOther?:(p:string,v:string)=>Promise<void>|void;forceKind?:'color'|'angle';swatch?:string}){
 const [kindAtOpen,setKindAtOpen]=useState<string>('');const live=forceKind||valueToolKind(property,value);const kind=(kindAtOpen||live) as ReturnType<typeof valueToolKind>|'color'|'angle';
 const [open,setOpen]=useState(false);const btn=useRef<HTMLButtonElement>(null);const pop=useRef<HTMLDivElement>(null);const [pos,setPos]=useState<{left:number;top:number}|null>(null);
 useEffect(()=>{setKindAtOpen(open?live:'');if(!open)setPos(null)},[open]);
 useLayoutEffect(()=>{if(!open||pos||!pop.current||!btn.current)return;const r=btn.current.getBoundingClientRect();const w=pop.current.offsetWidth,h=pop.current.offsetHeight;
  const below=r.bottom+4,above=r.top-h-4;setPos({left:Math.max(6,Math.min(r.left,innerWidth-w-6)),top:below+h<=innerHeight-6?below:above>=6?above:Math.max(6,innerHeight-h-6)});});
 useEffect(()=>{if(!open||!pop.current)return;const el=pop.current;const ro=new ResizeObserver(()=>{const h=el.offsetHeight;setPos(p=>{if(!p)return p;const top=Math.max(6,Math.min(p.top,innerHeight-h-6));return top===p.top?p:{...p,top};});});ro.observe(el);return()=>ro.disconnect();},[open]);
 useEffect(()=>{if(!open)return;
  const off=(e:MouseEvent)=>{const t=e.target as HTMLElement;if(t?.closest?.('.vt-float'))return;if(!pop.current?.contains(t)&&!btn.current?.contains(t))setOpen(false)};const esc=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.stopPropagation();setOpen(false)}};
  document.addEventListener('mousedown',off,true);document.addEventListener('keydown',esc,true);return()=>{document.removeEventListener('mousedown',off,true);document.removeEventListener('keydown',esc,true)}},[open]);
 const icon=kind==='color'?null:kind==='angle'?<span className="vt-clock" style={{['--a' as any]:`${angleToDeg(value.match(ANGLE_RE)?.[0]||'0deg')}deg`}}/>:kind==='shadow'?<span className="vt-ico vt-shadow"/>:kind==='easing'?<svg width="12" height="12" viewBox="0 0 12 12"><path d="M1 11C5 11 7 1 11 1" fill="none" stroke="currentColor" strokeWidth="1.5"/></svg>:kind==='gradient'?<span className="vt-ico vt-grad"/>:kind==='vars'?<b className="vt-ico-var">ƒx</b>:kind==='font'?<b className="vt-ico-font">Aa</b>:kind==='flex'||kind==='grid'?<svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor">{kind==='flex'?<><rect x="1" y="2" width="2" height="6" rx=".5"/><rect x="4" y="2" width="2" height="6" rx=".5"/><rect x="7" y="2" width="2" height="6" rx=".5"/></>:<><rect x="1" y="1" width="3.5" height="3.5" rx=".5"/><rect x="5.5" y="1" width="3.5" height="3.5" rx=".5"/><rect x="1" y="5.5" width="3.5" height="3.5" rx=".5"/><rect x="5.5" y="5.5" width="3.5" height="3.5" rx=".5"/></>}</svg>:kind==='transform'?<svg width="10" height="10" viewBox="0 0 10 10"><rect x="2" y="2" width="6" height="6" transform="rotate(20 5 5)" fill="none" stroke="currentColor" strokeWidth="1.4"/></svg>:<span className="vt-ico vt-filter"/>;
 const label=kind==='color'?'Open color picker (Shift+click to change format)':`Open ${kind==='flex'?'flexbox editor':kind==='vars'?'variables editor':kind==='gradient'?'gradient editor':kind==='angle'?'angle editor':kind+' editor'}`;
 return <><button ref={btn} type="button" tabIndex={-1} className={kind==='color'?`css-swatch ${open?'on':''}`:kind==='angle'?`css-vtool css-angle ${open?'on':''}`:`css-vtool ${open?'on':''}`} style={kind==='color'?{background:swatch||value}:undefined} title={label} aria-label={label} aria-expanded={open} onClick={e=>{if(kind==='color'&&e.shiftKey){const c=cssToRgba(value);if(c){const f=/^#/.test(value)?'rgb':/^rgb/i.test(value)?'hsl':'hex';onChange(formatColor([c[0],c[1],c[2]],c[3],f));}return;}setOpen(o=>!o)}}>{icon}</button>
 {open&&<div ref={pop} className="vt-pop" role="dialog" aria-label={`${property} editor`} style={pos?{left:pos.left,top:pos.top}:{left:0,top:0,visibility:'hidden'}} onMouseDown={e=>e.stopPropagation()}>
  {kind==='shadow'&&<ShadowEditor value={value} onChange={onChange} text={property==='text-shadow'}/>}{kind==='easing'&&<EasingEditor value={value} property={property} onChange={onChange}/>}{kind==='filter'&&<FilterEditor value={value} onChange={onChange}/>}{kind==='transform'&&<TransformEditor value={value} onChange={onChange}/>}{kind==='gradient'&&<GradientEditor value={value} onChange={onChange}/>}{kind==='angle'&&<AngleEditor value={value} onChange={onChange}/>}{kind==='vars'&&<VarsEditor value={value} onChange={onChange}/>}{kind==='color'&&<ColorEditor value={value} onChange={onChange} contrastWith={property==='color'?CURRENT_STYLE.computed['background-color']:undefined}/>}{kind==='font'&&<FontEditor property={property} value={value} siblings={siblings} onOwn={onChange} onSet={(p,v)=>onSetOther?.(p,v)}/>}{(kind==='flex'||kind==='grid')&&<LayoutEditor kind={kind} siblings={siblings} onSet={(p,v)=>onSetOther?.(p,v)}/>}
 </div>}</>;
}
function ShadowEditor({value,onChange,text=false}:{value:string;onChange:(v:string)=>void;text?:boolean}){
 const init=()=>{const parts=value.trim()&&value.trim()!=='none'?splitTop(value):[];return parts.length?parts.map(p=>parseShadow(p)):[parseShadow('')];};
 const [layers,setLayers]=useState(init);const [cur,setCur]=useState(0);const s=layers[Math.min(cur,layers.length-1)];
 const str=(x:ReturnType<typeof parseShadow>)=>text?`${x.x}px ${x.y}px ${x.blur}px ${x.color}`:`${x.inset?'inset ':''}${x.x}px ${x.y}px ${x.blur}px${x.spread?` ${x.spread}px`:''} ${x.color}`;
 const emit=(ls:typeof layers)=>{setLayers(ls);onChange(ls.map(str).join(', '));};
 const put=(n:Partial<typeof s>)=>emit(layers.map((l,i)=>i===cur?{...l,...n}:l));
 const pad=(e:React.PointerEvent<HTMLDivElement>)=>{const el=e.currentTarget;const f=(ev:{clientX:number;clientY:number})=>{const r=el.getBoundingClientRect();put({x:Math.round((ev.clientX-r.left)/r.width*60-30),y:Math.round((ev.clientY-r.top)/r.height*60-30)})};el.setPointerCapture(e.pointerId);f(e);el.onpointermove=f;el.onpointerup=()=>{el.onpointermove=null};};
 const num=(label:string,k:'x'|'y'|'blur'|'spread',min:number,max:number)=><label className="vt-row"><span>{label}</span><VtRange min={min} max={max} value={s[k]} onChange={e=>put({[k]:Number(e.target.value)} as any)}/><input type="number" value={s[k]} onChange={e=>put({[k]:Number(e.target.value)} as any)}/><span/></label>;
 const full=layers.map(str).join(', ');
 return <div className="vt-body">
  <div className="sh-layers" role="tablist" aria-label="Shadow layers">{layers.map((_,i)=><button key={i} role="tab" aria-selected={i===cur} className={i===cur?'on':''} onClick={()=>setCur(i)}>{i+1}</button>)}
   <button className="sh-add" title="Add a shadow layer" aria-label="Add a shadow layer" onClick={()=>{emit([...layers,{...s}]);setCur(layers.length)}}>+</button>
   {layers.length>1&&<button className="vt-link sh-del" onClick={()=>{const ls=layers.filter((_,i)=>i!==cur);setCur(0);emit(ls)}}>Remove layer</button>}</div>
  {!text&&<div className="vt-seg" role="group" aria-label="Shadow type"><button className={!s.inset?'on':''} onClick={()=>put({inset:false})}>Outset</button><button className={s.inset?'on':''} onClick={()=>put({inset:true})}>Inset</button></div>}
  <div className="vt-shadow-top"><div className="vt-pad" onPointerDown={pad} title="Drag to set the offset"><span style={{left:`${(s.x+30)/60*100}%`,top:`${(s.y+30)/60*100}%`}}/></div>
   {text?<div className="vt-preview vt-text-preview" style={{textShadow:full}}>Aa</div>:<div className="vt-preview" style={{boxShadow:full}}/>}</div>
  {num('X offset','x',-50,50)}{num('Y offset','y',-50,50)}{num('Blur','blur',0,100)}{!text&&num('Spread','spread',-50,50)}
  <div className="vt-row"><span>Color</span><CssValueTool forceKind="color" property="color" swatch={s.color} value={s.color} onChange={c=>put({color:c})}/><input className="vt-text" style={{gridColumn:'3 / -1'}} aria-label="Shadow colour" value={s.color} onChange={e=>put({color:e.target.value})}/></div>
 </div>;
}
function EasingEditor({value,property,onChange}:{value:string;property:string;onChange:(v:string)=>void}){
 const [p,setP]=useState(()=>parseEasing(value));const svg=useRef<SVGSVGElement>(null);const [play,setPlay]=useState(0);
 const put=(n:number[])=>{setP(n);const t=easingText(n);onChange(EASING_RE.test(value)?value.replace(EASING_RE,t):/-timing-function$/.test(property)||!value.trim()?t:`${value.trim()} ${t}`);setPlay(x=>x+1);};
 const W=200,H=200,pad=30;const X=(v:number)=>pad+v*(W-2*pad),Y=(v:number)=>H-pad-v*(H-2*pad);
 const drag=(i:0|1)=>(e:React.PointerEvent)=>{e.preventDefault();const move=(ev:PointerEvent)=>{const r=svg.current!.getBoundingClientRect();const x=Math.max(0,Math.min(1,((ev.clientX-r.left)/r.width*W-pad)/(W-2*pad)));const y=Math.max(-0.5,Math.min(1.5,(H-pad-(ev.clientY-r.top)/r.height*H)/(H-2*pad)));const n=[...p];n[i*2]=Math.round(x*100)/100;n[i*2+1]=Math.round(y*100)/100;setP(n);(drag as any).last=n;};const up=()=>{removeEventListener('pointermove',move);removeEventListener('pointerup',up);if((drag as any).last)put((drag as any).last);};addEventListener('pointermove',move);addEventListener('pointerup',up);};
 return <div className="vt-body">
  <div className="vt-presets">{EASING_PRESETS.map(([n,q])=><button key={n} title={n} className={q.every((x,i)=>x===p[i])?'on':''} onClick={()=>put(q)}><svg width="26" height="26" viewBox="0 0 26 26"><path d={`M3 23C${3+q[0]*20} ${23-q[1]*20} ${3+q[2]*20} ${23-q[3]*20} 23 3`} fill="none" stroke="currentColor" strokeWidth="1.5"/></svg></button>)}</div>
  <svg ref={svg} className="vt-curve" viewBox={`0 0 ${W} ${H}`}>
   <rect x={pad} y={pad} width={W-2*pad} height={H-2*pad} className="vt-grid"/>
   <line x1={X(0)} y1={Y(0)} x2={X(p[0])} y2={Y(p[1])} className="vt-arm"/><line x1={X(1)} y1={Y(1)} x2={X(p[2])} y2={Y(p[3])} className="vt-arm"/>
   <path d={`M${X(0)} ${Y(0)}C${X(p[0])} ${Y(p[1])} ${X(p[2])} ${Y(p[3])} ${X(1)} ${Y(1)}`} className="vt-bez"/>
   <circle cx={X(p[0])} cy={Y(p[1])} r="7" className="vt-handle" onPointerDown={drag(0)}/><circle cx={X(p[2])} cy={Y(p[3])} r="7" className="vt-handle" onPointerDown={drag(1)}/>
  </svg>
  <div className="vt-track" title="Preview"><span key={play} style={{animationTimingFunction:`cubic-bezier(${p.join(',')})`}}/></div>
  <div className="vt-code">{easingText(p)}</div>
 </div>;
}
const TRANSFORMS:[string,string,number,number,number,string,number][]=[
 ['translateX','Move X',-200,200,0,'px',1],['translateY','Move Y',-200,200,0,'px',1],['rotate','Rotate',-180,180,0,'deg',1],
 ['scaleX','Scale X',0,3,1,'',0.05],['scaleY','Scale Y',0,3,1,'',0.05],['skewX','Skew X',-60,60,0,'deg',1],['skewY','Skew Y',-60,60,0,'deg',1]];
function parseTransform(v:string){const out:Record<string,number>={};for(const [k,,,,d] of TRANSFORMS)out[k]=d;
 const fns=[...v.matchAll(/([a-zA-Z0-9]+)\(([^)]*)\)/g)];let other='';
 for(const [all,fn,args] of fns){const n=args.split(/[\s,]+/).filter(Boolean).map(parseFloat);
  if(fn==='translate'){out.translateX=n[0]||0;out.translateY=n[1]||0}else if(fn==='scale'){out.scaleX=n[0]??1;out.scaleY=n[1]??n[0]??1}else if(fn==='skew'){out.skewX=n[0]||0;out.skewY=n[1]||0}
  else if(fn in out&&isFinite(n[0])){out[fn]=n[0]}else other+=all+' ';}
 return {vals:out,other:other.trim()};}
function TransformEditor({value,onChange}:{value:string;onChange:(v:string)=>void}){
 const init=parseTransform(value==='none'?'':value);const [t,setT]=useState(init.vals);const other=init.other;
 const text=(x:Record<string,number>)=>{const p:string[]=[];if(x.translateX&&x.translateY)p.push(`translate(${x.translateX}px, ${x.translateY}px)`);else if(x.translateX)p.push(`translateX(${x.translateX}px)`);else if(x.translateY)p.push(`translateY(${x.translateY}px)`);if(x.rotate)p.push(`rotate(${x.rotate}deg)`);if(x.scaleX!==1||x.scaleY!==1)p.push(x.scaleX===x.scaleY?`scale(${x.scaleX})`:`scale(${x.scaleX}, ${x.scaleY})`);if(x.skewX||x.skewY)p.push(`skew(${x.skewX}deg, ${x.skewY}deg)`);if(other)p.push(other);return p.join(' ')||'none';};
 const put=(k:string,v:number)=>{const x={...t,[k]:v};if(lock&&(k==='scaleX'||k==='scaleY')){x.scaleX=v;x.scaleY=v;}setT(x);onChange(text(x));};
 const [lock,setLock]=useState(init.vals.scaleX===init.vals.scaleY);
 const dial=(e:React.PointerEvent<HTMLDivElement>)=>{const el=e.currentTarget;const f=(ev:{clientX:number;clientY:number})=>{const r=el.getBoundingClientRect();let deg=Math.round(Math.atan2(ev.clientY-(r.top+r.height/2),ev.clientX-(r.left+r.width/2))*180/Math.PI+90);if(deg>180)deg-=360;put('rotate',deg)};el.setPointerCapture(e.pointerId);f(e);el.onpointermove=f;el.onpointerup=()=>{el.onpointermove=null};};
 return <div className="vt-body">
  <div className="vt-shadow-top"><div className="vt-dial" onPointerDown={dial} title="Drag to rotate"><span style={{transform:`rotate(${t.rotate}deg)`}}/></div>
   <div className="vt-tf-stage"><div className="vt-tf-box" style={{transform:text({...t,translateX:Math.max(-20,Math.min(20,t.translateX/5)),translateY:Math.max(-12,Math.min(12,t.translateY/5))})}}>A</div></div></div>
  {TRANSFORMS.map(([k,label,min,max,d,u,step])=><label key={k} className="vt-row"><span>{label}</span><VtRange min={min} max={max} step={step} value={t[k]} onChange={e=>put(k,Number(e.target.value))}/><input type="number" step={step} value={t[k]} onChange={e=>put(k,Number(e.target.value))}/><i>{u}</i>{t[k]!==d?<button className="vt-reset" title={`Reset ${label}`} onClick={()=>put(k,d)}>×</button>:<span/>}</label>)}
  <label className="vt-check"><input type="checkbox" checked={lock} onChange={e=>{setLock(e.target.checked);if(e.target.checked)put('scaleX',t.scaleX)}}/> Keep scale X and Y the same</label>
  {other&&<div className="vt-code" title="Kept as written">Also kept: {other}</div>}
  <div className="vt-code">{text(t)}</div>
 </div>;
}
const LAYOUT_GROUPS:{flex:[string,string[]][];grid:[string,string[]][]}={
 flex:[['flex-direction',['row','column','row-reverse','column-reverse']],['flex-wrap',['nowrap','wrap']],['align-content',['center','flex-start','flex-end','space-around','space-between','stretch']],['justify-content',['center','flex-start','flex-end','space-between','space-around','space-evenly']],['align-items',['center','flex-start','flex-end','stretch','baseline']]],
 grid:[['align-content',['center','space-between','space-around','space-evenly','stretch','start','end']],['justify-content',['center','start','end','space-between','space-around','space-evenly']],['align-items',['center','start','end','stretch','baseline']],['justify-items',['center','start','end','stretch']]]};
function LayoutPreview({kind,prop,opt,dir}:{kind:'flex'|'grid';prop:string;opt:string;dir:string}){
 const st:any={display:kind,[prop]:opt};
 if(kind==='flex'){if(prop!=='flex-direction')st.flexDirection=/column/.test(dir)&&prop!=='flex-wrap'?'column':'row';if(prop==='align-content'||prop==='flex-wrap'){st.flexWrap=prop==='flex-wrap'?opt:'wrap';}}
 else{st.gridTemplateColumns=prop.startsWith('justify-content')||prop==='align-content'?'repeat(2,5px)':'repeat(2,1fr)';st.gridTemplateRows=prop==='align-content'||prop==='justify-content'?'repeat(2,5px)':'repeat(2,1fr)';st.gap='2px';}
 const n=kind==='flex'?(prop==='align-content'||prop==='flex-wrap'?6:3):4;
 const item=(i:number)=>{const s:any={};if(kind==='flex'){const col=/column/.test(st.flexDirection||opt);if(prop==='align-items'||prop==='align-content'||prop==='flex-wrap'){s.width=col?(prop==='align-items'&&opt==='stretch'?'auto':['5px','8px','4px'][i%3]):'5px';s.height=col?'4px':(prop==='align-items'&&opt==='stretch'?'auto':['5px','9px','4px'][i%3]);if(prop!=='align-items'){s.width=col?'5px':'6px';s.height=col?'4px':'4px'}}else{s.width=col?'10px':'4px';s.height=col?'3px':'10px';}if(prop==='flex-direction'){s.background=i===0?'var(--accent)':undefined}}
  else if(prop==='align-items'||prop==='justify-items'){s.width=prop==='justify-items'&&opt!=='stretch'?'4px':undefined;s.height=prop==='align-items'&&opt!=='stretch'?'4px':undefined;}
  return <i key={i} style={s}/>};
 return <span className="lp" style={st}>{Array.from({length:n},(_,i)=>item(i))}</span>;
}
function LayoutEditor({kind,siblings,onSet}:{kind:'flex'|'grid';siblings:any[];onSet:(p:string,v:string)=>void}){
 const initial=()=>Object.fromEntries(siblings.map((d:any)=>[d.property,String(d.value)]));const [vals,setVals]=useState<Record<string,string>>(initial);
 const pick=(p:string,o:string)=>{const next=vals[p]===o?'':o;setVals(v=>({...v,[p]:next}));onSet(p,next);};
 return <div className="vt-body vt-layout">{LAYOUT_GROUPS[kind].map(([p,opts])=><div key={p} className="lay-group"><div className="lay-head"><span>{p}</span><b>{vals[p]||''}</b></div>
  <div className="lay-opts" role="group" aria-label={p}>{opts.map(o=><button key={o} type="button" className={vals[p]===o?'on':''} aria-pressed={vals[p]===o} title={`${p}: ${o}${vals[p]===o?' (click again to remove)':''}`} onClick={()=>pick(p,o)}><LayoutPreview kind={kind} prop={p} opt={o} dir={vals['flex-direction']||'row'}/></button>)}</div></div>)}
  <div className="vt-code">Click an option to set it on this rule; click it again to remove it.</div></div>;
}
const FONT_STACKS=['system-ui, sans-serif','Arial, Helvetica, sans-serif','"Segoe UI", Roboto, sans-serif','Georgia, serif','"Times New Roman", serif','"Courier New", monospace','ui-monospace, monospace','Verdana, sans-serif','Tahoma, sans-serif','"Trebuchet MS", sans-serif','inherit'];
const FONT_ROWS:[string,string,number,number,number,string[]][]=[['font-size','Size',0,96,1,['px','rem','em','%']],['line-height','Line height',0,4,0.05,['','px','em','%']],['font-weight','Weight',100,900,100,['']],['letter-spacing','Spacing',-5,20,0.1,['px','em']]];
function splitUnit(v:string,units:string[]):[number|'',string]{const m=String(v||'').trim().match(/^(-?\d*\.?\d+)([a-z%]*)$/i);if(!m)return ['',units[0]];return [parseFloat(m[1]),units.includes(m[2])?m[2]:m[2]||units[0]];}
function FontEditor({property,value,siblings,onOwn,onSet}:{property:string;value:string;siblings:any[];onOwn:(v:string)=>void;onSet:(p:string,v:string)=>void}){
 const [vals,setVals]=useState<Record<string,string>>(()=>({...Object.fromEntries(siblings.map((d:any)=>[d.property,String(d.value)])),[property]:value}));
 const timers=useRef<Record<string,number>>({});const [ffOpen,setFfOpen]=useState(false);const ffRef=useRef<HTMLDivElement>(null);
 const set=(p:string,v:string)=>{setVals(x=>({...x,[p]:v}));if(p===property){onOwn(v);return;}window.clearTimeout(timers.current[p]);timers.current[p]=window.setTimeout(()=>onSet(p,v),200);};
 const weightWord:Record<string,string>={normal:'400',bold:'700'};
 return <div className="vt-body vt-font">
  <div className="vt-font-sample" style={{fontFamily:vals['font-family'],fontWeight:vals['font-weight'] as any,letterSpacing:vals['letter-spacing']}}>The quick brown fox</div>
  <div className="vt-font-family"><span id="vt-ff-l">Font family</span><div className="ff-combo" ref={ffRef}><input className="vt-text" aria-labelledby="vt-ff-l" value={vals['font-family']||''} placeholder="Type or choose a font" onChange={e=>set('font-family',e.target.value)} onFocus={()=>setFfOpen(true)} onKeyDown={e=>{if(e.key==='Escape'&&ffOpen){e.stopPropagation();setFfOpen(false)}}}/><button type="button" className="ff-toggle" aria-label="Show fonts" aria-expanded={ffOpen} onMouseDown={e=>e.preventDefault()} onClick={()=>setFfOpen(o=>!o)}>▾</button>
   {ffOpen&&<FloatList anchor={ffRef} onClose={()=>setFfOpen(false)}>{FONT_STACKS.map(f=><button type="button" role="option" aria-selected={vals['font-family']===f} key={f} className={vals['font-family']===f?'on':''} style={{fontFamily:f}} onClick={()=>{set('font-family',f);setFfOpen(false)}}>{f}</button>)}</FloatList>}</div></div>
  {FONT_ROWS.map(([p,label,min,max,step,units])=>{const raw=p==='font-weight'?(weightWord[vals[p]]||vals[p]||''):vals[p]||'';const [n,u]=splitUnit(raw,units);
   return <div key={p} className="vt-row vt-font-row"><span>{label}</span><VtRange min={min} max={u==='%'?300:max} step={step} value={n===''?(p==='font-weight'?400:p==='line-height'?1.2:min<0?0:16):n} onChange={e=>set(p,e.target.value+(p==='font-weight'?'':u))}/>
    <input type="number" step={step} value={n} placeholder="–" onChange={e=>set(p,e.target.value===''?'':e.target.value+(p==='font-weight'?'':u))}/>
    {units.length>1?<select aria-label={`${label} unit`} value={u} onChange={e=>{if(n!=='')set(p,n+e.target.value)}}>{units.map(x=><option key={x} value={x}>{x||'×'}</option>)}</select>:<i/>}
    {vals[p]?<button className="vt-reset" title={`Remove ${p}`} onClick={()=>set(p,'')}>×</button>:<span/>}</div>})}
 </div>;
}
function FilterEditor({value,onChange}:{value:string;onChange:(v:string)=>void}){
 const [f,setF]=useState(()=>parseFilters(value));
 const put=(n:string,v:number)=>{const x={...f,[n]:v};setF(x);const parts=FILTERS.filter(([k,,,d])=>x[k]!==d).map(([k,,,,u])=>`${k}(${x[k]}${u})`);onChange(parts.join(' ')||'none');};
 return <div className="vt-body">{FILTERS.map(([n,min,max,d,u])=><label key={n} className="vt-row"><span>{n}</span><VtRange min={min} max={max} step={max<=3?0.05:1} value={f[n]} onChange={e=>put(n,Number(e.target.value))}/><input type="number" step={max<=3?0.05:1} value={f[n]} onChange={e=>put(n,Number(e.target.value))}/><i>{u}</i>{f[n]!==d?<button className="vt-reset" title={`Reset ${n}`} onClick={()=>put(n,d)}>×</button>:<span/>}</label>)}</div>;
}

function DomEditor({notify}:{notify:(s:string)=>void}){
 const [selector,setSelector]=useState('body'),[html,setHtml]=useState(''),[textValue,setTextValue]=useState(''),[cssText,setCssText]=useState(''),[cssMode,setCssMode]=useState<'rules'|'text'>('rules'),[loaded,setLoaded]=useState(false),[styleData,setStyleData]=useState<any>(null),[history,setHistory]=useState({canUndo:false,canRedo:false}),[busy,setBusy]=useState(false),[tab,setTab]=useState(()=>localStorage.getItem('dtk-elements-tab')||'Elements'),[__unused,set__unused]=useState('HTML'),[rightTab,setRightTab]=useState('Styles'),[newAttr,setNewAttr]=useState<{name:string;value:string}|null>(null);
 const htmlMode:'edit'='edit';
 const splitRef=useRef<HTMLDivElement>(null);
 const editBox=async(property:string,value:string)=>{try{if(property==='border-top-width'||property==='border-right-width'||property==='border-bottom-width'||property==='border-left-width'){const side=property.split('-')[1];if(value&&!/none|hidden/.test(styleData?.computed?.[`border-${side}-style`]||'none')===false){await sendToPage({type:'CSS_RULE_UPDATE',inline:true,property:`border-${side}-style`,value:'solid',priority:''});}}
  const r=await sendToPage<any>({type:'CSS_RULE_UPDATE',inline:true,property,value,priority:''});if(!r?.ok)throw new Error(r?.error||'Could not change it.');await refreshStyleData();}catch(e){notify(String(e instanceof Error?e.message:e))}};
 const [stylesSize,setStylesSize]=useState(()=>Number(localStorage.getItem('dtk-el-styles-size'))||0);
 const [stylesCollapsed,setStylesCollapsed]=useState(()=>localStorage.getItem('dtk-el-styles-collapsed')==='1');
 useEffect(()=>{localStorage.setItem('dtk-el-styles-collapsed',stylesCollapsed?'1':'0')},[stylesCollapsed]);
 const [narrowSplit,setNarrowSplit]=useState(()=>matchMedia('(max-width:980px)').matches);
 useEffect(()=>{const m=matchMedia('(max-width:980px)');const f=()=>setNarrowSplit(m.matches);m.addEventListener('change',f);return()=>m.removeEventListener('change',f)},[]);
 const startResize=(e:React.PointerEvent<HTMLDivElement>)=>{const box=splitRef.current?.getBoundingClientRect();if(!box)return;e.preventDefault();const el=e.currentTarget;el.setPointerCapture(e.pointerId);el.classList.add('dragging');
  const move=(ev:PointerEvent)=>{const total=narrowSplit?box.height:box.width;const size=narrowSplit?box.bottom-ev.clientY:box.right-ev.clientX;setStylesSize(Math.round(Math.max(120,Math.min(total-100,size))));};
  const up=()=>{el.classList.remove('dragging');el.removeEventListener('pointermove',move);el.removeEventListener('pointerup',up);setStylesSize(s=>{localStorage.setItem('dtk-el-styles-size',String(s));return s;});};
  el.addEventListener('pointermove',move);el.addEventListener('pointerup',up);};
 useEffect(()=>{localStorage.setItem('dtk-elements-tab',tab)},[tab]);
 const request=async(type:string,extra:Record<string,unknown>={})=>sendToPage<any>({type,selector,...extra});
 const inlineToText=(d:any)=>(Array.isArray(d?.inlineStyle)?d.inlineStyle:[]).map((x:any)=>`${x.property}: ${x.value}${x.priority==='important'?' !important':''};`).join('\n');
 const absorb=(r:any,sel?:string)=>{setHtml(r.html||'');setTextValue(r.text||'');setStyleData(r);setCssText(inlineToText(r));setSelector(r.selector||sel||selector);setLoaded(true)};
 const refreshHistory=async()=>{try{setHistory(await sendToPage<any>({type:'EDITOR_HISTORY_STATE'}))}catch{setHistory({canUndo:false,canRedo:false})}};
 const pickTarget=async()=>{try{await sendToPage({type:'DEVTOOLKIT_ACTION',action:'pick'});notify('Element picker active. Click an element in the webpage window.')}catch(e){notify(String(e))}};
 useEffect(()=>{const loadSelection=(d:any,initial=false)=>{if(!d?.selector)return;void (async()=>{if(initial&&!(await selectionIsForThisSite(d)))return;setSelector(d.selector);setBusy(true);try{const r=await sendToPage<any>({type:'EDITOR_INSPECT',selector:d.selector});if(r?.error)throw new Error(r.error);absorb(r,d.selector);void refreshHistory()}catch(e){if(initial){setSelector('');return;}notify(friendlyInspectError(e,d.selector))}finally{setBusy(false)}})();};chrome.storage.local.get('selectedElement',x=>loadSelection(x.selectedElement,true));const listener=(changes:{[key:string]:chrome.storage.StorageChange},area:string)=>{if(area==='local'&&changes.selectedElement?.newValue)loadSelection(changes.selectedElement.newValue)};chrome.storage.onChanged.addListener(listener);return()=>chrome.storage.onChanged.removeListener(listener)},[]);
 const reload=async()=>{const r=await request('EDITOR_INSPECT');if(r?.error)throw new Error(r.error);absorb(r);return r};
 const inspect=async()=>{setBusy(true);try{const r=await reload();await refreshHistory();notify(`Loaded ${r.selector||selector}`)}catch(e){setLoaded(false);notify(friendlyInspectError(e,selector))}finally{setBusy(false)}};
 const run=async(type:string,extra:Record<string,unknown>,message:string,quiet=false)=>{setBusy(true);try{const r=await request(type,extra);if(r?.error||r?.ok===false)throw new Error(r.error||'The page rejected this change.');await refreshHistory();await reload();if(!quiet)notify(message);return true}catch(e){notify(String(e instanceof Error?e.message:e));return false}finally{setBusy(false)}};
 const undoRedo=async(type:string)=>{setBusy(true);try{const r=await sendToPage<any>({type});if(r?.error)throw new Error(r.error);await refreshHistory();await reload();notify(type==='EDITOR_UNDO'?'Change undone':'Change redone')}catch(e){notify(String(e))}finally{setBusy(false)}};
 const refreshStyleData=async()=>{try{await reload()}catch(e){notify(String(e))}};
 /** Renames the selected element itself; the page swaps in a new element with the same attributes and children. */
 const renameRoot=async(tag:string)=>{setBusy(true);try{const x=await request('EDITOR_RENAME_TAG',{tag});if(x?.error||x?.ok===false)throw new Error(x.error||'Could not rename the element.');
   const r=await sendToPage<any>({type:'EDITOR_INSPECT',selector:x.selector});if(r?.error)throw new Error(r.error);absorb(r,x.selector);await refreshHistory();notify(`Renamed to <${tag}>`);}
  catch(e){notify(String(e instanceof Error?e.message:e));}finally{setBusy(false);}};
 /** Sends edits made in the tree to the page: attributes of the element itself one by one, the rest as inner HTML. */
 const applyTree=async(root:Element,before:{attrs:Record<string,string>;inner:string})=>{
  setBusy(true);
  try{
   const after=Object.fromEntries(Array.from(root.attributes).map(a=>[a.name,a.value]));
   for(const k of Object.keys(before.attrs))if(!(k in after)){const x=await request('EDITOR_REMOVE_ATTRIBUTE',{name:k});if(x?.error||x?.ok===false)throw new Error(x.error||'Could not remove '+k);}
   for(const [k,v] of Object.entries(after))if(before.attrs[k]!==v){const x=await request('EDITOR_SET_ATTRIBUTE',{name:k,value:v});if(x?.error||x?.ok===false)throw new Error(x.error||'Could not set '+k);}
   if(root.innerHTML!==before.inner){const x=await request('EDITOR_SET_HTML',{value:root.innerHTML});if(x?.error||x?.ok===false)throw new Error(x.error||'The page rejected the new HTML.');}
   await refreshHistory();notify('Element updated');
  }catch(e){notify(String(e instanceof Error?e.message:e));}
  finally{try{await reload()}catch{}setBusy(false);}
 };
 const applyText=()=>run('EDITOR_SET_TEXT',{value:textValue},'Text content updated');
 const setInline:CssUpdater=async(_rule,property,value,priority)=>{await run('EDITOR_SET_STYLE',{name:property,value:value?(priority==='important'?`${value} !important`:value):''},`${property} updated`,true)};
 const applyCssText=async()=>{
  const current=new Set<string>((styleData?.inlineStyle||[]).map((x:any)=>x.property));
  const next=new Set(cssText.split(/;|\n/).map(x=>x.trim()).filter(Boolean).map(x=>x.slice(0,x.indexOf(':')).trim()).filter(Boolean));
  for(const p of current)if(!next.has(p)){const ok=await run('EDITOR_SET_STYLE',{name:p,value:''},'',true);if(!ok)return;}
  if(cssText.trim())await run('APPLY_CSS',{css:cssText.replace(/\n/g,' ')},'Inline styles applied');else notify('Inline styles cleared');
 };
 const attrs:[string,string][]=Object.entries(styleData?.attributes||{}).map(([k,v])=>[k,String(v)]);
 const inlineRuleData={matchedRules:[{sheetIndex:-1,path:['inline'],inline:true,selector:'element.style',source:'',declarations:(styleData?.inlineStyle||[]).map((d:any)=>({...d}))}]};
 const closeTag=styleData?.tag?`</${styleData.tag}>`:'';
 return <div className="dt-page">
  <CssDatalists/>
  <div className="dt-bar">
   <label className="dt-bar-field"><span>Target</span><input value={selector} onChange={e=>{setSelector(e.target.value);setLoaded(false)}} onKeyDown={e=>{if(e.key==='Enter'&&selector.trim())void inspect()}} placeholder="#app .title" aria-label="Target CSS selector" spellCheck={false}/></label>
   <button className="secondary" disabled={busy} onClick={pickTarget}><MousePointer2 size={14}/> Pick</button>
   <button className="primary" disabled={busy||!selector.trim()} onClick={inspect}><Eye size={14}/> Load</button>
   <span className="dt-bar-sep"/>
   <button className="icon-btn" title="Undo last change" disabled={busy||!history.canUndo} onClick={()=>undoRedo('EDITOR_UNDO')}><Undo2 size={15}/></button>
   <button className="icon-btn" title="Redo" disabled={busy||!history.canRedo} onClick={()=>undoRedo('EDITOR_REDO')}><Redo2 size={15}/></button>
   {loaded&&styleData&&<><span className="dt-bar-sep"/><ElementBadge data={styleData}/><button className="icon-btn" title="Copy selector" onClick={()=>{navigator.clipboard.writeText(styleData.selector||selector);notify('Selector copied')}}><Copy size={14}/></button></>}
   <span className={`dt-status ${loaded?'ok':''}`}>{busy?'Working…':loaded?'Loaded':'Not loaded'}</span>
   <Tip text="Double-click an attribute, value, tag name or text to edit it in place. Right-click for more: add attribute, edit as HTML (F2), delete (Del). Enter on a selected element adds an attribute. Esc cancels."/>
  </div>
  <div className={`dt-split el-split ${stylesCollapsed?'styles-collapsed':''}`} ref={splitRef} style={stylesSize&&!stylesCollapsed?{['--el-size' as any]:stylesSize+'px'}:undefined}>
   <section className="dt-pane">
    <div className="dt-scroll dt-editor-body">
     {!loaded&&<div className="dt-hint">Pick an element or type a selector and press Enter to load it.</div>}
     {loaded&&<ElementsTree html={(styleData?.openTag||'')+html+closeTag} notify={notify} onChange={(root,before)=>void applyTree(root,before)} onRenameRoot={tag=>void renameRoot(tag)}/>}
    </div>
    {loaded&&styleData?.selector&&<Crumbs parts={String(styleData.selector).split(/\s*>\s*/)} title={styleData.selector}/>}
   </section>
   <div className="el-splitter" role="separator" aria-orientation={narrowSplit?'horizontal':'vertical'} aria-label="Drag to resize the Styles section" title="Drag to resize · double-click to reset" onPointerDown={startResize} onDoubleClick={()=>{setStylesSize(0);localStorage.removeItem('dtk-el-styles-size')}} hidden={stylesCollapsed}/>
   <section className="dt-pane el-styles">
    <div className="el-tabs-row"><DtTabs tabs={['Styles','Computed','Layout','Event Listeners','Animations']} value={rightTab} onChange={t=>{setRightTab(t);if(stylesCollapsed)setStylesCollapsed(false)}}/><button className="icon-btn el-collapse" title={stylesCollapsed?'Show the Styles section':'Minimize the Styles section'} aria-label={stylesCollapsed?'Show the Styles section':'Minimize the Styles section'} aria-expanded={!stylesCollapsed} onClick={()=>setStylesCollapsed(c=>!c)}>{stylesCollapsed?<ChevronUp size={15}/>:<ChevronDown size={15}/>}</button></div>
    {rightTab==='Animations'?<AnimationsPanel notify={notify}/>:!loaded||!styleData?<div className="dt-empty">Pick an element to see its matched CSS rules.</div>:rightTab==='Styles'?<CssStylesPanel data={styleData} onRefresh={refreshStyleData} notify={notify} embedded boxEdit={editBox}/>:rightTab==='Computed'?<div className="dt-scroll"><BoxModel computed={styleData.computed||{}} onEdit={editBox}/><ComputedList computed={styleData.computed||{}} rules={styleData.matchedRules||[]}/></div>:rightTab==='Layout'?<div className="dt-scroll"><BoxModel computed={styleData.computed||{}} onEdit={editBox}/><div className="layout-facts">{['display','position','box-sizing','flex-direction','justify-content','align-items','gap','grid-template-columns'].filter(k=>styleData.computed?.[k]).map(k=><div className="computed-row" key={k}><span className="css-property-name">{k}</span><span className="computed-value">{styleData.computed[k]}</span></div>)}</div></div>:<EventListenersView info={styleData.listeners}/>}
   </section>
  </div>
 </div>;
}
function AttributeRow({name,value,busy,onSave,onRemove}:{name:string;value:string;busy:boolean;onSave:(name:string,value:string)=>Promise<void>;onRemove:()=>void}){
 const [n,setN]=useState(name),[v,setV]=useState(value);
 useEffect(()=>{setN(name);setV(value)},[name,value]);
 const skip=useRef(false);
 const save=()=>{if(skip.current){skip.current=false;return;}if((n!==name||v!==value)&&n.trim())void onSave(n.trim(),v)};
 const keys=(e:React.KeyboardEvent<HTMLInputElement>)=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur()}if(e.key==='Escape'){e.preventDefault();skip.current=true;setN(name);setV(value);e.currentTarget.blur()}};
 return <tr><td><input className="cell-input hl-attr" spellCheck={false} disabled={busy} value={n} onChange={e=>setN(e.target.value)} onBlur={save} onKeyDown={keys} aria-label={`Attribute name ${name}`}/></td><td><input className="cell-input hl-val" spellCheck={false} disabled={busy} value={v} onChange={e=>setV(e.target.value)} onBlur={save} onKeyDown={keys} aria-label={`Value of ${name}`}/></td><td><button className="icon-btn" title={`Remove ${name}`} disabled={busy} onClick={onRemove}><Trash2 size={13}/></button></td></tr>;
}

function ElementWatcher({notify,openElements}:{notify:(s:string)=>void;openElements:()=>void}){
 const [selector,setSelector]=useState('body');
 const [active,setActive]=useState(false);
 const [events,setEvents]=useState<any[]>([]);
 const [styleData,setStyleData]=useState<any>(null),[filter,setFilter]=useState(''),[rightTab,setRightTab]=useState('Styles'),[view,setView]=useState<'list'|'group'>(()=>localStorage.getItem('dtk-watch-view')==='list'?'list':'group');
 useEffect(()=>{localStorage.setItem('dtk-watch-view',view)},[view]);
 useEffect(()=>{
   const load=()=>chrome.storage.local.get({devtoolkitWatchEvents:[],devtoolkitWatchActive:false},x=>{
     setEvents(Array.isArray(x.devtoolkitWatchEvents)?x.devtoolkitWatchEvents:[]);
     setActive(Boolean(x.devtoolkitWatchActive));
   });
   load();
   chrome.storage.local.get('selectedElement',async x=>{if(x.selectedElement?.selector&&await selectionIsForThisSite(x.selectedElement)){setSelector(String(x.selectedElement.selector));void sendToPage<any>({type:'INSPECT_SELECTED'}).then(r=>{if(r)setStyleData(r)}).catch(()=>{})}});
   const listener=(updates:{[key:string]:chrome.storage.StorageChange},area:string)=>{
     if(area==='local'&&(updates.devtoolkitWatchEvents||updates.devtoolkitWatchActive))load();
     if(area==='local'&&updates.selectedElement?.newValue?.selector){setSelector(String(updates.selectedElement.newValue.selector));void sendToPage<any>({type:'INSPECT_SELECTED'}).then(r=>{if(r)setStyleData(r)}).catch(()=>{})}
   };
   chrome.storage.onChanged.addListener(listener);
   return()=>chrome.storage.onChanged.removeListener(listener);
 },[]);
 const start=async()=>{
   try{
     const result:any=await sendToPage({type:'WATCH_ELEMENT_START',selector:selector.trim()});
     if(result?.error)throw new Error(result.error);
     setActive(true);try{const inspected=await sendToPage<any>({type:'INSPECT_SELECTED'});if(inspected)setStyleData(inspected)}catch{}notify('Element watcher started');
   }catch(e){notify(String(e))}
 };
 const stop=async()=>{
   try{await sendToPage({type:'WATCH_ELEMENT_STOP'});setActive(false);notify('Element watcher stopped')}
   catch(e){setActive(false);await chrome.storage.local.set({devtoolkitWatchActive:false});notify(`Watcher reset: ${String(e)}`)}
 };
 const clear=async()=>{await chrome.storage.local.set({devtoolkitWatchEvents:[]});setEvents([])};
 const refreshStyles=async()=>{try{const inspected=await sendToPage<any>({type:'INSPECT_SELECTED'});if(inspected)setStyleData(inspected)}catch(e){notify(String(e))}};
 const watchGroups=groupChanges(events.slice().reverse().filter(ev=>!filter||`${ev.type} ${ev.property} ${ev.selector} ${ev.before} ${ev.after}`.toLowerCase().includes(filter.toLowerCase())).map(ev=>({...ev,kind:ev.type==='style'?'style':ev.type})));
 const visible=events.slice().reverse().filter(ev=>!filter||`${ev.type} ${ev.property} ${ev.selector} ${ev.before} ${ev.after} ${ev.summary}`.toLowerCase().includes(filter.toLowerCase())).slice(0,200);
 return <div className="dt-page">
  <div className="dt-bar ew-bar">
   <label className="dt-bar-field ew-target"><span>Watch</span><input value={selector} onChange={e=>setSelector(e.target.value)} disabled={active} placeholder="#results, .price, [data-testid='status']" aria-label="CSS selector to watch" spellCheck={false} onKeyDown={e=>{if(e.key==='Enter'&&!active&&selector.trim())void start()}}/></label>
   <button className="secondary" disabled={active} onClick={async()=>{try{await sendToPage({type:'DEVTOOLKIT_ACTION',action:'pick'});notify('Click an element on the webpage to select it for watching.')}catch(e){notify(String(e))}}}><MousePointer2 size={14}/> Pick</button>
   {!active?<button className="primary" onClick={start} disabled={!selector.trim()}><Play size={14}/> Start</button>:<button className="secondary danger-action" onClick={stop}><SquareStop size={14}/> Stop</button>}
   <span className={`dt-status ${active?'live':''}`}>{active?'Watching':'Idle'}</span>
   <button className="icon-btn" onClick={openElements} title="Open in Elements: inspect this element's styles" aria-label="Open in Elements"><SquareArrowOutUpRight size={15}/></button>
  </div>
  <div className="dt-split dt-single">
   <section className="dt-pane">
    <div className="dt-toolbar"><input className="dt-filter" value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Filter events" aria-label="Filter mutation events"/><span className="seg" role="group" aria-label="View"><button className={view==='group'?'on':''} onClick={()=>setView('group')} title="One block per element, with the final value of each property">Grouped</button><button className={view==='list'?'on':''} onClick={()=>setView('list')} title="Every event in time order">List</button></span><button className="secondary" disabled={!watchGroups.some(g=>groupCss(g))} onClick={()=>{const css=watchGroups.map(groupCss).filter(Boolean).join('\n\n');void navigator.clipboard.writeText(css).then(()=>notify('CSS copied'))}} title="Copy the final CSS of each element"><Copy size={14}/> Copy CSS</button><span className="dt-count">{events.length} events</span><button className="icon-btn" title="Clear events" onClick={clear} disabled={!events.length}><Trash2 size={13}/></button></div>
    <div className="dt-scroll">
     {events.length===0?<div className="dt-empty">No mutations captured yet. Start watching, then change the matching element on the page.</div>:!visible.length?<div className="dt-empty">No events match “{filter}”.</div>:view==='group'?<div className="ct-groups">{watchGroups.map(g=><div className="ct-group" key={g.key}>
      <div className="ct-group-head"><code className="hl-tag" title={g.selector}>{g.selector}</code><span className="ct-group-count">{g.props.length} change{g.props.length===1?'':'s'}</span><span className="dt-tabs-spacer"/>{groupCss(g)&&<button className="icon-btn" title="Copy this element's CSS rule" onClick={()=>void navigator.clipboard.writeText(groupCss(g)).then(()=>notify('CSS rule copied'))}><Copy size={13}/></button>}</div>
      <div className="ct-group-body">{g.props.map(p=><div className="ct-prop" key={p.kind+p.property}><span className={p.kind==='style'?'css-property-name':'hl-attr'}>{p.kind==='style'?'':p.kind+' · '}{p.property}</span><span className="ct-before">{p.before}</span><span className="ct-arrow">→</span><span className="ct-after">{p.after}</span></div>)}</div>
     </div>)}</div>:visible.map((event,i)=><div className={`watch-event ${(event.type==='css'||event.type==='style')?'is-css':''}`} key={event.id||i}>
      <time>{new Date(event.timestamp).toLocaleTimeString()}</time>
      <div className="watch-event-main"><div><span className="dt-kind">{event.type||'mutation'}</span> <code className="css-property-name">{event.property||''}</code> <code className="watch-selector-text" title={event.selector}>{event.selector}</code></div>
       <div className="watch-diff"><code className="diff-before">{String(event.before??'—')}</code><span className="diff-arrow">→</span><code className="diff-after">{String(event.after??event.summary??'—')}</code></div></div>
     </div>)}
    </div>
   </section>
  </div>
 </div>;
}

function ChangeTracker({changes,refresh}:{changes:ChangeRecord[];refresh:()=>void}){
 const [records,setRecords]=useState<any[]>([]),[filter,setFilter]=useState(''),[kind,setKind]=useState('All'),[mode,setMode]=useState<'user'|'all'>('user'),[view,setView]=useState<'list'|'group'>(()=>localStorage.getItem('dtk-changes-view')==='list'?'list':'group'),[picked,setPicked]=useState<Set<string>>(new Set());
 useEffect(()=>{localStorage.setItem('dtk-changes-view',view)},[view]);
 useEffect(()=>{
   const load=()=>chrome.storage.local.get({devtoolkitChanges:[],devtoolkitChangeMode:'user'},x=>{setRecords(Array.isArray(x.devtoolkitChanges)?x.devtoolkitChanges:[]);setMode(x.devtoolkitChangeMode==='all'?'all':'user')});
   load();
   const listener=(updates:{[key:string]:chrome.storage.StorageChange},area:string)=>{if(area==='local'&&(updates.devtoolkitChanges||updates.devtoolkitChangeMode))load()};
   chrome.storage.onChanged.addListener(listener);
   return()=>chrome.storage.onChanged.removeListener(listener);
 },[]);
 const sourceLabel=(s:string)=>s?.startsWith('devtoolkit')?'DevToolkit':s==='devtools'?'DevTools':s==='page-observer'?'Page':'—';
 const kinds=['All',...Array.from(new Set(records.map(r=>String(r.kind||'change'))))];
 // "My edits only" shows only your edits, also hiding page changes captured earlier in "all" mode.
 const visible=records.slice().reverse().filter(c=>(mode==='all'||c.source!=='page-observer')&&(kind==='All'||String(c.kind||'change')===kind)&&(!filter||`${c.selector} ${c.property} ${c.before} ${c.after}`.toLowerCase().includes(filter.toLowerCase())));
 const exportRows=()=>{const blob=new Blob([JSON.stringify(records,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='devtoolkit-change-history.json';a.click();URL.revokeObjectURL(a.href)};
 const groups=groupChanges(visible);
 const copy=(text:string,what:string)=>{void navigator.clipboard.writeText(text).then(()=>flash(`${what} copied`));};
 const [flashMsg,setFlash]=useState('');const flash=(m:string)=>{setFlash(m);setTimeout(()=>setFlash(''),1800)};
 const exportCss=()=>{const chosen=picked.size?groups.filter(g=>picked.has(g.key)):groups;const css=chosen.map(groupCss).filter(Boolean).join('\n\n');copy(css||'/* No CSS changes */',picked.size?'CSS for selected elements':'CSS');};
 const togglePick=(k:string)=>setPicked(p=>{const n=new Set(p);n.has(k)?n.delete(k):n.add(k);return n});
 const clear=()=>{if(window.confirm('Clear all captured changes? This cannot be undone.'))chrome.storage.local.set({devtoolkitChanges:[]})};
 return <div className="dt-page">
  <div className="dt-bar ct-bar"><div className="ct-filter-row"><input className="dt-filter grow" value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Filter by selector, property or value" aria-label="Filter changes"/><span className="dt-count" title="Shown / captured">{visible.length} / {records.length}</span></div><select value={kind} onChange={e=>setKind(e.target.value)} aria-label="Change type">{kinds.map(k=><option key={k} value={k}>{k==='All'?'All types':k}</option>)}</select>
   <select value={mode} onChange={e=>{const m=e.target.value as 'user'|'all';setMode(m);chrome.storage.local.set({devtoolkitChangeMode:m})}} aria-label="What to capture" title="What to capture"><option value="user">Capture: my edits only</option><option value="all">Capture: all page mutations</option></select>{mode==='user'&&<Tip text="Recording only your own edits: changes made in DevToolkit or in Chrome DevTools. Changes the website's own scripts make (carousels, animations, timers, page loading) are ignored."/>}
   <span className="dt-bar-sep"/><span className="seg" role="group" aria-label="View"><button className={view==='group'?'on':''} onClick={()=>setView('group')} title="One block per element, with the final value of each property">Grouped</button><button className={view==='list'?'on':''} onClick={()=>setView('list')} title="Every change in time order">List</button></span><button className="secondary" onClick={exportCss} disabled={!groups.some(g=>groupCss(g))} title={picked.size?'Copy CSS for the ticked elements':'Copy all CSS changes, one rule per element'}><Copy size={14}/> {picked.size?`Copy CSS (${picked.size})`:'Copy CSS'}</button><button className="secondary" onClick={clear} disabled={!records.length}><Trash2 size={14}/> Clear</button></div>
  {flashMsg&&<div className="ct-flash" role="status">{flashMsg}</div>}
  <section className="dt-pane dt-pane-full">
  {records.length===0||!visible.length?<div className="dt-empty-state"><Activity size={26}/><b>{records.length?'No changes match':'No changes captured yet'}</b><span>Edit the page with DevToolkit's editors or Styles pane, or in Chrome DevTools. Each change appears here with its before and after value.</span></div>:view==='group'?<div className="dt-scroll ct-groups">{groups.map(g=><div className="ct-group" key={g.key}>
   <div className="ct-group-head"><label className="ct-pick" title="Include in Copy CSS"><input type="checkbox" checked={picked.has(g.key)} onChange={()=>togglePick(g.key)}/></label><code className="hl-tag" title={g.selector}>{g.selector}</code><span className="ct-group-count">{g.props.length} change{g.props.length===1?'':'s'}</span><span className="dt-tabs-spacer"/>
    {groupCss(g)&&<button className="icon-btn" title="Copy this element's CSS rule" onClick={()=>copy(groupCss(g),'CSS rule')}><Copy size={13}/></button>}</div>
   <div className="ct-group-body">{g.props.map(p=><div className="ct-prop" key={p.kind+p.property}><span className={p.kind==='css'?'css-property-name':'hl-attr'}>{p.kind==='css'?'':p.kind+' · '}{p.property}</span><span className="ct-before">{p.before}</span><span className="ct-arrow">→</span><span className="ct-after">{p.after}</span></div>)}</div>
  </div>)}</div>:<div className="dt-scroll"><table className="dt-table change-table"><thead><tr><th>Element</th><th>Property</th><th>Before</th><th>After</th><th>Source</th><th>Time</th></tr></thead><tbody>{visible.map((c,i)=><tr key={c.id||i}><td><code className="hl-tag" title={String(c.selector||'')}>{String(c.selector||'—')}</code></td><td>{c.kind==='css'?<><code className="css-property-name">{String(c.property||'style')}</code>{c.ruleSelector&&<small className="dt-sub">{String(c.ruleSelector)} · {shortSource(String(c.stylesheet||''))}</small>}</>:<><span className="dt-kind">{String(c.kind||'change')}</span> {String(c.property||'')}</>}</td><td><code className="diff-before" title={String(c.before??'')}>{String(c.before??'—')}</code></td><td><code className="diff-after" title={String(c.after??'')}>{String(c.after??'—')}</code></td><td><span className="dt-kind">{sourceLabel(String(c.source||''))}</span></td><td><time>{c.timestamp?new Date(Number(c.timestamp)).toLocaleTimeString():''}</time></td></tr>)}</tbody></table></div>}
  </section>
 </div>;
}

function BrowserData(){
 const [kind,setKind]=useState<'localStorage'|'sessionStorage'>('localStorage'),[rows,setRows]=useState<[string,string][]>([]),[filter,setFilter]=useState(''),[loading,setLoading]=useState(false),[error,setError]=useState(''),[view,setView]=useState<'json'|'text'>(()=>localStorage.getItem('dtk-storage-view')==='text'?'text':'json');
 const load=async()=>{setLoading(true);setError('');try{const data=await sendToPage({type:'READ_STORAGE',kind}) as any;setRows(Array.isArray(data)?data:[])}catch(e){setRows([]);setError(String(e))}finally{setLoading(false)}};
 useEffect(()=>{void load()},[kind]);
 useEffect(()=>{localStorage.setItem('dtk-storage-view',view)},[view]);
 const visible=rows.filter(([k,v])=>`${k} ${v}`.toLowerCase().includes(filter.toLowerCase()));
 return <div className="browser-data-page">
  <section className="panel browser-data-toolbar"><div><h3>Web storage <Tip text="The key/value data the website in the active tab has saved. Read-only here; nothing is uploaded."/></h3></div><div className="browser-data-controls"><select value={kind} onChange={e=>setKind(e.target.value as any)} aria-label="Storage type"><option value="localStorage">Local storage</option><option value="sessionStorage">Session storage</option></select><span className="seg" role="group" aria-label="Value display"><button className={view==='json'?'on':''} onClick={()=>setView('json')}>JSON</button><button className={view==='text'?'on':''} onClick={()=>setView('text')}>Text</button></span><button className="secondary" onClick={()=>void load()} disabled={loading}><RefreshCw size={14}/> {loading?'Refreshing':'Refresh'}</button></div></section>
  <section className="panel browser-data-list"><div className="browser-data-list-head"><div><b>{kind==='localStorage'?'Local storage entries':'Session storage entries'}</b><small>{visible.length} of {rows.length} entries · values shown as {view==='json'?'formatted JSON where possible':'raw text'}</small></div><div className="browser-data-search"><Search size={14}/><input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Filter keys or values"/></div></div>
   {error?<div className="browser-data-empty"><b>Unable to read page storage</b><p>{error}</p><button className="secondary" onClick={()=>void load()}>Try again</button></div>:loading?<div className="browser-data-empty">Reading storage…</div>:!visible.length?<div className="browser-data-empty"><Database size={24}/><b>{rows.length?'No matching entries':'No storage entries found'}</b><p>Choose another storage type or refresh after the page has loaded.</p></div>:<div className="browser-data-table-wrap"><table className="browser-data-table"><thead><tr><th>Key</th><th>Value</th><th>Type</th><th aria-label="Actions"/></tr></thead><tbody>{visible.map(([k,v])=>{let parsed:any;let isJson=false;try{parsed=JSON.parse(v);isJson=typeof parsed==='object'&&parsed!==null}catch{}return <tr key={k}><td className="storage-key-cell"><code title={k}>{k}</code></td><td>{view==='json'&&isJson?<JsonTree value={parsed} depth={0}/>:<pre className="storage-text">{v}</pre>}</td><td>{isJson?'JSON':'Text'}</td><td className="nowrap"><button className="icon-btn" title="Copy key" onClick={()=>navigator.clipboard.writeText(k)}><Copy size={14}/></button><button className="icon-btn" title={view==='json'&&isJson?'Copy formatted value':'Copy value'} onClick={()=>navigator.clipboard.writeText(view==='json'&&isJson?JSON.stringify(parsed,null,2):v)}><Braces size={14}/></button></td></tr>})}</tbody></table></div>}
  </section>
 </div>
}

function JsonTree({value,depth,name}:{value:any;depth:number;name?:string}){
 const label=name!==undefined?<span className="json-key">{name}: </span>:null;
 if(value===null||typeof value!=='object'){const cls=typeof value==='string'?'json-string':typeof value==='number'?'json-number':'json-literal';return <div className="json-line">{label}<span className={cls}>{typeof value==='string'?JSON.stringify(value):String(value)}</span></div>;}
 const isArray=Array.isArray(value);const entries=isArray?value.map((v:any,i:number)=>[String(i),v]):Object.entries(value);
 const summary=isArray?`Array(${entries.length})`:`{${entries.slice(0,3).map(([k]:any)=>k).join(', ')}${entries.length>3?', …':''}}`;
 return <details className="json-node" open={depth<1}><summary>{label}<span className="json-summary">{summary}</span></summary><div className="json-children">{entries.slice(0,500).map(([k,v]:any)=><JsonTree key={k} name={k} value={v} depth={depth+1}/>)}{entries.length>500&&<div className="muted">… {entries.length-500} more</div>}</div></details>;
}

const tryJson=(text:string)=>{try{return {ok:true,value:JSON.parse(text)}}catch{return {ok:false,value:undefined}}};
const shellQuote=(s:string)=>`'${s.replace(/'/g,`'\\''`)}'`;
const SKIP_HEADERS=/^(:|content-length$|host$|connection$|accept-encoding$)/i;
function curlFor(r:any){const parts=[`curl ${shellQuote(r.url)}`];if(r.method&&r.method!=='GET')parts.push(`-X ${r.method}`);Object.entries(r.requestHeaders||{}).forEach(([k,v])=>{if(!SKIP_HEADERS.test(k))parts.push(`-H ${shellQuote(`${k}: ${v}`)}`)});if(r.requestBody)parts.push(`--data-raw ${shellQuote(String(r.requestBody))}`);return parts.join(' \\\n  ');}
function fetchFor(r:any){const headers=Object.fromEntries(Object.entries(r.requestHeaders||{}).filter(([k])=>!SKIP_HEADERS.test(k)));return `fetch(${JSON.stringify(r.url)}, ${JSON.stringify({method:r.method||'GET',headers,...(r.requestBody?{body:String(r.requestBody)}:{})},null,2)});`;}
function harFor(rows:any[]){
 const hv=(h:any)=>Object.entries(h||{}).map(([name,value])=>({name,value:String(value)}));
 return {log:{version:'1.2',creator:{name:'DevToolkit',version:'0.11.0'},entries:rows.map(r=>{let url:URL|null=null;try{url=new URL(r.url)}catch{}return {startedDateTime:new Date(r.timeStamp||Date.now()).toISOString(),time:r.durationMs||0,request:{method:r.method,url:r.url,httpVersion:'HTTP/1.1',headers:hv(r.requestHeaders),queryString:url?[...url.searchParams].map(([name,value])=>({name,value})):[],cookies:[],headersSize:-1,bodySize:r.requestBody?String(r.requestBody).length:0,...(r.requestBody?{postData:{mimeType:r.requestHeaders?.['content-type']||'',text:String(r.requestBody)}}:{})},response:{status:r.statusCode||0,statusText:r.statusLine||'',httpVersion:'HTTP/1.1',headers:hv(r.responseHeaders),cookies:[],content:{size:r.responseSize||0,mimeType:r.mimeType||r.responseHeaders?.['content-type']||'',...(r.responseBody!==undefined?{text:r.responseBody,...(r.bodyEncoding==='base64'?{encoding:'base64'}:{})}:{})},redirectURL:'',headersSize:-1,bodySize:r.responseSize??-1},cache:{},timings:{send:0,wait:r.durationMs||0,receive:0}}})}};
}
function download(name:string,text:string,type='application/json'){const blob=new Blob([text],{type});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}

function NetworkTools({notify,environment}:{notify:(s:string)=>void;environment?:Environment}){
 const [view,setView]=useState<'activity'|'runner'>(()=>localStorage.getItem('dtk-network-view')==='runner'?'runner':'activity');
 const [saved,setSaved]=useState<any[]>([]),[savedQuery,setSavedQuery]=useState(''),[savedId,setSavedId]=useState<string|null>(null),[renaming,setRenaming]=useState<string|null>(null),[fromPage,setFromPage]=useState(()=>localStorage.getItem('dtk-runner-frompage')==='1'),[runTab,setRunTab]=useState('Response'),[reqTab,setReqTab]=useState('Body'),[respOpen,setRespOpen]=useState(true),[savedOpen,setSavedOpen]=useState(false),[respSize,setRespSize]=useState<number>(()=>Number(localStorage.getItem('dtk-run-resp'))||0);const runSplitRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{const read=()=>chrome.storage.local.get({devtoolkitSavedRequests:[]},x=>setSaved(Array.isArray(x.devtoolkitSavedRequests)?x.devtoolkitSavedRequests:[]));read();const l=(c:any,area:string)=>{if(area==='local'&&c.devtoolkitSavedRequests)read()};chrome.storage.onChanged.addListener(l);return()=>chrome.storage.onChanged.removeListener(l)},[]);
 const writeSaved=async(next:any[])=>{setSaved(next);await chrome.storage.local.set({devtoolkitSavedRequests:next})};
 const nameFor=(m:string,u:string)=>{try{const x=new URL(u);return `${m} ${x.pathname}`}catch{return `${m} ${u.slice(0,60)}`}};
 const saveRequest=async(r:{method:string;url:string;headers:string;body:string},name?:string)=>{const item={id:uid(),name:name||nameFor(r.method,r.url),method:r.method,url:r.url,headers:r.headers,body:r.body,savedAt:Date.now()};await writeSaved([item,...saved]);setSavedId(item.id);notify(`Saved "${item.name}". Find it under Saved requests in the API request runner.`);return item};
 const saveFromNetwork=(r:any)=>{const h=Object.fromEntries(Object.entries(r.requestHeaders||{}).filter(([k])=>!SKIP_HEADERS.test(k)));const j=tryJson(String(r.requestBody||''));void saveRequest({method:r.method||'GET',url:r.url,headers:JSON.stringify(h,null,2),body:r.requestBody?(j.ok?JSON.stringify(j.value,null,2):String(r.requestBody)):''})};
 const updateSaved=()=>{if(!savedId)return;const cur=saved.find(s=>s.id===savedId);if(!cur)return;void writeSaved(saved.map(s=>s.id===savedId?{...s,method,url,headers:requestHeaders,body,savedAt:Date.now()}:s)).then(()=>notify(`Updated "${cur.name}"`))};
 const loadSaved=(s:any)=>{setMethod(s.method);setUrl(s.url);setRequestHeaders(s.headers||'{}');setBody(s.body||'');setRunnerResult(null);setSavedId(s.id)};
 const [detailSize,setDetailSize]=useState<number>(()=>Number(localStorage.getItem('dtk-net-detail'))||0);const splitRef=useRef<HTMLDivElement>(null);
 const [rows,setRows]=useState<any[]>([]),[filter,setFilter]=useState('All'),[search,setSearch]=useState(''),[selected,setSelected]=useState<any>(null),[detailTab,setDetailTab]=useState('Headers'),[captureActive,setCaptureActive]=useState(false),[captureTabId,setCaptureTabId]=useState<number|undefined>(),[reloadOnCapture,setReloadOnCapture]=useState(true),[sourceView,setSourceView]=useState(false),[exportOpen,setExportOpen]=useState(false);
 const [url,setUrl]=useState(environment?.apiBaseUrl||''),[method,setMethod]=useState('GET'),[body,setBody]=useState(''),[requestHeaders,setRequestHeaders]=useState(JSON.stringify(environment?.headers||{},null,2)),[runnerResult,setRunnerResult]=useState<any>(null),[sending,setSending]=useState(false),[runnerTab,setRunnerTab]=useState('Body');
 useEffect(()=>{localStorage.setItem('dtk-network-view',view)},[view]);
 useEffect(()=>{if(environment?.apiBaseUrl){setUrl(environment.apiBaseUrl);setRequestHeaders(JSON.stringify(environment.headers||{},null,2))}},[environment?.id]);
 const load=()=>chrome.storage.local.get({devtoolkitNetwork:[]},x=>{const next=Array.isArray(x.devtoolkitNetwork)?x.devtoolkitNetwork.slice().reverse():[];setRows(next);setSelected((current:any)=>current?next.find((r:any)=>r.requestId===current.requestId||(r.url===current.url&&r.timeStamp===current.timeStamp))||current:null)});
 useEffect(()=>{load();chrome.storage.local.get({devtoolkitNetworkCaptureActive:false,devtoolkitNetworkCaptureTab:null},x=>{setCaptureActive(Boolean(x.devtoolkitNetworkCaptureActive));setCaptureTabId(typeof x.devtoolkitNetworkCaptureTab==='number'?x.devtoolkitNetworkCaptureTab:undefined)});const listener=(c:{[key:string]:chrome.storage.StorageChange},area:string)=>{if(area!=='local')return;if(c.devtoolkitNetwork)load();if(c.devtoolkitNetworkCaptureActive)setCaptureActive(Boolean(c.devtoolkitNetworkCaptureActive.newValue))};chrome.storage.onChanged.addListener(listener);return()=>chrome.storage.onChanged.removeListener(listener)},[]);
 const enableCapture=async()=>{try{const tab=await activeTab();if(!tab?.id)throw new Error('Open a website tab first.');const result=await chrome.runtime.sendMessage({type:'NETWORK_CAPTURE_START',tabId:tab.id});if(!result?.ok)throw new Error(result?.error||'Could not start capture');setCaptureActive(true);setCaptureTabId(tab.id);notify('Recording responses on this tab. Use the page; new fetch and XHR responses appear as they finish.')}catch(e){notify(String(e))}};
 const stopCapture=async()=>{try{const tabId=captureTabId??(await chrome.storage.local.get('devtoolkitNetworkCaptureTab')).devtoolkitNetworkCaptureTab;const stopped=await chrome.runtime.sendMessage({type:'NETWORK_CAPTURE_STOP',tabId});if(!stopped?.ok)throw new Error(stopped?.error||'Could not stop detailed capture');setCaptureActive(false);setCaptureTabId(undefined);notify('Network capture stopped')}catch(e){notify(String(e))}};
 const fileNameFromUrl=(raw:string)=>{try{return decodeURIComponent(new URL(raw).pathname.split('/').filter(Boolean).pop()||'(document)')}catch{return '(unknown)'}};
 const displayType=(r:any)=>{if(String(r.method||'').toUpperCase()==='OPTIONS')return 'preflight';const t=String(r.type||'other').toLowerCase();return ({xmlhttprequest:'xhr',xhr:'xhr',main_frame:'document',sub_frame:'document'} as Record<string,string>)[t]||t};
 const searchMatched=rows.filter(r=>(`${r.fileName||fileNameFromUrl(r.url)} ${r.url} ${r.method} ${r.statusCode??''} ${r.initiator||''}`).toLowerCase().includes(search.trim().toLowerCase()));
 const availableTypes=Array.from(new Set(searchMatched.map(displayType))).sort((a,b)=>a.localeCompare(b));
 const visible=searchMatched.filter(r=>filter==='All'||(filter==='Fetch/XHR'?['xhr','fetch'].includes(displayType(r)):displayType(r)===filter));
 useEffect(()=>{if(filter!=='All'&&filter!=='Fetch/XHR'&&!availableTypes.includes(filter))setFilter('All')},[search,rows,filter]);
 const copy=(text:string,what:string)=>{navigator.clipboard.writeText(text);notify(`${what} copied`)};
 const clearAll=async()=>{const r=await chrome.runtime.sendMessage({type:'NETWORK_CLEAR'}).catch(()=>null);if(!r?.ok)await chrome.storage.local.set({devtoolkitNetwork:[]});setRows([]);setSelected(null);notify('Network log cleared.')};
 const sendToRunner=(r:any)=>{notify(`${r.method} request filled into the API runner. Change it, then send.`);setMethod(['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS'].includes(r.method)?r.method:'GET');setUrl(r.url);const h=Object.fromEntries(Object.entries(r.requestHeaders||{}).filter(([k])=>!SKIP_HEADERS.test(k)));setRequestHeaders(JSON.stringify(h,null,2));const j=tryJson(String(r.requestBody||''));setBody(r.requestBody?(j.ok?JSON.stringify(j.value,null,2):String(r.requestBody)):'');setRunnerResult(null);setView('runner');};
 const headerTable=(value:any,title:string)=>{const entries=Object.entries(value||{});return <details className="net-section" open><summary>{title} <span>({entries.length})</span><button className="icon-btn" title={`Copy ${title.toLowerCase()}`} onClick={e=>{e.preventDefault();copy(entries.map(([k,v])=>`${k}: ${v}`).join('\n'),title)}}><Copy size={12}/></button></summary>{entries.length?<div className="net-kv">{entries.map(([k,v])=><React.Fragment key={k}><code className="net-k">{k}</code><span className="net-v">{String(v)}</span></React.Fragment>)}</div>:<div className="dt-empty">Not captured for this request.</div>}</details>;};
 const payloadView=(r:any)=>{
  let q:[string,string][]=[];try{q=[...new URL(r.url).searchParams]}catch{}
  const raw=r.requestBody===undefined?undefined:String(r.requestBody);const j=raw!==undefined?tryJson(raw):{ok:false,value:undefined};
  const form=raw&&!j.ok&&/application\/x-www-form-urlencoded/i.test(r.requestHeaders?.['content-type']||'')?[...new URLSearchParams(raw)]:null;
  return <>{q.length>0&&<details className="net-section" open><summary>Query string parameters <span>({q.length})</span></summary><div className="net-kv">{q.map(([k,v],i)=><React.Fragment key={i}><code className="net-k">{k}</code><span className="net-v">{v}</span></React.Fragment>)}</div></details>}
   <details className="net-section" open><summary>Request payload {raw!==undefined&&<button className="link-btn" onClick={e=>{e.preventDefault();setSourceView(!sourceView)}}>{sourceView?'view parsed':'view source'}</button>}{raw!==undefined&&<button className="icon-btn" title="Copy payload" onClick={e=>{e.preventDefault();copy(raw,'Payload')}}><Copy size={12}/></button>}</summary>
    {raw===undefined?<div className="dt-empty">{q.length?'No request body.':'This request has no payload.'}</div>:sourceView?<pre className="dt-code">{raw}</pre>:j.ok?<div className="json-view"><JsonTree value={j.value} depth={0}/></div>:form?<div className="net-kv">{form.map(([k,v],i)=><React.Fragment key={i}><code className="net-k">{k}</code><span className="net-v">{v}</span></React.Fragment>)}</div>:<pre className="dt-code">{raw}</pre>}
   </details></>;
 };
 const previewView=(r:any)=>{
  if(r.responseBody===undefined)return <div className="dt-empty">{captureActive?'The body is captured when the request finishes. Repeat the request if it started before capture.':(['xhr','fetch'].includes(String(r.type))?'Response bodies are only recorded while “Record responses” is on. Turn it on, then repeat the action on the page.':'Only fetch and XHR response bodies are recorded. Open this file from its URL to see its content.')}</div>;
  const mime=String(r.mimeType||r.responseHeaders?.['content-type']||'');
  if(r.bodyEncoding==='base64'&&/^image\//.test(mime))return <div className="net-image"><img alt="Response preview" src={`data:${mime.split(';')[0]};base64,${r.responseBody}`}/></div>;
  const j=tryJson(String(r.responseBody));if(j.ok&&typeof j.value==='object')return <div className="json-view"><JsonTree value={j.value} depth={0}/></div>;
  if(/html/.test(mime))return <pre className="dt-code">{highlightHtml(String(r.responseBody).slice(0,200000))}</pre>;
  return <pre className="dt-code">{String(r.responseBody)}</pre>;
 };
 const statusClass=(r:any)=>r.error||r.statusCode>=400?'status-bad':r.statusCode?'':'muted';
 const clearRunner=()=>{setMethod('GET');setUrl('');setRequestHeaders('{}');setBody('');setRunnerResult(null);setSavedId(null);setReqTab('Body');setRespOpen(true);notify('API request runner cleared')};
 const runnerSend=async()=>{setSending(true);setRespOpen(true);const started=performance.now();try{const resolvedUrl=url.replace(/\$\{([A-Z0-9_]+)\}|\{\{([A-Z0-9_]+)\}\}/gi,(_m,a,b)=>{const key=a||b;if(key==='BASE_URL')return environment?.baseUrl||'';if(key==='API_BASE_URL')return environment?.apiBaseUrl||environment?.baseUrl||'';return environment?.variables?.[key]??environment?.variables?.[key.toUpperCase()]??''});let headers:Record<string,string>;try{const parsed=JSON.parse(requestHeaders||'{}');if(!parsed||Array.isArray(parsed)||typeof parsed!=='object')throw new Error();headers=Object.fromEntries(Object.entries(parsed).map(([k,v])=>[k,String(v)]));}catch{throw new Error('Request headers must be a valid JSON object.')}if(body&&!Object.keys(headers).some(k=>k.toLowerCase()==='content-type')&&!['GET','HEAD'].includes(method))headers['Content-Type']='application/json';if(environment?.authType==='bearer'&&environment.authToken)headers.Authorization=`Bearer ${environment.authToken}`;if(environment?.authType==='basic'&&environment.authToken)headers.Authorization=`Basic ${btoa(environment.authToken)}`;const init:any={method,headers,...(['GET','HEAD'].includes(method)||!body?{}:{body})};let res:{ok:boolean;status:number;statusText:string;headers:Record<string,string>;body:string};
 if(fromPage){const tab=await activeTab();if(!tab?.id||!/^https?:/.test(tab.url||''))throw new Error('Open the website in the active tab to send from the page.');
  const [out]=await chrome.scripting.executeScript({target:{tabId:tab.id},args:[resolvedUrl,init],func:async(u:string,i:any)=>{try{const r=await fetch(u,{...i,credentials:'include'});const h:Record<string,string>={};r.headers.forEach((v,k)=>{h[k]=v});return {ok:r.ok,status:r.status,statusText:r.statusText,headers:h,body:await r.text()}}catch(e){return {error:String(e)}}}});
  const v:any=out?.result;if(!v||v.error)throw new Error((v?.error||'No response from the page')+' (the request runs as the page, so the server\'s CORS rules apply to other sites)');res=v;}
 else{const r=await fetch(resolvedUrl,init);res={ok:r.ok,status:r.status,statusText:r.statusText,headers:Object.fromEntries(r.headers.entries()),body:await r.text()};}
 const text=res.body;const r=res;setRunnerResult({ok:r.ok,status:r.status,statusText:r.statusText,headers:r.headers,body:text,startedAt:Date.now(),time:Math.round(performance.now()-started),size:text.length,url:resolvedUrl,request:{method,url:resolvedUrl,requestHeaders:headers,requestBody:body||undefined}})}catch(e){setRunnerResult({error:String(e instanceof Error?e.message:e),time:Math.round(performance.now()-started)})}finally{setSending(false)}};
 const runnerJson=runnerResult?.body!==undefined?tryJson(runnerResult.body):{ok:false,value:undefined};
 return <div className="network-page dt-page">
  <div className="dt-tabs net-view-tabs" role="tablist"><button role="tab" aria-selected={view==='activity'} className={view==='activity'?'dt-tab active':'dt-tab'} onClick={()=>setView('activity')}><Network size={13}/> Network activity <span className="tab-count">{rows.length}</span></button><button role="tab" aria-selected={view==='runner'} className={view==='runner'?'dt-tab active':'dt-tab'} onClick={()=>setView('runner')}><Play size={13}/> API request runner</button></div>
  {view==='activity'?<>
   <div className="dt-bar">
    <button className={captureActive?'secondary danger-action':'primary'} onClick={captureActive?stopCapture:enableCapture} title="Record response bodies of fetch and XHR requests made by this page from now on">{captureActive?<><SquareStop size={14}/> Stop recording responses</>:<><span className="record-dot"/> Record responses</>}</button>
    
    {captureActive&&<span className="dt-status live">Recording</span>}
    <span className="dt-bar-sep"/>
    <input className="dt-filter" style={{maxWidth:280}} value={search} onChange={e=>setSearch(e.target.value)} placeholder="Filter" aria-label="Filter network requests"/>
    <HScroll className="type-scroll"><span className="seg type-seg">{['All','Fetch/XHR',...availableTypes.filter(t=>!['xhr','fetch'].includes(t))].map(t=><button key={t} className={filter===t?'on':''} onClick={()=>setFilter(t)}>{t==='All'?'All':t==='Fetch/XHR'?'Fetch/XHR':t.charAt(0).toUpperCase()+t.slice(1)}</button>)}</span></HScroll>
    <span className="dt-tabs-spacer"/>
    <button className="icon-btn" title="Refresh" onClick={load}><RefreshCw size={14}/></button>
    <span className="menu-wrap"><button className="secondary" onClick={()=>setExportOpen(!exportOpen)} disabled={!rows.length}><Download size={14}/> Export</button>{exportOpen&&<div className="menu" onMouseLeave={()=>setExportOpen(false)}><button onClick={()=>{download('devtoolkit-network.har',JSON.stringify(harFor(visible),null,2));setExportOpen(false)}}>HAR (shown requests)</button><button onClick={()=>{download('devtoolkit-network.json',JSON.stringify(visible,null,2));setExportOpen(false)}}>JSON (shown requests)</button><button onClick={()=>{download('devtoolkit-network-all.har',JSON.stringify(harFor(rows),null,2));setExportOpen(false)}}>HAR (all requests)</button></div>}</span>
    <button className="icon-btn" title="Clear network log" onClick={()=>void clearAll()} disabled={!rows.length}><Trash2 size={14}/></button>
   </div>
   {!captureActive&&<div className="dt-note dismissible"><DismissButton id="note-network"/>Headers and request payloads are recorded automatically. Turn on <b>Record responses</b> to also keep the response bodies of the page's fetch and XHR calls (Preview and Response tabs). The page is not reloaded and Chrome's debugger is not used; it keeps recording across reloads of that tab until you stop it.</div>}
   <div ref={splitRef} className={`net-split ${selected?'has-detail':''}`} style={selected&&detailSize?{['--net-detail-size' as any]:detailSize+'px'}:undefined}>
    <div className="net-list-col"><div className="net-table-wrap"><table className="dt-table net-table"><thead><tr><th>Name</th><th>Status</th><th>Method</th><th>Type</th><th>Size</th><th>Time</th></tr></thead><tbody>
     {visible.length===0?<tr><td colSpan={6} className="dt-empty">{rows.length?'No requests match the filter.':'No requests yet. Reload or use the page to capture traffic.'}</td></tr>:visible.slice(0,500).map((r,i)=><tr key={`${r.requestId}-${i}`} className={`dt-clickable ${selected===r||(selected&&selected.requestId===r.requestId)?'selected':''} ${r.error||r.statusCode>=400?'row-error':''}`} onClick={()=>{setSelected(r);setSourceView(false)}}><td className="net-name" title={r.url}><button className="icon-btn net-row-edit" title="Edit in API runner" aria-label="Edit in API runner" onClick={e=>{e.stopPropagation();sendToRunner(r)}}><Play size={12}/></button>{r.fileName||fileNameFromUrl(r.url)}<small>{(()=>{try{return new URL(r.url).host}catch{return ''}})()}</small></td><td><span className={`st-pill ${stClass(r)}`}>{r.statusCode??(r.error?'failed':'pending')}</span></td><td><span className={`m-badge m-${String(r.method||'get').toLowerCase()}`}>{r.method}</span></td><td>{displayType(r)}</td><td className="num">{r.responseSize!==undefined?`${(r.responseSize/1024).toFixed(1)} kB`:'—'}</td><td className="num">{r.durationMs!==undefined?`${r.durationMs.toFixed(0)} ms`:'—'}</td></tr>)}
    </tbody></table></div><div className="net-footer">{visible.length} / {rows.length} requests{rows.length>=400?' · oldest are dropped after 400':''}</div></div>
    {selected&&<div className="net-resizer" role="separator" onMouseDown={e=>e.preventDefault()} aria-label="Resize the request details" title="Drag to resize · double-click to reset" onDoubleClick={()=>{setDetailSize(0);localStorage.removeItem('dtk-net-detail')}} onPointerDown={e=>{const box=splitRef.current;if(!box)return;e.preventDefault();(e.target as HTMLElement).setPointerCapture(e.pointerId);const stacked=getComputedStyle(box).gridTemplateRows.split(' ').length>1&&getComputedStyle(box).gridTemplateColumns.split(' ').length===1;const r=box.getBoundingClientRect();const move=(ev:PointerEvent)=>{const v=stacked?r.bottom-ev.clientY:r.right-ev.clientX;const max=(stacked?r.height:r.width)-120;const size=Math.round(Math.max(160,Math.min(max,v)));setDetailSize(size);localStorage.setItem('dtk-net-detail',String(size))};const up=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up)};window.addEventListener('pointermove',move);window.addEventListener('pointerup',up)}}/>}
    {selected&&<section className="net-detail">
     <div className="net-detail-head"><button className="icon-btn pane-close" title="Close details" aria-label="Close details" onClick={()=>setSelected(null)}><X size={15}/></button><span className="net-detail-title" title={selected.url}><span className={`m-badge m-${String(selected.method||'get').toLowerCase()}`}>{selected.method}</span> {selected.fileName||fileNameFromUrl(selected.url)}</span>
      <span className="menu-wrap"><CopyMenu items={[['Copy URL',()=>copy(selected.url,'URL')],['Copy as cURL',()=>copy(curlFor(selected),'cURL command')],['Copy as fetch',()=>copy(fetchFor(selected),'fetch call')],['Copy request headers',()=>copy(Object.entries(selected.requestHeaders||{}).map(([k,v])=>`${k}: ${v}`).join('\n'),'Request headers')],['Copy response headers',()=>copy(Object.entries(selected.responseHeaders||{}).map(([k,v])=>`${k}: ${v}`).join('\n'),'Response headers')],['Copy payload',()=>copy(String(selected.requestBody??''),'Payload')],['Copy response',()=>copy(String(selected.responseBody??''),'Response')],['Export as HAR',()=>download('request.har',JSON.stringify(harFor([selected]),null,2))]]}/></span>
      <button className="icon-btn" title="Save this request to use later in the API request runner" aria-label="Save request" onClick={()=>saveFromNetwork(selected)}><BookmarkPlus size={15}/></button><button className="primary net-edit-btn" onClick={()=>sendToRunner(selected)} title="Fill the API request runner with this request's method, URL, headers and body so you can change and send it"><Play size={13}/> Edit in API runner</button>
     </div>
     <div className="dt-tabs net-detail-tabs">{['Headers','Payload','Preview','Response','Initiator','Timing'].map(t=><button key={t} className={detailTab===t?'dt-tab active':'dt-tab'} onClick={()=>setDetailTab(t)}>{t}</button>)}</div>
     <div className="dt-scroll net-detail-body">
      {detailTab==='Headers'&&<>
       <details className="net-section" open><summary>General</summary><div className="net-kv"><code className="net-k">Request URL</code><span className="net-v">{selected.url}</span><code className="net-k">Request Method</code><span className="net-v">{selected.method}</span><code className="net-k">Status Code</code><span className={`net-v ${statusClass(selected)}`}>{selected.statusCode??selected.error??'Pending'} {selected.statusLine||''}</span><code className="net-k">Remote Address</code><span className="net-v">{selected.remoteIPAddress?`${selected.remoteIPAddress}${selected.remotePort?':'+selected.remotePort:''}`:'—'}</span><code className="net-k">Referrer Policy</code><span className="net-v">{selected.referrerPolicy||selected.responseHeaders?.['referrer-policy']||'—'}</span></div></details>
       {headerTable(selected.responseHeaders,'Response headers')}{headerTable(selected.requestHeaders,'Request headers')}
      </>}
      {detailTab==='Payload'&&payloadView(selected)}
      {detailTab==='Preview'&&previewView(selected)}
      {detailTab==='Response'&&(selected.responseBody===undefined?previewView(selected):<><div className="net-inline-actions"><button className="secondary" onClick={()=>copy(String(selected.responseBody),'Response')}><Copy size={13}/> Copy</button><button className="secondary" onClick={()=>download(selected.fileName||'response.txt',String(selected.responseBody),'text/plain')}><Download size={13}/> Save</button>{selected.bodyTruncated&&<span className="muted">Body truncated to 500 kB.</span>}</div><pre className="dt-code">{selected.bodyEncoding==='base64'?'(base64) '+selected.responseBody:String(selected.responseBody)}</pre></>)}
      {detailTab==='Initiator'&&<pre className="dt-code">{selected.initiator||'Initiator details are available while “Record responses” is on.'}</pre>}
      {detailTab==='Timing'&&<div className="net-kv"><code className="net-k">Started</code><span className="net-v">{selected.timeStamp?new Date(selected.timeStamp).toLocaleString():'—'}</span><code className="net-k">Duration</code><span className="net-v">{selected.durationMs!==undefined?`${selected.durationMs.toFixed(1)} ms`:'—'}</span><code className="net-k">Transferred</code><span className="net-v">{selected.responseSize!==undefined?`${selected.responseSize} bytes`:'—'}</span><code className="net-k">Type</code><span className="net-v">{displayType(selected)} · {selected.mimeType||selected.responseHeaders?.['content-type']||'—'}</span></div>}
     </div>
    </section>}
   </div>
  </>:<div className="runner">
   <div className="runner-line"><select className={`m-select m-${method.toLowerCase()}`} value={method} onChange={e=>setMethod(e.target.value)} aria-label="HTTP method">{['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS'].map(x=><option key={x}>{x}</option>)}</select><input value={url} onChange={e=>setUrl(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')void runnerSend()}} placeholder="https://api.example.com/resource or ${API_BASE_URL}/path" aria-label="Request URL" spellCheck={false}/>
    <button className="primary" disabled={sending||!url.trim()} onClick={()=>void runnerSend()}>{sending?<RefreshCw size={14} className="spin"/>:<Play size={14}/>} Send</button>
</div>
   <div className="runner-meta">    {savedId&&saved.some(x=>x.id===savedId)?<button className="icon-btn" disabled={!url.trim()} onClick={updateSaved} title="Save changes to the loaded saved request" aria-label="Update saved request"><Save size={15}/></button>:null}    <button className="icon-btn" disabled={!url.trim()} onClick={()=>void saveRequest({method,url,headers:requestHeaders,body})} title="Save as a new request to use later" aria-label="Save request"><BookmarkPlus size={15}/></button>    <span className="menu-wrap"><button className="secondary runner-saved-btn" aria-haspopup="menu" aria-expanded={savedOpen} onClick={()=>setSavedOpen(o=>!o)} title="Saved requests"><Bookmark size={14}/> Saved <span className="tab-count">{saved.length}</span> <ChevronDown size={13}/></button>     {savedOpen&&<div className="menu runner-saved-menu" role="menu" onMouseLeave={()=>setSavedOpen(false)}>      {saved.length>4&&<div className="runner-saved-search"><input className="dt-filter" autoFocus value={savedQuery} onChange={e=>setSavedQuery(e.target.value)} placeholder="Filter saved" aria-label="Filter saved requests"/></div>}      {saved.length===0?<div className="dt-empty">No saved requests yet. Press the bookmark button here, or on a request in Network activity.</div>:      saved.filter(x=>(x.name+' '+x.url).toLowerCase().includes(savedQuery.trim().toLowerCase())).map(x=><div key={x.id} role="menuitem" className={`saved-req ${savedId===x.id?'active':''}`} onClick={()=>{if(renaming!==x.id){loadSaved(x);setSavedOpen(false)}}} title={x.url}>       <span className={`m-badge m-${x.method.toLowerCase()}`}>{x.method}</span>       {renaming===x.id?<input className="saved-rename" autoFocus defaultValue={x.name} onClick={e=>e.stopPropagation()} onBlur={e=>{const v=e.target.value.trim();setRenaming(null);if(v&&v!==x.name)void writeSaved(saved.map(s=>s.id===x.id?{...s,name:v}:s))}} onKeyDown={e=>{if(e.key==='Enter')(e.target as HTMLInputElement).blur();if(e.key==='Escape'){setRenaming(null)}}}/>:<span className="saved-name">{x.name}<small>{(()=>{try{return new URL(x.url).host}catch{return x.url}})()}</small></span>}       <span className="saved-actions"><button className="icon-btn" title="Rename" aria-label="Rename" onClick={e=>{e.stopPropagation();setRenaming(x.id)}}><Pencil size={12}/></button><button className="icon-btn" title="Delete saved request" aria-label="Delete saved request" onClick={e=>{e.stopPropagation();void writeSaved(saved.filter(s=>s.id!==x.id));if(savedId===x.id)setSavedId(null)}}><Trash2 size={12}/></button></span>      </div>)}</div>}</span><button className="secondary runner-clear" onClick={clearRunner} disabled={!url&&!body&&(requestHeaders.trim()==='{}'||!requestHeaders.trim())&&!runnerResult} title="Clear the method, URL, headers, body and response"><Eraser size={13}/> Clear</button><span className="runner-env" title="Environment">{environment?.name?<>Env <b>{environment.name}</b>{environment.apiBaseUrl&&<code>{environment.apiBaseUrl}</code>}</>:<span className="muted">No environment · use {'${API_BASE_URL}'} or {'${VARIABLE}'} in the URL</span>}</span><span className="dt-tabs-spacer"/><label className="dt-check" title="Send the request from the website in the active tab, with its cookies and login. Otherwise DevToolkit sends it without the site's cookies."><input type="checkbox" checked={fromPage} onChange={e=>{setFromPage(e.target.checked);localStorage.setItem('dtk-runner-frompage',e.target.checked?'1':'0')}}/> Send from the page (use its cookies)</label></div>
   <div ref={runSplitRef} className={`runner-split ${respOpen?'':'resp-closed'}`} style={respSize?{['--run-resp' as any]:respSize+'px'}:undefined}>
    <section className="dt-pane runner-pane runner-request"><div className="dt-tabs">{['Body','Headers'].map(t=><button key={t} className={reqTab===t?'dt-tab active':'dt-tab'} onClick={()=>setReqTab(t)}>{t}{t==='Headers'?<span className="tab-count">{(()=>{try{return Object.keys(JSON.parse(requestHeaders||'{}')).length}catch{return '!'}})()}</span>:body.trim()?<span className="tab-count">•</span>:null}</button>)}<span className="dt-tabs-spacer"/>{reqTab==='Body'&&body&&tryJson(body).ok&&<button className="link-btn runner-format" onClick={()=>setBody(JSON.stringify(JSON.parse(body),null,2))}>Format JSON</button>}</div>
     <div className="dt-scroll dt-editor-body">{reqTab==='Body'?<CodeEditor language="text" value={body} onChange={setBody} onSubmit={()=>void runnerSend()} placeholder={['GET','HEAD'].includes(method)?'GET requests have no body':'{\n  "name": "value"\n}'}/>:<CodeEditor language="text" value={requestHeaders} onChange={setRequestHeaders} placeholder={'{\n  "Accept": "application/json"\n}'}/>}</div></section>
    <div className="net-resizer runner-resizer" role="separator" aria-label="Resize the response" title="Drag to resize · double-click to reset" onMouseDown={e=>e.preventDefault()} onDoubleClick={()=>{setRespSize(0);localStorage.removeItem('dtk-run-resp')}} onPointerDown={e=>{const box=runSplitRef.current;if(!box)return;(e.target as HTMLElement).setPointerCapture(e.pointerId);const r=box.getBoundingClientRect();const move=(ev:PointerEvent)=>{const size=Math.round(Math.max(140,Math.min(r.height-90,r.bottom-ev.clientY)));setRespSize(size);localStorage.setItem('dtk-run-resp',String(size))};const up=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up)};window.addEventListener('pointermove',move);window.addEventListener('pointerup',up)}}/>
    <section className="dt-pane runner-pane net-detail runner-result">{(()=>{const rr=runnerResult;const entry=rr&&!rr.error?{url:rr.url,method:rr.request?.method,statusCode:rr.status,statusLine:rr.statusText,requestHeaders:rr.request?.requestHeaders,responseHeaders:rr.headers,requestBody:rr.request?.requestBody,responseBody:rr.body,mimeType:rr.headers?.['content-type'],durationMs:rr.time,responseSize:rr.size,timeStamp:rr.startedAt,type:'fetch',fileName:fileNameFromUrl(rr.url)}:null;return <>
     <div className="dt-tabs net-detail-tabs">{['Headers','Payload','Preview','Response','Timing'].map(t=><button key={t} className={runTab===t?'dt-tab active':'dt-tab'} onClick={()=>setRunTab(t)}>{t}</button>)}<span className="dt-tabs-spacer"/><button className="icon-btn pane-close" title="Close the response" aria-label="Close the response" onClick={()=>setRespOpen(false)}><X size={15}/></button></div>
     {entry&&<div className="runner-statusbar"><span className={`st-pill ${stClass({statusCode:rr.status})}`}>{rr.status} {rr.statusText}</span><span>{rr.time} ms</span><span>{rr.size<1024?rr.size+' B':(rr.size/1024).toFixed(1)+' kB'}</span><span className="dt-tabs-spacer"/><CopyMenu items={[['Copy response',()=>copy(rr.body,'Response')],['Copy as cURL',()=>copy(curlFor(rr.request),'cURL command')],['Copy as fetch',()=>copy(fetchFor(rr.request),'fetch call')]]}/></div>}
     <div className="dt-scroll net-detail-body">{!rr?<div className="dt-empty">Send a request to see the response.</div>:rr.error?<div className="dt-empty status-bad">{rr.error}<br/><span className="muted">{fromPage?'':'Without “Send from the page”, the site\'s cookies and login are not sent.'}</span></div>:<>
      {runTab==='Headers'&&<><details className="net-section" open><summary>General</summary><div className="net-kv"><code className="net-k">Request URL</code><span className="net-v">{entry!.url}</span><code className="net-k">Request Method</code><span className="net-v">{entry!.method}</span><code className="net-k">Status Code</code><span className={`net-v ${statusClass(entry)}`}>{entry!.statusCode} {entry!.statusLine}</span><code className="net-k">Sent from</code><span className="net-v">{fromPage?'The page (with its cookies)':'DevToolkit'}</span></div></details>{headerTable(entry!.responseHeaders,'Response headers')}{headerTable(entry!.requestHeaders,'Request headers')}</>}
      {runTab==='Payload'&&payloadView(entry)}
      {runTab==='Preview'&&previewView(entry)}
      {runTab==='Response'&&<><div className="net-inline-actions"><button className="secondary" onClick={()=>copy(String(rr.body),'Response')}><Copy size={13}/> Copy</button><button className="secondary" onClick={()=>download(entry!.fileName||'response.txt',String(rr.body),'text/plain')}><Download size={13}/> Save</button>{runnerJson.ok&&<span className="muted">JSON · formatted</span>}</div><pre className="dt-code">{runnerJson.ok?JSON.stringify(runnerJson.value,null,2):String(rr.body)}</pre></>}
      {runTab==='Timing'&&<div className="net-kv"><code className="net-k">Started</code><span className="net-v">{new Date(rr.startedAt||Date.now()).toLocaleString()}</span><code className="net-k">Duration</code><span className="net-v">{rr.time} ms</span><code className="net-k">Size</code><span className="net-v">{rr.size} characters</span><code className="net-k">Type</code><span className="net-v">{entry!.mimeType||'—'}</span></div>}
     </>}</div></>})()}</section>
   </div>
  </div>}
 </div>
}
/** Colour family for each tool, used by the sidebar, dashboard and page headers. */
function toolKey(name:string){return ({'Dashboard':'dash','Form & Data Manager':'form','Elements':'elements','Change Tracker':'changes','Element Watcher':'watch','Network & API Tools':'network','Workflow Automation':'workflow','Browser Data Manager':'data','Developer Utilities':'utils','Code Snippet Library':'snippets','Site Controls':'site','Cache & Reset':'cache','Project & Environment Manager':'projects'} as Record<string,string>)[name]||'dash';}
function stClass(r:any){const c=Number(r?.statusCode);if(r?.error&&!c)return 'st-err';if(!c)return 'st-pending';return c>=500?'st-err':c>=400?'st-err':c>=300?'st-redir':'st-ok';}
function CopyMenu({items}:{items:[string,()=>void][]}){
 const [open,setOpen]=useState(false);
 return <span className="menu-wrap"><button className="icon-btn" title="Copy…" aria-haspopup="menu" aria-expanded={open} onClick={()=>setOpen(!open)}><Copy size={14}/></button>{open&&<div className="menu" role="menu" onMouseLeave={()=>setOpen(false)}>{items.map(([label,fn])=><button role="menuitem" key={label} onClick={()=>{fn();setOpen(false)}}>{label}</button>)}</div>}</span>;
}

function WorkflowItem({run,workflow,profiles,busy,running,onRun,onDelete,onSave,notify}:{run?:any;workflow:Flow;profiles:InputProfile[];busy:boolean;running:boolean;onRun:()=>void;onDelete:()=>void;onSave:(w:Flow)=>Promise<void>;notify:(s:string)=>void}){
 const [open,setOpen]=useState(false),[adding,setAdding]=useState<''|'wait'|'click'|'input'|'fillProfile'>(''),[draft,setDraft]=useState<any>({});
 const steps=workflow.steps||[];
 const save=(next:any[])=>onSave({...workflow,steps:next,updatedAt:Date.now()});
 const move=(i:number,d:number)=>{const next=[...steps];const j=i+d;if(j<0||j>=next.length)return;[next[i],next[j]]=[next[j],next[i]];void save(next)};
 const update=(i:number,patch:any)=>void save(steps.map((s,k)=>k===i?{...s,...patch}:s));
 const addStep=()=>{let step:any;if(adding==='wait')step={id:uid(),action:'wait',selector:'',waitMs:Number(draft.waitMs)||1000};else if(adding==='fillProfile'){const p=profiles.find(x=>x.id===draft.profileId);if(!p){notify('Choose a form profile.');return;}step={id:uid(),action:'fillProfile',selector:'',profileId:p.id,datasetId:draft.datasetId||'',label:`${p.name}${draft.datasetId?' · '+(p.datasets?.find(d=>d.id===draft.datasetId)?.name||''):''}`,continueOnError:Boolean(draft.continueOnError)};}else{if(!String(draft.selector||'').trim()){notify('Enter a CSS selector.');return;}step={id:uid(),action:adding==='input'?'input':'click',selector:draft.selector.trim(),...(adding==='input'?{value:draft.value||''}:{})};}
  const at=draft.position==='start'?0:steps.length;const next=[...steps];next.splice(at,0,step);void save(next);setAdding('');setDraft({});};
 const describe=(s:any)=>s.action==='wait'?`Wait ${s.waitMs||500} ms`:s.action==='fillProfile'?`Fill form: ${s.label||profiles.find(p=>p.id===s.profileId)?.name||'missing profile'}`:s.action==='click'?'Click':s.action==='select'?'Type & pick suggestion':s.action==='input'?'Type':s.action==='key'?'Press keys':s.action==='reload'?'Reload page':s.action==='dialog'?(s.dialog==='confirm'?'Confirm dialog':s.dialog==='prompt'?'Prompt dialog':'Alert'):s.action;
 // Step state from the current or last run of this workflow: done / running / failed.
 const r=run?.workflowId===workflow.id?run:null;
 const stepState=(i:number)=>{if(!r)return '';if(r.status==='running')return i<r.index?'done':i===r.index?'running':'';
  if(r.status==='failed'){const at=r.stepsCompleted??0;return i<at?'done':i===at?'failed':'';}
  return /^completed/.test(r.status)?'done':'';};
 useEffect(()=>{if(r?.status==='running'||r?.status==='failed')setOpen(true)},[r?.status]);
 useEffect(()=>{const el=document.querySelector(`[data-wf="${workflow.id}"] .wf-running, [data-wf="${workflow.id}"] .wf-failed`);el?.scrollIntoView({block:'nearest'})},[r?.index,r?.status]);
 const counts=steps.reduce((a:any,s:any)=>{a[s.action]=(a[s.action]||0)+1;return a},{});
 return <div className="panel workflow-item" data-wf={workflow.id}>
  <div className="workflow-item-head">
   <button className="icon-btn" aria-expanded={open} title={open?'Hide steps':'Show steps'} onClick={()=>setOpen(!open)}>{open?<ChevronDown size={15}/>:<ChevronRight size={15}/>}</button>
   <div className="grow" onClick={()=>setOpen(!open)} style={{cursor:'pointer'}}><b>{workflow.name}</b><small>{steps.length} steps{counts.fillProfile?` · ${counts.fillProfile} form fill`:''}{counts.select?` · ${counts.select} autocomplete`:''}</small></div>
   <button className="secondary" disabled={!steps.length||busy} onClick={onRun}>{running?<RefreshCw size={14} className="spin"/>:<Play size={14}/>} {running?'Running…':'Run'}</button>
   <button className="icon-btn" title="Delete workflow" onClick={onDelete}><Trash2 size={15}/></button>
  </div>
  {open&&<div className="workflow-steps">
   {steps.length===0&&<div className="dt-empty">No steps yet. Record interactions or add steps below.</div>}
   <ol>{steps.map((s:any,i:number)=><li key={s.id||i} className={`wf-step wf-${s.action} ${stepState(i)?'wf-'+stepState(i):''}`} title={stepState(i)==='done'?'Completed':stepState(i)==='running'?'Running now':stepState(i)==='failed'?String(r?.error||'Failed'):undefined}>
    <span className="wf-index">{stepState(i)==='done'?'✓':stepState(i)==='failed'?'✕':i+1}</span>
    <span className={`dt-kind k-${s.action}`}>{describe(s)}</span>
    {s.action==='wait'?<input className="wf-input short" type="number" min={0} step={100} value={s.waitMs||500} onChange={e=>update(i,{waitMs:Number(e.target.value)})} aria-label="Wait milliseconds"/>:
     s.action==='fillProfile'?<select className="wf-input" value={s.datasetId||''} onChange={e=>{const p=profiles.find(x=>x.id===s.profileId);update(i,{datasetId:e.target.value,label:`${p?.name||'Profile'}${e.target.value?' · '+(p?.datasets?.find(d=>d.id===e.target.value)?.name||''):''}`})}} aria-label="Test data set"><option value="">Default values</option>{(profiles.find(p=>p.id===s.profileId)?.datasets||[]).map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select>:
     s.action==='key'?<><kbd className="wf-kbd">{[s.ctrl&&'Ctrl',s.meta&&'⌘',s.alt&&'Alt',s.shift&&'Shift',s.key===' '?'Space':s.key.length===1?s.key.toUpperCase():s.key].filter(Boolean).join(' + ')}</kbd>{s.selector?<code className="wf-selector" title={s.selector}>in {s.selector}</code>:<span className="wf-note">on the page</span>}</>:
     s.action==='reload'?<span className="wf-note">Reloads the page and waits for it to load</span>:
     s.action==='dialog'?<><span className="wf-note wf-dialog-msg" title={s.message}>“{s.message||'(no message)'}”</span>{s.dialog!=='alert'&&<select className="wf-input short" value={s.accept===false?'cancel':'ok'} onChange={e=>update(i,{accept:e.target.value==='ok'})} aria-label="Answer"><option value="ok">OK</option><option value="cancel">Cancel</option></select>}{s.dialog==='prompt'&&s.accept!==false&&<input className="wf-input" value={s.value??''} onChange={e=>update(i,{value:e.target.value})} aria-label="Text to enter" placeholder="text to enter"/>}</>:
     <code className="wf-selector" title={s.selector}>{s.selector}</code>}
    {s.action==='click'&&s.text&&<select className="wf-input wf-match" value={s.match||'auto'} onChange={e=>update(i,{match:e.target.value})} aria-label="How to find the element" title={`Recorded text: "${s.text}"`}><option value="auto">Find by text “{String(s.text).slice(0,24)}{String(s.text).length>24?'…':''}”, else position</option><option value="text">Only by text “{String(s.text).slice(0,24)}{String(s.text).length>24?'…':''}”</option><option value="position">Same position (ignore text)</option></select>}
    {(s.action==='input'||s.action==='select')&&<input className="wf-input" value={s.value??''} onChange={e=>update(i,{value:e.target.value})} aria-label="Value" placeholder="value"/>}
    {s.action==='select'&&<input className="wf-input" value={s.optionText??''} onChange={e=>update(i,{optionText:e.target.value})} aria-label="Suggestion to pick" placeholder="suggestion text" title="Text of the suggestion to pick from the dropdown"/>}
    {s.url&&<span className="wf-url" title={s.url}>↪ {(()=>{try{return new URL(s.url).pathname}catch{return s.url}})()}</span>}
    <span className="wf-actions"><button className="icon-btn" title="Move up" disabled={i===0} onClick={()=>move(i,-1)}><ChevronUp size={13}/></button><button className="icon-btn" title="Move down" disabled={i===steps.length-1} onClick={()=>move(i,1)}><ChevronDown size={13}/></button><button className="icon-btn" title="Delete step" onClick={()=>void save(steps.filter((_:any,k:number)=>k!==i))}><Trash2 size={13}/></button></span>
   </li>)}</ol>
   {!adding?<div className="actions wf-add"><span className="muted">Add step:</span><button className="secondary" onClick={()=>{setAdding('fillProfile');setDraft({profileId:profiles[0]?.id||''})}} disabled={!profiles.length} title={profiles.length?'Fill a form with a saved input profile':'Create an input profile in Form & Data Manager first'}><Braces size={13}/> Smart form fill</button><button className="secondary" onClick={()=>{setAdding('input');setDraft({})}}>Type</button><button className="secondary" onClick={()=>{setAdding('click');setDraft({})}}>Click</button><button className="secondary" onClick={()=>{setAdding('wait');setDraft({waitMs:1000})}}>Wait</button></div>:
   <div className="wf-add-form">
    {adding==='fillProfile'&&<><select value={draft.profileId||''} onChange={e=>setDraft({...draft,profileId:e.target.value,datasetId:''})} aria-label="Input profile">{profiles.map(p=><option key={p.id} value={p.id}>{p.name} ({p.fields.filter(f=>f.included!==false).length} fields)</option>)}</select><select value={draft.datasetId||''} onChange={e=>setDraft({...draft,datasetId:e.target.value})} aria-label="Data set"><option value="">Default values</option>{(profiles.find(p=>p.id===draft.profileId)?.datasets||[]).map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select><label className="dt-check"><input type="checkbox" checked={Boolean(draft.continueOnError)} onChange={e=>setDraft({...draft,continueOnError:e.target.checked})}/> Continue if a field fails</label></>}
    {(adding==='click'||adding==='input')&&<input autoFocus value={draft.selector||''} onChange={e=>setDraft({...draft,selector:e.target.value})} placeholder="CSS selector, e.g. #email" spellCheck={false}/>}
    {adding==='input'&&<input value={draft.value||''} onChange={e=>setDraft({...draft,value:e.target.value})} placeholder="Value (variables like ${USER} allowed)"/>}
    {adding==='wait'&&<input type="number" min={0} step={100} value={draft.waitMs||1000} onChange={e=>setDraft({...draft,waitMs:e.target.value})} aria-label="Milliseconds"/>}
    <select value={draft.position||'end'} onChange={e=>setDraft({...draft,position:e.target.value})} aria-label="Position"><option value="end">at end</option><option value="start">at start</option></select>
    <button className="primary" onClick={addStep}>Add</button><button className="secondary" onClick={()=>{setAdding('');setDraft({})}}>Cancel</button>
   </div>}
  </div>}
 </div>;
}

function TestModePanel({notify}:{notify:(s:string)=>void}){
 const [mode,setMode]=useState<{enabled:boolean;sites:string[];expiresAt:number}>({enabled:false,sites:[],expiresAt:0}),[sites,setSites]=useState(''),[hours,setHours]=useState('1'),[,tick]=useState(0);
 useEffect(()=>{const load=()=>chrome.storage.local.get('devtoolkitTestMode',x=>{const m=x.devtoolkitTestMode||{enabled:false,sites:[],expiresAt:0};setMode(m);setSites(m.sites.join(', '))});load();const l=(c:any,area:string)=>{if(area==='local'&&c.devtoolkitTestMode)load()};chrome.storage.onChanged.addListener(l);const t=setInterval(()=>tick(x=>x+1),30000);return()=>{chrome.storage.onChanged.removeListener(l);clearInterval(t)}},[]);
 const on=mode.enabled&&Date.now()<mode.expiresAt;
 const enable=()=>{const list=sites.split(/[\s,]+/).map(s=>s.trim().replace(/^https?:\/\//,'').replace(/\/.*$/,'')).filter(Boolean);if(!list.length){notify('Enter at least one allowed site, e.g. costcotravel.com');return;}chrome.storage.local.set({devtoolkitTestMode:{enabled:true,sites:list,expiresAt:Date.now()+Number(hours)*3600000}});notify('Automation test mode is on');};
 return <div className={`panel test-mode ${on?'is-on':''}`}><h3>Automation test mode</h3>
  <p>Lets scripts on the allowed sites ask DevToolkit to fill a saved form profile or run a saved workflow, so automated tests can drive it. While it is on, <b>any script on those sites</b>, including the site's own, can trigger your saved fills and workflows and read their names and steps. Keep it off unless you are testing.</p>
  <div className="test-mode-row"><label className="dt-bar-field grow"><span>Allowed sites</span><input value={sites} disabled={on} onChange={e=>setSites(e.target.value)} placeholder="costcotravel.com" spellCheck={false}/></label>
   <select value={hours} disabled={on} onChange={e=>setHours(e.target.value)} aria-label="Turn off after"><option value="0.25">15 minutes</option><option value="1">1 hour</option><option value="4">4 hours</option></select>
   {on?<button className="secondary danger-action" onClick={()=>{chrome.storage.local.set({devtoolkitTestMode:{...mode,enabled:false}});notify('Automation test mode is off')}}>Turn off</button>:<button className="primary" onClick={enable}>Turn on</button>}</div>
  <small className="muted">{on?`On for ${mode.sites.join(', ')} · turns off automatically at ${new Date(mode.expiresAt).toLocaleTimeString()}`:'Off'}</small>
 </div>;
}

/** Where DevToolkit is shown: docked in the page (left, right, bottom), side panel, its own window or a tab. */
function PanelPlacement({page,notify}:{page:string;notify:(m:string)=>void}){
 const [open,setOpen]=useState(false);const ref=useRef<HTMLDivElement>(null);const menuRef=useKeepInView<HTMLDivElement>(open);
 const params=new URLSearchParams(location.search);const docked=params.get('dock');const own=params.has('window');const dockNow=useDockPosition();
 useEffect(()=>{if(!open)return;const h=(e:MouseEvent)=>{if(!ref.current?.contains(e.target as Node))setOpen(false)};document.addEventListener('mousedown',h);return()=>document.removeEventListener('mousedown',h)},[open]);
 // A side panel is narrow; close it after moving DevToolkit somewhere else.
 const leaveSidePanel=()=>{if(!docked&&!own&&document.body.clientWidth<700)window.close();};
 const run=(fn:()=>Promise<unknown>,after?:()=>void)=>{setOpen(false);void fn().then(()=>after?.()).catch(e=>notify(String(e instanceof Error?e.message:e)));};
 const dock=(p:DockPosition)=>{if(docked){window.parent.postMessage({__dtkDock:p},'*');setOpen(false);return;}run(()=>dockInPage(p,page),leaveSidePanel);};
 const sidePanel=()=>run(async()=>{const w=await chrome.windows.getLastFocused({windowTypes:['normal']});const [t]=await chrome.tabs.query({active:true,windowId:w.id});if(t?.id!==undefined){await chrome.sidePanel.setOptions({tabId:t.id,path:`index.html?tool=${encodeURIComponent(page)}`,enabled:true});await (chrome.sidePanel as any).open({tabId:t.id});}else await (chrome.sidePanel as any).open({windowId:w.id});},()=>{if(docked)window.parent.postMessage({__dtkDock:'close'},'*');});
 const item=(label:string,onClick:()=>void,active=false)=><button type="button" className={`placement-item${active?' active':''}`} onClick={onClick}>{label}</button>;
 return <div className="placement" ref={ref}>
  <button className="secondary" title="Choose where DevToolkit is shown" onClick={()=>setOpen(o=>!o)}><PanelRightOpen size={15}/> Layout <ChevronDown size={13}/></button>
  {open&&<div className="placement-menu" role="menu" ref={menuRef}>
   <div className="placement-label">In the page</div>
   <div className="placement-row">{item('Left',()=>dock('left'),dockNow==='left')}{item('Right',()=>dock('right'),dockNow==='right')}{item('Bottom',()=>dock('bottom'),dockNow==='bottom')}{item('Popup',()=>dock('float'),dockNow==='float')}</div>
   <div className="placement-label">Separately</div>
   <div className="placement-row">{item('Side panel',sidePanel,!docked&&!own)}{item('Window',()=>run(()=>openInWindow(page),leaveSidePanel))}{item('Tab',()=>run(()=>openInTab(page),leaveSidePanel))}</div>
   {docked&&item('Close docked panel',()=>{window.parent.postMessage({__dtkDock:'close'},'*');setOpen(false);})}
  </div>}
 </div>;
}

/** Small "i" icon; the explanation shows on hover or keyboard focus instead of taking space on the page. */
function Tip({text,block}:{text:string;block?:boolean}){
 const [pos,setPos]=useState<{left:number;top:number;width:number}|null>(null);const ref=useRef<HTMLSpanElement>(null);
 const show=()=>{const r=ref.current?.getBoundingClientRect();if(!r)return;const width=Math.min(300,innerWidth-16);
  const left=Math.max(8,Math.min(r.left+r.width/2-width/2,innerWidth-width-8));
  const below=r.bottom+8;setPos({left,top:below+120>innerHeight?Math.max(8,r.top-8-120):below,width});};
 return <span ref={ref} className={`tip${block?' tip-block':''}`} tabIndex={0} role="note" aria-label={text} onMouseEnter={show} onMouseLeave={()=>setPos(null)} onFocus={show} onBlur={()=>setPos(null)}><Info size={13}/>
  {pos&&createPortal(<div className="tip-pop" role="tooltip" style={{left:pos.left,top:pos.top,maxWidth:pos.width}}>{text}</div>,document.body)}</span>;
}
/** Keeps a popup menu inside the window: measures it after it opens and shifts it in from the edges. */
/** Floats a menu in the window. anchored: next to its button; otherwise it stays where it was placed (e.g. at the mouse) and is only nudged inside. */
function useKeepInView<T extends HTMLElement>(open:boolean,anchored=true){
 const ref=useRef<T>(null);
 React.useLayoutEffect(()=>{const el=ref.current;if(!open||!el)return;
  const place=()=>{el.style.cssText+=';position:fixed;transform:none;max-height:none;overflow:visible;right:auto;bottom:auto;';
   const w=el.offsetWidth,h=el.offsetHeight,room=innerHeight-16;
   if(!anchored){const r=el.getBoundingClientRect();el.style.left=Math.min(Math.max(r.left,8),innerWidth-w-8)+'px';el.style.top=Math.min(Math.max(r.top,8),Math.max(8,innerHeight-8-Math.min(h,room)))+'px';if(h>room){el.style.maxHeight=room+'px';el.style.overflow='auto';}return;}
   const anchor=(el.parentElement?.querySelector('button')||el.parentElement)!.getBoundingClientRect();
   let left=Math.min(Math.max(anchor.right-w,8),innerWidth-w-8);
   // Below the button if it fits, else above, else as much as fits (scrolling).
   let top=anchor.bottom+4;if(top+h>innerHeight-8)top=anchor.top-4-h>=8?anchor.top-4-h:Math.max(8,innerHeight-8-Math.min(h,room));
   el.style.left=left+'px';el.style.top=top+'px';if(h>room){el.style.maxHeight=room+'px';el.style.overflow='auto';}};
  place();addEventListener('resize',place);return()=>removeEventListener('resize',place);},[open]);
 return ref;
}
/** × button that hides the message it sits in. With an id, the choice is remembered. */
function DismissButton({id}:{id?:string}){
 const ref=useRef<HTMLButtonElement>(null);
 React.useLayoutEffect(()=>{const p=ref.current?.parentElement;if(p)p.style.display=id&&localStorage.getItem('dtk-dismiss:'+id)?'none':'';},[id]);
 return <button ref={ref} type="button" className="dismiss-x" title="Dismiss" aria-label="Dismiss message" onClick={e=>{if(id)localStorage.setItem('dtk-dismiss:'+id,'1');(e.currentTarget.parentElement as HTMLElement).style.display='none';}}>×</button>;
}

// ===== Chrome-style Elements tree with in-place editing =====
type TreeEdit={node:Node;kind:'attr'|'attrValue'|'attrNew'|'text'|'tag'|'html';name?:string}|null;
type TreeCtx={renameRoot:(tag:string)=>void;warn:(m:string)=>void;sel:Node|null;onSel:(n:Node)=>void;edit:TreeEdit;setEdit:(e:TreeEdit)=>void;commit:(fn:()=>void)=>void;menu:(e:React.MouseEvent,n:Node)=>void;root:Element|null;rev:number};
/** One-line editor used inside the tree. Enter saves, Esc cancels, leaving the field saves. */
function InlineEdit({value,onDone,multiline,className,onLive}:{value:string;onDone:(v:string|null)=>void;multiline?:boolean;className?:string;onLive?:(v:string)=>void}){
 const done=useRef(false);const finish=(v:string|null)=>{if(done.current)return;done.current=true;onDone(v);};
 const common={autoFocus:true,spellCheck:false,defaultValue:value,className:`tree-edit ${className||''}`,onClick:(e:React.MouseEvent)=>e.stopPropagation(),onDoubleClick:(e:React.MouseEvent)=>e.stopPropagation(),
  onFocus:(e:React.FocusEvent<HTMLInputElement|HTMLTextAreaElement>)=>e.currentTarget.select(),
  onInput:(e:React.FormEvent<HTMLInputElement|HTMLTextAreaElement>)=>{const t=e.currentTarget;if(t instanceof HTMLInputElement)t.size=Math.max(1,t.value.length+1);onLive?.(t.value);},
  onBlur:(e:React.FocusEvent<HTMLInputElement|HTMLTextAreaElement>)=>finish(e.currentTarget.value),
  onKeyDown:(e:React.KeyboardEvent<HTMLInputElement|HTMLTextAreaElement>)=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();finish(null);}else if(e.key==='Enter'&&(!multiline||e.ctrlKey||e.metaKey)){e.preventDefault();finish(e.currentTarget.value);}}};
 return multiline?<textarea {...common} rows={Math.min(14,Math.max(3,value.split('\n').length+1))}/>:<input {...common} size={Math.max(1,value.length+1)}/>;
}
/** Parses `name="value" other` into attribute pairs, the same way the browser would. */
function parseAttrText(text:string):[string,string][]{const t=document.createElement('template');t.innerHTML=`<x ${text}></x>`;const x=t.content.firstElementChild;return x?Array.from(x.attributes).map(a=>[a.name,a.value]):[];}
function TreeAttrs({el,ctx}:{el:Element;ctx:TreeCtx}){
 const e=ctx.edit;const editing=e&&e.node===el;
 return <>{Array.from(el.attributes).map(a=>{
  if(editing&&e!.kind==='attr'&&e!.name===a.name)return <React.Fragment key={a.name}> <InlineEdit value={`${a.name}="${a.value}"`} onDone={v=>{ctx.setEdit(null);if(v===null)return;ctx.commit(()=>{el.removeAttribute(a.name);for(const[n,val]of parseAttrText(v))el.setAttribute(n,val);});}}/></React.Fragment>;
  return <React.Fragment key={a.name}> <span className="hl-attr" title="Double-click to edit" onDoubleClick={ev=>{ev.stopPropagation();ctx.setEdit({node:el,kind:'attr',name:a.name})}}>{a.name}</span>{a.value!==''&&<>=<span className="hl-punct">"</span>{editing&&e!.kind==='attrValue'&&e!.name===a.name?<InlineEdit value={a.value} onDone={v=>{ctx.setEdit(null);if(v===null)return;ctx.commit(()=>el.setAttribute(a.name,v));}}/>:<span className="hl-val" title="Double-click to edit" onDoubleClick={ev=>{ev.stopPropagation();ctx.setEdit({node:el,kind:'attrValue',name:a.name})}}>{a.value.length>200?a.value.slice(0,200)+'…':a.value}</span>}<span className="hl-punct">"</span></>}</React.Fragment>;
 })}{editing&&e!.kind==='attrNew'&&<> <InlineEdit value="" onDone={v=>{ctx.setEdit(null);if(!v)return;ctx.commit(()=>{for(const[n,val]of parseAttrText(v))el.setAttribute(n,val);});}}/></>}</>;
}
function TreeNode({node,depth,ctx}:{node:Node;depth:number;ctx:TreeCtx}){
 const kids=Array.from(node.childNodes).filter(c=>c.nodeType===1||c.nodeType===8||(c.nodeType===3&&c.textContent!.trim()));
 const [open,setOpen]=useState(depth<2&&kids.length<40);const [liveTag,setLiveTag]=useState<string|null>(null);
 const pad={paddingLeft:depth*14+16};const e=ctx.edit;
 const rowProps=(extra='')=>({className:`dom-row ${ctx.sel===node?'selected':''} ${extra}`,style:pad,role:'treeitem',
  onClick:(ev:React.MouseEvent)=>{ev.stopPropagation();ctx.onSel(node)},onContextMenu:(ev:React.MouseEvent)=>{ev.preventDefault();ev.stopPropagation();ctx.onSel(node);ctx.menu(ev,node)}});
 if(e&&e.node===node&&e.kind==='html')return <div {...rowProps('editing')}><InlineEdit multiline className="tree-edit-html" value={(node as Element).outerHTML??node.textContent??''} onDone={v=>{ctx.setEdit(null);if(v===null)return;ctx.commit(()=>{const t=document.createElement('template');t.innerHTML=v;(node as ChildNode).replaceWith(...Array.from(t.content.childNodes));});}}/><div className="tree-edit-help">Ctrl+Enter saves · Esc cancels</div></div>;
 if(node.nodeType===3){const txt=node.textContent!.trim();return <div {...rowProps()} onDoubleClick={ev=>{ev.stopPropagation();ctx.setEdit({node,kind:'text'})}}>{e&&e.node===node&&e.kind==='text'?<InlineEdit value={txt} onDone={v=>{ctx.setEdit(null);if(v!==null)ctx.commit(()=>{node.textContent=v})}}/>:<span className="hl-text">"{txt}"</span>}</div>;}
 if(node.nodeType===8)return <div {...rowProps()}><span className="hl-comment">{'<!--'}{node.textContent}{'-->'}</span></div>;
 if(node.nodeType!==1)return null;
 const el=node as Element;const realTag=el.tagName.toLowerCase();const renaming=Boolean(e&&e.node===el&&e.kind==='tag');
 const tag=renaming&&liveTag!==null?liveTag||realTag:realTag;
 const tagName=renaming?<InlineEdit value={realTag} onLive={setLiveTag} onDone={v=>{ctx.setEdit(null);setLiveTag(null);const n=(v||'').trim().toLowerCase();if(!n||n===realTag)return;if(!/^[a-z][a-z0-9-]*$/.test(n)){ctx.warn('Enter a valid tag name (letters, numbers and dashes).');return;}
   if(el===ctx.root){ctx.renameRoot(n);return;}
   ctx.commit(()=>{const r=document.createElement(n);for(const a of Array.from(el.attributes))r.setAttribute(a.name,a.value);r.append(...Array.from(el.childNodes));el.replaceWith(r);});}}/>
  :<span className="tag-name" title="Double-click to rename" onDoubleClick={ev=>{ev.stopPropagation();ctx.setEdit({node:el,kind:'tag'})}}>{realTag}</span>;
 const open_=<><span className="hl-tag">{'<'}{tagName}</span><TreeAttrs el={el} ctx={ctx}/><span className="hl-tag">{'>'}</span></>;
 const close=<span className="hl-tag">{'</'}{tag}{'>'}</span>;
 const onlyText=kids.length===1&&kids[0].nodeType===3&&kids[0].textContent!.trim().length<=80;
 if(VOID_TAGS.has(tag)||!kids.length)return <div {...rowProps()}>{open_}{!VOID_TAGS.has(tag)&&close}</div>;
 if(onlyText){const t=kids[0];return <div {...rowProps()}>{open_}{e&&e.node===t&&e.kind==='text'?<InlineEdit value={t.textContent!.trim()} onDone={v=>{ctx.setEdit(null);if(v!==null)ctx.commit(()=>{t.textContent=v})}}/>:<span className="hl-text" title="Double-click to edit text" onDoubleClick={ev=>{ev.stopPropagation();ctx.setEdit({node:t,kind:'text'})}}>{t.textContent!.trim()}</span>}{close}</div>;}
 const toggle=<span className="dom-toggle" onClick={ev=>{ev.stopPropagation();setOpen(!open)}} aria-label={open?'Collapse':'Expand'}>{open?'▾':'▸'}</span>;
 if(!open)return <div {...rowProps()}>{toggle}{open_}<span className="dom-ellipsis" onClick={ev=>{ev.stopPropagation();setOpen(true)}}>…</span>{close}</div>;
 return <div role="group"><div {...rowProps()} aria-expanded="true">{toggle}{open_}</div>{kids.map((c,i)=><TreeNode key={i} node={c} depth={depth+1} ctx={ctx}/>)}<div className={`dom-row ${ctx.sel===node?'selected':''}`} style={pad}>{close}</div></div>;
}
/**
 * The selected element's markup as a Chrome-like tree you edit in place:
 * double-click an attribute, value, tag name or text; right-click for more (add attribute, edit as HTML, delete).
 * Changes are made to a copy, then sent to the page: attribute changes on the element itself are set one by one,
 * everything inside it is applied as its new inner HTML.
 */
function ElementsTree({html,onChange,onRenameRoot,notify}:{html:string;onChange:(root:Element,before:{attrs:Record<string,string>;inner:string})=>void;onRenameRoot:(tag:string)=>void;notify:(m:string)=>void}){
 const [rev,setRev]=useState(0);
 const root=React.useMemo(()=>{const t=document.createElement('template');t.innerHTML=html;return t.content.firstElementChild;},[html]);
 const [sel,setSel]=useState<Node|null>(null);const [edit,setEdit]=useState<TreeEdit>(null);const [menu,setMenu]=useState<{x:number;y:number;node:Node}|null>(null);
 useEffect(()=>{setSel(root);setEdit(null);},[root]);
 useEffect(()=>{if(!menu)return;const h=()=>setMenu(null);addEventListener('mousedown',h);return()=>removeEventListener('mousedown',h)},[menu]);
 const commit=(fn:()=>void)=>{if(!root)return;const before={attrs:Object.fromEntries(Array.from(root.attributes).map(a=>[a.name,a.value])),inner:root.innerHTML};const holder=root.parentNode;fn();setRev(r=>r+1);
  // Editing the element itself as HTML replaces it in the copy: use whatever element now stands in its place.
  const now=root.parentNode?root:(holder as ParentNode|null)?.firstElementChild||root;onChange(now,before);};
 const ctx:TreeCtx={renameRoot:onRenameRoot,warn:notify,sel,onSel:setSel,edit,setEdit,commit,menu:(e,node)=>setMenu({x:e.clientX,y:e.clientY,node}),root,rev};
 const onKey=(e:React.KeyboardEvent)=>{if(edit||!sel)return;
  if((e.key==='Delete'||e.key==='Backspace')&&sel!==root){e.preventDefault();ctx.commit(()=>(sel as ChildNode).remove());setSel(root);}
  else if(e.key==='F2'&&sel.nodeType===1){e.preventDefault();setEdit({node:sel,kind:'html'});}
  else if(e.key==='Enter'&&sel.nodeType===1){e.preventDefault();setEdit({node:sel,kind:'attrNew'});}};
 if(!root)return <div className="dom-tree"><span className="muted">No markup available.</span></div>;
 const m=menu;const mEl=m&&m.node.nodeType===1?m.node as Element:null;
 const act=(fn:()=>void)=>(e:React.MouseEvent)=>{e.stopPropagation();setMenu(null);fn();};
 return <div className="dom-tree" role="tree" tabIndex={0} onKeyDown={onKey} data-rev={rev}>
  <TreeNode key={html} node={root} depth={0} ctx={ctx}/>
  {m&&<TreeMenuBox x={m.x} y={m.y}>
   {mEl&&<button onClick={act(()=>setEdit({node:mEl,kind:'attrNew'}))}>Add attribute</button>}
   {mEl&&<button onClick={act(()=>setEdit({node:mEl,kind:'html'}))}>Edit as HTML <kbd>F2</kbd></button>}
   {m.node.nodeType===3&&<button onClick={act(()=>setEdit({node:m.node,kind:'text'}))}>Edit text</button>}
   {mEl&&<button onClick={act(()=>setEdit({node:mEl,kind:'tag'}))}>Rename tag</button>}
   {mEl&&<button onClick={act(()=>{void navigator.clipboard.writeText(mEl.outerHTML)})}>Copy outerHTML</button>}
   {m.node!==root&&<button className="danger" onClick={act(()=>{ctx.commit(()=>(m.node as ChildNode).remove());setSel(root);})}>Delete element <kbd>Del</kbd></button>}
  </TreeMenuBox>}
 </div>;
}

function TreeMenuBox({x,y,children}:{x:number;y:number;children:React.ReactNode}){
 const ref=useKeepInView<HTMLDivElement>(true,false);
 return <div ref={ref} className="tree-menu" style={{left:x,top:y}} onMouseDown={e=>e.stopPropagation()} role="menu">{children}</div>;
}

/** One-line strip that scrolls sideways with ‹ › buttons, by dragging, or with the mouse wheel. No scrollbar. */
function HScroll({children,className,title}:{children:React.ReactNode;className?:string;title?:string}){
 const ref=useRef<HTMLDivElement>(null);const [edges,setEdges]=useState({left:false,right:false});
 const update=()=>{const el=ref.current;if(!el)return;setEdges({left:el.scrollLeft>1,right:el.scrollLeft+el.clientWidth<el.scrollWidth-1});};
 useEffect(()=>{update();const el=ref.current;if(!el)return;const ro=new ResizeObserver(update);ro.observe(el);return()=>ro.disconnect();},[children]);
 const by=(dx:number)=>{ref.current?.scrollBy({left:dx,behavior:'smooth'});};
 const drag=(e:React.PointerEvent<HTMLDivElement>)=>{const el=ref.current;if(!el||e.button!==0)return;const x0=e.clientX,s0=el.scrollLeft;let moved=false;
  const move=(m:PointerEvent)=>{const dx=m.clientX-x0;if(Math.abs(dx)>3)moved=true;el.scrollLeft=s0-dx;};
  const up=()=>{removeEventListener('pointermove',move);removeEventListener('pointerup',up);if(moved){const stop=(c:MouseEvent)=>{c.stopPropagation();c.preventDefault();};el.addEventListener('click',stop,{capture:true,once:true});setTimeout(()=>el.removeEventListener('click',stop,{capture:true}),0);}};
  addEventListener('pointermove',move);addEventListener('pointerup',up);};
 return <div className={`hscroll ${className||''} ${!edges.left&&!edges.right?'fits':''}`} title={title}>
  <button type="button" className="hscroll-btn" aria-label="Scroll left" disabled={!edges.left} onClick={()=>by(-160)}>‹</button>
  <div ref={ref} className="hscroll-track" onScroll={update} onPointerDown={drag} onWheel={e=>{if(ref.current&&Math.abs(e.deltaY)>Math.abs(e.deltaX))ref.current.scrollLeft+=e.deltaY;}}>{children}</div>
  <button type="button" className="hscroll-btn" aria-label="Scroll right" disabled={!edges.right} onClick={()=>by(160)}>›</button>
 </div>;
}
function Crumbs({parts,title}:{parts:string[];title?:string}){
 const end=useRef<HTMLSpanElement>(null);useEffect(()=>{end.current?.scrollIntoView({block:'nearest',inline:'end'});},[parts.join('>')]);
 return <HScroll className="dt-crumbs" title={title}>{parts.map((p,i)=><span key={i} ref={i===parts.length-1?end:undefined} className={i===parts.length-1?'current':''}>{p}</span>)}</HScroll>;
}

type ChangeGroup={key:string;selector:string;props:{kind:string;property:string;before:string;after:string}[]};
/** Groups changes by element (or CSS rule) and keeps, per property, the first "before" and the latest "after". */
function groupChanges(rows:any[]):ChangeGroup[]{
 const map=new Map<string,ChangeGroup>();
 for(const c of rows.slice().reverse()){ // oldest first
  const selector=String(c.ruleSelector||c.selector||'—');const key=selector;
  const g=map.get(key)||{key,selector,props:[]};map.set(key,g);
  const kind=String(c.kind||'change');const prop=String(c.property||'');
  const existing=g.props.find(p=>p.kind===kind&&p.property===prop);
  if(existing)existing.after=String(c.after??'');else g.props.push({kind,property:prop,before:String(c.before??''),after:String(c.after??'')});
 }
 // Drop properties that ended where they started, and empty groups. Newest groups first.
 return Array.from(map.values()).map(g=>({...g,props:g.props.filter(p=>p.before!==p.after)})).filter(g=>g.props.length).reverse();
}
/** One CSS rule for a group: final value of each CSS property. */
function groupCss(g:ChangeGroup){
 const decls=g.props.filter(p=>p.kind==='css'||p.kind==='style').map(p=>/^\(?(removed|unset)\)?$/.test(p.after)?`  /* ${p.property}: removed */`:`  ${p.property}: ${p.after};`);
 return decls.length?`${g.selector} {\n${decls.join('\n')}\n}`:'';
}

/** Where the docked DevToolkit currently sits (the page tells the iframe when it moves). */
function useDockPosition(){
 const [pos,setPos]=useState(()=>new URLSearchParams(location.search).get('dock')||'');
 useEffect(()=>{const h=(e:MessageEvent)=>{if(e.source===window.parent&&typeof e.data?.__dtkDockPos==='string')setPos(e.data.__dtkDockPos)};window.addEventListener('message',h);return()=>window.removeEventListener('message',h)},[]);
 return pos;
}
/** Wide and short (docked at the bottom, or a low popup): tools go in a top bar instead of the left sidebar. */
function useHorizontalLayout(){
 const dock=useDockPosition();
 const calc=()=>dock==='bottom'||(window.innerHeight<520&&window.innerWidth>=640);
 const [h,setH]=useState(calc);
 useEffect(()=>{const on=()=>setH(calc());on();window.addEventListener('resize',on);return()=>window.removeEventListener('resize',on)},[dock]);
 return h;
}

const SITE_SETTINGS:[string,string,string[]][]=[
 ['javascript','JavaScript',['allow','block']],
 ['cookies','Cookies',['allow','session_only','block']],
 ['images','Images',['allow','block']],
 ['popups','Pop-ups and redirects',['allow','block']],
 ['notifications','Notifications',['allow','ask','block']],
 ['location','Location',['allow','ask','block']],
 ['camera','Camera',['allow','ask','block']],
 ['microphone','Microphone',['allow','ask','block']],
 ['automaticDownloads','Automatic downloads',['allow','ask','block']],
 ['clipboard','Clipboard',['allow','ask','block']],
];
const settingLabel=(v:string)=>({allow:'Allow',block:'Block',ask:'Ask',session_only:'Clear on exit'} as Record<string,string>)[v]||v;
function originOf(url?:string){try{const u=new URL(url||'');return /^https?:$/.test(u.protocol)?u.origin:''}catch{return ''}}

/**
 * Turns what the user typed into a Chrome content-settings pattern.
 *  https://www.google.com      → https://www.google.com/*
 *  google.com                  → *://google.com/*
 *  *.google.com / [*.]google.com → *://[*.]google.com/*   (site and all its subdomains)
 *  https://*.example.com/*     → kept as written
 */
function toSitePattern(input:string){
 let t=input.trim();if(!t)return '';
 t=t.replace(/^\[\*\.\]/,'*.');
 let scheme='*',rest=t;const m=t.match(/^([a-z*]+):\/\/(.*)$/i);if(m){scheme=m[1].toLowerCase();rest=m[2];}
 let host=rest.split('/')[0];if(!host)return '';
 if(host.startsWith('*.'))host='[*.]'+host.slice(2);
 if(!/^(\[\*\.\])?[a-z0-9.\-*]+(:(\d+|\*))?$/i.test(host)&&host!=='*')return '';
 if(scheme!=='*'&&!/^(https?|file)$/.test(scheme))return '';
 return `${scheme}://${host}/*`;
}
/** A real address that the pattern matches, used to read the current setting. */
function sampleUrl(pattern:string){const m=pattern.match(/^([a-z*]+):\/\/(?:\[\*\.\])?([^/]+)\//i);if(!m)return '';const host=m[2]==='*'?'example.com':m[2].replace(/^\*\./,'');return `${m[1]==='*'?'https':m[1]}://${host}/`;}

type SiteList={id:string;name:string;sites:string[];settings:Record<string,string>};

/** Per-site permissions (JavaScript, cookies, pop-ups, camera…) using Chrome's content settings. */
function SiteControls({notify,tab}:{notify:(s:string)=>void;tab?:chrome.tabs.Tab}){
 const [siteTab,setSiteTab]=useState<'site'|'lists'|'rules'>(()=>(localStorage.getItem('dtk-site-tab') as any)||'site');useEffect(()=>{localStorage.setItem('dtk-site-tab',siteTab)},[siteTab]);
 const cs=(globalThis as any).chrome?.contentSettings;
 const [site,setSite]=useState(''),[values,setValues]=useState<Record<string,string>>({}),[rules,setRules]=useState<Record<string,Record<string,string>>>({});
 const [lists,setLists]=useState<SiteList[]>([]),[editing,setEditing]=useState<SiteList|null>(null);
 useEffect(()=>{if(!site){const o=originOf(tab?.url);if(o)setSite(o)}},[tab?.url]);
 useEffect(()=>{chrome.storage.local.get({devtoolkitSiteRules:{},devtoolkitSiteLists:[]},x=>{setRules(x.devtoolkitSiteRules||{});setLists(Array.isArray(x.devtoolkitSiteLists)?x.devtoolkitSiteLists:[])})},[]);
 const pattern=toSitePattern(site);
 const load=async()=>{if(!cs||!pattern)return setValues({});const url=sampleUrl(pattern);const out:Record<string,string>={};
  for(const [key] of SITE_SETTINGS){try{const r=await cs[key]?.get({primaryUrl:url});if(r)out[key]=r.setting}catch{}}setValues(out)};
 useEffect(()=>{void load()},[pattern]);
 const saveRules=async(next:Record<string,Record<string,string>>)=>{setRules(next);await chrome.storage.local.set({devtoolkitSiteRules:next});};
 /** Applies settings to many patterns at once and remembers them. */
 const applyTo=async(patterns:string[],settings:Record<string,string>)=>{
  const next={...rules};let n=0;
  for(const p of patterns)for(const [key,setting] of Object.entries(settings)){if(!setting)continue;await cs[key].set({primaryPattern:p,setting});next[p]={...(next[p]||{}),[key]:setting};n++;}
  await saveRules(next);await load();return n;
 };
 const set=async(key:string,setting:string)=>{
  if(!pattern){notify('Enter a website or a URL pattern such as https://*.example.com/*');return;}
  try{await applyTo([pattern],{[key]:setting});notify(`${SITE_SETTINGS.find(s=>s[0]===key)?.[1]}: ${settingLabel(setting)} for ${pattern}. Reload the page to apply.`);}
  catch(e){notify(String(e instanceof Error?e.message:e))}
 };
 // Chrome can only clear all rules of one kind that DevToolkit made; re-apply the ones that stay.
 const removePatterns=async(drop:string[])=>{const rest={...rules};const kinds=new Set<string>();for(const p of drop){Object.keys(rest[p]||{}).forEach(k=>kinds.add(k));delete rest[p];}
  for(const key of kinds){await cs[key].clear({});for(const [op,r] of Object.entries(rest))if(r[key])await cs[key].set({primaryPattern:op,setting:r[key]});}
  await saveRules(rest);await load();};
 const resetAll=async()=>{if(!window.confirm('Remove every site rule DevToolkit has set? Your own Chrome settings are not changed.'))return;for(const [key] of SITE_SETTINGS){try{await cs[key].clear({})}catch{}}await saveRules({});await load();notify('All DevToolkit site rules removed');};
 const saveLists=async(next:SiteList[])=>{setLists(next);await chrome.storage.local.set({devtoolkitSiteLists:next});};
 const applyList=async(l:SiteList)=>{const pats=l.sites.map(toSitePattern).filter(Boolean);const bad=l.sites.filter(x=>!toSitePattern(x));
  if(!pats.length||!Object.values(l.settings).some(Boolean)){notify('Add sites and choose at least one setting.');return;}
  try{const n=await applyTo(pats,l.settings);notify(`Applied ${n} rule${n===1?'':'s'} to ${pats.length} site${pats.length===1?'':'s'} in "${l.name}"${bad.length?` · skipped invalid: ${bad.join(', ')}`:''}`);}catch(e){notify(String(e instanceof Error?e.message:e))}};
 const removeListRules=async(l:SiteList)=>{await removePatterns(l.sites.map(toSitePattern).filter(Boolean));notify(`Rules for "${l.name}" removed`);};
 if(!cs)return <div className="panel"><h3>Site controls</h3><p>Site controls need the "contentSettings" permission. Reload DevToolkit at chrome://extensions.</p></div>;
 const tabBtn=(k:'site'|'lists'|'rules',icon:React.ReactNode,label:string,count?:number)=><button role="tab" aria-selected={siteTab===k} className={siteTab===k?'dt-tab active':'dt-tab'} onClick={()=>setSiteTab(k)}>{icon} {label}{count!==undefined&&<span className="tab-count">{count}</span>}</button>;
 return <div className="dt-page site-page">
  <div className="page-tabs dt-tabs" role="tablist" aria-label="Site controls">{tabBtn('site',<Globe size={14}/>,'One site')}{tabBtn('lists',<ListChecks size={14}/>,'Site lists',lists.length)}{tabBtn('rules',<ShieldCheck size={14}/>,'Active rules',Object.keys(rules).length)}</div>
  {siteTab==='site'&&<>
  <div className="dt-bar"><label className="dt-bar-field grow"><span>Site or pattern</span><input value={site} onChange={e=>setSite(e.target.value)} placeholder="https://example.com  ·  *.example.com  ·  https://*.example.com/*" spellCheck={false}/></label>
   <button className="secondary" onClick={()=>{const o=originOf(tab?.url);if(o)setSite(o)}} title="Use the website in the active tab"><Globe size={14}/> Current site</button>
   <button className="secondary" disabled={!pattern} onClick={()=>setEditing({id:uid(),name:'New site list',sites:[site.trim()],settings:{}})} title="Start a saved list with this site"><Plus size={14}/> Save to list</button>
   <button className="secondary" disabled={!pattern||pattern.includes('*')&&!/^https?:\/\/[^*[]+\/\*$/.test(pattern)} onClick={()=>chrome.tabs.create({url:`chrome://settings/content/siteDetails?site=${encodeURIComponent(sampleUrl(pattern).replace(/\/$/,''))}`})} title="Open Chrome's own settings page for this site"><ExternalLink size={14}/> Chrome settings</button></div>
  <div className="site-pattern-hint">{site.trim()?(pattern?<>Rules apply to <code>{pattern}</code>{pattern.includes('[*.]')?' (the site and all its subdomains)':pattern.startsWith('*://')?' (http and https)':''}</>:<span className="err-text">Not a valid site or pattern. Examples: <code>example.com</code>, <code>*.example.com</code>, <code>https://*.example.com/*</code></span>):null}<Tip text="Chrome patterns match a whole site: scheme://host/*. Use *. before the host for all subdomains, and * as the scheme for both http and https. Paths are not supported by Chrome."/></div>
  <section className="panel site-grid">{SITE_SETTINGS.map(([key,label,options])=><div className="site-row" key={key}>
   <span className="site-name">{label}</span>
   <span className="seg">{options.map(o=><button key={o} className={values[key]===o?'on':''} disabled={!pattern} onClick={()=>void set(key,o)}>{settingLabel(o)}</button>)}</span>
  </div>)}</section>
  </>}

  {siteTab==='lists'&&<section className="panel"><div className="section-heading"><h3>Saved site lists <Tip text="Group sites or patterns into a list, choose settings once, and apply them to every site in the list."/></h3><button className="primary" onClick={()=>setEditing({id:uid(),name:'New site list',sites:[],settings:{}})}><Plus size={14}/> New list</button></div>
   {editing&&<SiteListEditor list={editing} onCancel={()=>setEditing(null)} onSave={async l=>{const next=lists.some(x=>x.id===l.id)?lists.map(x=>x.id===l.id?l:x):[...lists,l];await saveLists(next);setEditing(null);notify(`Saved "${l.name}"`);}}/>}
   {lists.length===0&&!editing?<p className="muted">No saved lists yet.</p>:lists.map(l=><div className="site-list" key={l.id}>
    <div className="site-list-head"><b>{l.name}</b><small>{l.sites.length} site{l.sites.length===1?'':'s'} · {Object.entries(l.settings).filter(([,v])=>v).map(([k,v])=>`${SITE_SETTINGS.find(s=>s[0]===k)?.[1]}: ${settingLabel(v)}`).join(' · ')||'no settings chosen'}</small><span className="grow"/>
     <button className="primary" onClick={()=>void applyList(l)}><Play size={13}/> Apply</button>
     <button className="secondary" onClick={()=>setEditing(l)}>Edit</button>
     <button className="secondary" onClick={()=>void removeListRules(l)} title="Return these sites to Chrome's normal behaviour">Remove rules</button>
     <button className="icon-btn" title="Delete list (its applied rules stay until removed)" onClick={()=>{if(window.confirm(`Delete the list "${l.name}"?`))void saveLists(lists.filter(x=>x.id!==l.id))}}><Trash2 size={14}/></button></div>
    <div className="site-chips">{l.sites.map(x=><code key={x} className={toSitePattern(x)?'':'err-text'}>{x}</code>)}</div>
   </div>)}
  </section>}

  {siteTab==='rules'&&<section className="panel"><div className="section-heading"><h3>Rules set by DevToolkit <Tip text="Only rules made here are listed. Removing one returns those permissions to Chrome's normal behaviour; your history, passwords and autofill are never touched."/></h3>{Object.keys(rules).length>0&&<button className="secondary danger-action" onClick={()=>void resetAll()}><Ban size={14}/> Reset all</button>}</div>
   {Object.keys(rules).length===0?<div className="rules-empty"><span>No rules yet. Choose <b>Allow</b>, <b>Block</b> or <b>Ask</b> on the One site tab, or apply a saved site list.</span><button className="secondary" onClick={()=>setSiteTab('site')}>Set a rule</button></div>:Object.entries(rules).map(([p,r])=><div className="site-rule" key={p}><code onClick={()=>{setSite(p);setSiteTab('site')}} title="Edit this pattern" style={{cursor:'pointer'}}>{p}</code><span className="grow">{Object.entries(r).map(([k,v])=>`${SITE_SETTINGS.find(s=>s[0]===k)?.[1]||k}: ${settingLabel(v)}`).join(' · ')}</span><button className="secondary" onClick={()=>void removePatterns([p]).then(()=>notify('Rules removed for '+p))}>Reset</button></div>)}
  </section>}
 </div>;
}

function SiteListEditor({list,onSave,onCancel}:{list:SiteList;onSave:(l:SiteList)=>void;onCancel:()=>void}){
 const [name,setName]=useState(list.name),[text,setText]=useState(list.sites.join('\n')),[settings,setSettings]=useState<Record<string,string>>(list.settings);
 const sites=text.split(/[\n,]+/).map(x=>x.trim()).filter(Boolean);const bad=sites.filter(x=>!toSitePattern(x));
 return <div className="site-list-editor">
  <label className="dt-bar-field"><span>Name</span><input value={name} onChange={e=>setName(e.target.value)}/></label>
  <label className="site-list-sites"><span>Sites and patterns, one per line</span><textarea rows={4} value={text} onChange={e=>setText(e.target.value)} placeholder={'https://www.google.com\n*.example.com\nhttps://*.staging.mycompany.com/*'} spellCheck={false}/></label>
  {bad.length>0&&<div className="err-text">Not valid: {bad.join(', ')}</div>}
  <div className="site-grid">{SITE_SETTINGS.map(([key,label,options])=><div className="site-row" key={key}><span className="site-name">{label}</span>
   <span className="seg"><button className={!settings[key]?'on':''} onClick={()=>setSettings(s=>({...s,[key]:''}))} title="Leave this permission as it is">No change</button>{options.map(o=><button key={o} className={settings[key]===o?'on':''} onClick={()=>setSettings(s=>({...s,[key]:o}))}>{settingLabel(o)}</button>)}</span></div>)}</div>
  <div className="site-list-actions"><button className="secondary" onClick={onCancel}>Cancel</button><button className="primary" disabled={!name.trim()||!sites.length} onClick={()=>onSave({...list,name:name.trim(),sites,settings:Object.fromEntries(Object.entries(settings).filter(([,v])=>v))})}><Save size={14}/> Save list</button></div>
 </div>;
}

const CLEAR_TYPES:[string,string,string][]=[
 ['cache','Cached images and files','Files the browser saved to load pages faster'],
 ['cacheStorage','Cache storage','Offline caches made by the site (service-worker caches)'],
 ['cookies','Cookies','Signs you out of the site'],
 ['localStorage','Local storage','Data the site saved in the browser'],
 ['indexedDB','IndexedDB','Databases the site saved in the browser'],
 ['serviceWorkers','Service workers','Background scripts installed by the site'],
 ['fileSystems','File systems','Files the site stored with the File System API'],
];
/** Clears cache and site data without touching history, downloads, passwords or autofill. */
function CacheReset({notify,tab}:{notify:(s:string)=>void;tab?:chrome.tabs.Tab}){
 const bd=(globalThis as any).chrome?.browsingData;
 const [section,setSection]=useState<'code'|'clear'>(()=>localStorage.getItem('dtk-cache-section')==='clear'?'clear':'code');useEffect(()=>{localStorage.setItem('dtk-cache-section',section)},[section]);
 const [scope,setScope]=useState<'site'|'all'>('site'),[since,setSince]=useState('all'),[picked,setPicked]=useState<Record<string,boolean>>({cache:true,cacheStorage:true}),[busy,setBusy]=useState(false);
 const origin=originOf(tab?.url);const host=origin?new URL(origin).hostname:'';
 const sinceMs=()=>since==='hour'?Date.now()-3600e3:since==='day'?Date.now()-86400e3:since==='week'?Date.now()-7*86400e3:0;
 const run=async(types:Record<string,boolean>,what:string,reload=true)=>{
  if(!bd){notify('Needs the "browsingData" permission. Reload DevToolkit at chrome://extensions.');return;}
  const dataTypes=Object.fromEntries(Object.entries(types).filter(([,v])=>v));if(!Object.keys(dataTypes).length){notify('Choose what to clear.');return;}
  if(scope==='site'&&!origin){notify('Open a website in the active tab, or choose "All websites".');return;}
  if(scope==='all'&&!window.confirm(`Clear ${what} for ALL websites? History, downloads, passwords and autofill are kept.`))return;
  setBusy(true);
  try{await bd.remove({since:sinceMs(),...(scope==='site'?{origins:[origin]}:{})},dataTypes);
   if(reload&&tab?.id!==undefined&&scope==='site')await chrome.tabs.reload(tab.id,{bypassCache:true});
   notify(`Cleared ${what}${scope==='site'?' for '+host:''}`);
  }catch(e){notify(String(e instanceof Error?e.message:e))}finally{setBusy(false)}
 };
 return <div className="dt-page cache-page">
  <div className="dt-bar"><span className="seg"><button className={scope==='site'?'on':''} onClick={()=>setScope('site')}>{host?`This site: ${host}`:'This site'}</button><button className={scope==='all'?'on':''} onClick={()=>setScope('all')}>All websites</button></span>
   <select value={since} onChange={e=>setSince(e.target.value)} aria-label="Time range"><option value="hour">Last hour</option><option value="day">Last 24 hours</option><option value="week">Last 7 days</option><option value="all">All time</option></select></div>
 <section className="panel cache-quick"><b className="cache-quick-label">Quick actions</b>
   <button className="secondary" disabled={busy||tab?.id===undefined} onClick={()=>tab?.id!==undefined&&void chrome.tabs.reload(tab.id,{bypassCache:true}).then(()=>notify('Hard reload done'))} title="Reload the page, ignoring the cache"><RefreshCw size={14}/> Hard reload</button>
   <button className="secondary" disabled={busy} onClick={()=>void run({cache:true,cacheStorage:true},'cache')}><Eraser size={14}/> Clear cache & reload</button>
   <button className="secondary danger-action" disabled={busy} onClick={()=>void run({cache:true,cacheStorage:true,cookies:true,localStorage:true,indexedDB:true,serviceWorkers:true,fileSystems:true},'all site data')} title="Like a fresh visit: cache, cookies and stored data"><Trash2 size={14}/> Reset site data</button>
  </section>
  <div className="cache-switch page-tabs dt-tabs" role="tablist" aria-label="Section">
   <button role="tab" aria-selected={section==='code'} className={section==="code"?"dt-tab active":"dt-tab"} onClick={()=>setSection('code')}><RefreshCw size={14}/> See code changes</button>
   <button role="tab" aria-selected={section==='clear'} className={section==="clear"?"dt-tab active":"dt-tab"} onClick={()=>setSection('clear')}><Eraser size={14}/> Choose what to clear</button>
  </div>
  {section==='code'&&<FreshCode notify={notify} tab={tab} origin={origin}/>}
  {section==='clear'&&<><section className="panel cache-choose"><div className="cache-choose-head"><span className="muted">Tick what to remove{scope==='site'&&host?` for ${host}`:' for all websites'}.</span><button className="primary" disabled={busy} onClick={()=>void run(picked,'selected data')}><Eraser size={14}/> Clear selected</button></div>
   <div className="cache-list">{CLEAR_TYPES.map(([k,label,hint])=><label className="cache-item" key={k}><input type="checkbox" checked={!!picked[k]} onChange={e=>setPicked(p=>({...p,[k]:e.target.checked}))}/><span><b>{label}</b><small>{hint}</small></span></label>)}</div>
  </section>
  <section className="panel cache-kept-panel"><h3>Always kept</h3><div className="cache-kept">{['Browsing history','Download history','Saved passwords','Autofill & form data','Site permissions'].map(x=><span key={x} className="kept-chip"><ShieldCheck size={13}/> {x}</span>)}</div>
   <p className="muted">To reset Chrome's own settings (start page, search engine, extensions), use <a href="#" onClick={e=>{e.preventDefault();void chrome.tabs.create({url:'chrome://settings/reset'})}}>chrome://settings/reset</a>; it also keeps history, bookmarks and passwords. Site permissions are on the Site Controls page.</p>
  </section></>}
 </div>;
}

/** Get new CSS / JS / JSP output onto the page without losing your place. */
function FreshCode({notify,tab,origin}:{notify:(s:string)=>void;tab?:chrome.tabs.Tab;origin:string}){
 const [noCache,setNoCache]=useState(false),[busy,setBusy]=useState(''),[scripts,setScripts]=useState<string[]|null>(null),[jsFilter,setJsFilter]=useState('');
 const tabId=tab?.id;
 useEffect(()=>{if(tabId===undefined)return;chrome.runtime.sendMessage({type:'NO_CACHE_STATE',tabId},(r:any)=>{void chrome.runtime.lastError;setNoCache(!!r?.on)})},[tabId]);
 const ask=(msg:any)=>new Promise<any>(res=>chrome.runtime.sendMessage(msg,(r:any)=>{void chrome.runtime.lastError;res(r)}));
 const go=async(label:string,fn:()=>Promise<void>)=>{setBusy(label);try{await fn()}catch(e){notify(String(e instanceof Error?e.message:e))}finally{setBusy('')}};
 const reloadCss=()=>go('css',async()=>{const r:any=await sendToPage({type:'RELOAD_CSS'});notify(r?.count?`Reloaded ${r.count} stylesheet${r.count===1?'':'s'}, page kept as it is`:'This page has no linked stylesheets')});
 const clearOnly=()=>go('clear',async()=>{const bd=(chrome as any).browsingData;if(!bd||!origin)throw new Error('Open a website in the active tab.');await bd.remove({origins:[origin]},{cache:true,cacheStorage:true});notify('Cache cleared for this site. The page was not reloaded; the next page you open loads fresh files.')});
 const toggle=()=>go('nc',async()=>{if(tabId===undefined)return;const r=await ask({type:'NO_CACHE_SET',tabId,on:!noCache});if(!r?.ok)throw new Error(r?.error||'Could not change the cache setting');setNoCache(r.on);notify(r.on?'Cache off for this tab: every file is downloaded fresh. Chrome shows a "debugging" bar while this is on.':'Cache back on for this tab')});
 const stay=()=>go('stay',async()=>{if(tabId===undefined)return;const r=await ask({type:'RELOAD_STAY',tabId});if(!r?.ok)throw new Error(r?.error||'Reload failed');
  notify(r.redirected?(r.returned?`The site redirected after reload; DevToolkit went back to your page${r.restored?` and restored ${r.restored} field${r.restored===1?'':'s'}`:''}.`:'The site redirected and will not open this address directly (it needs the steps before it). Use "Reload CSS" or "Cache off" + your normal navigation instead.'):`Reloaded fresh${r.restored?`, restored ${r.restored} field${r.restored===1?'':'s'}`:''}.`)});
 const listJs=()=>go('js',async()=>{const r=await sendToPage<string[]>({type:'LIST_SCRIPTS'});setScripts(Array.isArray(r)?r:[])});
 const rerun=(src:string)=>go('js',async()=>{const r=await ask({type:'RERUN_SCRIPT',tabId,src});if(!r?.ok)throw new Error(r?.error||'Could not run the file');notify('Loaded a fresh copy of '+src.split('/').pop()?.split('?')[0])});
 const shown=(scripts||[]).filter(s=>!jsFilter||s.toLowerCase().includes(jsFilter.toLowerCase()));
 return <section className="panel fresh-code">
  <p className="muted fresh-intro">Pick the lightest option that shows your change. Useful when reloading sends you back to the home page.</p>
  <div className="fresh-grid">
   <div className="fresh-card"><b>CSS changed</b><small>Re-downloads all stylesheets. No reload: the page, form values and scroll stay.</small><button className="primary" disabled={!!busy} onClick={reloadCss}><RefreshCw size={14}/> Reload CSS</button></div>
   <div className="fresh-card"><b>JS / JSP / any file changed</b><small>Turn the cache off for this tab, then use the site's own buttons and links to reach the page again: every file comes fresh, no hard reload needed.</small><button className={noCache?'primary':'secondary'} disabled={!!busy||tabId===undefined} onClick={toggle}><Ban size={14}/> {noCache?'Cache is OFF · turn on':'Turn cache off'}</button></div>
   <div className="fresh-card"><b>Must reload</b><small>Hard reload; if the site redirects to the home page, DevToolkit returns to this address and refills the form and scroll.</small><button className="secondary" disabled={!!busy||tabId===undefined} onClick={stay}><RefreshCw size={14}/> Reload & stay here</button></div>
   <div className="fresh-card"><b>Clear cache only</b><small>Removes this site's cached files without reloading, so the next page you open gets the new code.</small><button className="secondary" disabled={!!busy||!origin} onClick={clearOnly}><Eraser size={14}/> Clear, don't reload</button></div>
  </div>
  <details className="fresh-js" onToggle={e=>{if((e.target as HTMLDetailsElement).open&&!scripts)listJs()}}><summary>Load a fresh copy of one JS file (advanced) <Tip text="Runs the new version of the file on top of the current page. Good for files that define functions; files that run setup code may run it twice."/></summary>
   <input className="dt-filter" value={jsFilter} onChange={e=>setJsFilter(e.target.value)} placeholder="Filter scripts"/>
   <div className="fresh-js-list">{scripts===null?<span className="muted">Loading…</span>:!shown.length?<span className="muted">No script files.</span>:shown.map(s=><div key={s} className="fresh-js-row"><code title={s}>{s.replace(/^https?:\/\/[^/]+/,'')}</code><button className="secondary" disabled={!!busy} onClick={()=>rerun(s)}>Load fresh</button></div>)}</div>
  </details>
 </section>;
}

/** Thin strip under the toolbar naming the page the tools act on, like DevTools' frame selector. */
function TargetStrip({tab}:{tab?:chrome.tabs.Tab}){
 let host='',path='',ok=false,why='Open a web page to use the page tools';
 try{if(tab?.url){const u=new URL(tab.url);host=u.host||u.protocol.replace(':','');path=(u.pathname+u.search).slice(0,120);
  ok=/^https?:$/.test(u.protocol)&&!/chromewebstore\.google\.com|chrome\.google\.com\/webstore/.test(tab.url);
  why=ok?'Page tools can run here':u.protocol==='file:'?'Allow file access for DevToolkit at chrome://extensions':'Chrome does not let extensions work on this page';}}catch{}
 return <div className={`target-strip ${ok?'is-ok':'is-off'}`} title={tab?.url||''}>
  <span className="target-dot" aria-hidden/>
  {tab?.favIconUrl&&ok?<img src={tab.favIconUrl} alt="" width={14} height={14}/>:<Globe size={13}/>}
  <span className="target-host">{host||'No page'}</span><span className="target-path">{path!=='/'?path:''}</span>
  <span className="target-why">{why}</span>
 </div>;
}

/** Docked, popup-less frame or own window/tab: Chrome's side-panel header (name, pin, close) is not there, so draw one. */
function FrameHeader(){
 const params=new URLSearchParams(location.search);const own=params.has('window');const dock=useDockPosition();
 const [pinned,setPinned]=useState(false);
 useEffect(()=>{const h=(e:MessageEvent)=>{if(e.source===window.parent&&typeof e.data?.__dtkPinned==='boolean')setPinned(e.data.__dtkPinned)};window.addEventListener('message',h);return()=>window.removeEventListener('message',h)},[]);
 // Side panel: Chrome draws this. Popup: the page draws a title bar with the same controls.
 if((!dock&&!own)||dock==='float')return null;
 const close=()=>{if(dock)window.parent.postMessage({__dtkDock:'close'},'*');else window.close();};
 const pin=()=>{window.parent.postMessage({__dtkDock:pinned?'unpin':'pin'},'*');};
 return <header className="frame-header">
  <span className="brand-mark small">D</span>
  <span className="frame-title">DevToolkit</span>
  {dock&&<button className={`frame-btn ${pinned?'on':''}`} onClick={pin} aria-pressed={pinned} title={pinned?'Unpin: stop reopening on every page':'Pin: reopen here after every page load in this tab'}><Pin size={15}/></button>}
  <button className="frame-btn" onClick={close} title={dock?'Close DevToolkit':'Close this window'} aria-label="Close"><X size={16}/></button>
 </header>;
}

/** "⋯" button with a small menu. Items: [label, action, disabled?, danger?] */
function MoreMenu({items,label}:{items:[string,()=>void,boolean?,boolean?][];label:string}){
 const [open,setOpen]=useState(false);const ref=useRef<HTMLSpanElement>(null);const menuRef=useKeepInView<HTMLDivElement>(open);
 useEffect(()=>{if(!open)return;const h=(e:MouseEvent)=>{if(!ref.current?.contains(e.target as Node))setOpen(false)};const k=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false)};document.addEventListener('mousedown',h);document.addEventListener('keydown',k);return()=>{document.removeEventListener('mousedown',h);document.removeEventListener('keydown',k)}},[open]);
 return <span className="more-menu" ref={ref}><button className="icon-btn more-btn" aria-haspopup="menu" aria-expanded={open} aria-label={label} title={label} onClick={()=>setOpen(o=>!o)}><MoreHorizontal size={16}/></button>
  {open&&<div className="menu more-list" role="menu" ref={menuRef}>{items.map(([t,fn,dis,danger])=><button key={t} role="menuitem" disabled={!!dis} className={danger?'danger-text':''} onClick={()=>{setOpen(false);fn()}}>{t}</button>)}</div>}</span>;
}

type SnippetRun={ok:boolean;result?:string;error?:string;logs?:string[];via?:string;ms?:number};
/** A saved snippet: run JavaScript on the page (or apply CSS), see the result and console output, edit in place. */
async function syncAutoSnippets(list:Snippet[]){
 const auto=list.filter(s=>s.autoRun&&s.code.trim()).map(s=>({id:s.id,name:s.name,code:s.code,language:s.language,urlPattern:s.urlPattern||''}));
 try{await chrome.storage.local.set({devtoolkitAutoSnippets:auto})}catch{}
}
function SnippetCard({snippet,tab,notify,onSave,onDelete,onDuplicate,lastAuto,startEditing=false}:{onDuplicate?:()=>void;lastAuto?:any;startEditing?:boolean;snippet:Snippet;tab?:chrome.tabs.Tab;notify:(s:string)=>void;onSave:(s:Snippet)=>Promise<void>;onDelete:()=>void}){
 const lang=(snippet.language||'javascript').toLowerCase();const isCss=lang==='css';const runnable=isCss||/^(javascript|js)$/.test(lang);
 const [editing,setEditing]=useState(startEditing),[code,setCode]=useState(snippet.code),[name,setName]=useState(snippet.name),[language,setLanguage]=useState(lang==='js'?'javascript':lang),[folded,setFolded]=useState(true),[hidden,setHidden]=useState(()=>localStorage.getItem('dtk-snip-hide:'+snippet.id)==='1'),[busy,setBusy]=useState(false),[out,setOut]=useState<SnippetRun|null>(null),[applied,setApplied]=useState(false);
 useEffect(()=>{setCode(snippet.code);setName(snippet.name)},[snippet.code,snippet.name]);
 const canRun=runnable&&/^https?:/.test(tab?.url||'');
 const prep=(src:string)=>{let c=src.trim();if(/^javascript:/i.test(c)){c=c.slice(11);if(/%[0-9a-f]{2}/i.test(c)){try{c=decodeURIComponent(c)}catch{}}}return c;};
 const run=async()=>{if(tab?.id===undefined)return;setBusy(true);setOut(null);const t0=performance.now();
  const r:SnippetRun=await new Promise(res=>chrome.runtime.sendMessage({type:'RUN_SNIPPET',tabId:tab.id,code:isCss?(editing?code:snippet.code):prep(editing?code:snippet.code),language:isCss?(applied?'css-remove':'css'):'javascript'},(x:any)=>{void chrome.runtime.lastError;res(x||{ok:false,error:'No response. Reload DevToolkit and try again.'})}));
  r.ms=Math.round(performance.now()-t0);setBusy(false);
  if(isCss){if(r.ok){setApplied(!applied);notify(applied?'CSS removed from the page':'CSS applied to the page')}else setOut(r);return;}
  if(r.ok&&(!r.logs||!r.logs.length)&&(r.result===undefined||r.result==='undefined')){setOut(null);notify(`Ran "${snippet.name}" on the page`);return;}
  setOut(r);};
 const save=async()=>{if(!code.trim()){notify('Add some code first');return;}await onSave({...snippet,name:name.trim()||snippet.name||'Untitled snippet',code,language});setEditing(false);notify('Snippet saved');};
 return <div className="panel snippet-card">
  <div className="snippet-head">
   {!editing&&<button className="collapse-toggle" aria-expanded={!hidden} aria-label={hidden?'Show code':'Hide code'} title={hidden?'Show code':'Hide code'} onClick={()=>{const h=!hidden;setHidden(h);localStorage.setItem('dtk-snip-hide:'+snippet.id,h?'1':'0')}}/>}<div className="snippet-title"><b>{snippet.name||'New snippet'}</b><span className={`snippet-lang lang-${isCss?'css':'js'}`}>{isCss?'CSS':lang==='js'||lang==='javascript'?'JavaScript':lang}</span></div>
   {runnable&&<button className="primary" disabled={!canRun||busy} onClick={()=>void run()} title={canRun?(isCss?(applied?'Remove this CSS from the page':'Add this CSS to the page'):'Run on the page in the active tab'):'Open a website in the active tab to run snippets'}>{busy?<RefreshCw size={14} className="spin"/>:<Play size={14}/>} {isCss?(applied?'Remove CSS':'Apply CSS'):'Run'}</button>}
   <button className="icon-btn" title="Copy code" aria-label="Copy code" onClick={()=>void navigator.clipboard.writeText(snippet.code).then(()=>notify('Code copied'))}><Copy size={15}/></button>
   <MoreMenu label={`More actions for ${snippet.name}`} items={[[editing?'Stop editing':'Edit',()=>setEditing(e=>!e)],['Duplicate',()=>onDuplicate?.()],['Download as file',()=>download(`${(snippet.name||'snippet').replace(/[^\w.-]+/g,'-')}.${isCss?'css':'js'}`,snippet.code,'text/plain')],['Delete snippet',onDelete,false,true]]}/>
  </div>
  {runnable&&<div className={`snippet-auto ${snippet.autoRun?'on':''}`}>
   <label className="dt-check" title="Run this snippet automatically every time a matching page finishes loading"><input type="checkbox" checked={Boolean(snippet.autoRun)} onChange={e=>void onSave({...snippet,autoRun:e.target.checked}).then(()=>notify(e.target.checked?`"${snippet.name||'Snippet'}" will run on every matching page load`:'Auto-run turned off'))}/> Run on every page load</label>
   {snippet.autoRun&&<><input className="snippet-pattern" defaultValue={snippet.urlPattern||''} key={snippet.urlPattern||''} placeholder="All sites · or e.g. example.com, *.example.com/app/*" aria-label="Pages to run on" title="Leave empty for every site. Separate several with commas. * matches anything." onBlur={e=>{const v=e.target.value.trim();if(v!==(snippet.urlPattern||''))void onSave({...snippet,urlPattern:v})}} onKeyDown={e=>{if(e.key==='Enter')(e.target as HTMLInputElement).blur()}}/>
    {tab?.url&&/^https?:/.test(tab.url)&&<button className="link-btn" onClick={()=>{try{void onSave({...snippet,urlPattern:new URL(tab.url!).hostname})}catch{}}}>This site</button>}</>}
   {snippet.autoRun&&lastAuto&&<span className={`snippet-auto-last ${lastAuto.ok?'ok':'bad'}`} title={lastAuto.error||lastAuto.url}>{lastAuto.ok?'Last ran':'Failed'} {new Date(lastAuto.at).toLocaleTimeString()} on {(()=>{try{return new URL(lastAuto.url).hostname}catch{return ''}})()}{lastAuto.error?`: ${lastAuto.error}`:''}</span>}
  </div>}
  {editing?<div className="snippet-edit">
    <div className="snippet-meta"><label className="snippet-name"><span>Name</span><input value={name} autoFocus={!snippet.name} placeholder="e.g. Show session ID" onChange={e=>setName(e.target.value)}/></label><label className="snippet-name snippet-langpick"><span>Language</span><select value={language} onChange={e=>setLanguage(e.target.value)}><option value="javascript">JavaScript</option><option value="css">CSS</option>{!['javascript','css'].includes(language)&&<option value={language}>{language}</option>}</select></label></div>
    <textarea className="snippet-code" placeholder={language==='css'?'.selector { color: red; }':'// Runs on the page in the active tab\ndocument.title'} value={code} onChange={e=>setCode(e.target.value)} spellCheck={false} rows={Math.min(18,Math.max(4,code.split('\n').length+1))} onKeyDown={e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();void run()}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();void save()}}}/>
    <div className="snippet-edit-actions"><span className="muted">Ctrl+Enter runs · Ctrl+S saves</span><button className="secondary" onClick={()=>{if(!snippet.code){onDelete();return;}setCode(snippet.code);setName(snippet.name);setEditing(false)}}>Cancel</button><button className="primary" onClick={()=>void save()}><Save size={14}/> Save</button></div>
   </div>:hidden?null:<div className={`snippet-view ${folded&&(snippet.code.split('\n').length>8||snippet.code.length>400)?'folded':''}`}><pre className="snippet-code" onDoubleClick={()=>setEditing(true)} title="Double-click to edit">{snippet.code}</pre>{(snippet.code.split('\n').length>8||snippet.code.length>400)&&<button className="snippet-fold" onClick={()=>setFolded(f=>!f)}>{folded?'Show all code':'Show less'}</button>}</div>}
  {out&&<div className={`snippet-out ${out.ok?'ok':'bad'}`}>
   <div className="snippet-out-head"><b>{out.ok?'Result':'Error'}</b>{out.ms!==undefined&&<span>{out.ms} ms</span>}{out.via==='debugger'&&<span title="The site's security policy blocks running code directly, so DevToolkit used Chrome's debugger">via debugger</span>}<button className="icon-btn" title="Clear output" aria-label="Clear output" onClick={()=>setOut(null)}><X size={13}/></button></div>
   {(out.logs||[]).map((l,i)=><pre key={i} className="snippet-log">{l}</pre>)}
   {(!out.ok||(out.result!==undefined&&out.result!=='undefined'))&&<pre className="snippet-result">{out.ok?out.result:out.error}</pre>}
  </div>}
 </div>;
}


// ---------------- Per-page and full export / import ----------------
type PageDataDef={label:string;file:string;stores?:string[];scoped?:boolean;keys?:string[]};
/** What each page owns. scoped: only the active project's items are exported, and imports land in the active project. */
const PAGE_DATA:Record<string,PageDataDef>={
 'Form & Data Manager':{label:'input profiles',file:'profiles',stores:['profiles'],scoped:true},
 'Workflow Automation':{label:'workflows',file:'workflows',stores:['workflows'],scoped:true},
 'Code Snippet Library':{label:'snippets',file:'snippets',stores:['snippets'],scoped:true},
 'Project & Environment Manager':{label:'projects and environments',file:'projects',stores:['projects','environments']},
 'Change Tracker':{label:'tracked changes',file:'changes',keys:['devtoolkitChanges']},
 'Element Watcher':{label:'watcher events',file:'watcher',keys:['devtoolkitWatchEvents']},
 'Network & API Tools':{label:'recorded requests',file:'network',keys:['devtoolkitNetwork']},
 'Site Controls':{label:'saved site lists',file:'site-lists',keys:['devtoolkitSiteLists']},
};
const ALL_STORES=['projects','environments','profiles','snippets','workflows','changes','snapshots','settings'];
const ALL_KEYS=['devtoolkitChanges','devtoolkitWatchEvents','devtoolkitNetwork','devtoolkitSiteLists','devtoolkitSiteRules','devtoolkitChangeMode'];
const storageGet=(keys:string[])=>new Promise<Record<string,unknown>>(r=>chrome.storage.local.get(keys,x=>r(x||{})));
const storageSet=(o:Record<string,unknown>)=>new Promise<void>(r=>chrome.storage.local.set(o,()=>r()));
function downloadJson(name:string,data:unknown){const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});const el=document.createElement('a');el.href=URL.createObjectURL(blob);el.download=name;el.click();setTimeout(()=>URL.revokeObjectURL(el.href),1000);}
const stamp=()=>new Date().toISOString().slice(0,10);
const countOf=(d:{stores?:Record<string,unknown[]>;storage?:Record<string,unknown>})=>Object.values(d.stores||{}).reduce((n,v)=>n+(Array.isArray(v)?v.length:0),0)+Object.values(d.storage||{}).reduce((n:number,v)=>n+(Array.isArray(v)?v.length:v?1:0),0);
/** Merge an array kept in chrome.storage by id (or by JSON when items have no id). */
const mergeList=(cur:unknown,inc:unknown[])=>{const list=Array.isArray(cur)?[...cur]:[];const key=(x:any)=>x&&typeof x==='object'&&'id' in x?String(x.id):JSON.stringify(x);const seen=new Map(list.map((x,i)=>[key(x),i]));for(const x of inc){const k=key(x);if(seen.has(k))list[seen.get(k)!]=x;else{seen.set(k,list.length);list.push(x)}}return list;};

async function exportPage(page:string,project:string){
 const def=PAGE_DATA[page];const stores:Record<string,unknown[]>={};
 for(const s of def.stores||[]){const rows=await all<any>(s);stores[s]=def.scoped?rows.filter(r=>r.projectId===project):rows;}
 const storage=def.keys?await storageGet(def.keys):{};
 const data={format:'devtoolkit',kind:'page',page,schemaVersion:2,exportedAt:new Date().toISOString(),stores,storage};
 downloadJson(`devtoolkit-${def.file}-${stamp()}.json`,data);return countOf(data);
}
/** Imports a page file (or the matching part of a full backup / old backup) into this page. Returns how many items were added or updated. */
async function importPage(page:string,project:string,text:string){
 const def=PAGE_DATA[page];let d:any;try{d=JSON.parse(text)}catch{throw new Error('This file is not valid JSON.')}
 if(d?.format!=='devtoolkit'&&d?.schemaVersion!==1)throw new Error('This is not a DevToolkit export file.');
 if(d.kind==='page'&&d.page!==page)throw new Error(`This file holds ${PAGE_DATA[d.page]?.label||d.page}. Open the ${d.page} page to import it.`);
 // v1 full backups used different names
 const legacy:Record<string,string>={projects:'projects',environments:'envs',profiles:'profiles',snippets:'snippets',workflows:'flows',changes:'changes'};
 let n=0;
 for(const s of def.stores||[]){const rows:any[]=d.stores?.[s]??(d.schemaVersion===1?d[legacy[s]]:undefined)??[];
  for(const r of rows)if(r&&typeof r.id==='string'){await put(s,def.scoped?{...r,projectId:project}:r);n++;}}
 if(def.keys){const cur=await storageGet(def.keys);const next:Record<string,unknown>={};
  for(const k of def.keys){const inc=d.storage?.[k];if(Array.isArray(inc)){next[k]=mergeList(cur[k],inc);n+=inc.length;}else if(inc&&typeof inc==='object'){next[k]={...(cur[k] as object||{}),...inc};n+=Object.keys(inc).length;}}
  if(Object.keys(next).length)await storageSet(next);}
 if(!n)throw new Error(`No ${def.label} found in this file.`);
 return n;
}

function PageDataButtons({page,project,projectName,notify,onImported}:{page:string;project:string;projectName:string;notify:(s:string)=>void;onImported:()=>Promise<void>}){
 const def=PAGE_DATA[page];
 if(!def)return null;
 const where=def.scoped?` in ${projectName}`:'';
 return <div className="page-data" role="group" aria-label={`Export or import ${def.label}`}>
  <button className="secondary" title={`Export the ${def.label}${where} to a file`} onClick={()=>void exportPage(page,project).then(n=>notify(n?`Exported ${n} item${n===1?'':'s'}`:`Nothing to export yet: no ${def.label}${where}`))}><Download size={15}/> Export</button>
  <label className="secondary file-button" title={`Import ${def.label} from a DevToolkit file${def.scoped?` into ${projectName}`:''}. Existing items with the same ID are updated; nothing is deleted.`}><Upload size={15}/> Import<input type="file" accept="application/json,.json" onChange={async e=>{const f=e.target.files?.[0];e.target.value='';if(!f)return;try{const n=await importPage(page,project,await f.text());await onImported();notify(`Imported ${n} item${n===1?'':'s'} into ${def.label}`)}catch(err){notify(err instanceof Error?err.message:String(err))}}}/></label>
 </div>;
}

function FullBackupPanel({notify,onImported}:{notify:(s:string)=>void;onImported:()=>Promise<void>}){
 const [busy,setBusy]=useState(false);
 const exportAll=async()=>{setBusy(true);try{const stores:Record<string,unknown[]>={};for(const s of ALL_STORES){try{stores[s]=await all(s)}catch{stores[s]=[]}}const storage=await storageGet(ALL_KEYS);const data={format:'devtoolkit',kind:'backup',schemaVersion:2,exportedAt:new Date().toISOString(),stores,storage};downloadJson(`devtoolkit-backup-${stamp()}.json`,data);notify(`Backup saved: ${countOf(data)} items`)}finally{setBusy(false)}};
 const importAll=async(f:File)=>{setBusy(true);try{let d:any;try{d=JSON.parse(await f.text())}catch{throw new Error('This file is not valid JSON.')}
   if(d?.format!=='devtoolkit'&&d?.schemaVersion!==1)throw new Error('This is not a DevToolkit file.');
   let n=0;
   if(d.schemaVersion===1){for(const [k,s] of [['projects','projects'],['envs','environments'],['profiles','profiles'],['snippets','snippets'],['flows','workflows'],['changes','changes']]){for(const r of (d[k]||[]))if(r&&typeof r.id==='string'){await put(s,r);n++}}}
   else{for(const s of ALL_STORES)for(const r of (d.stores?.[s]||[]))if(r&&typeof r.id==='string'){await put(s,r);n++}
    if(d.storage){const cur=await storageGet(ALL_KEYS);const next:Record<string,unknown>={};for(const k of ALL_KEYS){const inc=d.storage[k];if(Array.isArray(inc)){next[k]=mergeList(cur[k],inc);n+=inc.length}else if(inc&&typeof inc==='object'){next[k]={...(cur[k] as object||{}),...inc};n+=Object.keys(inc).length}else if(inc!==undefined&&cur[k]===undefined){next[k]=inc}}await storageSet(next)}}
   await onImported();notify(`Restored ${n} item${n===1?'':'s'}${d.kind==='page'?` (${PAGE_DATA[d.page]?.label||'one page'})`:''}`);
  }catch(err){notify(err instanceof Error?err.message:String(err))}finally{setBusy(false)}};
 return <section className="panel backup-panel">
  <div className="backup-head"><div><h3>Back up & restore everything</h3><p className="muted">One file with all projects, environments, profiles, workflows, snippets, tracked changes, watcher events, recorded requests and site lists. Each page also has its own Export and Import at the top.</p></div></div>
  <div className="backup-actions">
   <button className="primary" disabled={busy} onClick={()=>void exportAll()}><Download size={15}/> Export all data</button>
   <label className={`secondary file-button ${busy?'disabled':''}`}><Upload size={15}/> Import a backup<input type="file" accept="application/json,.json" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void importAll(f)}}/></label>
   <span className="muted backup-note">Importing adds and updates items; it never deletes anything. Site permission rules are listed, not re-applied: use Apply on a site list.</span>
  </div>
 </section>;
}

/** A stored element selection belongs to the site it was picked on; don't carry it to other websites. */
async function selectionIsForThisSite(d:any){
 if(!d?.pageOrigin)return false;
 try{const [t]=await chrome.tabs.query({active:true,currentWindow:true});return !!t?.url&&new URL(t.url).origin===d.pageOrigin;}catch{return false;}
}
function friendlyInspectError(e:unknown,selector:string){
 const msg=String(e instanceof Error?e.message:e).replace(/^(Error:\s*)+/,'');
 return /No element matches/.test(msg)?`That element isn't on this page any more (${selector.length>60?selector.slice(0,57)+'…':selector}). Pick it again.`:`Couldn't inspect the element: ${msg}`;
}
