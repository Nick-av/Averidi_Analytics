'use client';

import {useEffect,useRef,useState} from 'react';
import {dashboardAuthenticatedFetch} from '../../lib/dashboard-authenticated-fetch';
import {customerErrorMessage} from '../../features/errors/customer-message';
import {useWorkspacePermission} from '../workspace/WorkspacePermissions';
import DashboardSetupFrame from '../studio/DashboardSetupFrame';
import DashboardPreparationProgress from '../studio/DashboardPreparationProgress';
import type {DashboardJourneyStage} from '../studio/dashboard-journey-contracts';
import {financeAutomaticDefaults} from '../../engines/finance/smart-defaults';
import {correctFinanceField,FINANCE_FIELD_ROLES,type FinanceFieldInterpretation,type FinanceFieldRole,type FinanceInterpretation} from '../../engines/finance/interpret';

type FinanceOutcome={key:string;label?:string;status:string;value?:number|null;reason?:string;evidence?:string[];warnings?:string[]};
type FinanceAnalysis={id:string;status:string;quality?:{status?:string};outcomes?:FinanceOutcome[]}|null;
type FinanceJob={id:string;status:string;progress?:number;result?:{viewId?:string;templateUnavailable?:boolean;requiredQuestionsUnanswered?:string[];upgradeRequired?:boolean;dashboardLimitReached?:boolean}}|null;
type FinanceDatasetInfo={id:string;latestVersionId:string|null;suggestedMappings:{sourceField:string;proposedConcept:string}[];confirmedMappings:{sourceField:string;canonicalConcept:string}[];metricRules:Record<string,unknown>|null;grainSuggestion:{kind:string;confidence:number;evidence:string[];confirmationRequired:true}|null};
const FINANCE_CONCEPTS=new Set(["RECORDED_REVENUE","REVENUE","GROSS","GROSS_REVENUE","NET_REVENUE","COST","COGS","OPERATING_EXPENSE","OTHER_COST","QUANTITY","ORDER","INVOICE","TRANSACTION","LINE_ITEM","CUSTOMER","PRODUCT","TIME","CATEGORY","GEOGRAPHY","STATUS","REFUND","DISCOUNT","RETURN_AMOUNT","RETURN_QUANTITY","TAX","SHIPPING","CURRENCY","IDENTIFIER","IGNORE"]);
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
 {key:'RECORDED_REVENUE',label:'Recorded revenue',meaning:'The source-reported revenue amount.'},
 {key:'GROSS_REVENUE',label:'Gross revenue',meaning:'Gross revenue supplied directly or safely derived.'},
 {key:'NET_REVENUE',label:'Net revenue',meaning:'Net revenue supplied directly by the source.'},
 {key:'DISCOUNTS',label:'Discounts',meaning:'Separately recorded discounts.'},
 {key:'REFUNDS',label:'Refunds',meaning:'Separately recorded refunds.'},
 {key:'RETURNS',label:'Returns',meaning:'Return amounts or quantities where available.'},
 {key:'TAX',label:'Tax',meaning:'Separately recorded tax.'},
 {key:'SHIPPING',label:'Shipping',meaning:'Separately recorded shipping and freight.'},
 {key:'COGS',label:'COGS',meaning:'Identifiable cost of goods sold.'},
 {key:'TOTAL_COST',label:'Total cost',meaning:'Recorded total cost or applicable cost categories.'},
 {key:'OPERATING_EXPENSES',label:'Operating expenses',meaning:'Identifiable operating expenses.'},
 {key:'GROSS_PROFIT',label:'Gross profit',meaning:'Matching revenue basis less COGS.'},
 {key:'GROSS_MARGIN',label:'Gross margin',meaning:'Gross profit divided by its matching revenue basis.'},
 {key:'OPERATING_PROFIT',label:'Operating profit',meaning:'Gross profit less identified operating expenses.'},
 {key:'PROFIT',label:'Profit using recorded costs',meaning:'Recorded revenue less recorded total cost; not mislabeled as gross profit.'}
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
 const [confirmationLoading,setConfirmationLoading]=useState(false);
 const [confirmed,setConfirmed]=useState(false);
  const [financeFields,setFinanceFields]=useState<FinanceFieldInterpretation[]>([]);
 const [savingFields,setSavingFields]=useState(false);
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
    if(!found||found.latestVersionId!==handoffVersionId)throw new Error('The handed-off Finance dataset version is no longer active. Return to Studio and select the current data.');
    const configKey=handoffDatasetId+':'+handoffVersionId;
    if(autoConfiguredVersion.current===configKey)return;
    autoConfiguredVersion.current=configKey;
    const interpretationResponse=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/finance-interpretation?versionId='+encodeURIComponent(handoffVersionId),{cache:'no-store'});
    if(!interpretationResponse.ok)throw new Error(interpretationResponse.status===409?'The prepared Finance version changed. Return to Studio and select the current version.':'Finance could not inspect the prepared data.');
    const interpretationBody=await interpretationResponse.json() as {interpretation:FinanceInterpretation};
    const interpretation=interpretationBody.interpretation;
    const interpreted=interpretation.fields;
    setFinanceFields(interpreted);
    const mappings=interpretation.autoConfirmedMappings.map(mapping=>({sourceField:mapping.sourceField,canonicalConcept:mapping.canonicalConcept,confirmationSource:'AUTO' as const}));
    const inferredRules=financeAutomaticDefaults(interpretation,handoffVersionId,found.metricRules??{});
    if(mappings.length){
     const fieldsResponse=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/confirm-fields',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'FINANCE',versionId:handoffVersionId,mappings})});
     if(!fieldsResponse.ok)throw new Error(fieldsResponse.status===409?'The prepared Finance version changed. Return to Studio and select the current version.':'Finance could not save Finance column meanings.');
    }
    const rulesResponse=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/confirm-metric-rules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'FINANCE',rules:inferredRules})});
    if(!rulesResponse.ok)throw new Error(rulesResponse.status===409?'The prepared Finance version changed. Return to Studio and select the current version.':'Finance could not save Finance calculation settings.');
    if(!mappings.length){setMessage('Finance found no unambiguous field mappings. Review the uncertain column meanings below.');return;}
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
  setMessage('Starting Finance analysis for the current data version…');

  async function readResponse(response:Response){
   const body=await response.json().catch(()=>({}));
   if(!response.ok){
    if(body.error==='CONFIRMATION_REQUIRED'){setConfirmed(false);throw Error('This current data needs its Finance field meanings and calculation assumptions confirmed here before analysis.');}
    throw Error(customerErrorMessage(typeof body.error==='string'?body.error:'',response.status,'analysis'));
   }
   return body;
  }

  async function poll(){
   try{
    const query=new URLSearchParams({versionId:versionId!});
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
      return;
     }
     if(result?.upgradeRequired){setMessage('Analysis completed, but this workspace needs the required dashboard access before a dashboard can be created.');return;}
     if(result?.dashboardLimitReached){setMessage('Analysis completed, but the workspace has reached its dashboard limit.');return;}
     if(body.analysis?.status!=='READY'){
      setMessage('Finance analysis is complete, but it did not produce a READY analysis. Review the analysis status before creating a dashboard.');
      return;
     }
     if(body.analysis?.quality?.status!=='PASS'){
      setMessage('Finance dashboard creation requires data quality checks to PASS. Review the source-data quality issues before continuing.');
      return;
     }
     const readyPrimaryMetrics=(body.analysis?.outcomes??[]).filter((item:FinanceOutcome)=>['REVENUE','COST','PROFIT'].includes(item.key)&&item.status==='READY'&&typeof item.value==='number'&&Number.isFinite(item.value));
     if(readyPrimaryMetrics.length<1){setMessage('Finance dashboard creation requires at least one supported primary metric: revenue, cost or gross profit.');return;}
     const datasetsResponse=await dashboardAuthenticatedFetch(api+'/datasets',{cache:'no-store'});
     if(!datasetsResponse.ok)throw new Error('Unable to load confirmed Finance rules before dashboard creation.');
     const datasetsBody=await datasetsResponse.json() as {datasets:FinanceDatasetInfo[]};
     const selectedDataset=datasetsBody.datasets.find(item=>item.id===datasetId);
     if(!selectedDataset||selectedDataset.latestVersionId!==versionId)throw new Error('The prepared Finance version changed. Return to Studio and select the current version.');
     const required=requiredFinanceQuestions(new Set(selectedDataset.confirmedMappings.map(mapping=>mapping.canonicalConcept)),(selectedDataset.metricRules??{}) as Record<string,unknown>);
     if(required.length){
      setJob(current=>current?{...current,result:{...current.result,requiredQuestionsUnanswered:required}}:current);
      const labels=required.map(key=>financeQuestions.find(question=>question.key===key)?.label??key);
      setMessage('Analysis is complete, but dashboard creation is waiting for required Finance answers: '+labels.join('; ')+'. Review the questions below, save your answers, and Finance will recalculate.');
      return;
     }
     const analysisId=typeof body.analysis?.id==='string'?body.analysis.id:null;
     if(!analysisId)throw new Error('Finance analysis completed without an analysis ID.');
     const generated=await dashboardAuthenticatedFetch(api+'/views/generate',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({datasetId,analysisId,template:'FINANCIAL'})
     });
     const generatedBody=await generated.json().catch(()=>({}));
     if(!generated.ok){
      if(generatedBody.error==='FINANCE_QUALITY_NOT_PASS'){
       setMessage('Finance dashboard creation requires data quality checks to PASS. Review the source-data quality issues before continuing.');
       return;
      }
      if(generatedBody.error==='FINANCE_QUESTIONS_REQUIRED'){
       setMessage('Dashboard creation is waiting for required Finance answers. Review the questions below, save your answers, and try again.');
       return;
      }
      if(generatedBody.error==='FINANCE_METRICS_NOT_READY'){
       setMessage('Finance dashboard creation requires at least one supported primary metric: revenue, cost or gross profit.');
       return;
      }
      throw new Error(customerErrorMessage(typeof generatedBody.error==='string'?generatedBody.error:'',generated.status,'analysis'));
     }
     const viewId=typeof generatedBody.view?.id==='string'?generatedBody.view.id:null;
     if(!viewId)throw new Error('Finance dashboard generation completed without returning a dashboard ID.');
     setJob(current=>current?{...current,result:{...current.result,viewId}}:current);
     if(deliveredView.current!==viewId){
      deliveredView.current=viewId;
      setMessage('Finance dashboard created successfully.');
      onCreatedRef.current(viewId);
     }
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
     body:JSON.stringify({versionId})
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


 useEffect(()=>{
  if(!autoStart||!confirmed||busy||job?.status!=='COMPLETED'||job.result?.viewId||!analysis||analysis.status!=='READY'||!handoffDatasetId||!handoffVersionId||!canAnalyze)return;
  const key=handoffDatasetId+':'+handoffVersionId;
  const rounds=autoSuggestionRounds.current.get(key)??0;
  if(rounds>=3)return;
  let active=true;
  (async()=>{
   try{
    const response=await dashboardAuthenticatedFetch(api+'/datasets',{cache:'no-store'});
    if(!response.ok)throw new Error('Unable to reload Finance rules for automatic suggestions.');
    const body=await response.json() as {datasets:FinanceDatasetInfo[]};
    const dataset=body.datasets.find(item=>item.id===handoffDatasetId);
    if(!dataset||dataset.latestVersionId!==handoffVersionId)throw new Error('The prepared Finance version changed. Return to Studio and select the current version.');
    const mappings=new Set(dataset.confirmedMappings.map(item=>item.canonicalConcept));
    const rules=dataset.metricRules??{};
    const revenueField=dataset.confirmedMappings.find(item=>item.canonicalConcept==='REVENUE')?.sourceField;
    const costField=dataset.confirmedMappings.find(item=>item.canonicalConcept==='COST')?.sourceField;
    const suggestion=suggestfinanceAnswers(rules,{grainSuggestion:dataset.grainSuggestion,revenueField,costField});
    const required=new Set(requiredFinanceQuestions(mappings,rules));
    const inferred=Object.fromEntries(Object.entries(suggestion.answers).filter(([key,value])=>value!==null&&!financeAnswerIsResolved(key as keyof FinanceAnswers,value)?false:suggestion.assumptions.some(item=>item.key===key&&item.inferred)));
    const eligible=Object.fromEntries(Object.entries(inferred).filter(([key,value])=>required.has(key)&&!financeAnswerIsResolved(key as keyof FinanceAnswers,rules[key])&&financeAnswerIsResolved(key as keyof FinanceAnswers,value)));
    if(!Object.keys(eligible).length)return;
    autoSuggestionRounds.current.set(key,rounds+1);
    setFinanceAnswers(current=>({...current,...eligible}));
    setFinanceAssumptions(current=>[...current.filter(item=>!Object.keys(eligible).includes(item.key)),...suggestion.assumptions.filter(item=>Object.keys(eligible).includes(item.key))]);
    const saved=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/confirm-metric-rules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'FINANCE',rules:{...rules,...eligible,versionId:handoffVersionId}})});
    if(!saved.ok)throw new Error('Finance could not save automatic suggestions for this current data.');
    if(!active)return;
    setConfirmed(false);setJob(null);setAnalysis(null);setRetryNonce(value=>value+1);setConfirmed(true);
    setMessage('Finance applied evidence-backed suggestions and is recalculating the same current data.');
   }catch(error){if(active)setMessage(error instanceof Error?error.message:'Unable to apply Finance suggestions.');}
  })();
  return()=>{active=false;};
 },[api,autoStart,analysis,busy,canAnalyze,confirmed,handoffDatasetId,handoffVersionId,job]);

 const outcomes=analysis?.outcomes??[];
 const primaryReady=outcomes.some(item=>['RECORDED_REVENUE','GROSS_REVENUE','NET_REVENUE','TOTAL_COST','COGS','PROFIT'].includes(item.key)&&item.status==='READY'&&typeof item.value==='number'&&Number.isFinite(item.value));
 const financeReady=primaryReady;
 return <DashboardSetupFrame title="Finance dashboard" description="Finance interprets prepared data automatically and reports each supported financial measure independently." objective="Finance" journeyStage={job?.result?.viewId?'DASHBOARD_READY':analysis?'DASHBOARD_GENERATION':busy||confirmed||analysis?'DASHBOARD_GENERATION':'DOMAIN_CONFIRMATION'} actions={<>
  <DashboardPreparationProgress
   upload={{status:'complete',detail:'Your data is ready.'}}
   validation={{status:autoStart&&handoffDatasetId&&handoffVersionId?'complete':'waiting',detail:autoStart&&handoffDatasetId&&handoffVersionId?'Your data has passed Studio checks.':'Waiting for data from Studio.'}}
   preparation={{status:datasetInfo?'complete':'waiting',detail:datasetInfo?'Studio has finished preparing your data.':'Starts when your data is ready.'}}
   calculation={{status:busy?'active':analysis?.status==='READY'?'complete':analysis?'attention':confirmed?'active':'waiting',detail:busy?'Calculating your available results…':analysis?'Your results are ready.':confirmed?'Starting calculations…':'Starts after automatic interpretation.'}}}
   generation={{status:job?.result?.viewId?'complete':job?.status==='FAILED'||job?.status==='CANCELLED'?'attention':analysis?.status==='READY'?'active':'waiting',detail:job?.result?.viewId?'Your Finance dashboard is ready.':job?.status==='FAILED'||job?.status==='CANCELLED'?'Dashboard creation needs attention.':analysis?.status==='READY'?'Preparing your dashboard from the available results.':'Starts after the required details are confirmed.'}}
  />
<a href={root}>My dashboards</a><button type="button" onClick={onExit} disabled={busy}>Choose a different objective</button></>}>
  {autoStart&&handoffDatasetId&&handoffVersionId&&!confirmed?<section className="av-card" aria-label="Automatic Finance interpretation" style={{padding:20,border:'1px solid #d6e1eb',borderRadius:12,marginTop:16}}><h2>Interpreting your data</h2><p>We’re examining prepared rows, financial fields, document relationships and currency evidence.</p>{confirmationLoading?<p role="status">Inspecting prepared data and saving inferred meanings…</p>:null}</section>:null}
  <section className="av-card" aria-live="polite" aria-label="Finance preparation status" style={{padding:20,border:'1px solid #d6e1eb',borderRadius:12,marginTop:16}}>
   <h2>Your Finance dashboard</h2>
   <p>Your data was added and prepared in Studio. Finance identifies supported measures directly from prepared data. Only ambiguous field meanings need review.</p>
   {!autoStart||!handoffDatasetId||!handoffVersionId?<p role="status">Go back to Studio to add and prepare your data before continuing.</p>:null}
   {!canAnalyze||!canCreate?<p role="alert">Your workspace role does not allow analysis or dashboard creation. Ask a workspace owner to grant the required access.</p>:null}
   {busy?<p role="status">{message||'Preparing Finance dashboard…'}</p>:message?<p role="status">{message}</p>:null}
   {financeFields.length?<section aria-label="Column meanings"><h3>Column meanings</h3><p>Finance identifies fields independently. Clear matches are selected automatically. Review any uncertain column meanings before continuing.</p>{financeFields.map(field=><div key={field.sourceField} style={{display:'grid',gap:6,margin:'10px 0'}}><label htmlFor={'finance-field-'+field.sourceField}><strong>{field.sourceField}</strong> — match certainty {Math.round(field.confidence*100)}%{field.ambiguous?' · ambiguous':''}{field.confirmed?' · confirmed':' · confirmation required'}</label><select id={'finance-field-'+field.sourceField} value={field.role??''} disabled={savingFields||busy} onChange={event=>setFinanceFields(current=>correctFinanceField(current,field.sourceField,(event.target.value||null) as FinanceFieldRole|null))}><option value="">Choose a meaning or do not use this column</option>{FINANCE_FIELD_ROLES.map(role=><option key={role} value={role}>{role.replaceAll('_',' ')}</option>)}</select><small>{field.evidence.join(' ')||'No Finance-specific field-name evidence.'}{field.alternatives.length?' Alternatives: '+field.alternatives.join(', '):''}</small></div>)}<button type="button" disabled={savingFields||busy||!canAnalyze||!handoffDatasetId||!handoffVersionId||!financeFields.some(field=>field.role)} onClick={async()=>{setSavingFields(true);setMessage('Saving Finance field interpretations…');try{const mappings=financeFields.filter(field=>field.role&&FINANCE_CONCEPTS.has(field.role)).map(field=>({sourceField:field.sourceField,canonicalConcept:field.role!}));if(!mappings.length)throw new Error('Select at least one Finance field interpretation.');const response=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId!)+'/confirm-fields',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'FINANCE',versionId:handoffVersionId,mappings})});if(!response.ok)throw new Error('Finance could not save these field interpretations. Verify the current data and selected concepts.');const interpretationResponse=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId!)+'/finance-interpretation?versionId='+encodeURIComponent(handoffVersionId!),{cache:'no-store'});if(!interpretationResponse.ok)throw new Error('Finance could not refresh its interpretation for the current prepared version.');const interpretationBody=await interpretationResponse.json() as {interpretation:FinanceInterpretation};const defaults=financeAutomaticDefaults(interpretationBody.interpretation,handoffVersionId!,{});const rulesResponse=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId!)+'/confirm-metric-rules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'FINANCE',rules:defaults})});if(!rulesResponse.ok)throw new Error('Finance could not save its version-bound automatic configuration.');setConfirmed(false);setJob(null);setAnalysis(null);setRetryNonce(value=>value+1);setConfirmed(true);setMessage('Finance field interpretations saved. Recalculating with Finance-owned mappings.');}catch(error){setMessage(error instanceof Error?error.message:'Unable to save Finance field interpretations.');}finally{setSavingFields(false);}}}>Save Finance field interpretations</button></section>:null}
   {analysis?<section aria-label="Your available Finance results"><h3>Your available Finance results</h3><p>{financeReady?'Data quality checks passed and at least one primary financial metric is ready for template eligibility.':'A Finance dashboard needs at least one supported total: revenue, costs or gross profit. Results that cannot be supported by confirmed data stay unavailable.'}</p><ul>{FINANCIAL_METRICS.map(metric=>{const outcome=outcomes.find(item=>item.key===metric.key);return <li key={metric.key}><strong>{metric.label}:</strong> {outcome?.status==='READY'&&typeof outcome.value==='number'?outcome.value.toLocaleString():outcome?.reason??outcome?.status??'Not available for this current data'}<p>{metric.meaning}</p>{outcome?.evidence?.length?<p>Evidence: {outcome.evidence.join(' ')}</p>:null}{outcome?.warnings?.length?<p role="status">Warnings: {outcome.warnings.join(' ')}</p>:null}</li>;})}</ul></section>:null}
   <details><summary>How results are calculated</summary><ul><li>Field meanings and suggestions about what each row represents are inferred from the prepared data and its profile.</li><li>Financial rules are inferred only when the source provides recognizable evidence; unknown treatments are not silently assumed.</li><li>Metrics that need information the file does not establish are marked unavailable with an explanation.</li><li>Gross profit and gross margin are shown only when revenue and cost inputs support those calculations.</li></ul></details>
   {started&&confirmed&&job?.status==='COMPLETED'&&!job.result?.viewId&&canAnalyze?<button type="button" disabled={busy} onClick={()=>{setJob(null);setAnalysis(null);setMessage('Retrying Finance analysis for the same current data…');setRetryNonce(value=>value+1);}}>Retry Finance analysis</button>:null}
  </section>
 </DashboardSetupFrame>;
}
