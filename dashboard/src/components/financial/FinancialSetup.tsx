'use client';

import {useEffect,useRef,useState} from 'react';
import {dashboardAuthenticatedFetch} from '../../lib/dashboard-authenticated-fetch';
import {customerErrorMessage} from '../../features/errors/customer-message';
import {useWorkspacePermission} from '../workspace/WorkspacePermissions';
import DashboardSetupFrame from '../studio/DashboardSetupFrame';
import DashboardPreparationProgress from '../studio/DashboardPreparationProgress';
import type {DashboardJourneyStage} from '../studio/dashboard-journey-contracts';
import {financeQuestions,financeAnswerIsResolved,requiredFinanceQuestions,type FinanceAnswers,type FinanceAssumption} from '../../engines/finance/questions';
import {suggestfinanceAnswers} from '../../engines/finance/smart-defaults';
import {identifyFinanceFields,correctFinanceField,FINANCE_FIELD_ROLES,FINANCE_AUTO_CONFIRM_THRESHOLD,type FinanceFieldInterpretation,type FinanceFieldRole} from '../../engines/finance/interpret';

type FinanceOutcome={key:string;label?:string;status:string;value?:number|null;reason?:string;evidence?:string[];warnings?:string[]};
type FinanceAnalysis={id:string;status:string;quality?:{status?:string};outcomes?:FinanceOutcome[]}|null;
type FinanceJob={id:string;status:string;progress?:number;result?:{viewId?:string;templateUnavailable?:boolean;requiredQuestionsUnanswered?:string[];upgradeRequired?:boolean;dashboardLimitReached?:boolean}}|null;
type FinanceDatasetInfo={id:string;latestVersionId:string|null;suggestedMappings:{sourceField:string;proposedConcept:string}[];confirmedMappings:{sourceField:string;canonicalConcept:string}[];metricRules:Record<string,unknown>|null;grainSuggestion:{kind:string;confidence:number;evidence:string[];confirmationRequired:true}|null};
const FINANCE_CONCEPTS=new Set(["REVENUE","GROSS","COST","QUANTITY","ORDER","INVOICE","LINE_ITEM","CUSTOMER","PRODUCT","TIME","CATEGORY","GEOGRAPHY","STATUS","REFUND","DISCOUNT","RETURN_QUANTITY","TAX","SHIPPING","CURRENCY","IDENTIFIER","IGNORE"]);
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
 const [confirmationLoading,setConfirmationLoading]=useState(false);
 const [confirmed,setConfirmed]=useState(false);
 const [financeAnswers,setFinanceAnswers]=useState<FinanceAnswers>({});
 const [financeCurrency,setFinanceCurrency]=useState('');
 const [financeCurrencyMode,setFinanceCurrencyMode]=useState<'SINGLE'|'MULTI'|'UNSPECIFIED'>('UNSPECIFIED');
 const [financeFields,setFinanceFields]=useState<FinanceFieldInterpretation[]>([]);
 const [savingFields,setSavingFields]=useState(false);
 const [financeAssumptions,setFinanceAssumptions]=useState<FinanceAssumption[]>([]);
 const [savingAnswers,setSavingAnswers]=useState(false);
 const autoConfiguredVersion=useRef<string|null>(null);
 const deliveredView=useRef<string|null>(null);
 const autoSuggestionRounds=useRef<Map<string,number>>(new Map());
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
    const configKey=handoffDatasetId+':'+handoffVersionId;
    if(autoConfiguredVersion.current===configKey)return;
    autoConfiguredVersion.current=configKey;
    const interpreted=identifyFinanceFields(found.suggestedMappings.map(mapping=>mapping.sourceField),found.confirmedMappings);
    setFinanceFields(interpreted);
    const mappings=interpreted.flatMap(field=>field.role&&FINANCE_CONCEPTS.has(field.role)&&(field.confirmed||field.confidence>=FINANCE_AUTO_CONFIRM_THRESHOLD&&!field.ambiguous)?[{sourceField:field.sourceField,canonicalConcept:field.role}]:[]);
    const suggestedGrain=found.grainSuggestion?.kind??'';
    const grain=found.grainSuggestion&&found.grainSuggestion.confidence>=0.8&&ROW_GRAINS.has(suggestedGrain)&&suggestedGrain!=='UNDETERMINED'?suggestedGrain:'RECORD';
    const previous=found.metricRules??{};
    setFinanceCurrency(typeof previous.currency==='string'?previous.currency:'');
    setFinanceCurrencyMode(previous.currencyMode==='SINGLE'||previous.currencyMode==='MULTI'?previous.currencyMode:'UNSPECIFIED');
    const inferredCurrency=previous.currencyMode==='SINGLE'&&typeof previous.currency==='string'&&/^[A-Z]{3}$/.test(previous.currency)?previous.currency:null;
    const suggestion=suggestfinanceAnswers(previous,{grainSuggestion:found.grainSuggestion,revenueField:(mappings.find(item=>item.canonicalConcept==='REVENUE')??mappings.find(item=>item.canonicalConcept==='GROSS'))?.sourceField,costField:mappings.find(item=>item.canonicalConcept==='COST')?.sourceField,interpretations:interpreted});
    const inferredAnswers=suggestion.answers;
    const inferredRules={
      versionId:handoffVersionId,grain:(inferredAnswers.grain as string)||grain,currency:inferredCurrency,currencyMode:previous.currencyMode==='MULTI'?'MULTI':inferredCurrency?'SINGLE':'UNSPECIFIED',
      revenueBasis:inferredAnswers.revenueBasis==='NET'||inferredAnswers.revenueBasis==='GROSS'?inferredAnswers.revenueBasis:'UNKNOWN',
      costBasis:inferredAnswers.costBasis==='COGS'?'COGS':'UNKNOWN',
      refundsIncluded:typeof inferredAnswers.refundsIncluded==='boolean'?inferredAnswers.refundsIncluded:null,
      discountsIncluded:typeof inferredAnswers.discountsIncluded==='boolean'?inferredAnswers.discountsIncluded:null,
      taxIncluded:typeof inferredAnswers.taxIncluded==='boolean'?inferredAnswers.taxIncluded:null,
      shippingIncluded:typeof inferredAnswers.shippingIncluded==='boolean'?inferredAnswers.shippingIncluded:null,
      cancellationTreatment:['ALREADY_EXCLUDED','EXCLUDE_ROWS'].includes(String(inferredAnswers.cancellationTreatment))?inferredAnswers.cancellationTreatment:'UNKNOWN',
      returnTreatment:['ALREADY_NETTED','DEDUCT_RETURNED_UNITS'].includes(String(inferredAnswers.returnTreatment))?inferredAnswers.returnTreatment:'UNKNOWN',
      rowAmountsConfirmed:typeof inferredAnswers.rowAmountsConfirmed==='boolean'?inferredAnswers.rowAmountsConfirmed:undefined,
      ...(previous.units&&typeof previous.units==='object'?{units:previous.units}:{}),
      ...(typeof previous.timezone==='string'&&previous.timezone.trim()?{timezone:previous.timezone.trim()}:{})
    };
    setFinanceAnswers(inferredAnswers);
    setFinanceAssumptions(suggestion.assumptions);
    if(mappings.length){
     const fieldsResponse=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/confirm-fields',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'FINANCE',versionId:handoffVersionId,mappings})});
     if(!fieldsResponse.ok)throw new Error(fieldsResponse.status===409?'The prepared Finance version changed. Return to Studio and select the current version.':'Finance could not save Finance-interpreted field meanings.');
    }
    const rulesResponse=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/confirm-metric-rules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'FINANCE',rules:inferredRules})});
    if(!rulesResponse.ok)throw new Error(rulesResponse.status===409?'The prepared Finance version changed. Return to Studio and select the current version.':'Finance could not save inferred calculation rules.');
    if(!mappings.length){setMessage('Finance needs field interpretation review. Correct or confirm the unresolved Finance fields below before analysis.');return;}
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
    if(!saved.ok)throw new Error('Finance could not save automatic suggestions for this prepared version.');
    if(!active)return;
    setConfirmed(false);setJob(null);setAnalysis(null);setRetryNonce(value=>value+1);setConfirmed(true);
    setMessage('Finance applied evidence-backed suggestions and is recalculating the same prepared version.');
   }catch(error){if(active)setMessage(error instanceof Error?error.message:'Unable to apply Finance suggestions.');}
  })();
  return()=>{active=false;};
 },[api,autoStart,analysis,busy,canAnalyze,confirmed,handoffDatasetId,handoffVersionId,job]);

 const outcomes=analysis?.outcomes??[];
 const ready=new Set(outcomes.filter(item=>item.status==='READY').map(item=>item.key));
 const primaryReady=outcomes.filter(item=>['REVENUE','COST','PROFIT'].includes(item.key)&&item.status==='READY'&&typeof item.value==='number'&&Number.isFinite(item.value));
 const financeReady=primaryReady.length>=1&&analysis?.quality?.status==='PASS';
 const requiredFinanceKeys=new Set<string>(job?.result?.requiredQuestionsUnanswered??[]);
 if(ready.has('REVENUE')&&!financeAnswerIsResolved('revenueBasis',financeAnswers.revenueBasis))requiredFinanceKeys.add('revenueBasis');
 if(ready.has('COST')&&!financeAnswerIsResolved('costBasis',financeAnswers.costBasis))requiredFinanceKeys.add('costBasis');
 if(['RECORD','ORDER','INVOICE'].includes(String(financeAnswers.grain??'RECORD'))&&financeAnswers.rowAmountsConfirmed!==true)requiredFinanceKeys.add('rowAmountsConfirmed');
 return <DashboardSetupFrame title="Finance dashboard" description="Add your data in Studio, confirm any finance details that need your input, and create your Finance dashboard." objective="Finance" journeyStage={job?.result?.viewId?'DASHBOARD_READY':busy||confirmed||analysis?'DASHBOARD_GENERATION':'DOMAIN_CONFIRMATION'} actions={<>
  <DashboardPreparationProgress
   validation={{status:confirmationLoading?'active':datasetInfo?'complete':'waiting',detail:confirmationLoading?'Checking your data…':datasetInfo?'Your data is ready for dashboard setup.':'Waiting for data from Studio.'}}
   preparation={{status:datasetInfo?'complete':'waiting',detail:datasetInfo?'Studio has finished preparing your data.':'Starts when your data is ready.'}}
   calculation={{status:busy?'active':analysis?'complete':confirmed?'active':'waiting',detail:busy?'Calculating your available results…':analysis?'Your results are ready.':confirmed?'Starting calculations…':'Starts after the required details are confirmed.'}}}
   generation={{status:job?.result?.viewId?'complete':job?.status==='FAILED'||job?.status==='CANCELLED'?'attention':analysis?.status==='READY'?'active':'waiting',detail:job?.result?.viewId?'Your Finance dashboard is ready.':job?.status==='FAILED'||job?.status==='CANCELLED'?'Dashboard creation needs attention.':analysis?.status==='READY'?'Preparing your dashboard from the available results.':'Starts after the required details are confirmed.'}}
  />
<a href={root}>My dashboards</a><button type="button" onClick={onExit} disabled={busy}>Return to Studio</button></>}>
  {autoStart&&handoffDatasetId&&handoffVersionId&&!confirmed?<section className="av-card" aria-label="Automatic Finance interpretation" style={{padding:20,border:'1px solid #d6e1eb',borderRadius:12,marginTop:16}}><h2>Interpreting your data</h2><p>Finance is identifying field meanings and deriving calculation rules from the prepared dataset. It will request confirmation only when field meaning or a financial treatment is not established by the available evidence. Metrics that cannot be established reliably will be marked unavailable with an explanation.</p>{confirmationLoading?<p role="status">Inspecting prepared data and saving inferred meanings…</p>:null}</section>:null}
  <section className="av-card" aria-live="polite" aria-label="Finance preparation status" style={{padding:20,border:'1px solid #d6e1eb',borderRadius:12,marginTop:16}}>
   <h2>Your Finance dashboard</h2>
   <p>Your data was added and prepared in Studio. This step confirms the finance details needed to build your dashboard.</p>
   {!autoStart||!handoffDatasetId||!handoffVersionId?<p role="status">Go back to Studio to add and prepare your data before continuing.</p>:null}
   {!canAnalyze||!canCreate?<p role="alert">Your workspace role does not allow analysis or dashboard creation. Ask a workspace owner to grant the required access.</p>:null}
   {busy?<p role="status">{message||'Preparing Finance dashboard…'}</p>:message?<p role="status">{message}</p>:null}
   {job?<p>Dashboard progress: <strong>{job.status}</strong>{typeof job.progress==='number'?' · '+job.progress+'%':''}</p>:null}
   {financeFields.length?<section aria-label="Finance field interpretation"><h3>Finance field interpretation</h3><p>Finance identifies fields independently. Only exact, unambiguous matches are accepted automatically. Review uncertain fields and correct their meaning before analysis.</p>{financeFields.map(field=><div key={field.sourceField} style={{display:'grid',gap:6,margin:'10px 0'}}><label htmlFor={'finance-field-'+field.sourceField}><strong>{field.sourceField}</strong> — match certainty {Math.round(field.confidence*100)}%{field.ambiguous?' · ambiguous':''}{field.confirmed?' · confirmed':' · confirmation required'}</label><select id={'finance-field-'+field.sourceField} value={field.role??''} disabled={savingFields||busy} onChange={event=>setFinanceFields(current=>correctFinanceField(current,field.sourceField,(event.target.value||null) as FinanceFieldRole|null))}><option value="">Choose a meaning or do not use this column</option>{FINANCE_FIELD_ROLES.map(role=><option key={role} value={role}>{role.replaceAll('_',' ')}</option>)}</select><small>{field.evidence.join(' ')||'No Finance-specific field-name evidence.'}{field.alternatives.length?' Alternatives: '+field.alternatives.join(', '):''}</small></div>)}<button type="button" disabled={savingFields||busy||!canAnalyze||!handoffDatasetId||!handoffVersionId||!financeFields.some(field=>field.role)} onClick={async()=>{setSavingFields(true);setMessage('Saving Finance field interpretations…');try{const mappings=financeFields.filter(field=>field.role&&FINANCE_CONCEPTS.has(field.role)).map(field=>({sourceField:field.sourceField,canonicalConcept:field.role!}));if(!mappings.length)throw new Error('Select at least one Finance field interpretation.');const response=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId!)+'/confirm-fields',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'FINANCE',versionId:handoffVersionId,mappings})});if(!response.ok)throw new Error('Finance could not save these field interpretations. Verify the prepared version and selected concepts.');setFinanceAnswers({});setFinanceAssumptions([]);setFinanceCurrency('');setFinanceCurrencyMode('UNSPECIFIED');setConfirmed(false);setJob(null);setAnalysis(null);setRetryNonce(value=>value+1);setConfirmed(true);setMessage('Finance field interpretations saved. Recalculating with Finance-owned mappings.');}catch(error){setMessage(error instanceof Error?error.message:'Unable to save Finance field interpretations.');}finally{setSavingFields(false);}}}>Save Finance field interpretations</button></section>:null}
   {analysis?<p>Results status: <strong>{analysis.status}</strong>{analysis.quality?.status?' · data quality: '+analysis.quality.status:''}</p>:null}
   {analysis?<section aria-label="Your available Finance results"><h3>Your available Finance results</h3><p>{financeReady?'Data quality checks passed and at least one primary financial metric is ready for template eligibility.':'The Finance template requires data quality checks to PASS and at least one supported primary metric: revenue, cost or gross profit. Metrics that cannot be governed from confirmed source data remain unavailable.'}</p><ul>{FINANCIAL_METRICS.map(metric=>{const outcome=outcomes.find(item=>item.key===metric.key);return <li key={metric.key}><strong>{metric.label}:</strong> {outcome?.status==='READY'&&typeof outcome.value==='number'?outcome.value.toLocaleString():outcome?.reason??outcome?.status??'Not available for this prepared version'}<p>{metric.meaning}</p>{outcome?.evidence?.length?<p>Evidence: {outcome.evidence.join(' ')}</p>:null}{outcome?.warnings?.length?<p role="status">Warnings: {outcome.warnings.join(' ')}</p>:null}</li>;})}</ul></section>:null}
   <details open aria-label="Finance questions and assumptions"><summary>Review Finance questions and automatic answers</summary>
    <p>Finance answers questions from saved rules and supported evidence. Existing answers are preserved. Unknown business decisions remain unresolved; edit any answer below and save to recalculate.</p>
    <div style={{margin:'16px 0'}}><label htmlFor="finance-currency-mode"><strong>Reporting currency</strong></label><p>Finance does not combine different currencies. Confirm one currency for this dataset; multi-currency data stays unavailable until it is separated or converted using a confirmed process.</p><select id="finance-currency-mode" value={financeCurrencyMode} disabled={savingAnswers||busy} onChange={event=>setFinanceCurrencyMode(event.target.value as 'SINGLE'|'MULTI'|'UNSPECIFIED')}><option value="UNSPECIFIED">Unconfirmed</option><option value="SINGLE">One reporting currency</option><option value="MULTI">Multiple currencies</option></select>{financeCurrencyMode==='SINGLE'?<div><label htmlFor="finance-currency-code">Three-letter currency code</label><input id="finance-currency-code" value={financeCurrency} maxLength={3} autoCapitalize="characters" disabled={savingAnswers||busy} onChange={event=>setFinanceCurrency(event.target.value.toUpperCase().replace(/[^A-Z]/g,''))} placeholder="USD"/></div>:null}</div>
    {financeQuestions.map(question=><div key={question.key} style={{margin:'16px 0'}}>
     <label htmlFor={'finance-rule-'+question.key}><strong>{question.label}</strong>{requiredFinanceKeys.has(question.key)?<strong> — Required for dashboard creation</strong>:null}</label>
     <p>{question.detail}</p>
     {question.kind==='choice'?<select id={'finance-rule-'+question.key} value={String(financeAnswers[question.key]??'')} disabled={savingAnswers||busy} onChange={event=>{setFinanceAnswers(current=>({...current,[question.key]:event.target.value||null}));setFinanceAssumptions(current=>{const next:FinanceAssumption={key:question.key,label:question.label,value:question.options?.find(option=>option.value===event.target.value)?.label??'Unknown',evidence:'Edited by you; save to apply this answer.',inferred:false};return current.some(item=>item.key===question.key)?current.map(item=>item.key===question.key?next:item):[...current,next];});}}><option value="">Unresolved</option>{(question.options??[]).map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select>:<select id={'finance-rule-'+question.key} value={financeAnswers[question.key]===true?'true':financeAnswers[question.key]===false?'false':''} disabled={savingAnswers||busy} onChange={event=>{setFinanceAnswers(current=>({...current,[question.key]:event.target.value===''?null:event.target.value==='true'}));setFinanceAssumptions(current=>{const next:FinanceAssumption={key:question.key,label:question.label,value:event.target.value===''?'Unknown':event.target.value==='true'?'Yes':'No',evidence:'Edited by you; save to apply this answer.',inferred:false};return current.some(item=>item.key===question.key)?current.map(item=>item.key===question.key?next:item):[...current,next];});}}><option value="">Unknown — needs evidence or review</option><option value="true">Yes</option><option value="false">No</option></select>}
     <p><small>{financeAssumptions.find(item=>item.key===question.key)?.evidence??'No inference evidence recorded.'}</small></p>
    </div>)}
    <button type="button" disabled={savingAnswers||busy||!canAnalyze||!handoffDatasetId||!handoffVersionId} onClick={async()=>{setSavingAnswers(true);setMessage('Saving Finance answers and recalculating…');try{const datasetsResponse=await dashboardAuthenticatedFetch(api+'/datasets',{cache:'no-store'});if(!datasetsResponse.ok)throw new Error('Unable to reload saved Finance rules before updating answers.');const datasetsBody=await datasetsResponse.json() as {datasets:FinanceDatasetInfo[]};const savedRules=datasetsBody.datasets.find(item=>item.id===handoffDatasetId)?.metricRules??{};const currencyMode=financeCurrencyMode;const currency=currencyMode==='SINGLE'?financeCurrency.trim().toUpperCase():null;if(currencyMode==='SINGLE'&&!/^[A-Z]{3}$/.test(currency??''))throw new Error('Enter a three-letter reporting currency code.');const response=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId!)+'/confirm-metric-rules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'FINANCE',rules:{...savedRules,versionId:handoffVersionId,currencyMode,currency,grain:financeAnswers.grain??'RECORD',revenueBasis:financeAnswers.revenueBasis==='NET'||financeAnswers.revenueBasis==='GROSS'?financeAnswers.revenueBasis:'UNKNOWN',costBasis:financeAnswers.costBasis==='COGS'?'COGS':'UNKNOWN',refundsIncluded:typeof financeAnswers.refundsIncluded==='boolean'?financeAnswers.refundsIncluded:null,discountsIncluded:typeof financeAnswers.discountsIncluded==='boolean'?financeAnswers.discountsIncluded:null,taxIncluded:typeof financeAnswers.taxIncluded==='boolean'?financeAnswers.taxIncluded:null,shippingIncluded:typeof financeAnswers.shippingIncluded==='boolean'?financeAnswers.shippingIncluded:null,cancellationTreatment:['ALREADY_EXCLUDED','EXCLUDE_ROWS'].includes(String(financeAnswers.cancellationTreatment))?financeAnswers.cancellationTreatment:'UNKNOWN',returnTreatment:['ALREADY_NETTED','DEDUCT_RETURNED_UNITS'].includes(String(financeAnswers.returnTreatment))?financeAnswers.returnTreatment:'UNKNOWN',rowAmountsConfirmed:typeof financeAnswers.rowAmountsConfirmed==='boolean'?financeAnswers.rowAmountsConfirmed:undefined}})});if(!response.ok)throw new Error('Finance could not save these answers. Review the current prepared version and try again.');setConfirmed(false);setJob(null);setAnalysis(null);setRetryNonce(value=>value+1);setConfirmed(true);setMessage('Finance answers saved. Recalculating against the same prepared version.');}catch(error){setMessage(error instanceof Error?error.message:'Unable to save Finance answers.');}finally{setSavingAnswers(false);}}}>Save answers and recalculate</button>
   </details>
   <details><summary>How Finance derives results</summary><ul><li>Field meanings and row-grain suggestions are inferred from the prepared data and its profile.</li><li>Financial rules are inferred only when the source provides recognizable evidence; unknown treatments are not silently assumed.</li><li>Metrics that need information the file does not establish are marked unavailable with an explanation.</li><li>Gross profit and gross margin are shown only when revenue and cost inputs support those calculations.</li></ul></details>
   {started&&confirmed&&job?.status==='COMPLETED'&&!job.result?.viewId&&canAnalyze?<button type="button" disabled={busy} onClick={()=>{setJob(null);setAnalysis(null);setMessage('Retrying Finance analysis for the same prepared version…');setRetryNonce(value=>value+1);}}>Retry Finance analysis</button>:null}
  </section>
 </DashboardSetupFrame>;
}
