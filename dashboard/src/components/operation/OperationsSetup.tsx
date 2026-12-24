'use client';

import {useEffect,useRef,useState} from 'react';
import {dashboardAuthenticatedFetch} from '../../lib/dashboard-authenticated-fetch';
import {customerErrorMessage} from '../../features/errors/customer-message';
import {useWorkspacePermission} from '../workspace/WorkspacePermissions';
import DashboardSetupFrame from '../studio/DashboardSetupFrame';

type OperationsOutcome={key:string;label?:string;status:string;value?:number|null;reason?:string};
type OperationsAnalysis={id:string;status:string;quality?:{status?:string};outcomes?:OperationsOutcome[]}|null;
type OperationsJob={id:string;status:string;progress?:number;result?:{viewId?:string;templateUnavailable?:boolean;upgradeRequired?:boolean;dashboardLimitReached?:boolean}}|null;
type OperationsSetupProps={
 workspaceId:string;
 onExit:()=>void;
 onCreated:(viewId:string)=>void;
 handoffDatasetId?:string;
 handoffVersionId?:string;
 autoStart?:boolean;
};

const OPERATIONS_METRICS=[
 {key:'OPERATIONS_COMPLETED_TOTAL',label:'Completed work'},
 {key:'OPERATIONS_LABOR_HOURS',label:'Labor hours'},
 {key:'OPERATIONS_PRODUCTIVITY',label:'Completed work per labor hour'},
 {key:'OPERATIONS_AVG_CYCLE_HOURS',label:'Average cycle hours'},
 {key:'OPERATIONS_ERRORS_TOTAL',label:'Operational errors'},
 {key:'OPERATIONS_DEFECT_RATE',label:'Defect rate'},
] as const;

export default function OperationsSetup({workspaceId,onExit,onCreated,handoffDatasetId,handoffVersionId,autoStart=false}:OperationsSetupProps){
 const canAnalyze=useWorkspacePermission('analysis.manage');
 const canCreate=useWorkspacePermission('views.manage');
 const api='/dashboard/app/api/workspaces/'+encodeURIComponent(workspaceId);
 const root='/dashboard/app/workspaces/'+encodeURIComponent(workspaceId);
 const [analysis,setAnalysis]=useState<OperationsAnalysis>(null);
 const [job,setJob]=useState<OperationsJob>(null);
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 const [retryNonce,setRetryNonce]=useState(0);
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
  setBusy(true);
  setMessage('Starting Operations analysis for the prepared dataset version…');

  async function readResponse(response:Response){
   const body=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(body.error==='CONFIRMATION_REQUIRED'
    ?'This prepared version needs operational field meanings and period, labor-hour, cycle-time or defect-count assumptions confirmed before analysis. Return to Studio to review and save those confirmations.'
    :customerErrorMessage(typeof body.error==='string'?body.error:'',response.status,'analysis'));
   return body;
  }

  async function poll(){
   try{
    const query=new URLSearchParams({versionId:versionId!,template:'OPERATIONS'});
    const body=await readResponse(await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(datasetId!)+'/analysis?'+query.toString(),{cache:'no-store'}));
    if(!active)return;
    setAnalysis(body.analysis??null);
    setJob(body.job??null);
    const currentJob=body.job as OperationsJob;
    if(['QUEUED','RUNNING'].includes(currentJob?.status??'')){
     setMessage((currentJob?.status==='QUEUED'?'Operations analysis is queued.':'Operations analysis is running.')+' The dashboard will be created when its checks finish.');
     timer=setTimeout(()=>void poll(),2000);
     return;
    }
    if(currentJob?.status==='COMPLETED'){
     const result=currentJob.result;
     if(result?.viewId){
      if(deliveredView.current!==result.viewId){
       deliveredView.current=result.viewId;
       setMessage('Operations dashboard created successfully.');
       onCreatedRef.current(result.viewId);
      }
     }else if(result?.upgradeRequired)setMessage('Analysis completed, but this workspace needs the required dashboard access before a dashboard can be created.');
     else if(result?.dashboardLimitReached)setMessage('Analysis completed, but the workspace has reached its dashboard limit.');
     else if(result?.templateUnavailable)setMessage('The prepared version does not yet contain the confirmed operational metrics required by this dashboard. Review row grain, reporting-period alignment, labor hours, cycle time and defect-count meaning in Studio.');
     else setMessage('Operations analysis completed without returning a dashboard ID. Return to Studio to review the current dataset and job status.');
     return;
    }
    if(['FAILED','CANCELLED'].includes(currentJob?.status??'')){
     setMessage('Operations analysis did not finish successfully. Review the prepared data and its confirmed operational meanings in Studio before retrying.');
     return;
    }
    setMessage('Waiting for the Operations analysis job to become available…');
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
     body:JSON.stringify({versionId,template:'OPERATIONS'})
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
 },[api,autoStart,canAnalyze,canCreate,handoffDatasetId,handoffVersionId,retryNonce]);

 const outcomes=analysis?.outcomes??[];
 const ready=new Set(outcomes.filter(item=>item.status==='READY').map(item=>item.key));
 const operationsReady=ready.has('OPERATIONS_COMPLETED_TOTAL')&&ready.has('OPERATIONS_PRODUCTIVITY');
 const needsStudio=Boolean(message&&(/Return to Studio|review the prepared data|review the current dataset|confirmed operational metrics|dashboard access|dashboard limit/i.test(message)));
 const canRetry=Boolean(autoStart&&handoffDatasetId&&handoffVersionId&&!busy&&canAnalyze&&canCreate&&job&&(
  ['FAILED','CANCELLED'].includes(job.status)||
  job.status==='COMPLETED'&&!job.result?.viewId
 ));
 return <DashboardSetupFrame title="Operations dashboard" description="Analyze completed work, labor productivity, cycle time and quality only from confirmed operational meanings and the exact prepared dataset version." objective="Operations" currentStep={job?.result?.viewId?5:analysis?4:3} actions={<><a href={root}>My dashboards</a><button type="button" onClick={onExit} disabled={busy}>Return to Studio</button></>}>
  <section className="av-card" aria-live="polite" aria-label="Operations preparation status" style={{padding:20,border:'1px solid #d6e1eb',borderRadius:12,marginTop:16}}>
   <h2>Prepare your Operations dashboard</h2>
   <p>Studio owns upload, cleaning and prepared-version creation. Operations consumes only the handed-off dataset and version; it does not upload or clean the file again.</p>
   <p><strong>Dataset:</strong> {handoffDatasetId??'Not supplied'}</p>
   <p><strong>Prepared version:</strong> {handoffVersionId??'Not supplied'}</p>
   {!autoStart||!handoffDatasetId||!handoffVersionId?<p role="status">Select and prepare data in Studio, then open Operations with its dataset and prepared-version IDs.</p>:null}
   {!canAnalyze||!canCreate?<p role="alert">Your workspace role does not allow analysis or dashboard creation. Ask a workspace owner to grant the required access.</p>:null}
   {busy?<p role="status">{message||'Preparing Operations dashboard…'}</p>:message?<p role="status">{message}</p>:null}
   {job?<p>Analysis job status: <strong>{job.status}</strong>{typeof job.progress==='number'?' · '+job.progress+'%':''}</p>:null}
   {analysis?<p>Analysis status: <strong>{analysis.status}</strong>{analysis.quality?.status?' · data quality: '+analysis.quality.status:''}</p>:null}
   {analysis?<section aria-label="Operations metric readiness"><h3>Operations metric readiness</h3><p>{operationsReady?'Completed work and productivity are ready, meeting the Operations template eligibility requirements.':'The Operations template requires confirmed completed-work totals and productivity. Unconfirmed periods, ambiguous row grain or unsupported time/count meanings remain unavailable.'}</p><ul>{OPERATIONS_METRICS.map(metric=>{const outcome=outcomes.find(item=>item.key===metric.key);return <li key={metric.key}><strong>{metric.label}:</strong> {outcome?.status==='READY'&&typeof outcome.value==='number'?outcome.value.toLocaleString():outcome?.reason??outcome?.status??'Not available for this prepared version'}</li>;})}</ul></section>:null}
   <details><summary>Operational calculation requirements</summary><ul>
    <li>Confirm row grain and exactly one source field for each required operational concept.</li>
    <li>Confirm measures cover the same observation period and are not duplicated across rows.</li>
    <li>Labor hours must refer to the same completed-work period; cycle hours must represent total hours for the completed jobs counted.</li>
    <li>Defect rate requires confirmation that error counts represent distinct defective inspected units, not incidents or repeated errors.</li>
    <li>Working time, completion status and defect meaning are never inferred from arbitrary IDs or row labels.</li>
   </ul></details>
   {needsStudio?<p><button type="button" onClick={onExit}>Return to Studio to review confirmations</button></p>:null}
   {canRetry?<p><button type="button" onClick={()=>{setMessage('Retrying Operations analysis for the same prepared dataset version…');setJob(null);setRetryNonce(value=>value+1);}}>Retry Operations analysis</button></p>:null}
  </section>
 </DashboardSetupFrame>;
}
