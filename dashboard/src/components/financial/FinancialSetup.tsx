'use client';

import {useEffect,useRef,useState} from 'react';
import {dashboardAuthenticatedFetch} from '../../lib/dashboard-authenticated-fetch';
import {customerErrorMessage} from '../../features/errors/customer-message';
import {useWorkspacePermission} from '../workspace/WorkspacePermissions';
import DashboardSetupFrame from '../studio/DashboardSetupFrame';

type FinanceOutcome={key:string;label?:string;status:string;value?:number|null;reason?:string};
type FinanceAnalysis={id:string;status:string;quality?:{status?:string};outcomes?:FinanceOutcome[]}|null;
type FinanceJob={id:string;status:string;progress?:number;result?:{viewId?:string;templateUnavailable?:boolean;upgradeRequired?:boolean;dashboardLimitReached?:boolean}}|null;
type FinanceDatasetInfo={id:string;latestVersionId:string|null;suggestedMappings:{sourceField:string;proposedConcept:string}[];confirmedMappings:{sourceField:string;canonicalConcept:string}[];metricRules:Record<string,unknown>|null};
const FINANCE_FIELD_CONCEPTS=["REVENUE","COST","QUANTITY","ORDER","INVOICE","LINE_ITEM","CUSTOMER","PRODUCT","TIME","CATEGORY","GEOGRAPHY","STATUS","IGNORE"] as const;
const FINANCE_RULE_FIELDS=[
 {key:"grain",label:"What does one row represent?",choices:["RECORD","ORDER","ORDER_ITEM","INVOICE","INVOICE_ITEM","TRANSACTION","CUSTOMER","PRODUCT","DAY","PERIOD"]},
 {key:"currencyMode",label:"Currency structure",choices:["SINGLE","MULTI","UNSPECIFIED"]},
 {key:"revenueBasis",label:"Revenue basis",choices:["NET","GROSS","UNKNOWN"]},
 {key:"costBasis",label:"Cost basis",choices:["COGS","UNKNOWN"]},
 {key:"refundsIncluded",label:"Are refunds already reflected in revenue?",choices:["true","false","unknown"]},
 {key:"discountsIncluded",label:"Are discounts already reflected in revenue?",choices:["true","false","unknown"]},
 {key:"taxIncluded",label:"Is tax included in revenue?",choices:["true","false","unknown"]},
 {key:"shippingIncluded",label:"Is shipping included in revenue?",choices:["true","false","unknown"]},
 {key:"cancellationTreatment",label:"How are cancelled orders treated?",choices:["UNKNOWN","ALREADY_EXCLUDED","EXCLUDE_ROWS"]},
 {key:"returnTreatment",label:"How are returned units treated?",choices:["UNKNOWN","ALREADY_NETTED","DEDUCT_RETURNED_UNITS"]},
 {key:"rowAmountsConfirmed",label:"For line-level data, are monetary amounts recorded separately on each line?",choices:["true","false"]},
] as const;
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
 const [datasetInfo,setDatasetInfo]=useState<FinanceDatasetInfo|null>(null);
 const [fieldChoices,setFieldChoices]=useState<Record<string,string>>({});
 const [ruleChoices,setRuleChoices]=useState<Record<string,string>>({});
 const [confirmationLoading,setConfirmationLoading]=useState(false);
 const [confirming,setConfirming]=useState(false);
 const [confirmed,setConfirmed]=useState(false);
 const deliveredView=useRef<string|null>(null);
 const onCreatedRef=useRef(onCreated);
 onCreatedRef.current=onCreated;

 useEffect(()=>{
  let active=true;
  if(!autoStart||!handoffDatasetId||!handoffVersionId)return;
  setConfirmationLoading(true);
  dashboardAuthenticatedFetch(api+'/datasets',{cache:'no-store'})
   .then(async response=>{if(!response.ok)throw new Error('Unable to load the prepared dataset details for Finance confirmation.');return response.json() as Promise<{datasets:FinanceDatasetInfo[]}>;})
   .then(data=>{
    if(!active)return;
    const found=data.datasets.find(item=>item.id===handoffDatasetId);
    if(!found||found.latestVersionId!==handoffVersionId)throw new Error('The handed-off Finance dataset version is no longer active. Return to Studio and select the current prepared version.');
    setDatasetInfo(found);
    setFieldChoices(Object.fromEntries(found.confirmedMappings.map(item=>[item.sourceField,item.canonicalConcept])));
    const rules=found.metricRules??{};
    const value=(key:string)=>rules[key];
    const hasExplicitRules=value('revenueBasis')!==undefined&&value('revenueBasis')!=='UNKNOWN'||value('costBasis')==='COGS'||value('currencyMode')==='SINGLE'||value('currencyMode')==='MULTI'||value('refundsIncluded')!==null&&value('refundsIncluded')!==undefined||value('discountsIncluded')!==null&&value('discountsIncluded')!==undefined||value('taxIncluded')!==null&&value('taxIncluded')!==undefined||value('shippingIncluded')!==null&&value('shippingIncluded')!==undefined||value('cancellationTreatment')!==undefined&&value('cancellationTreatment')!=='UNKNOWN'||value('returnTreatment')!==undefined&&value('returnTreatment')!=='UNKNOWN';
    setRuleChoices({
     grain:hasExplicitRules?String(value('grain')??''):'',
     currencyMode:value('currencyMode')==='SINGLE'||value('currencyMode')==='MULTI'?String(value('currencyMode')):'',
     revenueBasis:value('revenueBasis')==='NET'||value('revenueBasis')==='GROSS'?String(value('revenueBasis')):'',
     costBasis:value('costBasis')==='COGS'?'COGS':'',
     refundsIncluded:value('refundsIncluded')===null||value('refundsIncluded')===undefined?'':String(value('refundsIncluded')),
     discountsIncluded:value('discountsIncluded')===null||value('discountsIncluded')===undefined?'':String(value('discountsIncluded')),
     taxIncluded:value('taxIncluded')===null||value('taxIncluded')===undefined?'':String(value('taxIncluded')),
     shippingIncluded:value('shippingIncluded')===null||value('shippingIncluded')===undefined?'':String(value('shippingIncluded')),
     cancellationTreatment:value('cancellationTreatment')==='ALREADY_EXCLUDED'||value('cancellationTreatment')==='EXCLUDE_ROWS'?String(value('cancellationTreatment')):'',
     returnTreatment:value('returnTreatment')==='ALREADY_NETTED'||value('returnTreatment')==='DEDUCT_RETURNED_UNITS'?String(value('returnTreatment')):'',
     rowAmountsConfirmed:hasExplicitRules&&value('rowAmountsConfirmed')!==undefined?String(value('rowAmountsConfirmed')):'',
     currency:value('currencyMode')==='SINGLE'?String(value('currency')??''):''
    });
   })
   .catch(error=>{if(active)setMessage(error instanceof Error?error.message:'Unable to load Finance confirmations.');})
   .finally(()=>{if(active)setConfirmationLoading(false);});
  return()=>{active=false;};
 },[api,autoStart,handoffDatasetId,handoffVersionId]);


  async function confirmFinancialDetails(){
   if(!canAnalyze||confirming||!datasetInfo||!handoffDatasetId||!handoffVersionId)return;
   if(datasetInfo.latestVersionId!==handoffVersionId){setMessage('The prepared Finance version changed. Return to Studio and select the current version.');return;}
   const mappings=datasetInfo.suggestedMappings.flatMap(mapping=>{
    const canonicalConcept=fieldChoices[mapping.sourceField]??datasetInfo.confirmedMappings.find(item=>item.sourceField===mapping.sourceField)?.canonicalConcept;
    return canonicalConcept?[{sourceField:mapping.sourceField,canonicalConcept}]:[];
   });
   if(!mappings.some(mapping=>mapping.canonicalConcept==='REVENUE')||!mappings.some(mapping=>mapping.canonicalConcept==='COST')||mappings.find(mapping=>mapping.canonicalConcept==='REVENUE')?.sourceField===mappings.find(mapping=>mapping.canonicalConcept==='COST')?.sourceField){setMessage('Confirm separate source columns for Revenue and Cost of goods sold before starting Finance analysis.');return;}
   const required=['grain','currencyMode','revenueBasis','costBasis','refundsIncluded','discountsIncluded','taxIncluded','shippingIncluded','cancellationTreatment','returnTreatment','rowAmountsConfirmed'];
   if(required.some(key=>!String(ruleChoices[key]??'').trim())){setMessage('Complete the Finance calculation questions before starting analysis.');return;}
   const currencyMode=ruleChoices.currencyMode;
   const currency=currencyMode==='SINGLE'?String(ruleChoices.currency??'').trim().toUpperCase():null;
   if(currencyMode==='SINGLE'&&!/^[A-Z]{3}$/.test(currency??'')){setMessage('Enter the three-letter currency code for this single-currency dataset.');return;}
   const booleanChoice=(value:string)=>value==='unknown'?null:value==='true';
   const existing=datasetInfo.metricRules??{};
   const metricRules={
    versionId:handoffVersionId,grain:ruleChoices.grain,
    currency,currencyMode,revenueBasis:ruleChoices.revenueBasis,costBasis:ruleChoices.costBasis,
    refundsIncluded:booleanChoice(ruleChoices.refundsIncluded),discountsIncluded:booleanChoice(ruleChoices.discountsIncluded),
    taxIncluded:booleanChoice(ruleChoices.taxIncluded),shippingIncluded:booleanChoice(ruleChoices.shippingIncluded),
    cancellationTreatment:ruleChoices.cancellationTreatment,returnTreatment:ruleChoices.returnTreatment,
    rowAmountsConfirmed:ruleChoices.rowAmountsConfirmed==='true',
    ...(existing.units&&typeof existing.units==='object'?{units:existing.units}:{}),
    ...(typeof existing.timezone==='string'&&existing.timezone.trim()?{timezone:existing.timezone.trim()}:{})
   };
   setConfirming(true);setMessage('');
   try{
    const fieldsResponse=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/confirm-fields',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({versionId:handoffVersionId,mappings})});
    if(!fieldsResponse.ok)throw new Error(fieldsResponse.status===409?'The prepared Finance version changed. Reload the dataset before confirming fields.':'Finance column meanings could not be saved.');
    const rulesResponse=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/confirm-metric-rules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(metricRules)});
    if(!rulesResponse.ok)throw new Error(rulesResponse.status===409?'The prepared Finance version changed. Reload the dataset before confirming calculations.':'Finance calculation details could not be saved.');
    setDatasetInfo({...datasetInfo,confirmedMappings:mappings,metricRules});
    setConfirmed(true);
    setMessage('Finance field meanings and calculation details saved. Starting analysis for this prepared version…');
   }catch(error){setMessage(error instanceof Error?error.message:'Unable to save Finance confirmations.');}
   finally{setConfirming(false);}
  }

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
     else if(result?.templateUnavailable){setConfirmed(false);setMessage('The prepared version does not yet have enough confirmed financial metrics for this dashboard. Review revenue, cost of goods sold, currency and financial treatment in the Finance confirmations above.');}
     else setMessage('Finance analysis completed without returning a dashboard ID. Return to Studio to review the current dataset and job status.');
     return;
    }
    if(['FAILED','CANCELLED'].includes(currentJob?.status??'')){
     setMessage('Finance analysis did not finish successfully. Review the prepared version and Finance confirmations here before retrying.');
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
 return <DashboardSetupFrame title="Finance dashboard" description="Analyze revenue, cost and profitability only from confirmed financial meanings and the exact prepared dataset version." objective="Finance" currentStep={job?.result?.viewId?5:analysis?4:3} actions={<><a href={root}>My dashboards</a><button type="button" onClick={onExit} disabled={busy}>Return to Studio</button></>}>
  {autoStart&&handoffDatasetId&&handoffVersionId&&!confirmed?<section className="av-card" aria-label="Finance field and calculation confirmations" style={{padding:20,border:'1px solid #d6e1eb',borderRadius:12,marginTop:16}}>
   <h2>Confirm Finance fields and calculations</h2>
   <p>Finance identifies the revenue, cost, date and dimension fields for this prepared version. Confirm the actual meanings and financial treatment here. Unconfirmed assumptions remain unavailable to calculations.</p>
   {confirmationLoading?<p role="status">Loading prepared Finance data…</p>:null}
   {datasetInfo?<>
    <h3>Column meanings</h3>
    {datasetInfo.suggestedMappings.map(mapping=><label key={mapping.sourceField} style={{display:'block',marginTop:10}}><strong>{mapping.sourceField}</strong><small style={{display:'block'}}>Suggested: {mapping.proposedConcept}</small><select aria-label={'Finance meaning of '+mapping.sourceField} value={fieldChoices[mapping.sourceField]??''} disabled={!canAnalyze||confirming||confirmationLoading} onChange={event=>setFieldChoices(current=>({...current,[mapping.sourceField]:event.target.value}))} style={{display:'block',width:'100%',padding:8,marginTop:4}}><option value="">Choose a meaning</option>{FINANCE_FIELD_CONCEPTS.map(concept=><option key={concept} value={concept}>{concept==='IGNORE'?'Do not use for financial metrics':concept}</option>)}</select></label>)}
    <h3 style={{marginTop:20}}>Financial calculation questions</h3>
    {FINANCE_RULE_FIELDS.map(field=><label key={field.key} style={{display:'block',marginTop:12}}>{field.label}<select aria-label={field.label} value={ruleChoices[field.key]??''} disabled={!canAnalyze||confirming||confirmationLoading} onChange={event=>setRuleChoices(current=>({...current,[field.key]:event.target.value}))} style={{display:'block',width:'100%',padding:8,marginTop:4}}><option value="">Select an answer</option>{field.choices.map(choice=><option key={choice} value={choice}>{choice==='true'?'Yes':choice==='false'?'No':choice==='unknown'?'Not confirmed':choice.replaceAll('_',' ')}</option>)}</select></label>)}
    {ruleChoices.currencyMode==='SINGLE'?<label style={{display:'block',marginTop:12}}>Three-letter currency code<input maxLength={3} placeholder="USD" value={ruleChoices.currency??''} disabled={!canAnalyze||confirming||confirmationLoading} onChange={event=>setRuleChoices(current=>({...current,currency:event.target.value.toUpperCase()}))} style={{display:'block',width:'100%',padding:8,marginTop:4}}/></label>:null}
    <button type="button" disabled={!canAnalyze||confirming||confirmationLoading||!datasetInfo} onClick={()=>void confirmFinancialDetails()} style={{marginTop:18}}>{confirming?'Saving Finance confirmations…':'Confirm Finance details and start analysis'}</button>
   </>:null}
  </section>:null}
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
   {started&&job?.status==='COMPLETED'&&!job.result?.viewId&&canAnalyze?<button type="button" disabled={busy} onClick={()=>{setJob(null);setAnalysis(null);setMessage('Retrying Finance analysis for the same prepared version…');setRetryNonce(value=>value+1);}}>Retry Finance analysis</button>:null}
  </section>
 </DashboardSetupFrame>;
}
