'use client';

import {useEffect,useRef,useState} from 'react';
import {dashboardAuthenticatedFetch} from '../../lib/dashboard-authenticated-fetch';
import {customerErrorMessage} from '../../features/errors/customer-message';
import {useWorkspacePermission} from '../workspace/WorkspacePermissions';
import DashboardSetupFrame from '../studio/DashboardSetupFrame';
import {OPERATIONS_FIELD_CONCEPTS} from '../../engines/operation/contracts';
import {OPERATIONS_RULE_FIELDS,operationsQuestions,suggestoperationsAnswers,type OperationsAssumption} from '../../engines/operation/questions';

type OperationsOutcome={key:string;label?:string;status:string;value?:number|null;reason?:string};
type OperationsAnalysis={id:string;status:string;quality?:{status?:string};outcomes?:OperationsOutcome[]}|null;
type OperationsJob={id:string;status:string;progress?:number;result?:{viewId?:string;templateUnavailable?:boolean;requiredQuestionsUnanswered?:string[];upgradeRequired?:boolean;dashboardLimitReached?:boolean}}|null;
type OperationsDatasetInfo={id:string;latestVersionId:string|null;suggestedMappings:{sourceField:string;proposedConcept:string}[];confirmedMappings:{sourceField:string;canonicalConcept:string}[];metricRules:Record<string,unknown>|null};
type OperationsSetupProps={
 workspaceId:string;
 onExit:()=>void;
 onCreated:(viewId:string)=>void;
 handoffDatasetId?:string;
 handoffVersionId?:string;
 autoStart?:boolean;
};

const OPERATIONS_BASE_FIELD_CONCEPTS=["REVENUE","COST","QUANTITY","ORDER","SALES_REPRESENTATIVE","SALES_OPPORTUNITY_OPENED","SALES_OPPORTUNITY_CLOSED","SALES_OPPORTUNITY_ID","SALES_OPPORTUNITY_STAGE","SALES_OPPORTUNITY_QUALIFIED","SALES_OPEN_PIPELINE_VALUE","INVOICE","LINE_ITEM","CUSTOMER","PRODUCT","TIME","CATEGORY","CHANNEL","CUSTOMER_SEGMENT","GEOGRAPHY","STATUS","REFUND","DISCOUNT","RETURN_QUANTITY","PRE_DISCOUNT_SALES","REFUND_ELIGIBLE_SALES","GROSS_SOLD_QUANTITY","INVENTORY_ON_HAND","INVENTORY_DEMAND","INVENTORY_STOCKOUT","INVENTORY_COGS","INVENTORY_AVG_VALUE","INVENTORY_VALUE","IDENTIFIER","IGNORE"] as const;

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
 const [datasetInfo,setDatasetInfo]=useState<OperationsDatasetInfo|null>(null);
 const [fieldChoices,setFieldChoices]=useState<Record<string,string>>({});
 const [ruleChoices,setRuleChoices]=useState<Record<string,string>>({});
 const [assumptions,setAssumptions]=useState<OperationsAssumption[]>([]);
 const [confirmationLoading,setConfirmationLoading]=useState(false);
 const [confirming,setConfirming]=useState(false);
 const [confirmed,setConfirmed]=useState(false);
 const deliveredView=useRef<string|null>(null);
 const autoConfiguredVersion=useRef<string|null>(null);
 const onCreatedRef=useRef(onCreated);
 onCreatedRef.current=onCreated;

 useEffect(()=>{
  let active=true;
  if(!autoStart||!handoffDatasetId||!handoffVersionId)return;
  setConfirmationLoading(true);
  dashboardAuthenticatedFetch(api+'/datasets',{cache:'no-store'})
   .then(async response=>{if(!response.ok)throw new Error('Unable to load the prepared dataset details for Operations confirmation.');return response.json() as Promise<{datasets:OperationsDatasetInfo[]}>;})
   .then(data=>{
    if(!active)return;
    const found=data.datasets.find(item=>item.id===handoffDatasetId);
    if(!found||found.latestVersionId!==handoffVersionId)throw new Error('The handed-off Operations dataset version is no longer active. Return to Studio and select the current prepared version.');
    setDatasetInfo(found);
    const allowedConcepts=new Set<string>([...OPERATIONS_BASE_FIELD_CONCEPTS,...OPERATIONS_FIELD_CONCEPTS]);
    const suggestedChoices=Object.fromEntries(found.suggestedMappings.flatMap(mapping=>allowedConcepts.has(mapping.proposedConcept)?[[mapping.sourceField,mapping.proposedConcept]]:[]));
    const confirmedChoices=Object.fromEntries(found.confirmedMappings.map(item=>[item.sourceField,item.canonicalConcept]));
    const choices={...suggestedChoices,...confirmedChoices};
    setFieldChoices(choices);
    const suggestions=suggestoperationsAnswers(found.metricRules);
    setAssumptions(suggestions.assumptions);
    setRuleChoices(Object.fromEntries(OPERATIONS_RULE_FIELDS.map(field=>{const value=suggestions.answers[field.key];return [field.key,typeof value==='boolean'?String(value):''];})));
    const configKey=handoffDatasetId+':'+handoffVersionId;
    if(autoConfiguredVersion.current!==configKey){
     const mappings=found.suggestedMappings.flatMap(mapping=>{const canonicalConcept=choices[mapping.sourceField];return canonicalConcept?[{sourceField:mapping.sourceField,canonicalConcept}]:[];});
     const allMapped=found.suggestedMappings.length>0&&mappings.length===found.suggestedMappings.length;
     if(allMapped&&mappings.length){
      autoConfiguredVersion.current=configKey;
      const currentRules=found.metricRules??{versionId:handoffVersionId,grain:'RECORD',currency:null,currencyMode:'UNSPECIFIED',revenueBasis:'UNKNOWN',costBasis:'UNKNOWN',refundsIncluded:null,discountsIncluded:null,taxIncluded:null,shippingIncluded:null,cancellationTreatment:'UNKNOWN',returnTreatment:'UNKNOWN',rowAmountsConfirmed:false};
      const rules={...currentRules,versionId:handoffVersionId,...Object.fromEntries(OPERATIONS_RULE_FIELDS.map(field=>[field.key,typeof suggestions.answers[field.key]==='boolean'?suggestions.answers[field.key]:undefined]))};
      const fieldsResponse=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/confirm-fields',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({versionId:handoffVersionId,mappings})});
      if(!fieldsResponse.ok)throw new Error(fieldsResponse.status===409?'The prepared Operations version changed. Return to Studio and reload the dataset.':'Operations could not save suggested field meanings.');
      const rulesResponse=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/confirm-metric-rules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(rules)});
      if(!rulesResponse.ok)throw new Error(rulesResponse.status===409?'The prepared Operations version changed. Return to Studio and reload the dataset.':'Operations could not save suggested business rules.');
      setConfirmed(true);
      setMessage('Supported Operations field suggestions saved. Analysis is starting; unresolved business questions will be shown for review.');
     }
    }
   })
   .catch(error=>{if(active)setMessage(error instanceof Error?error.message:'Unable to load Operations confirmations.');})
   .finally(()=>{if(active)setConfirmationLoading(false);});
  return()=>{active=false;};
 },[api,autoStart,handoffDatasetId,handoffVersionId]);

 useEffect(()=>{
  let active=true;
  let timer:ReturnType<typeof setTimeout>|undefined;
  const datasetId=handoffDatasetId;
  const versionId=handoffVersionId;
  if(!autoStart||!datasetId||!versionId)return;
  if(!confirmed)return;
  if(!canAnalyze||!canCreate){
   setMessage('Your workspace role does not allow analysis or dashboard creation. Ask a workspace owner to grant the required access.');
   return;
  }
  setBusy(true);
  setMessage('Starting Operations analysis for the prepared dataset version…');

  async function readResponse(response:Response){
   const body=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(body.error==='CONFIRMATION_REQUIRED'
    ?'This prepared version still needs confirmation. Review the Operations fields and business rules below, then submit them again.'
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
     else if(result?.requiredQuestionsUnanswered?.length){setConfirmed(false);const labels=result.requiredQuestionsUnanswered.map(key=>operationsQuestions.find(question=>question.key===key)?.label??key);setMessage('Analysis completed, but dashboard creation needs these Operations answers: '+labels.join('; ')+'. Review the questions below and save to recalculate.');}
     else if(result?.templateUnavailable){setConfirmed(false);setMessage('The prepared version does not yet contain the confirmed Operations metrics required by this dashboard. Review reporting-period alignment, labor hours, cycle time and defect-count meaning here. Metrics requiring financial assumptions remain unavailable until confirmed within the relevant dashboard.');}
     else setMessage('Operations analysis completed without returning a dashboard ID. Return to Studio to review the current dataset and job status.');
     return;
    }
    if(['FAILED','CANCELLED'].includes(currentJob?.status??'')){
     setMessage('Operations analysis did not finish successfully. Review the prepared data and Operations-specific confirmations here before retrying.');
     return;
    }
    setMessage('Waiting for the Operations analysis job to become available…');
    timer=setTimeout(()=>void poll(),2000);
   }catch(error){
    if(active){setMessage(error instanceof Error?error.message:customerErrorMessage('NETWORK_ERROR',0,'analysis'));if(error instanceof Error&&error.message.includes('still needs confirmation'))setConfirmed(false);}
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
    if(active){setMessage(error instanceof Error?error.message:customerErrorMessage('NETWORK_ERROR',0,'analysis'));if(error instanceof Error&&error.message.includes('still needs confirmation'))setConfirmed(false);}
   }finally{
    if(active)setBusy(false);
   }
  }
  void start();
  return()=>{active=false;if(timer)clearTimeout(timer);};
 },[api,autoStart,canAnalyze,canCreate,handoffDatasetId,handoffVersionId,retryNonce,confirmed]);

 async function confirmDomainDetails(){
  if(!canAnalyze||confirming||!datasetInfo||!handoffDatasetId||!handoffVersionId)return;
  if(datasetInfo.latestVersionId!==handoffVersionId){setMessage('The prepared Operations version changed. Return to Studio and select the current version.');return;}
  const missingMapping=datasetInfo.suggestedMappings.find(mapping=>!(fieldChoices[mapping.sourceField]??datasetInfo.confirmedMappings.find(item=>item.sourceField===mapping.sourceField)?.canonicalConcept));
  if(missingMapping){setMessage('Choose a confirmed meaning for every listed Operations source field, or choose Do not use for business metrics.');return;}
  const currentRules=datasetInfo.metricRules??{versionId:handoffVersionId,grain:'RECORD',currency:null,currencyMode:'UNSPECIFIED',revenueBasis:'UNKNOWN',costBasis:'UNKNOWN',refundsIncluded:null,discountsIncluded:null,taxIncluded:null,shippingIncluded:null,cancellationTreatment:'UNKNOWN',returnTreatment:'UNKNOWN',rowAmountsConfirmed:false};
   const mappings=datasetInfo.suggestedMappings.flatMap(mapping=>{
    const canonicalConcept=fieldChoices[mapping.sourceField]??datasetInfo.confirmedMappings.find(item=>item.sourceField===mapping.sourceField)?.canonicalConcept;
    return canonicalConcept?[{sourceField:mapping.sourceField,canonicalConcept}]:[];
   });
   if(!mappings.length){setMessage('Choose and confirm at least one Operations column meaning before starting analysis.');return;}
   setConfirming(true);setMessage('');
   try{
    const fieldsResponse=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/confirm-fields',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({versionId:handoffVersionId,mappings})});
    if(!fieldsResponse.ok)throw new Error(fieldsResponse.status===409?'The prepared Operations version changed. Return to Studio and reload the dataset.':'Operations field meanings could not be saved.');
   const response=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/confirm-metric-rules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    ...currentRules,versionId:handoffVersionId,
    operationsPeriodConfirmed:ruleChoices.operationsPeriodConfirmed===''?undefined:ruleChoices.operationsPeriodConfirmed==='true',
    operationsHoursBasisConfirmed:ruleChoices.operationsHoursBasisConfirmed===''?undefined:ruleChoices.operationsHoursBasisConfirmed==='true',
    operationsCycleTimeBasisConfirmed:ruleChoices.operationsCycleTimeBasisConfirmed===''?undefined:ruleChoices.operationsCycleTimeBasisConfirmed==='true',
    operationsErrorsAreDefectiveUnits:ruleChoices.operationsErrorsAreDefectiveUnits===''?undefined:ruleChoices.operationsErrorsAreDefectiveUnits==='true'
   })});
   if(!response.ok)throw new Error(response.status===409?'The prepared Operations version changed. Return to Studio and reload the dataset.':'Operations business rules could not be saved.');
   setConfirmed(true);setRetryNonce(value=>value+1);setMessage('Operations field meanings and business answers saved. Recalculating analysis for this prepared version…');
  }catch(error){setMessage(error instanceof Error?error.message:'Unable to save Operations confirmations.');}
  finally{setConfirming(false);}
 }

 const outcomes=analysis?.outcomes??[];
 const ready=new Set(outcomes.filter(item=>item.status==='READY').map(item=>item.key));
 const operationsReady=ready.has('OPERATIONS_COMPLETED_TOTAL')&&ready.has('OPERATIONS_PRODUCTIVITY');
 const needsStudio=Boolean(message&&(/Return to Studio|review the current dataset/i.test(message)));
 const canRetry=Boolean(autoStart&&handoffDatasetId&&handoffVersionId&&confirmed&&!busy&&canAnalyze&&canCreate&&job&&(
  ['FAILED','CANCELLED'].includes(job.status)||
  job.status==='COMPLETED'&&!job.result?.viewId
 ));
 return <DashboardSetupFrame title="Operations dashboard" description="Analyze completed work, labor productivity, cycle time and quality only from confirmed operational meanings and the exact prepared dataset version." objective="Operations" currentStep={job?.result?.viewId?5:analysis?4:3} actions={<><a href={root}>My dashboards</a><button type="button" onClick={onExit} disabled={busy}>Return to Studio</button></>}>
  {autoStart&&handoffDatasetId&&handoffVersionId?<section className="av-card" aria-label="Operations field and rule confirmations" style={{padding:20,border:'1px solid #d6e1eb',borderRadius:12,marginTop:16}}>
   <h2>Confirm Operations fields and rules</h2>
   <p>These Operations-specific meanings and assumptions are confirmed here, after Studio hands over the prepared dataset version.</p>
   {confirmationLoading?<p role="status">Loading prepared Operations data…</p>:null}
   {datasetInfo?<>
    <h3>Column meanings</h3>
    {datasetInfo.suggestedMappings.map(mapping=><label key={mapping.sourceField} style={{display:'block',marginTop:10}}><strong>{mapping.sourceField}</strong><small style={{display:'block'}}>Suggested: {mapping.proposedConcept}</small><select aria-label={'Operations meaning of '+mapping.sourceField} value={fieldChoices[mapping.sourceField]??datasetInfo.confirmedMappings.find(item=>item.sourceField===mapping.sourceField)?.canonicalConcept??''} disabled={!canAnalyze||confirming||confirmationLoading} onChange={event=>setFieldChoices(current=>({...current,[mapping.sourceField]:event.target.value}))} style={{display:'block',width:'100%',padding:8,marginTop:4}}><option value="">Choose a meaning</option>{[...OPERATIONS_BASE_FIELD_CONCEPTS,...OPERATIONS_FIELD_CONCEPTS].map(concept=><option key={concept} value={concept}>{concept==='IGNORE'?'Do not use for business metrics':concept}</option>)}</select></label>)}
    <h3 style={{marginTop:20}}>Operations questions and suggested answers</h3>
    <p>Saved answers are preserved. The system does not guess reporting-period, time-basis or defect-count meaning when the prepared data cannot establish it.</p>
    {OPERATIONS_RULE_FIELDS.map(field=><div key={field.key} style={{display:'block',marginTop:12}}><label htmlFor={'operations-rule-'+field.key}>{field.label}</label><small style={{display:'block',color:'#526273'}}>{operationsQuestions.find(question=>question.key===field.key)?.detail}</small><select id={'operations-rule-'+field.key} aria-label={field.label} value={ruleChoices[field.key]??''} disabled={!canAnalyze||confirming||confirmationLoading} onChange={event=>{setRuleChoices(current=>({...current,[field.key]:event.target.value}));setAssumptions(current=>current.map(item=>item.key===field.key?{...item,value:event.target.value===''?'Unresolved':event.target.value==='true'?'Yes':'No',evidence:'Edited by you; save to apply this answer.',inferred:false}:item));}} style={{display:'block',width:'100%',padding:8,marginTop:4}}><option value="">Unresolved — needs confirmation</option>{field.choices.map(choice=><option key={choice} value={choice}>{choice==='true'?'Yes':'No'}</option>)}</select><small style={{display:'block',marginTop:4,color:'#526273'}}>{assumptions.find(item=>item.key===field.key)?.evidence??'No inference evidence recorded.'}</small></div>)}
    <button type="button" disabled={!canAnalyze||confirming||confirmationLoading||!datasetInfo} onClick={()=>void confirmDomainDetails()} style={{marginTop:18}}>{confirming?'Saving Operations confirmations…':confirmed?'Save answers and recalculate analysis':'Confirm Operations details and start analysis'}</button>
   </>:null}
  </section>:null}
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
   {needsStudio?<p><button type="button" onClick={onExit}>Return to Studio to select the current prepared version</button></p>:null}
   {canRetry?<p><button type="button" onClick={()=>{setMessage('Retrying Operations analysis for the same prepared dataset version…');setJob(null);setRetryNonce(value=>value+1);}}>Retry Operations analysis</button></p>:null}
  </section>
 </DashboardSetupFrame>;
}
