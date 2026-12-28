'use client';

import {useEffect,useRef,useState} from 'react';
import {dashboardAuthenticatedFetch} from '../../lib/dashboard-authenticated-fetch';
import {customerErrorMessage} from '../../features/errors/customer-message';
import {useWorkspacePermission} from '../workspace/WorkspacePermissions';
import DashboardSetupFrame from './DashboardSetupFrame';
import type {DashboardJourneyStage} from './dashboard-journey-contracts';
import type {DashboardTemplateKey} from '../../engines/generation/dashboard-templates';

type AnalysisState={id:string;status:string;quality?:{status?:string};outcomes?:Array<{key:string;label?:string;status:string;value?:number|null;reason?:string}>}|null;
type AnalysisJob={id:string;status:string;progress?:number;result?:{viewId?:string;templateUnavailable?:boolean;upgradeRequired?:boolean;dashboardLimitReached?:boolean}}|null;
export type DomainDashboardSetupProps={
 workspaceId:string;
 template:Extract<DashboardTemplateKey,'MARKETING'|'FINANCIAL'|'OPERATIONS'>;
 title:string;
 description:string;
 onExit:()=>void;
 onCreated:(viewId:string)=>void;
 handoffDatasetId?:string;
 handoffVersionId?:string;
 autoStart?:boolean;
};

export default function DomainDashboardSetup({workspaceId,template,title,description,onExit,onCreated,handoffDatasetId,handoffVersionId,autoStart=false}:DomainDashboardSetupProps){
 const canAnalyze=useWorkspacePermission('analysis.manage');
 const canCreate=useWorkspacePermission('views.manage');
 const api='/dashboard/app/api/workspaces/'+encodeURIComponent(workspaceId);
 const [analysis,setAnalysis]=useState<AnalysisState>(null);
 const [job,setJob]=useState<AnalysisJob>(null);
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 const deliveredView=useRef<string|null>(null);
 const onCreatedRef=useRef(onCreated);
 onCreatedRef.current=onCreated;

 useEffect(()=>{
  let active=true;
  let timer:ReturnType<typeof setTimeout>|undefined;
  const datasetId=handoffDatasetId;
  const versionId=handoffVersionId;
  if(!autoStart||!datasetId||!versionId)return;
  if(!canAnalyze||!canCreate){setMessage('Your workspace role does not allow analysis or dashboard creation. Ask a workspace owner to grant the required access.');return;}
  setBusy(true);
  setMessage('Starting '+title.toLowerCase()+' analysis for the prepared dataset version…');

  async function poll(){
   try{
    const query=new URLSearchParams({versionId:versionId!,template});
    const response=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(datasetId!)+'/analysis?'+query.toString(),{cache:'no-store'});
    const body=await response.json().catch(()=>({}));
    if(!response.ok)throw Error(customerErrorMessage(typeof body.error==='string'?body.error:'',response.status,'analysis'));
    if(!active)return;
    setAnalysis(body.analysis??null);
    setJob(body.job??null);
    const currentJob=body.job as AnalysisJob;
    if(['QUEUED','RUNNING'].includes(currentJob?.status??'')){
     setMessage((currentJob?.status==='QUEUED'?'Analysis is queued.':'Analysis is running.')+' This dashboard will be created when its checks finish.');
     timer=setTimeout(poll,2000);
     return;
    }
    if(currentJob?.status==='COMPLETED'){
     const result=currentJob.result;
     if(result?.viewId){
      if(deliveredView.current!==result.viewId){deliveredView.current=result.viewId;setMessage('Dashboard created successfully.');onCreatedRef.current(result.viewId);}
      return;
     }
     if(result?.upgradeRequired)setMessage('Analysis completed, but this workspace needs the required dashboard access before a dashboard can be created.');
     else if(result?.dashboardLimitReached)setMessage('Analysis completed, but the workspace has reached its dashboard limit.');
     else if(result?.templateUnavailable)setMessage('Analysis completed, but the available confirmed metrics do not support this dashboard template yet. Return to Studio to review the data and its confirmed meanings.');
     else setMessage('The analysis job completed without returning a dashboard ID. Return to Studio to review the current dataset and job status.');
     return;
    }
    if(['FAILED','CANCELLED'].includes(currentJob?.status??'')){
     setMessage('The dashboard analysis did not finish successfully. Return to Studio to review the data and retry after resolving the reported issue.');
     return;
    }
    setMessage('Waiting for the analysis job to become available…');
    timer=setTimeout(poll,2000);
   }catch(error){
    if(active)setMessage(error instanceof Error?error.message:customerErrorMessage('NETWORK_ERROR',0,'analysis'));
   }finally{
    if(active)setBusy(false);
   }
  }

  async function start(){
   try{
    const response=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(datasetId!)+'/analysis',{
     method:'POST',
     headers:{'Content-Type':'application/json'},
     body:JSON.stringify({versionId,template})
    });
    const body=await response.json().catch(()=>({}));
    if(!response.ok)throw Error(body.error==='CONFIRMATION_REQUIRED'
     ?'The prepared version needs its required field meanings or calculation details confirmed before analysis. Return to Studio to review and save those confirmations.'
     :customerErrorMessage(typeof body.error==='string'?body.error:'',response.status,'analysis'));
    if(!active)return;
    setJob({id:body.jobId,status:body.status});
    await poll();
   }catch(error){
    if(active)setMessage(error instanceof Error?error.message:customerErrorMessage('NETWORK_ERROR',0,'analysis'));
   }finally{
    if(active)setBusy(false);
   }
  }
  void start();
  return()=>{active=false;if(timer)clearTimeout(timer);};
 },[api,autoStart,canAnalyze,canCreate,handoffDatasetId,handoffVersionId,template,title]);

 const outcomes=analysis?.outcomes??[];
 return <DashboardSetupFrame title={title} description={description} journeyStage={'DASHBOARD_GENERATION' as DashboardJourneyStage} objective={title}>
  <section className="av-card" aria-live="polite" aria-label={title+' preparation status'} style={{padding:20,border:'1px solid #d6e1eb',borderRadius:12,marginTop:16}}>
   <h2>Preparing your {title.toLowerCase()}</h2>
   <p>Studio has handed off the prepared dataset version. This workflow uses that exact dataset and version; it does not upload or clean the file again.</p>
   <p><strong>Dataset:</strong> {handoffDatasetId??'Not supplied'}</p>
   <p><strong>Prepared version:</strong> {handoffVersionId??'Not supplied'}</p>
   {busy?<p role="status">{message||'Preparing dashboard…'}</p>:message?<p role="status">{message}</p>:null}
   {job?<p>Analysis job status: <strong>{job.status}</strong>{typeof job.progress==='number'?' · '+job.progress+'%':''}</p>:null}
   {analysis?<p>Analysis status: <strong>{analysis.status}</strong>{analysis.quality?.status?' · data quality: '+analysis.quality.status:''}</p>:null}
   {outcomes.length>0?<details><summary>Available metric results ({outcomes.filter(item=>item.status==='READY').length} ready)</summary><ul>{outcomes.map(item=><li key={item.key}>{item.label??item.key}: {item.status==='READY'&&typeof item.value==='number'?item.value.toLocaleString():item.reason??item.status}</li>)}</ul></details>:null}
   {message&&(/Return to Studio|review the current dataset|dashboard access|dashboard limit|without returning a dashboard ID/i.test(message))?<p><button type="button" onClick={onExit}>Return to Studio</button></p>:null}
  </section>
 </DashboardSetupFrame>;
}
