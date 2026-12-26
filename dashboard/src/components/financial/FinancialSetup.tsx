'use client';

import {useEffect,useRef,useState} from 'react';
import {dashboardAuthenticatedFetch} from '../../lib/dashboard-authenticated-fetch';
import {customerErrorMessage} from '../../features/errors/customer-message';
import {useWorkspacePermission} from '../workspace/WorkspacePermissions';
import DashboardSetupFrame from '../studio/DashboardSetupFrame';

type FinanceOutcome={key:string;label?:string;status:string;value?:number|null;reason?:string};
type FinanceAnalysis={id:string;status:string;quality?:{status?:string};outcomes?:FinanceOutcome[]}|null;
type FinanceJob={id:string;status:string;progress?:number;result?:{viewId?:string;templateUnavailable?:boolean;upgradeRequired?:boolean;dashboardLimitReached?:boolean}}|null;
type FinanceDatasetInfo={id:string;latestVersionId:string|null;suggestedMappings:{sourceField:string;proposedConcept:string}[];confirmedMappings:{sourceField:string;canonicalConcept:string}[];metricRules:Record<string,unknown>|null;grainSuggestion:{kind:string;confidence:number;evidence:string[];confirmationRequired:true}|null};
const FINANCE_CONCEPTS=new Set(["REVENUE","COST","QUANTITY","ORDER","INVOICE","LINE_ITEM","CUSTOMER","PRODUCT","TIME","CATEGORY","GEOGRAPHY","STATUS","REFUND","DISCOUNT","RETURN_QUANTITY","IDENTIFIER","IGNORE"]);
const ROW_GRAINS=new Set(["RECORD","ORDER","ORDER_ITEM","INVOICE","INVOICE_ITEM","TRANSACTION","CUSTOMER","PRODUCT","DAY","PERIOD"]);
type FinancialSetupProps={
 workspaceId:string;
 onExit:()=>void;
 onCreated:(viewId:string)=>void;
 handoffDatasetId?:string;
 handoffVersionId?:string;
 autoStart?:boolean;
};

const FINANCIAL_METRICS=[
 {key:'REVENUE',label:'Revenue',meaning:'Revenue calculated when the source supports a reliable definition.'},
 {key:'COST',label:'Cost',meaning:'Cost calculated when the source supports a reliable definition.'},
 {key:'PROFIT',label:'Gross profit',meaning:'Revenue minus cost of goods sold when both inputs are reliable.'},
 {key:'GROSS_MARGIN',label:'Gross margin',meaning:'Gross profit divided by revenue when both inputs are reliable.'}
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
 const [datasetInfo,setDatasetInfo]=useState<FinanceDatasetInfo|null>(null);
 const [confirmationLoading,setConfirmationLoading]=useState(false);
 const [confirmed,setConfirmed]=useState(false);
 const autoConfiguredVersion=useRef<string|null>(null);
 const deliveredView=useRef<string|null>(null);
 const onCreatedRef=useRef(onCreated);
 onCreatedRef.current=onCreated;

 useEffect(()=>{
  let active=true;
  if(!autoStart||!handoffDatasetId||!handoffVersionId)return;
  setConfirmationLoading(true);
  dashboardAuthenticatedFetch(api+'/datasets',{cache:'no-store'})
   .then(async response=>{if(!response.ok)throw new Error('Unable to load the prepared dataset details for Finance confirmation.');return response.json() as Promise<{datasets:FinanceDatasetInfo[]}>;})
   .then(async data=>{
    if(!active)return;
    const found=data.datasets.find(item=>item.id===handoffDatasetId);
    if(!found||found.latestVersionId!==handoffVersionId)throw new Error('The handed-off Finance dataset version is no longer active. Return to Studio and select the current prepared version.');
    setDatasetInfo(found);
    const configKey=handoffDatasetId+':'+handoffVersionId;
    if(autoConfiguredVersion.current===configKey)return;
    autoConfiguredVersion.current=configKey;
    const mappings=found.suggestedMappings.flatMap(mapping=>{
     const existing=found.confirmedMappings.find(item=>item.sourceField===mapping.sourceField)?.canonicalConcept;
     const concept=existing&&FINANCE_CONCEPTS.has(existing)?existing:FINANCE_CONCEPTS.has(mapping.proposedConcept)?mapping.proposedConcept:null;
     return concept?[{sourceField:mapping.sourceField,canonicalConcept:concept}]:[];
    });
    if(!mappings.length)throw new Error('Finance could not identify supported fields in this prepared dataset. The source file needs recognizable column names or values.');
    const revenueName=(mappings.find(item=>item.canonicalConcept==='REVENUE')?.sourceField??'').toLowerCase().replace(/[^a-z0-9]+/g,'_');
    const costName=(mappings.find(item=>item.canonicalConcept==='COST')?.sourceField??'').toLowerCase().replace(/[^a-z0-9]+/g,'_');
    const suggestedGrain=found.grainSuggestion?.kind??'';
    const grain=ROW_GRAINS.has(suggestedGrain)&&suggestedGrain!=='UNDETERMINED'?suggestedGrain:'RECORD';
    const previous=found.metricRules??{};
    const inferredRules={
     versionId:handoffVersionId,grain,currency:typeof previous.currency==='string'&&/^[A-Z]{3}$/.test(previous.currency)?previous.currency:null,currencyMode:previous.currencyMode==='SINGLE'||previous.currencyMode==='MULTI'?previous.currencyMode:'UNSPECIFIED',
     revenueBasis:previous.revenueBasis==='NET'||previous.revenueBasis==='GROSS'?previous.revenueBasis:/net/.test(revenueName)?'NET':/gross/.test(revenueName)?'GROSS':'UNKNOWN',
     costBasis:previous.costBasis==='COGS'?'COGS':/cogs|cost_of_goods_sold|cost_of_sales/.test(costName)?'COGS':'UNKNOWN',
     refundsIncluded:typeof previous.refundsIncluded==='boolean'?previous.refundsIncluded:null,
     discountsIncluded:typeof previous.discountsIncluded==='boolean'?previous.discountsIncluded:null,
     taxIncluded:typeof previous.taxIncluded==='boolean'?previous.taxIncluded:null,
     shippingIncluded:typeof previous.shippingIncluded==='boolean'?previous.shippingIncluded:null,
     cancellationTreatment:previous.cancellationTreatment==='ALREADY_EXCLUDED'||previous.cancellationTreatment==='EXCLUDE_ROWS'?previous.cancellationTreatment:'UNKNOWN',
     returnTreatment:previous.returnTreatment==='ALREADY_NETTED'||previous.returnTreatment==='DEDUCT_RETURNED_UNITS'?previous.returnTreatment:'UNKNOWN',
     rowAmountsConfirmed:previous.rowAmountsConfirmed===true,
     ...(previous.units&&typeof previous.units==='object'?{units:previous.units}:{}),
     ...(typeof previous.timezone==='string'&&previous.timezone.trim()?{timezone:previous.timezone.trim()}:{})
    };
    const fieldsResponse=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/confirm-fields',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({versionId:handoffVersionId,mappings})});
    if(!fieldsResponse.ok)throw new Error(fieldsResponse.status===409?'The prepared Finance version changed. Return to Studio and select the current version.':'Finance could not save inferred field meanings.');
    const rulesResponse=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/confirm-metric-rules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(inferredRules)});
    if(!rulesResponse.ok)throw new Error(rulesResponse.status===409?'The prepared Finance version changed. Return to Studio and select the current version.':'Finance could not save inferred calculation rules.');
    setDatasetInfo({...found,confirmedMappings:mappings,metricRules:inferredRules});
    setConfirmed(true);
    setMessage('Finance is analyzing the prepared data. Metrics that cannot be established reliably from the source will be explained in the results.');
   })
   .catch(error=>{autoConfiguredVersion.current=null;if(active)setMessage(error instanceof Error?error.message:'Unable to infer Finance rules from the prepared dataset.');})
   .finally(()=>{if(active)setConfirmationLoading(false);});
  return()=>{active=false;};
 },[api,autoStart,handoffDatasetId,handoffVersionId]);


 useEffect(()=>{
  let active=true;
  let timer:ReturnType<typeof setTimeout>|undefined;
  const datasetId=handoffDatasetId;
  const versionId=handoffVersionId;
  if(!autoStart||!datasetId||!versionId||!confirmed)return;
  if(!canAnalyze||!canCreate){
   setMessage('Your workspace role does not allow analysis or dashboard creation. Ask a workspace owner to grant the required access.');
   return;
  }
  setStarted(true);
  setBusy(true);
  setMessage('Starting Finance analysis for the prepared dataset version…');

  async function readResponse(response:Response){
   const body=await response.json().catch(()=>({}));
   if(!response.ok){
    if(body.error==='CONFIRMATION_REQUIRED'){setConfirmed(false);throw Error('This prepared version needs its Finance field meanings and calculation assumptions confirmed here before analysis.');}
    throw Error(customerErrorMessage(typeof body.error==='string'?body.error:'',response.status,'analysis'));
   }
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
     else if(result?.templateUnavailable){setConfirmed(false);setMessage('The prepared version does not contain enough reliable evidence for the required financial metrics. The results explain which inputs could not be inferred from the source data.');}
     else setMessage('Finance analysis completed without returning a dashboard ID. Return to Studio to review the current dataset and job status.');
     return;
    }
    if(['FAILED','CANCELLED'].includes(currentJob?.status??'')){
     setMessage('Finance analysis did not finish successfully. Review the source-data and analysis status before retrying.');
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
 },[api,autoStart,canAnalyze,canCreate,handoffDatasetId,handoffVersionId,retryNonce,confirmed]);

 const outcomes=analysis?.outcomes??[];
 const ready=new Set(outcomes.filter(item=>item.status==='READY').map(item=>item.key));
 const primaryReady=['REVENUE','COST','PROFIT'].filter(key=>ready.has(key));
 const financeReady=primaryReady.length>=2;
 return <DashboardSetupFrame title="Finance dashboard" description="Analyze the prepared dataset automatically and explain any financial metrics the available evidence cannot support." objective="Finance" currentStep={job?.result?.viewId?5:analysis?4:3} actions={<><a href={root}>My dashboards</a><button type="button" onClick={onExit} disabled={busy}>Return to Studio</button></>}>
  {autoStart&&handoffDatasetId&&handoffVersionId&&!confirmed?<section className="av-card" aria-label="Automatic Finance interpretation" style={{padding:20,border:'1px solid #d6e1eb',borderRadius:12,marginTop:16}}><h2>Interpreting your data</h2><p>Finance is identifying field meanings and deriving calculation rules from the prepared dataset. No questionnaire is required. Metrics that cannot be established reliably will be marked unavailable with an explanation.</p>{confirmationLoading?<p role="status">Inspecting prepared data and saving inferred meanings…</p>:null}</section>:null}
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
   <details><summary>How Finance derives results</summary><ul><li>Field meanings and row-grain suggestions are inferred from the prepared data and its profile.</li><li>Financial rules are inferred only when the source provides recognizable evidence; unknown treatments are not silently assumed.</li><li>Metrics that need information the file does not establish are marked unavailable with an explanation.</li><li>Gross profit and gross margin are shown only when revenue and cost inputs support those calculations.</li></ul></details>
   {started&&confirmed&&job?.status==='COMPLETED'&&!job.result?.viewId&&canAnalyze?<button type="button" disabled={busy} onClick={()=>{setJob(null);setAnalysis(null);setMessage('Retrying Finance analysis for the same prepared version…');setRetryNonce(value=>value+1);}}>Retry Finance analysis</button>:null}
  </section>
 </DashboardSetupFrame>;
}
