'use client';

import {useEffect,useRef,useState} from 'react';
import {dashboardAuthenticatedFetch} from '../../lib/dashboard-authenticated-fetch';
import {customerErrorMessage} from '../../features/errors/customer-message';
import {useWorkspacePermission} from '../workspace/WorkspacePermissions';
import DashboardSetupFrame from '../studio/DashboardSetupFrame';

type FinanceOutcome={key:string;label?:string;status:string;value?:number|null;reason?:string};
type FinanceAnalysis={id:string;status:string;quality?:{status?:string};outcomes?:FinanceOutcome[]}|null;
type FinanceJob={id:string;status:string;progress?:number;result?:{viewId?:string;templateUnavailable?:boolean;upgradeRequired?:boolean;dashboardLimitReached?:boolean}}|null;
type FinancialSetupProps={
 workspaceId:string;
 onExit:()=>void;
 onCreated:(viewId:string)=>void;
 handoffDatasetId?:string;
 handoffVersionId?:string;
 autoStart?:boolean;
};

const FINANCIAL_METRICS=[
 {key:'REVENUE',label:'Net revenue',meaning:'Customer-confirmed net revenue, using the saved revenue basis.'},
 {key:'COST',label:'Cost of goods sold',meaning:'Source-confirmed cost values using the saved cost basis.'},
 {key:'PROFIT',label:'Gross profit',meaning:'Governed revenue minus confirmed cost of goods sold.'},
 {key:'GROSS_MARGIN',label:'Gross margin',meaning:'Gross profit divided by governed revenue.'},
] as const;

export default function FinancialSetup({workspaceId,onExit,onCreated,handoffDatasetId,handoffVersionId,autoStart=false}:FinancialSetupProps){
 const canAnalyze=useWorkspacePermission('analysis.manage');
 const canCreate=useWorkspacePermission('views.manage');
 const api='/dashboard/app/api/workspaces/'+encodeURIComponent(workspaceId);
 const root='/dashboard/app/workspaces/'+encodeURIComponent(workspaceId);
 const [analysis,setAnalysis]=useState<FinanceAnalysis>(null);
 const [job,setJob]=useState<FinanceJob>(null);
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 const [started,setStarted]=useState(false);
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
  setStarted(true);
  setBusy(true);
  setMessage('Starting Finance analysis for the prepared dataset version…');

  async function readResponse(response:Response){
   const body=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(body.error==='CONFIRMATION_REQUIRED'
    ?'This prepared version needs its financial field meanings and calculation assumptions confirmed before analysis. Return to Studio to review and save those confirmations.'
    :customerErrorMessage(typeof body.error==='string'?body.error:'',response.status,'analysis'));
   return body;
  }

  async function poll(){
   try{
    const query=new URLSearchParams({versionId:versionId!,template:'FINANCIAL'});
    const body=await readResponse(await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(datasetId!)+'/analysis?'+query.toString(),{cache:'no-store'}));
    if(!active)return;
    setAnalysis(body.analysis??null);
    setJob(body.job??null);
    const currentJob=body.job as FinanceJob;
    if(['QUEUED','RUNNING'].includes(currentJob?.status??'')){
     setMessage((currentJob?.status==='QUEUED'?'Finance analysis is queued.':'Finance analysis is running.')+' The dashboard will be created when its checks finish.');
     timer=setTimeout(()=>void poll(),2000);
     return;
    }
    if(currentJob?.status==='COMPLETED'){
     const result=currentJob.result;
     if(result?.viewId){
      if(deliveredView.current!==result.viewId){
       deliveredView.current=result.viewId;
       setMessage('Finance dashboard created successfully.');
       onCreatedRef.current(result.viewId);
      }
     }else if(result?.upgradeRequired)setMessage('Analysis completed, but this workspace needs the required dashboard access before a dashboard can be created.');
     else if(result?.dashboardLimitReached)setMessage('Analysis completed, but the workspace has reached its dashboard limit.');
     else if(result?.templateUnavailable)setMessage('The prepared version does not yet have enough confirmed financial metrics for this dashboard. Review revenue, cost of goods sold, currency and financial treatment in Studio.');
     else setMessage('Finance analysis completed without returning a dashboard ID. Return to Studio to review the current dataset and job status.');
     return;
    }
    if(['FAILED','CANCELLED'].includes(currentJob?.status??'')){
     setMessage('Finance analysis did not finish successfully. Review the prepared data and its confirmed financial treatment in Studio before retrying.');
     return;
    }
    setMessage('Waiting for the Finance analysis job to become available…');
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
     body:JSON.stringify({versionId,template:'FINANCIAL'})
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
 const primaryReady=['REVENUE','COST','PROFIT'].filter(key=>ready.has(key));
 const financeReady=primaryReady.length>=2;
 const needsStudio=Boolean(message&&(/Return to Studio|review the current dataset|review the prepared data|financial metrics|dashboard access|dashboard limit/i.test(message)));
 return <DashboardSetupFrame title="Finance dashboard" description="Analyze revenue, cost and profitability only from confirmed financial meanings and the exact prepared dataset version." objective="Finance" currentStep={job?.result?.viewId?5:analysis?4:3} actions={<><a href={root}>My dashboards</a><button type="button" onClick={onExit} disabled={busy}>Return to Studio</button></>}>
  <section className="av-card" aria-live="polite" aria-label="Finance preparation status" style={{padding:20,border:'1px solid #d6e1eb',borderRadius:12,marginTop:16}}>
   <h2>Prepare your Finance dashboard</h2>
   <p>Studio owns upload, cleaning and prepared-version creation. Finance consumes only the handed-off dataset and version; it does not upload or clean the file again.</p>
   <p><strong>Dataset:</strong> {handoffDatasetId??'Not supplied'}</p>
   <p><strong>Prepared version:</strong> {handoffVersionId??'Not supplied'}</p>
   {!autoStart||!handoffDatasetId||!handoffVersionId?<p role="status">Select and prepare data in Studio, then open Finance with its dataset and prepared-version IDs.</p>:null}
   {!canAnalyze||!canCreate?<p role="alert">Your workspace role does not allow analysis or dashboard creation. Ask a workspace owner to grant the required access.</p>:null}
   {busy?<p role="status">{message||'Preparing Finance dashboard…'}</p>:message?<p role="status">{message}</p>:null}
   {job?<p>Analysis job status: <strong>{job.status}</strong>{typeof job.progress==='number'?' · '+job.progress+'%':''}</p>:null}
   {analysis?<p>Analysis status: <strong>{analysis.status}</strong>{analysis.quality?.status?' · data quality: '+analysis.quality.status:''}</p>:null}
   {analysis?<section aria-label="Finance metric readiness"><h3>Finance metric readiness</h3><p>{financeReady?'At least two primary financial metrics are ready for template eligibility.':'The Finance template requires at least two supported primary metrics: revenue, cost and gross profit. Metrics that cannot be governed from confirmed source data remain unavailable.'}</p><ul>{FINANCIAL_METRICS.map(metric=>{const outcome=outcomes.find(item=>item.key===metric.key);return <li key={metric.key}><strong>{metric.label}:</strong> {outcome?.status==='READY'&&typeof outcome.value==='number'?outcome.value.toLocaleString():outcome?.reason??outcome?.status??'Not available for this prepared version'}<p>{metric.meaning}</p></li>;})}</ul></section>:null}
   <details><summary>Financial calculation requirements</summary><ul><li>Revenue basis must be explicitly confirmed as net or gross; the system does not guess.</li><li>Refund, discount, tax, shipping, cancellation and return treatment must reflect the saved business rules.</li><li>Cost basis must be confirmed as cost of goods sold (COGS) before gross profit or gross margin is interpreted.</li><li>Currency must be confirmed as single-currency for monetary metrics; mixed or unspecified currency is not silently combined.</li><li>Gross profit is governed revenue minus confirmed COGS; gross margin is gross profit divided by governed revenue.</li></ul></details>
   {needsStudio?<p><a className="av-button-primary" href={root+'/studio'}>Review financial data and confirmations in Studio</a></p>:null}
   {started&&job?.status==='COMPLETED'&&!job.result?.viewId&&canAnalyze?<button type="button" disabled={busy} onClick={()=>{setJob(null);setAnalysis(null);setMessage('Retrying Finance analysis for the same prepared version…');setRetryNonce(value=>value+1);}}>Retry Finance analysis</button>:null}
  </section>
 </DashboardSetupFrame>;
}
