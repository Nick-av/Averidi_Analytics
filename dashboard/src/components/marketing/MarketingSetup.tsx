'use client';

import {useEffect,useRef,useState} from 'react';
import {dashboardAuthenticatedFetch} from '../../lib/dashboard-authenticated-fetch';
import {customerErrorMessage} from '../../features/errors/customer-message';
import {useWorkspacePermission} from '../workspace/WorkspacePermissions';
import DashboardSetupFrame from '../studio/DashboardSetupFrame';

type MarketingOutcome={key:string;label?:string;status:string;value?:number|null;reason?:string};
type MarketingAnalysis={id:string;status:string;quality?:{status?:string};outcomes?:MarketingOutcome[]}|null;
type MarketingJob={id:string;status:string;progress?:number;result?:{viewId?:string;templateUnavailable?:boolean;upgradeRequired?:boolean;dashboardLimitReached?:boolean}}|null;
type MarketingSetupProps={
 workspaceId:string;
 onExit:()=>void;
 onCreated:(viewId:string)=>void;
 handoffDatasetId?:string;
 handoffVersionId?:string;
 autoStart?:boolean;
};

const MARKETING_METRICS=[
 {key:'MARKETING_SPEND',label:'Marketing spend'},
 {key:'ATTRIBUTED_CONVERSIONS',label:'Source-attributed conversions'},
 {key:'ATTRIBUTED_REVENUE',label:'Source-attributed revenue'},
 {key:'MARKETING_CONVERSION_RATE',label:'Conversion rate'},
 {key:'MARKETING_ROAS',label:'Return on ad spend (ROAS)'},
 {key:'MARKETING_ROI',label:'Revenue-based return on investment'},
 {key:'MARKETING_CAC',label:'Customer acquisition cost (CAC)'},
] as const;

export default function MarketingSetup({workspaceId,onExit,onCreated,handoffDatasetId,handoffVersionId,autoStart=false}:MarketingSetupProps){
 const canAnalyze=useWorkspacePermission('analysis.manage');
 const canCreate=useWorkspacePermission('views.manage');
 const api='/dashboard/app/api/workspaces/'+encodeURIComponent(workspaceId);
 const [analysis,setAnalysis]=useState<MarketingAnalysis>(null);
 const [job,setJob]=useState<MarketingJob>(null);
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 const [started,setStarted]=useState(false);
 const deliveredView=useRef<string|null>(null);
 const onCreatedRef=useRef(onCreated);
 onCreatedRef.current=onCreated;

 useEffect(()=>{
  let active=true;
  let timer:ReturnType<typeof setTimeout>|undefined;
  const datasetId=handoffDatasetId;
  const versionId=handoffVersionId;
  if(!autoStart||!datasetId||!versionId)return;
  if(!canAnalyze||!canCreate){
   setMessage('Your workspace role does not allow analysis or dashboard creation. Ask a workspace owner to grant the required access.');
   return;
  }
  setStarted(true);
  setBusy(true);
  setMessage('Starting Marketing analysis for the prepared dataset version…');

  async function readResponse(response:Response){
   const body=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(body.error==='CONFIRMATION_REQUIRED'
    ?'This prepared version needs required field meanings and marketing calculation details confirmed before analysis. Return to Studio to review and save those confirmations.'
    :customerErrorMessage(typeof body.error==='string'?body.error:'',response.status,'analysis'));
   return body;
  }

  async function poll(){
   try{
    const query=new URLSearchParams({versionId:versionId!,template:'MARKETING'});
    const body=await readResponse(await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(datasetId!)+'/analysis?'+query.toString(),{cache:'no-store'}));
    if(!active)return;
    setAnalysis(body.analysis??null);
    setJob(body.job??null);
    const currentJob=body.job as MarketingJob;
    if(['QUEUED','RUNNING'].includes(currentJob?.status??'')){
     setMessage((currentJob?.status==='QUEUED'?'Marketing analysis is queued.':'Marketing analysis is running.')+' The dashboard will be created when its checks finish.');
     timer=setTimeout(()=>void poll(),2000);
     return;
    }
    if(currentJob?.status==='COMPLETED'){
     const result=currentJob.result;
     if(result?.viewId){
      if(deliveredView.current!==result.viewId){
       deliveredView.current=result.viewId;
       setMessage('Marketing dashboard created successfully.');
       onCreatedRef.current(result.viewId);
      }
     }else if(result?.upgradeRequired)setMessage('Analysis completed, but this workspace needs the required dashboard access before a dashboard can be created.');
     else if(result?.dashboardLimitReached)setMessage('Analysis completed, but the workspace has reached its dashboard limit.');
     else if(result?.templateUnavailable)setMessage('The prepared version does not yet contain the confirmed marketing metrics required by this dashboard. Review attribution, spend duplication, currency and acquisition confirmations in Studio.');
     else setMessage('Marketing analysis completed without returning a dashboard ID. Return to Studio to review the current dataset and job status.');
     return;
    }
    if(['FAILED','CANCELLED'].includes(currentJob?.status??'')){
     setMessage('Marketing analysis did not finish successfully. Review the prepared data and its confirmed business meanings in Studio before retrying.');
     return;
    }
    setMessage('Waiting for the Marketing analysis job to become available…');
    timer=setTimeout(()=>void poll(),2000);
   }catch(error){
    if(active)setMessage(error instanceof Error?error.message:customerErrorMessage('NETWORK_ERROR',0,'analysis'));
   }finally{
    if(active)setBusy(false);
   }
  }

  async function start(){
   try{
    const body=await readResponse(await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(datasetId!)+'/analysis',{
     method:'POST',
     headers:{'Content-Type':'application/json'},
     body:JSON.stringify({versionId,template:'MARKETING'})
    }));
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
 },[api,autoStart,canAnalyze,canCreate,handoffDatasetId,handoffVersionId]);

 const outcomes=analysis?.outcomes??[];
 const ready=new Set(outcomes.filter(item=>item.status==='READY').map(item=>item.key));
 const marketingReady=ready.has('MARKETING_SPEND')&&ready.has('ATTRIBUTED_REVENUE')&&ready.has('MARKETING_ROI');
 const needsStudio=Boolean(message&&(/Return to Studio|review the prepared data|review the current dataset|confirmed marketing metrics|dashboard access|dashboard limit/i.test(message)));
 const root='/dashboard/app/workspaces/'+encodeURIComponent(workspaceId);
 return <DashboardSetupFrame title="Marketing dashboard" description="Review source-attributed marketing outcomes from the exact prepared dataset version. Marketing attribution and financial assumptions must be confirmed, never inferred." currentStep={4} objective="Marketing" actions={<><a href={root}>My dashboards</a><button type="button" onClick={onExit} disabled={busy}>Return to Studio</button></>}>
  <section className="av-card" aria-live="polite" aria-label="Marketing preparation status" style={{padding:20,border:'1px solid #d6e1eb',borderRadius:12,marginTop:16}}>
   <h2>Prepare your Marketing dashboard</h2>
   <p>Studio owns upload, cleaning and prepared-version creation. This Marketing workflow consumes only the handed-off dataset and version; it does not upload or clean the file again.</p>
   <p><strong>Dataset:</strong> {handoffDatasetId??'Not supplied'}</p>
   <p><strong>Prepared version:</strong> {handoffVersionId??'Not supplied'}</p>
   {!autoStart||!handoffDatasetId||!handoffVersionId?<p role="status">Select and prepare data in Studio, then open Marketing with its dataset and prepared-version IDs.</p>:null}
   {!canAnalyze||!canCreate?<p role="alert">Your workspace role does not allow analysis or dashboard creation. Ask a workspace owner to grant the required access.</p>:null}
   {busy?<p role="status">{message||'Preparing Marketing dashboard…'}</p>:message?<p role="status">{message}</p>:null}
   {job?<p>Analysis job status: <strong>{job.status}</strong>{typeof job.progress==='number'?' · '+job.progress+'%':''}</p>:null}
   {analysis?<p>Analysis status: <strong>{analysis.status}</strong>{analysis.quality?.status?' · data quality: '+analysis.quality.status:''}</p>:null}
   {analysis?<section aria-label="Marketing metric readiness"><h3>Marketing metric readiness</h3><p>{marketingReady?'The core source-attributed marketing metrics are available.':'The dashboard requires governed, source-supported marketing outcomes. Unconfirmed attribution or duplicated spend cannot be treated as valid results.'}</p><ul>{MARKETING_METRICS.map(metric=>{const outcome=outcomes.find(item=>item.key===metric.key);return <li key={metric.key}><strong>{metric.label}:</strong> {outcome?.status==='READY'&&typeof outcome.value==='number'?outcome.value.toLocaleString():outcome?.reason??outcome?.status??'Not available for this prepared version'}</li>;})}</ul></section>:null}
   <details><summary>Marketing calculation requirements</summary><ul><li>Conversions and revenue must be attributed by the source; attribution is never inferred.</li><li>Marketing spend must be confirmed as non-duplicated across source rows.</li><li>Currency must be confirmed as a single currency for monetary calculations; currency conversion is not assumed.</li><li>CAC requires source-attributed unique new customers, confirmed without overlap; conversions and repeat customers do not count as new acquisitions.</li><li>ROI is revenue-based and must not be presented as net-profit ROI.</li></ul></details>
   {needsStudio?<p><a className="av-button-primary" href={root+'/studio'}>Review data and confirmations in Studio</a></p>:null}
   {started&&job?.status==='COMPLETED'&&!job.result?.viewId&&canAnalyze?<button type="button" disabled={busy} onClick={()=>{setMessage('Retrying Marketing analysis for the same prepared version…');setBusy(true);void dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId!)+'/analysis',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({versionId:handoffVersionId,template:'MARKETING'})}).then(async response=>{const body=await response.json().catch(()=>({}));if(!response.ok)throw Error(customerErrorMessage(typeof body.error==='string'?body.error:'',response.status,'analysis'));setJob({id:body.jobId,status:body.status});setMessage('Marketing analysis restarted.');}).catch(error=>setMessage(error instanceof Error?error.message:'Unable to retry Marketing analysis.')).finally(()=>setBusy(false));}}>Retry Marketing analysis</button>:null}
  </section>
 </DashboardSetupFrame>;
}
