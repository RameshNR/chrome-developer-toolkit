/// <reference types="chrome" />
import React,{useEffect,useMemo,useRef,useState}from'react';
import{Activity,Braces,ChevronLeft,ChevronRight,Code2,Command,Database,FileCode2,FolderKanban,Globe,LayoutDashboard,MousePointer2,Network,Palette,Play,Plus,Search,Settings,ShieldCheck,Terminal,Workflow,WandSparkles,Download,Upload,Trash2,Copy,Save,RefreshCw,Eye,Sun,Moon,ScanSearch,SquareStop}from'lucide-react';
import{all,put,remove}from'../lib/db';import{uid}from'../lib/id';import{activeTab,sendToPage}from'../lib/chrome';import type{Project,Environment,InputProfile,InputField,TestDataSet,Snippet,Workflow as Flow,ChangeRecord,TestRun,ValidationResult}from'../types';
const nav=[['Dashboard',LayoutDashboard],['Form & Data Manager',Braces],['Element & Style Inspector',MousePointer2],['DOM & Code Editor',FileCode2],['Change Tracker',Activity],['Element Watcher',Eye],['Network & API Tools',Network],['Browser Data Manager',Database],['Workflow Automation',Workflow],['Project & Environment Manager',FolderKanban],['Developer Utilities',WandSparkles],['Code Snippet Library',Code2],['Settings',Settings]] as const;
const now=()=>Date.now();
export default function App(){
 const [page,setPage]=useState(()=>new URLSearchParams(window.location.search).get('tool')||'Dashboard'),[dark,setDark]=useState(true),[query,setQuery]=useState(''),[projects,setProjects]=useState<Project[]>([]),[envs,setEnvs]=useState<Environment[]>([]),[profiles,setProfiles]=useState<InputProfile[]>([]),[snippets,setSnippets]=useState<Snippet[]>([]),[flows,setFlows]=useState<Flow[]>([]),[changes,setChanges]=useState<ChangeRecord[]>([]),[activeProject,setActiveProject]=useState(''),[toast,setToast]=useState('');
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


 const [sidebarCollapsed,setSidebarCollapsed]=useState(false),[sidebarWidth,setSidebarWidth]=useState(230);
 const [selectedDatasetIds,setSelectedDatasetIds]=useState<Record<string,string>>({});
 const [fillReports,setFillReports]=useState<Record<string,{done:number;failed:number;report:Array<{label:string;selector:string;status:'success'|'failed';reason?:string;formLabel?:string}>;message:string}>>({});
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
 useEffect(()=>{(async()=>{const [p,e,f,s,w,c,t]=await Promise.all([all<Project>('projects'),all<Environment>('environments'),all<InputProfile>('profiles'),all<Snippet>('snippets'),all<Flow>('workflows'),all<ChangeRecord>('changes'),activeTab()]);let ps=p;if(!ps.length){const id=uid();ps=[{id,name:'My First Project',createdAt:now(),updatedAt:now(),activeEnvironmentId:''}];await put('projects',ps[0])}setProjects(ps);setActiveProject(ps[0].id);setEnvs(e);setProfiles(f);setSnippets(s);setFlows(w);setChanges(c);setTabInfo(t)})()},[]);
 const project=projects.find(p=>p.id===activeProject);const projectEnvs=envs.filter(e=>e.projectId===activeProject);const activeEnv=projectEnvs.find(e=>e.id===project?.activeEnvironmentId)||projectEnvs[0];
 const notify=(s:string)=>{setToast(s);setTimeout(()=>setToast(''),2400)};
 const refresh=async()=>{setProfiles(await all('profiles'));setSnippets(await all('snippets'));setFlows(await all('workflows'));setChanges(await all('changes'));setProjects(await all('projects'));setEnvs(await all('environments'))};
 const createProject=async()=>{const name=await askInput('Create project','');if(!name?.trim())return;const p={id:uid(),name:name.trim(),createdAt:now(),updatedAt:now(),activeEnvironmentId:''};await put('projects',p);await refresh();setActiveProject(p.id);notify('Project created')};
 const createEnv=async()=>{if(!project)return;const name=await askInput('Environment name','QA1');if(!name?.trim())return;const baseUrlInput=await askInput('Application base URL','http://localhost:3000');if(baseUrlInput===null)return;const baseUrl=baseUrlInput.trim();const e={id:uid(),projectId:project.id,name,baseUrl,apiBaseUrl:baseUrl,variables:{}};await put('environments',e);await put('projects',{...project,activeEnvironmentId:e.id,updatedAt:now()});await refresh();notify('Environment saved')};
 const exportData=async()=>{const data={schemaVersion:1,exportedAt:new Date().toISOString(),projects,envs,profiles,snippets,flows,changes};const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='devtoolkit-backup.json';a.click();URL.revokeObjectURL(a.href)};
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

 const addSnippet=async()=>{const name=await askInput('New snippet name','');if(!name?.trim())return;const code=await askInput('Snippet code','',true);if(code===null)return;const languageInput=await askInput('Programming language','javascript');if(languageInput===null)return;const language=languageInput.trim()||'javascript';await put('snippets',{id:uid(),projectId:activeProject,name,code,language,updatedAt:now()});await refresh()};
 const addWorkflow=async()=>{const name=await askInput('New workflow name','');if(!name?.trim())return;await put('workflows',{id:uid(),projectId:activeProject,environmentId:activeEnv?.id||'',name,steps:[],updatedAt:now()});await refresh()};
 const runFlow=async(w:Flow)=>{try{if(!w.steps?.length)throw new Error('This workflow has no recorded steps. Start recording and save browser actions first.');setWorkflowBusyId(w.id);const result=await chrome.runtime.sendMessage({type:'RUN_WORKFLOW',workflow:w,environment:activeEnv});if(!result?.ok)throw new Error(result?.error||'Workflow replay failed.');notify(`Workflow completed: ${w.steps.length} steps.`)}catch(e){notify(String(e))}finally{setWorkflowBusyId('')}};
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
 const checkedFor=(p:InputProfile,f:InputField)=>p.datasets?.find(d=>d.id===selectedDatasetIds[p.id])?.values[f.id]?.checked??f.checked;const filteredSnippets=snippets.filter(x=>x.projectId===activeProject&&x.name.toLowerCase().includes(query.toLowerCase()));const filteredFlows=flows.filter(x=>x.projectId===activeProject&&x.name.toLowerCase().includes(query.toLowerCase()));
 const title=page;
 return <div className={`${dark?'app dark':'app light'} ${sidebarCollapsed?'sidebar-collapsed':''} density-wide`}>
 <aside className="sidebar" style={{width:sidebarCollapsed?66:sidebarWidth}}><div className="brand"><span className="brand-mark">D</span><div><b>DevToolkit</b><small>Browser engineering suite</small></div><button className="icon-btn sidebar-toggle" title={sidebarCollapsed?"Expand navigation":"Collapse navigation"} onClick={()=>setSidebarCollapsed(!sidebarCollapsed)}>{sidebarCollapsed?<ChevronRight size={17}/>:<ChevronLeft size={17}/>}</button></div>
 <div className="workspace-switch"><label>WORKSPACE</label><select value={activeProject} onChange={e=>setActiveProject(e.target.value)}>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select><button className="icon-btn" onClick={createProject} title="New project"><Plus size={16}/></button></div>
 <div className="workspace-switch"><label>ENVIRONMENT</label><select value={activeEnv?.id||''} onChange={async e=>{if(project){await put('projects',{...project,activeEnvironmentId:e.target.value,updatedAt:now()});await refresh()}}}><option value="">No environment</option>{projectEnvs.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select><button className="icon-btn" onClick={createEnv} title="Add environment"><Plus size={16}/></button></div>
 <div className="nav-search"><Search size={15}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search tools..."/><kbd>⌘ K</kbd></div>
 <nav>{nav.map(([name,Icon])=><button key={name} className={page===name?'nav-item active':'nav-item'} onClick={()=>setPage(name)}><Icon size={17}/><span>{name}</span></button>)}</nav>
 <div className="sidebar-bottom"><div className="privacy"><ShieldCheck size={16}/><span>Local data · No account required</span></div><button className="theme-toggle" type="button" title={`Switch to ${dark?'light':'dark'} theme`} aria-label={`Switch to ${dark?'light':'dark'} theme`} onClick={()=>setDark(!dark)}>{dark?<Sun size={18}/>:<Moon size={18}/>}<span>{dark?'Light theme':'Dark theme'}</span></button></div></aside>
 {!sidebarCollapsed&&<div className="sidebar-resize-handle" role="separator" aria-label="Resize navigation sidebar" title="Drag to resize navigation" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId)}} onPointerMove={e=>{if(e.buttons===1)setSidebarWidth(w=>Math.max(190,Math.min(300,w+e.movementX)))}}/>}
 <main className="main"><header className="topbar"><div><div className="breadcrumbs">Workspace <span>/</span> {project?.name||'Project'} <span>/</span> {title}</div><h1>{title}</h1></div><div className="top-actions"><span className="env-pill"><i/> {activeEnv?.name||'No environment'}</span><button className="secondary" onClick={exportData}><Download size={15}/> Backup</button><label className="secondary file-button"><Upload size={15}/> Import<input type="file" accept="application/json" onChange={e=>e.target.files?.[0]&&importData(e.target.files[0])}/></label></div></header>
 {page==='Dashboard'&&<><section className="hero"><div><div className="eyebrow">DEVELOPER WORKSPACE</div><h2>Build, inspect, and automate<br/>without leaving your browser.</h2><p>A focused toolkit for everyday frontend development and QA workflows.</p></div><div className="hero-orb"><Command size={48}/></div></section><div className="stats-grid">{[['Projects',projects.length,FolderKanban],['Input profiles',profiles.filter(p=>p.projectId===activeProject).length,Braces],['Workflows',filteredFlows.length,Workflow],['Saved snippets',filteredSnippets.length,Code2]].map(([label,val,Icon]:any)=><div className="stat-card" key={label}><Icon size={18}/><span>{label}</span><b>{val}</b></div>)}</div><div className="section-heading"><h3>Quick actions</h3><span>Common developer tasks</span></div><div className="quick-grid">{[['Pick an element','Select and inspect an element',MousePointer2,()=>sendToPage({type:'DEVTOOLKIT_ACTION',action:'pick'}).then(()=>notify('Element picker enabled')).catch(()=>notify('Reload the page and grant site access'))],['Capture changes','Track CSS and DOM edits',Activity,()=>setPage('Change Tracker')],['Create input profile','Save reusable form data',Braces,addProfile],['Record workflow','Capture browser interactions',Workflow,()=>sendToPage({type:'DEVTOOLKIT_ACTION',action:'record'}).then(()=>notify('Recording started')).catch(()=>notify('Reload the page and grant site access'))]].map(([a,b,I,fn]:any)=><button className="quick-card" key={a} onClick={fn}><I size={20}/><b>{a}</b><span>{b}</span></button>)}</div><div className="section-heading"><h3>Current page</h3><span>{tabInfo?.url||'No active page detected'}</span></div><div className="panel"><b>{tabInfo?.title||'Open a webpage to get started'}</b><p className="muted">Page-level tools require access to the active tab. Chrome internal pages and the Web Store are restricted by Chrome.</p></div></>}
 {page==='Project & Environment Manager'&&<ProjectEnvironmentManager projects={projects} environments={envs} activeProjectId={activeProject} onProjectChange={setActiveProject} onRefresh={refresh} notify={notify}/>}
 {page==='Form & Data Manager'&&<><div className="profile-selector-bar"><div><label className="field-label" htmlFor="active-input-profile">Selected input profile</label><select id="active-input-profile" value={activeProfileId} onChange={e=>setSelectedProfileId(e.target.value)}><option value="">Select a profile…</option>{projectProfiles.map(profile=><option key={profile.id} value={profile.id}>{profile.name}</option>)}</select></div><button className="primary" onClick={addProfile}><Plus size={15}/> New profile</button></div><div className="section-heading"><div><h3>Input profiles</h3><small className="muted">Detect fields, group them by form and manage reusable test-data sets.</small></div></div>
 <div className="callout form-detect-guide"><ScanSearch size={18}/><div><b>Smart form detection</b><p>DevToolkit groups fields by their owning form, watches for dynamically inserted controls, and supports native inputs, radio groups, date inputs and common ARIA widgets. Start detection, click the blue + beside fields you need, click a green ✓ to remove a capture, and switch fields Off to exclude them from autofill and validation.</p></div></div>
 {filteredProfiles.map(p=>{const activeSet=p.datasets?.find(d=>d.id===selectedDatasetIds[p.id]);const report=fillReports[p.id];return <div className="panel profile" key={p.id}>
  <div className="panel-head"><div><b>{p.name}</b><small>{p.fields.length} saved fields · {(p.datasets?.length||0)+1} data set(s)</small></div><div className="actions"><button className="secondary" onClick={()=>scanProfile(p)}><ScanSearch size={14}/> Detect fields</button><button className="primary" onClick={()=>fillProfile(p)} disabled={!p.fields.length}><Play size={14}/> Fill page</button><button className="secondary" onClick={()=>generateTestData(p)} disabled={!p.fields.length}><WandSparkles size={14}/> Generate test data</button><button className="secondary" onClick={()=>runValidation(p)} disabled={!p.fields.length}><ShieldCheck size={14}/> Validate</button><button className="secondary" onClick={()=>runAllDataSets(p)} disabled={!p.fields.length||!(p.datasets?.length)||Boolean(suiteBusy[p.id])}><Play size={14}/> Run all sets</button><button className="icon-btn" title="Delete profile" onClick={async()=>{await remove('profiles',p.id);refresh()}}><Trash2 size={15}/></button></div></div>
  <div className="dataset-toolbar"><label>Test data set</label><select value={activeSet?.id||''} onChange={e=>setSelectedDatasetIds(x=>({...x,[p.id]:e.target.value}))}><option value="">Default values</option>{(p.datasets||[]).map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select><button className="secondary" onClick={()=>addDataSet(p)}><Plus size={13}/> Add data set</button><button className="secondary danger-action" onClick={()=>void deleteDataSet(p)} disabled={!activeSet} title="Delete selected test data set"><Trash2 size={13}/> Delete set</button><button className="secondary" onClick={()=>saveScenario(p)} disabled={!activeSet}><Save size={13}/> Save scenario</button></div>{suiteBusy[p.id]&&<div className="callout"><Activity size={15}/>{suiteProgress[p.id]||"Test suite running…"}</div>}
  {p.fields.length===0?<div className="empty-fields"><ScanSearch size={22}/><b>No fields captured yet</b><span>Click Detect fields, capture only the controls you need, then turn fields On or Off to control autofill and validation.</span></div>:!expandedProfileIds[p.id]?<button className="saved-fields-summary" onClick={()=>setExpandedProfileIds(x=>({...x,[p.id]:true}))}><span><b>{p.fields.length} saved fields</b><small>Field details are collapsed. Expand to review or edit selectors and values.</small></span><span>Show fields <ChevronRight size={15}/></span></button>:<><button className="saved-fields-summary expanded" onClick={()=>setExpandedProfileIds(x=>({...x,[p.id]:false}))}><span><b>{p.fields.length} saved fields</b><small>Review and edit captured field details.</small></span><span>Hide fields <ChevronLeft size={15}/></span></button>{profileGroups(p).map(([groupId,fields])=><section className="form-group-card" key={groupId}><div className="form-group-heading"><b>{fields[0]?.formLabel||'Form fields'}</b><small>{fields.length} field(s) · {fields[0]?.formSelector||'Page fields'}</small></div><div className="captured-fields-head"><span>Use</span><span>Label</span><span>HTML name / selector</span><span>Value / state</span></div>{fields.map(f=><div className={`field-row captured-field-row ${f.included===false?'field-excluded':''}`} key={f.id}>
   <label className="field-include-toggle" title="Include this field in autofill and validation"><input type="checkbox" aria-label={`Include ${f.label} in tests`} checked={f.included!==false} onChange={async e=>{const next={...p,fields:p.fields.map(x=>x.id===f.id?{...x,included:e.target.checked}:x),updatedAt:now()};await put('profiles',next);await refresh()}}/><span>{f.included===false?'Off':'On'}</span></label>
   <input aria-label="Field label" title="Editable field label" value={f.label} onChange={async e=>{const next={...p,fields:p.fields.map(x=>x.id===f.id?{...x,label:e.target.value}:x),updatedAt:now()};await put('profiles',next);await refresh()}}/>
   <div className="field-identity"><small>{f.type}{f.required?' · required':''}</small><code title={f.fieldName||''}>Name: {f.fieldName||'—'}</code><code title={f.selector}>Selector: {f.selector||'—'}</code></div>
   {(f.type==='checkbox'||f.type==='radio'||f.type==='custom-checkbox'||f.type==='custom-switch')?<label className="captured-check"><input type="checkbox" aria-label={`${f.label} checked state`} checked={Boolean(checkedFor(p,f))} onChange={e=>void updateProfileField(p,f,{checked:e.target.checked,value:e.target.checked?(f.value||'on'):''})}/><span>{checkedFor(p,f)?'Checked':'Unchecked'}</span></label>:((f.type==='select'||f.type==='radio-group'||f.type==='custom-radio-group'||f.type==='custom-select')&&f.options?.length)?<select aria-label={`${f.label} value`} value={valueFor(p,f)} onChange={e=>void updateProfileField(p,f,{value:e.target.value})}><option value="">Choose…</option>{f.options.map(o=><option key={`${o.value}-${o.label}`} value={o.value}>{o.label}</option>)}</select>:<input aria-label="Value to fill" title="Value to fill on the webpage" type={['date','datetime-local','month','time','week'].includes(f.type)?f.type:'text'} value={valueFor(p,f)} onChange={e=>void updateProfileField(p,f,{value:e.target.value})}/>}
   <button className="icon-btn" title="Copy value" onClick={()=>navigator.clipboard.writeText(valueFor(p,f))}><Copy size={14}/></button><button className="icon-btn" title="Remove field" onClick={async()=>{const next={...p,fields:p.fields.filter(x=>x.id!==f.id),datasets:(p.datasets||[]).map(d=>{const values={...d.values};delete values[f.id];return {...d,values}}),updatedAt:now()};await put('profiles',next);await refresh()}}><Trash2 size={14}/></button>
  </div>)}</section>)}</>}
  {validationReports[p.id]&&<section className="autofill-report"><div className="panel-head"><div><b>Validation results</b><small>{validationReports[p.id].passed} passed · {validationReports[p.id].failed} failed · {validationReports[p.id].skipped} skipped</small></div><button className="icon-btn" onClick={()=>setValidationReports(x=>{const n={...x};delete n[p.id];return n})}>×</button></div>{validationReports[p.id].results.map((r,i)=><div className="autofill-report-row" key={r.id||i}><span className={`report-dot ${r.status==='passed'?'success':r.status==='failed'?'failed':''}`}></span><div className="grow"><b>{r.name} · {r.fieldLabel||'Profile'}</b><small>{r.details}</small></div><strong className={r.status==='passed'?'status-good':r.status==='failed'?'status-bad':'muted'}>{r.status}</strong></div>)}</section>}
  {(p.scenarios||[]).length>0&&<section className="autofill-report"><div className="panel-head"><div><b>Reusable test scenarios</b><small>{p.scenarios!.length} saved scenario(s)</small></div></div>{p.scenarios!.map(sc=><div className="list-row" key={sc.id}><div className="grow"><b>{sc.name}</b><small>{p.datasets?.find(d=>d.id===sc.datasetId)?.name||'Missing dataset'}</small></div><button className="secondary" onClick={()=>runScenario(p,sc)} disabled={Boolean(suiteBusy[p.id])}><Play size={13}/> Run scenario</button><button className="icon-btn" title="Delete scenario" onClick={async()=>{await put('profiles',{...p,scenarios:p.scenarios!.filter(x=>x.id!==sc.id),updatedAt:now()});await refresh()}}><Trash2 size={13}/></button></div>)}</section>}
  {(p.testRuns||[]).length>0&&<section className="autofill-report"><div className="panel-head"><div><b>Test run history</b><small>Latest {p.testRuns!.length} run(s) retained</small></div></div>{p.testRuns!.map(run=><div className="autofill-report-row" key={run.id}><span className={`report-dot ${run.results.some(r=>r.status==='failed')?'failed':'success'}`}></span><div className="grow"><b>{new Date(run.startedAt).toLocaleString()}</b><small>{run.datasetReports.map(d=>`${d.datasetName}: ${d.done} filled, ${d.failed} fill failures`).join(' · ')}</small>{run.screenshotDataUrl&&<a href={run.screenshotDataUrl} download={`devtoolkit-failure-${run.id}.png`}>Download failure screenshot</a>}</div><button className="secondary" onClick={()=>exportTestReport(p,run,'html')}><Download size={13}/> HTML</button><button className="secondary" onClick={()=>exportTestReport(p,run,'pdf')}><FileCode2 size={13}/> PDF</button></div>)}</section>}
  {report&&<section className="autofill-report"><div className="panel-head"><div><b>Autofill execution report</b><small>{report.done} succeeded · {report.failed} failed</small></div><button className="icon-btn" onClick={()=>setFillReports(x=>{const n={...x};delete n[p.id];return n})} title="Dismiss report">×</button></div><div className="report-summary"><span className="status-good">{report.done} successful</span><span className={report.failed?'status-bad':''}>{report.failed} failed</span></div>{report.report.map((r,i)=><div className="autofill-report-row" key={`${r.selector}-${i}`}><span className={r.status==='success'?'report-dot success':'report-dot failed'}></span><div className="grow"><b>{r.label}</b><small>{r.formLabel||'Form field'} · {r.selector}</small>{r.reason&&<p>{r.reason}</p>}</div><strong className={r.status==='success'?'status-good':'status-bad'}>{r.status==='success'?'Filled':'Failed'}</strong></div>)}</section>}
 </div>})}</>}
 {page==='Developer Utilities'&&<Utilities notify={notify}/>}
 {page==='Code Snippet Library'&&<><div className="section-heading"><h3>Project snippets</h3><button className="primary" onClick={addSnippet}><Plus size={15}/> New snippet</button></div>{filteredSnippets.map(s=><div className="panel snippet" key={s.id}><div className="panel-head"><div><b>{s.name}</b><small>{s.language}</small></div><div className="actions"><button className="secondary" onClick={()=>navigator.clipboard.writeText(s.code)}><Copy size={14}/> Copy</button><button className="icon-btn" onClick={async()=>{await remove('snippets',s.id);refresh()}}><Trash2 size={15}/></button></div></div><pre>{s.code}</pre></div>)}</>}
 {page==='Workflow Automation'&&<><div className="section-heading"><div><h3>Browser workflows</h3><span className="muted">Record real browser interactions and replay them in sequence.</span></div><button className="primary" onClick={addWorkflow}><Plus size={15}/> New workflow</button></div><section className="panel workflow-recorder"><div className="workflow-recorder-head"><div><b>Record a browser workflow</b><small>Start recording, interact with the active website, then stop and save the steps to a workflow.</small></div><span className={`recording-indicator ${workflowRecording?'active':''}`}>{workflowRecording?'● Recording':'Ready'}</span></div><div className="workflow-recorder-controls"><select value={recordingWorkflowId} onChange={e=>setRecordingWorkflowId(e.target.value)} disabled={workflowRecording}><option value="">Select workflow to record into…</option>{filteredFlows.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select>{!workflowRecording?<button className="primary" onClick={()=>void startWorkflowRecording()}><span className="record-dot"/> Start recording</button>:<button className="secondary" onClick={()=>void stopWorkflowRecording()}><SquareStop size={14}/> Stop & save steps</button>}</div><p className="muted workflow-help">Recording captures clicks, text entry and selection changes on the active tab, and resumes across page navigation. Keep DevToolkit open while recording.</p>{workflowRunState&&<div className={`workflow-run-status ${workflowRunState.status||'running'}`}><b>Last workflow run: {workflowRunState.status||'running'}</b><span>{workflowRunState.status==='failed'?workflowRunState.error:workflowRunState.status==='completed'?`${workflowRunState.stepCount||0} steps completed`:`Executing step ${(workflowRunState.index||0)+1} of ${(workflowRunState.steps||[]).length}`}</span></div>}{recordedSteps.length>0&&<div className="workflow-recorded-summary"><b>Latest recording · {recordedSteps.length} steps</b><span>{recordedSteps.slice(0,5).map((step:any,i)=>`${i+1}. ${step.action} · ${step.selector}`).join('  |  ')}{recordedSteps.length>5?' …':''}</span></div>}</section>{filteredFlows.map(w=><div className="list-row panel workflow-list-row" key={w.id}><Workflow/><div className="grow"><b>{w.name}</b><small>{w.steps.length} steps · {w.environmentId===activeEnv?.id?'Current environment':'Saved environment'}</small></div><button className="secondary" disabled={!w.steps.length||Boolean(workflowBusyId)} onClick={()=>void runFlow(w)}>{workflowBusyId===w.id?<RefreshCw size={14} className="spin"/>:<Play size={14}/>} {workflowBusyId===w.id?'Running…':'Run'}</button><button className="icon-btn" title="Delete workflow" onClick={async()=>{await remove('workflows',w.id);if(recordingWorkflowId===w.id)setRecordingWorkflowId('');refresh()}}><Trash2 size={15}/></button></div>)}</>}
 {page==='Element & Style Inspector'&&<Inspector notify={notify}/>}
 {page==='DOM & Code Editor'&&<DomEditor notify={notify}/>}
 {page==='Change Tracker'&&<ChangeTracker changes={changes} refresh={refresh}/>}
 {page==='Element Watcher'&&<ElementWatcher notify={notify}/>}
 {page==='Browser Data Manager'&&<BrowserData/>}
 {page==='Network & API Tools'&&<NetworkTools notify={notify} environment={activeEnv}/>}
 {page==='Settings'&&<div className="panel"><h3>Privacy & permissions</h3><p>DevToolkit stores project data in IndexedDB and Chrome local storage. It does not send page content to a server.</p><p>Site access is optional and requested only when you use page-level features. Cookie and full network inspection require additional permissions and are not enabled in this starter release.</p><button className="secondary" onClick={exportData}><Download size={15}/> Export all local data</button></div>}
 </main>{workspaceDialog&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)finishInput(null)}}><section className="modal workspace-dialog" role="dialog" aria-modal="true" aria-labelledby="workspace-dialog-title"><div className="modal-heading"><div><b id="workspace-dialog-title">{workspaceDialog.title}</b><small>Enter the details below. This dialog stays inside DevToolkit.</small></div><button className="icon-btn" onClick={()=>finishInput(null)} aria-label="Close">×</button></div>{workspaceDialog.multiline?<textarea autoFocus rows={10} value={workspaceDialog.value} onChange={e=>setWorkspaceDialog(x=>x?{...x,value:e.target.value}:x)} onKeyDown={e=>{if(e.key==="Escape")finishInput(null)}} placeholder="Enter a value"/>:<input autoFocus value={workspaceDialog.value} onChange={e=>setWorkspaceDialog(x=>x?{...x,value:e.target.value}:x)} onKeyDown={e=>{if(e.key==="Enter")finishInput(workspaceDialog.value);if(e.key==="Escape")finishInput(null)}} placeholder="Enter a value"/>}<div className="modal-actions"><button className="secondary" onClick={()=>finishInput(null)}>Cancel</button><button className="primary" onClick={()=>finishInput(workspaceDialog.value)}>Continue</button></div></section></div>}{profileModalOpen&&<div className="modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setProfileModalOpen(false)}}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="profile-modal-title"><div className="modal-heading"><div><b id="profile-modal-title">Create input profile</b><small>Give this reusable form-data profile a name.</small></div><button className="icon-btn" onClick={()=>setProfileModalOpen(false)} aria-label="Close">×</button></div><label className="field-label" htmlFor="profile-name">Profile name</label><input id="profile-name" autoFocus value={profileName} onChange={e=>setProfileName(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')void saveProfile();if(e.key==='Escape')setProfileModalOpen(false)}} placeholder="e.g. VP Booking Test"/><div className="modal-actions"><button className="secondary" onClick={()=>setProfileModalOpen(false)}>Cancel</button><button className="primary" onClick={()=>void saveProfile()}>Create profile</button></div></section></div>}{toast&&<div className="toast">{toast}</div>}</div>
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
  <section className="project-manager-hero"><div><span className="eyebrow">WORKSPACE CONFIGURATION</span><h2>One configuration for every tool.</h2><p>Organize projects, switch between deployment environments and reuse environment-specific endpoints, variables and headers across DevToolkit.</p></div><div className="project-manager-actions"><button className="secondary" onClick={()=>openProject()}><Plus size={15}/> New project</button><button className="primary" disabled={!selectedProject} onClick={()=>openEnvironment()}><Globe size={15}/> Add environment</button></div></section>
  <div className="project-manager-stats"><div><small>Projects</small><b>{projects.length}</b></div><div><small>Environments</small><b>{environments.length}</b></div><div><small>Selected project</small><b>{selectedProject?.name||'None'}</b></div><div><small>Active environment</small><b>{activeEnvironment?.name||'Not set'}</b></div></div>
  <div className="project-manager-layout"><section className="panel project-list-panel"><div className="panel-head"><div><b>Projects</b><small>Choose a project to manage its environments.</small></div><button className="icon-btn" title="Create project" onClick={()=>openProject()}><Plus size={17}/></button></div>
   {projects.map(p=><div className={`project-card ${p.id===selectedProject?.id?'selected':''}`} key={p.id}><button className="project-card-main" onClick={()=>onProjectChange(p.id)}><FolderKanban size={18}/><span><b>{p.name}</b><small>{environments.filter(e=>e.projectId===p.id).length} environments · Updated {new Date(p.updatedAt).toLocaleDateString()}</small>{p.description&&<small className="project-description">{p.description}</small>}</span>{p.id===selectedProject?.id&&<span className="project-current">Selected</span>}</button><div className="project-card-actions"><button className="icon-btn" title="Edit project" onClick={()=>openProject(p)}><FileCode2 size={14}/></button>{projects.length>1&&<button className="icon-btn danger-text" title="Delete project and its project-specific profiles, workflows, snippets and environments" onClick={()=>setDeleteTarget({kind:'project',id:p.id,name:p.name})}><Trash2 size={14}/></button>}</div></div>)}
  </section><section className="project-environments"><div className="section-heading project-env-heading"><div><h3>{selectedProject?`${selectedProject.name} environments`:'Environments'}</h3><p className="muted">Environment settings are shared with API tools and workflow automation.</p></div><button className="primary" disabled={!selectedProject} onClick={()=>openEnvironment()}><Plus size={14}/> Add environment</button></div>
   {!selectedProject?<div className="panel project-empty">Create a project to start configuring environments.</div>:!projectEnvironments.length?<div className="panel project-empty"><Globe size={25}/><b>No environments configured</b><span>Add DEV, QA, staging or production endpoints for this project.</span><button className="primary" onClick={()=>openEnvironment()}><Plus size={14}/> Add first environment</button></div>:projectEnvironments.map(e=><article className={`environment-card ${activeEnvironment?.id===e.id?'active':''}`} key={e.id}><div className="environment-card-head"><div className="environment-title"><span className="environment-icon"><Globe size={17}/></span><div><b>{e.name}</b><small>{e.baseUrl}</small></div></div><div className="environment-actions">{activeEnvironment?.id===e.id?<span className="active-environment-tag">Active</span>:<button className="secondary" onClick={()=>void setActive(e.id)}>Set active</button>}<button className="icon-btn" title="Open application" onClick={()=>chrome.tabs.create({url:e.baseUrl})}><ChevronRight size={16}/></button><button className="icon-btn" title="Edit environment" onClick={()=>openEnvironment(e)}><FileCode2 size={14}/></button><button className="icon-btn danger-text" title="Delete environment" onClick={()=>setDeleteTarget({kind:'environment',id:e.id,name:e.name})}><Trash2 size={14}/></button></div></div>
    <div className="environment-endpoints"><div><small>APPLICATION URL</small><code>{e.baseUrl}</code></div><div><small>API BASE URL</small><code>{e.apiBaseUrl||e.baseUrl}</code></div></div>
    <div className="environment-meta"><span>{Object.keys(e.variables||{}).length} variables</span><span>{Object.keys(e.headers||{}).length} custom headers</span><span>Auth: {e.authType||'none'}</span></div>{e.notes&&<p className="environment-notes">{e.notes}</p>}
   </article>)}
  </section></div>
  <section className="panel project-integration-note"><div className="integration-icon"><Network size={18}/></div><div><b>Shared configuration model</b><p>Project and environment selection is the context for Network & API Tools and Workflow Automation. Profiles, snippets and workflows remain scoped to their owning project. Environment variables and headers are stored locally in this browser.</p></div></section>
  {mode&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)reset()}}><section className="modal project-editor-modal" role="dialog" aria-modal="true"><div className="modal-heading"><div><b>{editingId?'Edit':'Create'} {mode==='project'?'project':'environment'}</b><small>{mode==='project'?'Project identity and workspace description.':'Endpoints and request configuration for this environment.'}</small></div><button className="icon-btn" onClick={reset} aria-label="Close">×</button></div>
   <label className="field-label">{mode==='project'?'Project name':'Environment name'}</label><input autoFocus value={name} onChange={e=>setName(e.target.value)} placeholder={mode==='project'?'e.g. Costco Travel':'e.g. QA1'}/>
   {mode==='project'?<><label className="field-label">Description</label><textarea rows={3} value={description} onChange={e=>setDescription(e.target.value)} placeholder="What are you building or testing?"/></>:<>
    <label className="field-label">Application base URL</label><input value={baseUrl} onChange={e=>setBaseUrl(e.target.value)} placeholder="https://qa1.example.com"/>
    <label className="field-label">API base URL</label><input value={apiBaseUrl} onChange={e=>setApiBaseUrl(e.target.value)} placeholder="https://api-qa1.example.com"/>
    <label className="field-label">Environment variables (JSON object)</label><textarea rows={4} spellCheck={false} value={variablesText} onChange={e=>setVariablesText(e.target.value)} placeholder={'{\n  "DOMAIN_CODE": "USA"\n}'}/>
    <label className="field-label">Custom request headers (JSON object)</label><textarea rows={3} spellCheck={false} value={headersText} onChange={e=>setHeadersText(e.target.value)} placeholder={'{\n  "X-Environment": "QA1"\n}'}/>
    <label className="field-label">Authentication type</label><select value={authType} onChange={e=>setAuthType(e.target.value as any)}><option value="none">None</option><option value="bearer">Bearer token</option><option value="basic">Basic / credential string</option><option value="custom">Custom</option></select>
    {authType!=='none'&&<><label className="field-label">Credential / token</label><input type="password" autoComplete="new-password" value={authToken} onChange={e=>setAuthToken(e.target.value)} placeholder="Stored locally; never display in page UI"/></>}
    <label className="field-label">Notes</label><textarea rows={2} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Optional environment notes"/>
    <p className="muted">Credentials and environment configuration are stored in local extension storage. Do not use a shared browser profile for secrets.</p>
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
  <div className="utilities-intro"><div><span className="eyebrow">LOCAL DEVELOPER WORKBENCH</span><h2>Developer Utilities</h2><p>Everyday formatting, encoding, validation and generation tools. Processing runs locally in this browser.</p></div><span className="utilities-count">{tools.length} tools</span></div>
  <div className="utilities-browser">
   <div className="utilities-catalog"><div className="utilities-search"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find a utility"/></div>
    <label className="field-label" htmlFor="utility-category">Category</label><select id="utility-category" value={category} onChange={e=>{const nextCategory=e.target.value;setCategory(nextCategory);const first=categories.find(c=>c.name===nextCategory)?.items[0];if(first){setTool(first);setOutput('');setInput('')}}}>{categories.map(cat=><option key={cat.name} value={cat.name}>{cat.name}</option>)}</select>
    <label className="field-label" htmlFor="utility-select">Utility</label><select id="utility-select" value={categoryTools.includes(tool)?tool:(categoryTools[0]||'')} onChange={e=>{setTool(e.target.value);setOutput('');setInput('');setRegexSample('')}}>{categoryTools.map(t=><option key={t} value={t}>{t}</option>)}</select>
    {!categoryTools.length&&<p className="muted">No utilities match this search in the selected category.</p>}
   </div>
   <section className="panel utility-workbench"><div className="utility-workbench-head"><div><span className="eyebrow">SELECTED UTILITY</span><h3>{tool}</h3><p>{descriptions[tool]}</p></div><button className="secondary" onClick={()=>{setInput('');setOutput('');setRegexSample('')}}><RefreshCw size={14}/> Reset</button></div>
    {tool!=='UUID Generator'&&tool!=='Lorem Ipsum'&&<><label className="field-label">{tool==='Bulk UUID Generator'?'Quantity':tool==='Regex Tester'?'Pattern and flags (separate lines)':'Input'}</label>{tool==='Bulk UUID Generator'?<input className="utility-input" type="number" min="1" max="500" value={input||'10'} onChange={e=>setInput(e.target.value)} placeholder="Number of UUIDs (1–500)"/>:<textarea className="utility-input" value={input} onChange={e=>setInput(e.target.value)} placeholder={tool.includes('JSON')?'Paste JSON here…':tool==='Regex Tester'?'Regular expression on line 1; flags on line 2 (optional)…':tool==='JWT Decoder'?'Paste a JWT…':'Enter or paste text…'} rows={7}/>}</>}
    {tool==='Regex Tester'&&<><label className="field-label">Sample text</label><textarea className="utility-input" value={regexSample} onChange={e=>setRegexSample(e.target.value)} placeholder="Paste the text you want to test…" rows={6}/></>}
    <div className="utility-actions"><button className="primary" onClick={run}><Play size={14}/> Run {tool}</button><span className="muted">No data is sent to a server.</span></div>
    <div className="utility-output-head"><b>Output</b><button className="secondary" disabled={!output||output.startsWith('Error:')} onClick={()=>{navigator.clipboard.writeText(output);notify('Output copied')}}><Copy size={14}/> Copy</button></div>
    <pre className={`utility-output ${output.startsWith('Error:')?'error':''}`}>{output||'Your result will appear here.'}</pre>
   </section>
  </div>
 </div>
}
function Inspector({notify}:{notify:(s:string)=>void}){
 const [data,setData]=useState<any>(null);
 const [loading,setLoading]=useState(false);
 useEffect(()=>{
   const load=()=>chrome.storage.local.get('selectedElement',x=>{if(x.selectedElement){setData(x.selectedElement);void sendToPage<any>({type:'INSPECT_SELECTED'}).then(r=>{if(r)setData(r)}).catch(()=>{})}});
   load();
   const listener=(changes:{[key:string]:chrome.storage.StorageChange},area:string)=>{if(area==='local'&&changes.selectedElement?.newValue){setData(changes.selectedElement.newValue);void sendToPage<any>({type:'INSPECT_SELECTED'}).then(r=>{if(r)setData(r)}).catch(()=>{})}};
   chrome.storage.onChanged.addListener(listener);
   return()=>chrome.storage.onChanged.removeListener(listener);
 },[]);
 const refreshInspector=async()=>{try{const result=await sendToPage<any>({type:'INSPECT_SELECTED'});if(result)setData(result);else notify('Pick an element on the webpage first.')}catch(e){notify(String(e))}};
 const pick=async()=>{setLoading(true);try{await sendToPage({type:'DEVTOOLKIT_ACTION',action:'pick'});notify('Picker enabled. Click an element on the webpage.')}catch(e){notify(String(e))}finally{setLoading(false)}};
 const inspect=async()=>{await refreshInspector()};
 return <div className="panel">
  <div className="section-heading"><h3>Live element inspector</h3><div className="actions"><button className="primary" disabled={loading} onClick={pick}><MousePointer2 size={15}/> Pick element</button><button className="secondary" onClick={inspect}><Eye size={15}/> Refresh details</button></div></div>
  {!data?<p className="muted">Choose Pick element, then click any element on a supported webpage. Its selector, attributes and computed styles will appear here.</p>:<>
   <div className="inspector-summary"><div><small>ELEMENT</small><b>{data.tag||'Element'}{data.id?' #'+data.id:''}</b></div><div><small>SELECTOR</small><code>{data.selector}</code></div></div>
   <div className="section-heading"><h3>Computed values</h3><div className="actions"><button className="secondary" onClick={()=>navigator.clipboard.writeText(data.selector||'')}><Copy size={14}/> Copy selector</button><button className="secondary" onClick={()=>void refreshInspector()}><RefreshCw size={14}/> Refresh styles</button></div></div>
   {(()=>{const groups:[string,RegExp][]=[['Layout',/^(display|position|top|right|bottom|left|float|clear|visibility|overflow|z-index|box-sizing|width|height|min-|max-|aspect-ratio)/],['Box model',/^(margin|padding|border|outline|gap|row-gap|column-gap)/],['Typography',/^(font|line-height|letter-spacing|word-spacing|text-|white-space|direction)/],['Background',/^background/],['Effects',/^(box-shadow|text-shadow|opacity|filter|backdrop-filter|transform|transition|animation)/],['Flexbox & Grid',/^(flex|align-|justify-|place-|grid|order)/]];const entries=Object.entries(data.computed||{});const used=new Set<string>();return <div className="inspector-sections">{groups.map(([name,re])=>{const values=entries.filter(([key])=>re.test(key));values.forEach(([key])=>used.add(key));return values.length?<details className="inspector-section" key={name} open={name==='Layout'||name==='Typography'}><summary>{name}<span>{values.length} properties</span></summary><div className="inspector-grid">{values.map(([key,value])=><div className="inspector-property" key={key}><small>{key}</small><code>{String(value)}</code></div>)}</div></details>:null})}{entries.filter(([key])=>!used.has(key)).length>0&&<details className="inspector-section"><summary>Advanced <span>{entries.filter(([key])=>!used.has(key)).length} properties</span></summary><div className="inspector-grid">{entries.filter(([key])=>!used.has(key)).map(([key,value])=><div className="inspector-property" key={key}><small>{key}</small><code>{String(value)}</code></div>)}</div></details>}</div>})()}
   <CssStylesPanel data={data} onRefresh={refreshInspector} notify={notify}/><div className="section-heading"><h3>Attributes & HTML</h3></div>
   <pre>{JSON.stringify(data.attributes||{},null,2)}</pre><pre>{data.html||data.text||''}</pre>
  </>}
 </div>
}
function CssStylesPanel({data,onRefresh,notify}:{data:any;onRefresh:()=>Promise<void>;notify:(s:string)=>void}){
 const rules=Array.isArray(data?.matchedRules)?data.matchedRules:[];
 const [disabledDeclarations,setDisabledDeclarations]=useState<Record<string,{value:string;priority:string}>>({});
 const ruleKey=(rule:any)=>`${rule.sheetIndex}:${(rule.path||[]).join('.')}`;
 const declarationKey=(rule:any,property:string)=>`${ruleKey(rule)}|${property}`;
 const update=async(rule:any,property:string,value:string,priority='')=>{
  try{const result=await sendToPage<any>({type:'CSS_RULE_UPDATE',sheetIndex:rule.sheetIndex,path:rule.path,inline:Boolean(rule.inline),property,value,priority});if(!result?.ok)throw new Error(result?.error||'Could not update CSS declaration.');}
  catch(error){notify(String(error instanceof Error?error.message:error));}
 };
 const toggleDeclaration=(rule:any,declaration:any,enabled:boolean)=>{
  const key=declarationKey(rule,declaration.property);
  if(enabled){const previous=disabledDeclarations[key]||{value:declaration.value,priority:declaration.priority||''};setDisabledDeclarations(current=>{const next={...current};delete next[key];return next});void update(rule,declaration.property,previous.value,previous.priority)}
  else{setDisabledDeclarations(current=>({...current,[key]:{value:declaration.value,priority:declaration.priority||''}}));void update(rule,declaration.property,'',declaration.priority||'')}
 };
 const hex=(value:string)=>{if(/^#[0-9a-f]{6}$/i.test(value))return value;if(/^#[0-9a-f]{3}$/i.test(value))return '#'+value.slice(1).split('').map(x=>x+x).join('');const m=value.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);return m?'#'+m.slice(1,4).map(x=>Math.max(0,Math.min(255,Number(x))).toString(16).padStart(2,'0')).join(''):''};
 return <section className="css-styles-panel"><div className="css-panel-title"><div><h3>Styles</h3><small>Matched CSS rules for the selected element</small></div><div className="actions"><span>{rules.length} rule{rules.length===1?'':'s'}</span><button className="icon-btn" title="Refresh matched styles" onClick={()=>void onRefresh()}><RefreshCw size={14}/></button></div></div>
  {!rules.length?<div className="css-rules-empty">No accessible matched CSS rules were found. Inline styles and same-origin stylesheets are inspected; cross-origin stylesheets may be restricted by the browser.</div>:rules.map((rule:any,index:number)=>{
   const key=ruleKey(rule);const declarations=[...(rule.declarations||[])];
   Object.entries(disabledDeclarations).forEach(([entry,stored])=>{if(entry.startsWith(`${key}|`)){const property=entry.slice(key.length+1);if(!declarations.some((d:any)=>d.property===property))declarations.push({property,value:stored.value,priority:stored.priority})}});
   return <details className="css-rule-block" key={key} open={index===0}>
    <summary><span className="css-rule-selector">{rule.selector}{rule.active===false&&<em className="css-inactive-label">inactive condition</em>}</span><span className="css-rule-source">{rule.source}</span></summary>
    {rule.conditions?.length>0&&<div className="css-rule-condition">{rule.conditions.map((condition:string,i:number)=><span key={i}>@{condition}</span>)}</div>}
    <div className="css-declarations">{declarations.map((declaration:any)=>{
     const overridden=declaration.overridden===true;const colorValue=hex(declaration.value);const disabled=Boolean(disabledDeclarations[declarationKey(rule,declaration.property)]);
     return <CssDeclarationRow key={`${key}-${declaration.property}`} rule={rule} declaration={declaration} enabled={!disabled} overridden={overridden} colorValue={colorValue} onUpdate={update} onEnabledChange={(enabled:boolean)=>toggleDeclaration(rule,declaration,enabled)}/>;
    })}</div>
   </details>
  })}
  {data.inaccessibleStyleSheets>0&&<div className="css-access-warning">{data.inaccessibleStyleSheets} stylesheet(s) could not be read because of browser cross-origin restrictions. Their rules may be missing from this view.</div>}
  <div className="css-panel-footer">Computed values are shown separately above. Rule edits modify the current page stylesheet where the browser permits CSSOM access; changes are temporary and may be lost on reload.</div>
 </section>;
}
function CssDeclarationRow({rule,declaration,enabled,overridden,colorValue,onUpdate,onEnabledChange}:{rule:any;declaration:any;enabled:boolean;overridden:boolean;colorValue:string;onUpdate:(rule:any,property:string,value:string,priority?:string)=>Promise<void>;onEnabledChange:(enabled:boolean)=>void}){
 const [value,setValue]=useState(String(declaration.value||''));const [priority,setPriority]=useState(String(declaration.priority||''));const [color,setColor]=useState(colorValue);
 useEffect(()=>{setValue(String(declaration.value||''));setPriority(String(declaration.priority||''));setColor(colorValue)},[declaration.value,declaration.priority,colorValue]);
 const apply=(next:string)=>{setValue(next);void onUpdate(rule,declaration.property,next,priority)};
 return <div className={`css-declaration ${overridden?'overridden':''} ${enabled?'':'declaration-disabled'}`}>
  <input className="css-declaration-enabled" type="checkbox" checked={enabled} aria-label={`Toggle ${declaration.property}`} onChange={e=>onEnabledChange(e.target.checked)}/>
  <span className="css-property-name">{declaration.property}:</span>
  {colorValue&&<label className="css-swatch" title="Choose color"><input type="color" disabled={!enabled} value={color||colorValue} onChange={e=>{setColor(e.target.value);apply(e.target.value)}}/></label>}
  <input className="css-property-value" value={value} disabled={!enabled} onChange={e=>setValue(e.target.value)} onBlur={()=>{if(enabled)void onUpdate(rule,declaration.property,value,priority)}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}} aria-label={`${declaration.property} value`}/>
  <label className="css-important"><input type="checkbox" disabled={!enabled} checked={priority==='important'} onChange={e=>{const next=e.target.checked?'important':'';setPriority(next);if(enabled)void onUpdate(rule,declaration.property,value,next)}}/> !important</label>
 </div>;
}

function DomEditor({notify}:{notify:(s:string)=>void}){
 const [selector,setSelector]=useState('body'),[html,setHtml]=useState(''),[textValue,setTextValue]=useState(''),[cssName,setCssName]=useState('color'),[cssValue,setCssValue]=useState('#ff0000'),[cssText,setCssText]=useState('color: #ff0000;\nbackground-color: #ffffff;\nfont-size: 16px;\nfont-weight: 600;\npadding: 8px;\nborder: 1px solid #cccccc;'),[color,setColor]=useState('#ff0000'),[attrName,setAttrName]=useState('data-test'),[attrValue,setAttrValue]=useState('devtoolkit'),[loaded,setLoaded]=useState(false),[styleData,setStyleData]=useState<any>(null),[history,setHistory]=useState({canUndo:false,canRedo:false}),[busy,setBusy]=useState(false);
 const request=async(type:string,extra:Record<string,unknown>={})=>sendToPage<any>({type,selector,...extra});
 const refreshHistory=async()=>{try{setHistory(await sendToPage<any>({type:'EDITOR_HISTORY_STATE'}))}catch{setHistory({canUndo:false,canRedo:false})}};
 const pickTarget=async()=>{try{await sendToPage({type:'DEVTOOLKIT_ACTION',action:'pick'});notify('Element picker active. Click an element in the webpage window.')}catch(e){notify(String(e))}};
 useEffect(()=>{const loadSelection=(d:any)=>{if(!d?.selector)return;setSelector(d.selector);setLoaded(true);setBusy(true);void sendToPage<any>({type:'EDITOR_INSPECT',selector:d.selector}).then(r=>{setHtml(r.html||'');setTextValue(r.text||'');setStyleData(r);setSelector(r.selector||d.selector);notify(`Selected and loaded ${r.selector||d.selector}`)}).catch(e=>notify(`Could not inspect selected element: ${String(e)}`)).finally(()=>setBusy(false));};chrome.storage.local.get('selectedElement',x=>loadSelection(x.selectedElement));const listener=(changes:{[key:string]:chrome.storage.StorageChange},area:string)=>{if(area==='local'&&changes.selectedElement?.newValue)loadSelection(changes.selectedElement.newValue)};chrome.storage.onChanged.addListener(listener);return()=>chrome.storage.onChanged.removeListener(listener)},[]);
 const inspect=async()=>{setBusy(true);try{const r=await request('EDITOR_INSPECT');setSelector(r.selector||selector);setHtml(r.html||'');setTextValue(r.text||'');setStyleData(r);setLoaded(true);await refreshHistory();notify(`Loaded ${r.selector}`)}catch(e){notify(String(e))}finally{setBusy(false)}};
 const run=async(type:string,extra:Record<string,unknown>,message:string)=>{setBusy(true);try{const r=await request(type,extra);if(r?.error)throw new Error(r.error);await refreshHistory();if(type==='EDITOR_SET_HTML')setHtml(String(extra.value??''));if(type==='EDITOR_SET_TEXT')setTextValue(String(extra.value??''));const refreshed=await request('EDITOR_INSPECT');setStyleData(refreshed);notify(message)}catch(e){notify(String(e))}finally{setBusy(false)}};
 const undoRedo=async(type:string)=>{setBusy(true);try{const r=await sendToPage<any>({type});if(r?.error)throw new Error(r.error);await refreshHistory();await inspectAfterHistory();notify(type==='EDITOR_UNDO'?'Change undone':'Change redone')}catch(e){notify(String(e))}finally{setBusy(false)}};
 const inspectAfterHistory=async()=>{try{const r=await request('EDITOR_INSPECT');setHtml(r.html||'');setTextValue(r.text||'');setStyleData(r)}catch{}};
 const refreshStyleData=async()=>{try{const r=await request('EDITOR_INSPECT');setStyleData(r)}catch(e){notify(String(e))}};
 return <div className="dom-editor">
  <div className="panel tool-work">
   <div className="section-heading"><h3>Live DOM editor</h3><div className="actions"><button className="secondary" disabled={busy||!history.canUndo} onClick={()=>undoRedo('EDITOR_UNDO')}><RefreshCw size={14}/> Undo</button><button className="secondary" disabled={busy||!history.canRedo} onClick={()=>undoRedo('EDITOR_REDO')}>Redo</button></div></div>
   <p className="muted">Edit the active webpage directly. Changes are temporary to the current page and are not saved to the website backend.</p>
   <label>Target CSS selector</label><div className="inline-fields picker-field"><input value={selector} onChange={e=>{setSelector(e.target.value);setLoaded(false)}} placeholder="#app .title"/><button className="secondary" disabled={busy} onClick={pickTarget}><MousePointer2 size={14}/> Pick from page</button><button className="primary" disabled={busy||!selector.trim()} onClick={inspect}><Eye size={14}/> Inspect</button></div>
   {loaded&&<div className="editor-loaded"><span>Editing target</span><code>{selector}</code></div>}
  </div>
  <div className="panel tool-work">
   <div className="section-heading"><h3>HTML content</h3><button className="secondary" disabled={!loaded||busy} onClick={()=>run('EDITOR_SET_HTML',{value:html},'HTML content updated')}><Save size={14}/> Apply HTML</button></div>
   <textarea rows={9} value={html} onChange={e=>setHtml(e.target.value)} placeholder="Pick or enter a selector, then Inspect to load innerHTML..."/>
   <p className="muted">Changes apply to the live page only. Use trusted markup; scripts and event handlers should not be pasted here.</p>
  </div>
  <div className="panel tool-work">
   <div className="section-heading"><h3>Text content</h3><button className="secondary" disabled={!loaded||busy} onClick={()=>run('EDITOR_SET_TEXT',{value:textValue},'Text content updated')}><Save size={14}/> Apply text</button></div>
   <textarea rows={3} value={textValue} onChange={e=>setTextValue(e.target.value)} placeholder="Element text content"/>
  </div>
  <div className="panel tool-work">
   <h3>CSS property editor</h3>
   <div className="inline-fields"><input value={cssName} onChange={e=>setCssName(e.target.value)} placeholder="CSS property (e.g. color)"/><input value={cssValue} onChange={e=>setCssValue(e.target.value)} placeholder="Value (e.g. red)"/></div>
   <div className="color-picker-row"><label>Color picker</label><input aria-label="Choose CSS color" type="color" value={/^#[0-9a-f]{6}$/i.test(color)?color:'#ff0000'} onChange={e=>{setColor(e.target.value);setCssValue(e.target.value)}}/><span>{color}</span><button className="secondary" disabled={!loaded||busy} onClick={()=>run('EDITOR_SET_STYLE',{name:cssName,value:cssValue},'CSS property updated')}><Palette size={14}/> Apply CSS</button></div>
   <p className="muted">Use a CSS property such as color or background-color. Invalid values are rejected with a clear message.</p>
  </div>
  <div className="panel tool-work css-full-editor">
   <div className="section-heading"><h3>Full CSS editor</h3><button className="primary" disabled={!loaded||busy||!cssText.trim()} onClick={()=>run('APPLY_CSS',{css:cssText},'All CSS declarations applied')}><Palette size={14}/> Apply all CSS</button></div>
   <p className="muted">Edit any supported CSS property, not just colors. Enter one declaration per line or separate declarations with semicolons. Examples: display, position, width, height, margin, padding, border, typography, flexbox, grid, transforms and effects.</p>
    <div className="css-color-tools"><label>Insert color into CSS</label><input aria-label="Pick CSS color" type="color" value={/^#[0-9a-f]{6}$/i.test(color)?color:"#2563eb"} onChange={e=>{const picked=e.target.value;setColor(picked);setCssText(old=>old.trim()?`${old.replace(/\s*$/,"")}\ncolor: ${picked};`:`color: ${picked};`)}}/><span>{color}</span><small>Choose a color and edit the generated declaration if needed.</small></div>
   <textarea rows={10} spellCheck={false} value={cssText} onChange={e=>setCssText(e.target.value)} placeholder={'display: flex;\nposition: relative;\nwidth: 100%;\nmargin: 12px;\npadding: 16px;\nfont-size: 18px;'}/>
  </div>
  {loaded&&styleData&&<CssStylesPanel data={styleData} onRefresh={refreshStyleData} notify={notify}/> }
  <div className="panel tool-work">
   <h3>Attribute editor</h3>
   <div className="inline-fields"><input value={attrName} onChange={e=>setAttrName(e.target.value)} placeholder="Attribute name"/><input value={attrValue} onChange={e=>setAttrValue(e.target.value)} placeholder="Attribute value"/></div>
   <div className="actions"><button className="secondary" onClick={pickTarget}><MousePointer2 size={14}/> Pick target</button><button className="primary" disabled={!loaded||busy} onClick={()=>run('EDITOR_SET_ATTRIBUTE',{name:attrName,value:attrValue},'Attribute updated')}><Save size={14}/> Set attribute</button><button className="secondary" disabled={!loaded||busy} onClick={()=>run('EDITOR_REMOVE_ATTRIBUTE',{name:attrName},'Attribute removed')}><Trash2 size={14}/> Remove attribute</button></div>
  </div>
 </div>
}
function ChangeTracker({changes,refresh}:{changes:ChangeRecord[];refresh:()=>void}){
 const [records,setRecords]=useState<any[]>([]);
 useEffect(()=>{
   const load=()=>chrome.storage.local.get({devtoolkitChanges:[]},x=>setRecords(Array.isArray(x.devtoolkitChanges)?x.devtoolkitChanges:[]));
   load();
   const listener=(updates:{[key:string]:chrome.storage.StorageChange},area:string)=>{if(area==='local'&&updates.devtoolkitChanges)load()};
   chrome.storage.onChanged.addListener(listener);
   return()=>chrome.storage.onChanged.removeListener(listener);
 },[]);
 const exportRows=()=>{const blob=new Blob([JSON.stringify(records,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='devtoolkit-change-history.json';a.click();URL.revokeObjectURL(a.href)};
 const clear=()=>chrome.storage.local.set({devtoolkitChanges:[]});
 return <div className="panel"><div className="section-heading"><h3>Captured page changes</h3><div className="actions"><span>{records.length} records</span><button className="secondary" onClick={exportRows}><Download size={14}/> Export</button><button className="secondary" onClick={clear} disabled={!records.length}><Trash2 size={14}/> Clear</button></div></div>
 {records.length===0?<p className="muted">Tracks inline CSS, class and attribute edits, text changes and DOM insertions/removals, plus stylesheet edits made through DevToolkit's CSS inspector. Separate Chrome DevTools stylesheet edits may not be observable through page mutation events.</p>:<div className="change-table"><div className="change-row change-head"><span>Element / selector</span><span>Property</span><span>Before</span><span>After</span><span>Time</span></div>{records.slice().reverse().map((c,i)=><div className="change-row" key={c.id||i}><code title={String(c.selector||'')}>{String(c.selector||'—')}</code><span className={c.kind==='css'?'change-css-property':''}>{c.kind==='css'?<><b>{String(c.property||'style')}</b><small>{String(c.ruleSelector||'element.style')} · {String(c.stylesheet||c.source||'Inline style')}</small></>:String(c.property||c.kind||'change')}</span><small className={c.kind==='css'?'change-css-value':''} title={String(c.before??'')}>{String(c.before??'—')}</small><small className={c.kind==='css'?'change-css-value':''} title={String(c.after??'')}>{String(c.after??'—')}</small><time>{c.timestamp?new Date(Number(c.timestamp)).toLocaleTimeString():''}</time></div>)}</div>}
 </div>
}
function ElementWatcher({notify}:{notify:(s:string)=>void}){
 const [selector,setSelector]=useState('body');
 const [active,setActive]=useState(false);
 const [events,setEvents]=useState<any[]>([]);
 const [styleData,setStyleData]=useState<any>(null);
 useEffect(()=>{
   const load=()=>chrome.storage.local.get({devtoolkitWatchEvents:[],devtoolkitWatchActive:false},x=>{
     setEvents(Array.isArray(x.devtoolkitWatchEvents)?x.devtoolkitWatchEvents:[]);
     setActive(Boolean(x.devtoolkitWatchActive));
   });
   load();
   chrome.storage.local.get('selectedElement',x=>{if(x.selectedElement?.selector){setSelector(String(x.selectedElement.selector));void sendToPage<any>({type:'INSPECT_SELECTED'}).then(r=>{if(r)setStyleData(r)}).catch(()=>{})}});
   const listener=(updates:{[key:string]:chrome.storage.StorageChange},area:string)=>{
     if(area==='local'&&(updates.devtoolkitWatchEvents||updates.devtoolkitWatchActive))load();
     if(area==='local'&&updates.selectedElement?.newValue?.selector){setSelector(String(updates.selectedElement.newValue.selector));void sendToPage<any>({type:'INSPECT_SELECTED'}).then(r=>{if(r)setStyleData(r)}).catch(()=>{})}
   };
   chrome.storage.onChanged.addListener(listener);
   return()=>chrome.storage.onChanged.removeListener(listener);
 },[]);
 const start=async()=>{
   try{
     const result:any=await sendToPage({type:'WATCH_ELEMENT_START',selector});
     if(result?.error)throw new Error(result.error);
     setActive(true);try{const inspected=await sendToPage<any>({type:'INSPECT_SELECTED'});if(inspected)setStyleData(inspected)}catch{}notify('Element watcher started');
   }catch(e){notify(String(e))}
 };
 const stop=async()=>{
   try{await sendToPage({type:'WATCH_ELEMENT_STOP'});setActive(false);notify('Element watcher stopped')}
   catch(e){notify(String(e))}
 };
 const clear=async()=>{await chrome.storage.local.set({devtoolkitWatchEvents:[]});setEvents([])};
 const refreshStyles=async()=>{try{const inspected=await sendToPage<any>({type:'INSPECT_SELECTED'});if(inspected)setStyleData(inspected)}catch(e){notify(String(e))}};
 return <div className="panel">
   <div className="section-heading"><h3>Element Watcher</h3><span>{active?'Watching':'Idle'}</span></div>
   <p className="muted">Monitor DOM mutations for a CSS selector. Events are stored locally in this browser tab's extension storage.</p>
   <label className="field-label">CSS selector to watch</label>
   <div className="inline-fields"><input className="watch-selector" value={selector} onChange={e=>setSelector(e.target.value)} placeholder="e.g. #results, .price, [data-testid='status']"/><button className="secondary" onClick={async()=>{try{await sendToPage({type:'DEVTOOLKIT_ACTION',action:'pick'});notify('Click an element on the webpage to select it for watching.')}catch(e){notify(String(e))}}}><MousePointer2 size={14}/> Pick element</button></div>
   <div className="actions watcher-actions">
     <button className="primary" onClick={start} disabled={active||!selector.trim()}><Play size={14}/> Start watching</button>
     <button className="secondary" onClick={stop} disabled={!active}><span>Stop</span></button>
     <button className="secondary" onClick={clear} disabled={!events.length}><Trash2 size={14}/> Clear events</button>
   </div>
   <div className="section-heading"><h3>Mutation history</h3><span>{events.length} events</span></div>
   {events.length===0?<p className="muted">No mutations captured yet. Start watching, then change the matching element on the webpage.</p>:events.slice().reverse().slice(0,200).map((event,i)=><div className="watch-event" key={event.id||i}>
     <div><b>{event.property||event.type}</b><small>{event.selector}</small></div>
     <span className={`watch-diff ${(event.type==='css'||event.type==='style')?'watch-css-diff':''}`}><small><em>FROM</em> {String(event.before??'—')}</small><strong><em>TO</em> {String(event.after??event.summary??'—')}</strong></span><time>{new Date(event.timestamp).toLocaleTimeString()}</time>
   </div>)}
   {styleData&&<CssStylesPanel data={styleData} onRefresh={refreshStyles} notify={notify}/> }
 </div>
}

function BrowserData(){
 const [kind,setKind]=useState<'localStorage'|'sessionStorage'>('localStorage'),[rows,setRows]=useState<[string,string][]>([]),[filter,setFilter]=useState(''),[loading,setLoading]=useState(false),[error,setError]=useState('');
 const load=async()=>{setLoading(true);setError('');try{const data=await sendToPage({type:'READ_STORAGE',kind}) as any;setRows(Array.isArray(data)?data:[])}catch(e){setRows([]);setError(String(e))}finally{setLoading(false)}};
 useEffect(()=>{void load()},[kind]);
 const visible=rows.filter(([k,v])=>`${k} ${v}`.toLowerCase().includes(filter.toLowerCase()));
 return <div className="browser-data-page">
  <section className="panel browser-data-toolbar"><div><span className="eyebrow">ACTIVE WEBSITE ORIGIN</span><h3>Web storage</h3><p className="muted">Inspect key/value data stored by the currently active webpage.</p></div><div className="browser-data-controls"><select value={kind} onChange={e=>setKind(e.target.value as any)}><option value="localStorage">Local storage</option><option value="sessionStorage">Session storage</option></select><button className="secondary" onClick={()=>void load()} disabled={loading}><RefreshCw size={14}/> {loading?'Refreshing':'Refresh'}</button></div></section>
  <section className="panel browser-data-list"><div className="browser-data-list-head"><div><b>{kind==='localStorage'?'Local storage entries':'Session storage entries'}</b><small>{visible.length} of {rows.length} entries</small></div><div className="browser-data-search"><Search size={14}/><input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Filter keys or values"/></div></div>
   {error?<div className="browser-data-empty"><b>Unable to read page storage</b><p>{error}</p><button className="secondary" onClick={()=>void load()}>Try again</button></div>:loading?<div className="browser-data-empty">Reading storage…</div>:!visible.length?<div className="browser-data-empty"><Database size={24}/><b>{rows.length?'No matching entries':'No storage entries found'}</b><p>Choose another storage type or refresh after the page has loaded.</p></div>:<div className="browser-data-table-wrap"><table className="browser-data-table"><thead><tr><th>Key</th><th>Value</th><th>Format</th><th>Actions</th></tr></thead><tbody>{visible.map(([k,v])=>{let pretty=v;let isJson=false;try{pretty=JSON.stringify(JSON.parse(v),null,2);isJson=true}catch{}return <tr key={k}><td className="storage-key-cell"><code title={k}>{k}</code></td><td><pre>{pretty}</pre></td><td>{isJson?'JSON':'Text'}</td><td><button className="icon-btn" title="Copy key" onClick={()=>navigator.clipboard.writeText(k)}><Copy size={14}/></button><button className="icon-btn" title="Copy value" onClick={()=>navigator.clipboard.writeText(v)}><Copy size={14}/></button></td></tr>})}</tbody></table></div>}
  </section>
  <p className="muted browser-data-note">Storage is read-only in this view. Values remain on the active website origin and are not uploaded by DevToolkit.</p>
 </div>
}
function NetworkTools({notify,environment}:{notify:(s:string)=>void;environment?:Environment}){
 const [rows,setRows]=useState<any[]>([]),[filter,setFilter]=useState('All'),[search,setSearch]=useState(''),[selected,setSelected]=useState<any>(null),[detailTab,setDetailTab]=useState('Headers'),[url,setUrl]=useState(environment?.apiBaseUrl||''),[method,setMethod]=useState('GET'),[body,setBody]=useState('{}'),[requestHeaders,setRequestHeaders]=useState(JSON.stringify(environment?.headers||{},null,2)),[replayResult,setReplayResult]=useState(''),[captureActive,setCaptureActive]=useState(false),[captureTabId,setCaptureTabId]=useState<number|undefined>(),[columnWidths,setColumnWidths]=useState([260,76,100,150,90,90]);
 useEffect(()=>{if(environment?.apiBaseUrl){setUrl(environment.apiBaseUrl);setRequestHeaders(JSON.stringify(environment.headers||{},null,2));setReplayResult('')}},[environment?.id,JSON.stringify(environment?.headers||{})]);
 const load=()=>chrome.storage.local.get({devtoolkitNetwork:[]},x=>{const next=Array.isArray(x.devtoolkitNetwork)?x.devtoolkitNetwork.slice().reverse():[];setRows(next);setSelected((current:any)=>current?next.find((r:any)=>r.requestId===current.requestId)||null:null)});
 const enableCapture=async()=>{try{const tab=await activeTab();if(!tab?.id)throw new Error('Open a website tab first.');const result=await chrome.runtime.sendMessage({type:'NETWORK_CAPTURE_START',tabId:tab.id});if(!result?.ok)throw new Error(result?.error||'Could not start capture');setCaptureActive(true);setCaptureTabId(tab.id);notify('Detailed capture started. Reload the target page and repeat the request. Keep Chrome DevTools closed while capture is active.')}catch(e){notify(String(e))}};
 const stopCapture=async()=>{try{const tabId=captureTabId??(await chrome.storage.local.get('devtoolkitNetworkCaptureTab')).devtoolkitNetworkCaptureTab;const stopped=await chrome.runtime.sendMessage({type:'NETWORK_CAPTURE_STOP',tabId});if(!stopped?.ok)throw new Error(stopped?.error||'Could not stop detailed capture');setCaptureActive(false);setCaptureTabId(undefined);notify('Network capture stopped')}catch(e){notify(String(e))}};
 const fileNameFromUrl=(raw:string)=>{try{return decodeURIComponent(new URL(raw).pathname.split('/').filter(Boolean).pop()||'(document)')}catch{return '(unknown)'}};
 const displayType=(r:any)=>{if(String(r.method||'').toUpperCase()==='OPTIONS')return 'preflight';const t=String(r.type||'other').toLowerCase();return ({xmlhttprequest:'xhr',xhr:'xhr',main_frame:'document',sub_frame:'document'} as Record<string,string>)[t]||t};
 useEffect(()=>{load();chrome.storage.local.get({devtoolkitNetworkCaptureActive:false,devtoolkitNetworkCaptureTab:null},x=>{setCaptureActive(Boolean(x.devtoolkitNetworkCaptureActive));setCaptureTabId(typeof x.devtoolkitNetworkCaptureTab==='number'?x.devtoolkitNetworkCaptureTab:undefined)});const listener=(c:{[key:string]:chrome.storage.StorageChange},area:string)=>{if(area==='local'&&c.devtoolkitNetwork)load()};chrome.storage.onChanged.addListener(listener);return()=>chrome.storage.onChanged.removeListener(listener)},[]);
 const searchMatched=rows.filter(r=>(`${r.fileName||fileNameFromUrl(r.url)} ${r.url} ${r.method} ${r.statusCode??''} ${r.initiator||''}`).toLowerCase().includes(search.trim().toLowerCase()));
 const availableTypes=Array.from(new Set(searchMatched.map(displayType))).sort((a,b)=>a.localeCompare(b));
 const visible=searchMatched.filter(r=>filter==='All'||displayType(r)===filter);
 const resizeColumn=(index:number,event:React.MouseEvent)=>{event.preventDefault();const startX=event.clientX,startWidth=columnWidths[index];const move=(e:MouseEvent)=>setColumnWidths(current=>current.map((w,i)=>i===index?Math.max(64,startWidth+e.clientX-startX):w));const up=()=>{window.removeEventListener('mousemove',move);window.removeEventListener('mouseup',up)};window.addEventListener('mousemove',move);window.addEventListener('mouseup',up)};
 const gridColumns=columnWidths.map(w=>`${w}px`).join(' ');
 useEffect(()=>{if(filter!=='All'&&!availableTypes.includes(filter))setFilter('All')},[search,rows,filter]);
 const headerRows=(value:any)=><div className="network-header-table"><div className="network-header-row"><b>Header</b><b>Value</b></div>{Object.entries(value||{}).map(([k,v])=><div className="network-header-row" key={k}><code>{k}</code><span>{String(v)}</span></div>)}</div>;
 const requestUrl=(r:any)=>{try{return new URL(r.url)}catch{return null}};
 const exportRows=()=>{const blob=new Blob([JSON.stringify(rows,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='devtoolkit-network-log.json';a.click();URL.revokeObjectURL(a.href)};
 const replay=async()=>{try{const resolvedUrl=url.replace(/\$\{([A-Z0-9_]+)\}|\{\{([A-Z0-9_]+)\}\}/gi,(_match,keyA,keyB)=>{const key=keyA||keyB;if(key==='BASE_URL')return environment?.baseUrl||'';if(key==='API_BASE_URL')return environment?.apiBaseUrl||environment?.baseUrl||'';return environment?.variables?.[key]??environment?.variables?.[key.toUpperCase()]??''});let headers:Record<string,string>;try{const parsed=JSON.parse(requestHeaders||'{}');if(!parsed||Array.isArray(parsed)||typeof parsed!=='object')throw new Error();headers=Object.fromEntries(Object.entries(parsed).map(([k,v])=>[k,String(v)]));}catch{throw new Error('Request headers must be a valid JSON object.')}if(!Object.keys(headers).some(k=>k.toLowerCase()==='content-type')&&!['GET','HEAD'].includes(method))headers['Content-Type']='application/json';if(environment?.authType==='bearer'&&environment.authToken)headers.Authorization=`Bearer ${environment.authToken}`;if(environment?.authType==='basic'&&environment.authToken)headers.Authorization=`Basic ${btoa(environment.authToken)}`;const r=await fetch(resolvedUrl,{method,headers,...(['GET','HEAD'].includes(method)?{}:{body})});const text=await r.text();setReplayResult(JSON.stringify({request:{url:resolvedUrl,method,headers},status:r.status,statusText:r.statusText,headers:Object.fromEntries(r.headers.entries()),body:text},null,2))}catch(e){setReplayResult(String(e))}};
 return <div className="network-page">
  <div className="panel">
   <div className="section-heading network-heading"><div><h3>Browser network activity</h3><small className="muted">Requests captured from the active browser tab</small></div><div className="actions network-actions"><button className="primary" onClick={captureActive?stopCapture:enableCapture}>{captureActive?"Stop capture":<><ShieldCheck size={14}/> Start detailed capture</>}</button><button className="secondary" onClick={load}><RefreshCw size={14}/> Refresh</button><button className="secondary" onClick={exportRows}><Download size={14}/> Export JSON</button><button className="secondary" onClick={async()=>{await chrome.storage.local.set({devtoolkitNetwork:[]});setRows([]);setSelected(null);notify("Network request list and selected details cleared.")}}><Trash2 size={14}/> Clear</button></div></div>
   <p className="muted">Request metadata is collected automatically for accessible HTTP/HTTPS tabs. Start detailed capture before reloading or repeating an action to collect request and response bodies through Chrome's debugging protocol. Close the separate Chrome DevTools window first: Chrome allows only one debugger attachment per tab. Chrome shows a debugging indicator while attached. Captured headers and payloads stay in local extension storage and may contain sensitive data; stop detailed capture when finished.</p>
   <div className="network-filters"><label className="network-search"><Search size={14}/><input aria-label="Filter network requests" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Filter by name, URL, method or status"/></label><select aria-label="Filter by resource type" value={filter} onChange={e=>setFilter(e.target.value)}>{['All',...availableTypes].map(x=><option key={x} value={x}>{x==='All'?'All resource types':x}</option>)}</select></div>
   <div className="network-table"><div className="network-row network-head" style={{gridTemplateColumns:gridColumns}}>{["Name","Status","Type","Initiator","Size","Time"].map((label,index)=><span className="network-column-heading" key={label}>{label}<i role="separator" aria-orientation="vertical" title="Drag to resize column" onMouseDown={e=>resizeColumn(index,e)}/></span>)}</div>
   {visible.length===0?<p className="muted">No captured requests yet. Open or reload a website after granting site access, then click Refresh.</p>:visible.slice(0,500).map((r,i)=><button style={{gridTemplateColumns:gridColumns}} className={`network-row ${selected?.requestId===r.requestId?'selected':''}`} key={`${r.requestId}-${i}`} onClick={()=>{setSelected(r);setDetailTab('Headers')}}><span className="network-file" title={r.url}>{r.fileName||fileNameFromUrl(r.url)}<small>{r.method} · {r.url}</small></span><span className={r.statusCode>=400?'status-bad':'status-good'}>{r.statusCode??(r.error||'Pending')}</span><span>{displayType(r)}</span><span title={r.initiator||''}>{String(r.method||'').toUpperCase()==='OPTIONS'?'Preflight':(r.initiator||'—')}</span><span>{r.responseSize!==undefined?`${(r.responseSize/1024).toFixed(1)} KB`:'—'}</span><span>{r.durationMs!==undefined?`${r.durationMs.toFixed(0)} ms`:'—'}</span></button>)}
   </div>
   <small className="muted">{visible.length} request(s) · latest 500 retained</small>
  </div>
  {selected&&<div className="panel network-detail">
   <div className="section-heading"><h3>Request details</h3><button className="icon-btn" onClick={()=>setSelected(null)}><span>Close</span></button></div>
   <nav className="network-detail-tabs">{['Headers','Payload','Preview','Response','Initiator','Timing'].map(tab=><button key={tab} className={detailTab===tab?'active':''} onClick={()=>setDetailTab(tab)}>{tab}</button>)}</nav>
   {detailTab==='Headers'&&<>
    <h4>General</h4><dl className="network-general"><dt>Request URL</dt><dd>{selected.url||'—'}</dd><dt>Request Method</dt><dd>{selected.method||'—'}</dd><dt>Status Code</dt><dd><span className={selected.statusCode>=400?'status-bad':'status-good'}>{selected.statusCode??selected.error??'Pending'} {selected.statusLine||''}</span></dd><dt>Remote Address</dt><dd>{selected.remoteIPAddress?`${selected.remoteIPAddress}${selected.remotePort?':'+selected.remotePort:''}`:'Not provided by browser'}</dd><dt>Referrer Policy</dt><dd>{selected.referrerPolicy||'—'}</dd></dl>
    <details className="network-expand"><summary>Response headers ({Object.keys(selected.responseHeaders||{}).length})</summary>{headerRows(selected.responseHeaders)}</details>
    <details className="network-expand"><summary>Request headers ({Object.keys(selected.requestHeaders||{}).length})</summary>{headerRows(selected.requestHeaders)}</details>
   </>}
   {detailTab==='Payload'&&<><h4>Request payload</h4><pre>{selected.requestBody!==undefined?selected.requestBody:'No request payload captured for this request.'}</pre></>}
   {detailTab==='Preview'&&<><h4>Response preview</h4><pre className="response-body">{selected.responseBody!==undefined?selected.responseBody:'Response preview unavailable. Start detailed capture before making the request.'}</pre></>}
   {detailTab==='Response'&&<><h4>Response</h4><pre className="response-body">{selected.responseBody!==undefined?(selected.bodyEncoding==='base64'?'Base64 encoded response body\n'+selected.responseBody:selected.responseBody):selected.error||'Response body unavailable. Start detailed capture before making the request.'}</pre></>}
   {detailTab==='Initiator'&&<><h4>Initiator</h4><pre>{selected.initiator||'Initiator information unavailable.'}</pre></>}
   {detailTab==='Timing'&&<><h4>Timing</h4><dl className="network-general"><dt>Duration</dt><dd>{selected.durationMs!==undefined?`${selected.durationMs.toFixed(1)} ms`:'—'}</dd><dt>Start time</dt><dd>{selected.timeStamp?new Date(selected.timeStamp).toLocaleString():'—'}</dd><dt>Response size</dt><dd>{selected.responseSize!==undefined?`${selected.responseSize} bytes`:'—'}</dd><dt>Resource type</dt><dd>{displayType(selected)}</dd></dl></>}
  </div>}
  <div className="panel tool-work">
   <h3>API request runner</h3><p className="muted">Manually send an API request from the extension workspace. Cross-origin requests still depend on server CORS policy and available host permissions.</p>
   <div className="network-env-context"><span>PROJECT</span><b>{environment?.name||'No environment selected'}</b><span>API BASE</span><code>{environment?.apiBaseUrl||'Not configured'}</code></div><div className="inline-fields"><select value={method} onChange={e=>setMethod(e.target.value)}>{['GET','POST','PUT','PATCH','DELETE'].map(x=><option key={x}>{x}</option>)}</select><input value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://api.example.com/resource"/></div>
   <p className="muted">Use <code>{'${API_BASE_URL}'}</code>, <code>{'${BASE_URL}'}</code> or <code>{'${VARIABLE_NAME}'}</code> in the URL to reference the selected environment.</p><label className="field-label">Request headers (JSON)</label><textarea rows={3} spellCheck={false} value={requestHeaders} onChange={e=>setRequestHeaders(e.target.value)}/><label className="field-label">Request body</label><textarea rows={5} value={body} onChange={e=>setBody(e.target.value)}/><button className="primary" onClick={replay}><Play size={14}/> Send request</button><pre>{replayResult}</pre>
  </div>
 </div>
}