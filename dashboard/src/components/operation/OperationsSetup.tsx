'use client';

import {useEffect,useRef,useState} from 'react';
import {dashboardAuthenticatedFetch} from '../../lib/dashboard-authenticated-fetch';
import {customerErrorMessage} from '../../features/errors/customer-message';
import {useWorkspacePermission} from '../workspace/WorkspacePermissions';
import DashboardSetupFrame from '../studio/DashboardSetupFrame';
import DashboardPreparationProgress from '../studio/DashboardPreparationProgress';
import type {DashboardJourneyStage} from '../studio/dashboard-journey-contracts';
import {OPERATIONS_FIELD_CONCEPTS,OPERATIONS_BASE_FIELD_CONCEPTS,OPERATIONS_METRICS} from '../../engines/operation/contracts';
import {OPERATIONS_RULE_FIELDS,operationsQuestions,operationsQuestionFieldContext,operationsQuestionIsApplicable,type OperationsAssumption} from '../../engines/operation/questions';
import {suggestoperationsAnswers} from '../../engines/operation/smart-defaults';
import {operationsMappingConfirmationSource,type OperationsConcept} from '../../engines/operation/interpret';

type OperationsOutcome={key:string;label?:string;status:string;value?:number|null;reason?:string};
type OperationsAnalysis={id:string;status:string;quality?:{status?:string};outcomes?:OperationsOutcome[]}|null;
type OperationsJob={id:string;status:string;progress?:number;result?:{viewId?:string;templateUnavailable?:boolean;requiredQuestionsUnanswered?:string[];optionalQuestionsUnanswered?:string[];upgradeRequired?:boolean;dashboardLimitReached?:boolean}}|null;
type OperationsStructureSummary={rowGrain:{level:'LINE_ITEM'|'ORDER'|'RECORD'|'UNKNOWN';keyField:string|null;evidence:string};populationEvidence:{workforceFields:string[];workScopeFields:string[];inspectionFields:string[]}};
type OperationsDatasetInfo={id:string;latestVersionId:string|null;suggestedMappings:{sourceField:string;proposedConcept:string;confidence:number;evidence:string;confirmationStatus:'AUTO_CONFIRMED'|'USER_CONFIRMED'|'NEEDS_CONFIRMATION';alternatives:{concept:string;confidence:number;evidence:string}[];ambiguous:boolean}[];confirmedMappings:{sourceField:string;canonicalConcept:string;confirmationSource?:'AUTO'|'USER'}[];metricRules:Record<string,unknown>|null;operationsMappingsStale?:boolean;operationsRulesStale?:boolean};
type OperationsSetupProps={
 workspaceId:string;
 onExit:()=>void;
 onCreated:(viewId:string)=>void;
 handoffDatasetId?:string;
 handoffVersionId?:string;
 autoStart?:boolean;
};

const OPERATIONS_ALLOWED_FIELD_CONCEPTS=new Set<string>([...OPERATIONS_BASE_FIELD_CONCEPTS,...OPERATIONS_FIELD_CONCEPTS]);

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
 const [structureSummary,setStructureSummary]=useState<OperationsStructureSummary|null>(null);
 const [fieldChoices,setFieldChoices]=useState<Record<string,string>>({});
 const [ruleChoices,setRuleChoices]=useState<Record<string,string>>({});
 const [editedRuleChoices,setEditedRuleChoices]=useState<Set<string>>(new Set());
 const [assumptions,setAssumptions]=useState<OperationsAssumption[]>([]);
 const [confirmationLoading,setConfirmationLoading]=useState(false);
 const [confirming,setConfirming]=useState(false);
 const [confirmed,setConfirmed]=useState(false);
 const [createdViewId,setCreatedViewId]=useState<string|null>(null);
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
   .then(async data=>{
    if(!active)return;
    const found=data.datasets.find(item=>item.id===handoffDatasetId);
    if(!found||found.latestVersionId!==handoffVersionId)throw new Error('The handed-off Operations dataset version is no longer active. Return to Studio and select the current data.');
    const interpretationResponse=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/operations-interpretation?versionId='+encodeURIComponent(handoffVersionId),{cache:'no-store'});
    if(!interpretationResponse.ok)throw new Error(interpretationResponse.status===409?'The prepared Operations version changed. Return to Studio and reload the dataset.':'Operations could not interpret the prepared dataset fields.');
    const interpretationBody=await interpretationResponse.json() as {interpretation:{fields:{name:string;concept:string;confidence:number;evidence:string;confirmationStatus:'AUTO_CONFIRMED'|'USER_CONFIRMED'|'NEEDS_CONFIRMATION';alternatives:{concept:string;confidence:number;evidence:string}[];ambiguous:boolean}[];autoConfirmedMappings:{sourceField:string;canonicalConcept:OperationsConcept;confidence:number;evidence:string}[];ambiguousFields:string[];warnings:string[];rowGrain:OperationsStructureSummary['rowGrain'];populationEvidence:OperationsStructureSummary['populationEvidence']}};
    const interpretation=interpretationBody.interpretation;
    setStructureSummary({rowGrain:interpretation.rowGrain,populationEvidence:interpretation.populationEvidence});
    const operationsFields=interpretation.fields.map(field=>({sourceField:field.name,proposedConcept:field.concept,confidence:field.confidence,evidence:field.evidence,confirmationStatus:field.confirmationStatus,alternatives:field.alternatives,ambiguous:field.ambiguous}));
    const info:OperationsDatasetInfo={...found,suggestedMappings:operationsFields};
    setDatasetInfo(info);
    const suggestedChoices=Object.fromEntries(interpretation.autoConfirmedMappings.map(mapping=>[mapping.sourceField,mapping.canonicalConcept]));
    const confirmedChoices=Object.fromEntries(found.confirmedMappings.filter(item=>OPERATIONS_ALLOWED_FIELD_CONCEPTS.has(item.canonicalConcept)).map(item=>[item.sourceField,item.canonicalConcept]));
    const choices={...suggestedChoices,...confirmedChoices};
    setFieldChoices(choices);
    const suggestions=suggestoperationsAnswers(found.operationsRulesStale||found.operationsMappingsStale?null:found.metricRules);
    setAssumptions(suggestions.assumptions);
    setRuleChoices(Object.fromEntries(OPERATIONS_RULE_FIELDS.map(field=>{const value=suggestions.answers[field.key];return [field.key,typeof value==='boolean'?String(value):''];})));
    setEditedRuleChoices(new Set());
    const configKey=handoffDatasetId+':'+handoffVersionId;
    const savedMappingAmbiguous=found.confirmedMappings.some(mapping=>interpretation.ambiguousFields.includes(mapping.sourceField));
    const hasSavedConfiguration=found.confirmedMappings.length>0&&Boolean(found.metricRules)&&!savedMappingAmbiguous&&!found.operationsMappingsStale&&!found.operationsRulesStale;
    const shouldAutoConfigure=autoConfiguredVersion.current!==configKey&&interpretation.autoConfirmedMappings.length>0&&!savedMappingAmbiguous;
    if(hasSavedConfiguration&&!shouldAutoConfigure)setConfirmed(true);
    if(shouldAutoConfigure){
     const mappingsByField=new Map<string,{canonicalConcept:string;confirmationSource:'AUTO'|'USER'}>(interpretation.autoConfirmedMappings.map(mapping=>[mapping.sourceField,{canonicalConcept:mapping.canonicalConcept,confirmationSource:'AUTO'}]));
     for(const mapping of found.confirmedMappings)mappingsByField.set(mapping.sourceField,{canonicalConcept:mapping.canonicalConcept,confirmationSource:mapping.confirmationSource??'USER'});
     const mappings=[...mappingsByField].map(([sourceField,mapping])=>({sourceField,...mapping}));
     const fieldsResponse=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/confirm-fields',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'OPERATIONS',versionId:handoffVersionId,mappings})});
     if(!fieldsResponse.ok)throw new Error(fieldsResponse.status===409?'The prepared Operations version changed. Return to Studio and reload the dataset.':'Operations could not save the column meanings.');
     const refreshedResponse=await dashboardAuthenticatedFetch(api+'/datasets',{cache:'no-store'});
     if(!refreshedResponse.ok)throw new Error('Operations could not reload its saved confirmations after field interpretation.');
     const refreshedData=await refreshedResponse.json() as {datasets:OperationsDatasetInfo[]};
     const refreshedDataset=refreshedData.datasets.find(item=>item.id===handoffDatasetId);
     if(!refreshedDataset||refreshedDataset.latestVersionId!==handoffVersionId)throw new Error('The prepared Operations version changed. Return to Studio and reload the dataset.');
     const defaultRules={versionId:handoffVersionId,grain:'RECORD',currency:null,currencyMode:'UNSPECIFIED'};
     const currentRules:Record<string,unknown>=refreshedDataset.operationsRulesStale?defaultRules:refreshedDataset.metricRules??defaultRules;
     const ruleKeys=OPERATIONS_RULE_FIELDS.map(field=>field.key);
     const invalidatedRuleKeys=ruleKeys.filter(key=>found.operationsMappingsStale===true||found.operationsRulesStale===true||
      typeof found.metricRules?.[key]==='boolean'&&typeof currentRules[key]!=='boolean');
     const rules={...currentRules,versionId:handoffVersionId};
     const rulesResponse=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/confirm-metric-rules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'OPERATIONS',rules})});
     if(!rulesResponse.ok)throw new Error(rulesResponse.status===409?'The prepared Operations version changed. Return to Studio and reload the dataset.':'Operations could not load saved business rules.');
     if(invalidatedRuleKeys.length){
      setRuleChoices(current=>({...current,...Object.fromEntries(invalidatedRuleKeys.map(key=>[key,'']))}));
      setEditedRuleChoices(new Set());
      setAssumptions(current=>current.map(item=>invalidatedRuleKeys.includes(item.key)?{...item,value:'Unresolved',evidence:'The supporting Operations field mapping or data version changed; reconfirm this assumption.',inferred:false}:item));
     }
     setDatasetInfo({...refreshedDataset,suggestedMappings:operationsFields,confirmedMappings:mappings,metricRules:rules,operationsMappingsStale:false,operationsRulesStale:false});
     autoConfiguredVersion.current=configKey;
     setConfirmed(true);
     setMessage('Operations column matches saved. Ambiguous fields remain unconfirmed for review.');
    }else if(interpretation.warnings.length){
     setMessage(interpretation.warnings.join(' '));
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
  setMessage('Starting Operations analysis for the current data version…');

  async function readResponse(response:Response){
   const body=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(body.error==='CONFIRMATION_REQUIRED'
    ?'This current data still needs your review. Review the Operations fields and business rules below, then submit them again.'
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
       if(result.optionalQuestionsUnanswered?.length){
        setCreatedViewId(result.viewId);
        setMessage('Operations dashboard created with the available metrics. You can review the optional confirmations below or open the dashboard now.');
       }else{
        setCreatedViewId(null);
        setMessage('Operations dashboard created successfully.');
        onCreatedRef.current(result.viewId);
       }
      }
     }else if(result?.upgradeRequired)setMessage('Analysis completed, but this workspace needs the required dashboard access before a dashboard can be created.');
     else if(result?.dashboardLimitReached)setMessage('Analysis completed, but the workspace has reached its dashboard limit.');
     else if(result?.requiredQuestionsUnanswered?.length){setConfirmed(false);const labels=result.requiredQuestionsUnanswered.map(key=>operationsQuestions.find(question=>question.key===key)?.label??key);setMessage('Analysis completed, but dashboard creation needs these Operations answers: '+labels.join('; ')+'. Review the questions below and save to recalculate.');}
     else if(result?.templateUnavailable){setConfirmed(false);setMessage('The current data does not yet contain a confirmed Operations metric for this dashboard. Review the available Operations field mappings; missing measures remain unavailable rather than being inferred.');}
     else setMessage('Operations analysis completed without returning a dashboard ID. Return to Studio to review your data and try again.');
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
  if(!canAnalyze||confirming||busy||!datasetInfo||!handoffDatasetId||!handoffVersionId)return;
  if(datasetInfo.latestVersionId!==handoffVersionId){setMessage('The prepared Operations version changed. Return to Studio and select the current version.');return;}
  const defaultRules={versionId:handoffVersionId,grain:'RECORD',currency:null,currencyMode:'UNSPECIFIED'};
  const mappings=datasetInfo.suggestedMappings.flatMap(mapping=>{
   const canonicalConcept=fieldChoices[mapping.sourceField]??datasetInfo.confirmedMappings.find(item=>item.sourceField===mapping.sourceField&&OPERATIONS_ALLOWED_FIELD_CONCEPTS.has(item.canonicalConcept))?.canonicalConcept;
   return canonicalConcept?[{sourceField:mapping.sourceField,canonicalConcept,confirmationSource:operationsMappingConfirmationSource(mapping.sourceField,canonicalConcept as OperationsConcept,datasetInfo.confirmedMappings,datasetInfo.suggestedMappings)}]:[];
  });
  if(!mappings.some(mapping=>OPERATIONS_FIELD_CONCEPTS.includes(mapping.canonicalConcept as typeof OPERATIONS_FIELD_CONCEPTS[number]))){setMessage('Confirm at least one Operations-specific measure before starting analysis. Downtime and capacity can be confirmed as operational fields; a dashboard metric is included only when its calculation is supported by the data.');return;}
  const previousByField=new Map(datasetInfo.confirmedMappings.map(mapping=>[mapping.sourceField,mapping.canonicalConcept]));
  const nextByField=new Map(mappings.map(mapping=>[mapping.sourceField,mapping.canonicalConcept]));
  const changedConcepts=new Set<string>();
  for(const field of new Set([...previousByField.keys(),...nextByField.keys()]))if(previousByField.get(field)!==nextByField.get(field)){
   const previous=previousByField.get(field),next=nextByField.get(field);
   if(previous)changedConcepts.add(previous);
   if(next)changedConcepts.add(next);
  }
  const affectedQuestions=new Set<string>();
  if(datasetInfo.operationsMappingsStale||datasetInfo.operationsRulesStale)for(const key of ['operationsPeriodConfirmed','operationsHoursBasisConfirmed','operationsCycleTimeBasisConfirmed','operationsErrorsAreDefectiveUnits','operationsLaborPopulationConfirmed','operationsCyclePopulationConfirmed','operationsInspectionPopulationConfirmed'])affectedQuestions.add(key);
  const operationsMeasures=['OPERATIONS_COMPLETED','OPERATIONS_HOURS','OPERATIONS_CYCLE_HOURS','OPERATIONS_ERRORS','OPERATIONS_INSPECTED','OPERATIONS_DOWNTIME','OPERATIONS_DOWNTIME_HOURS','OPERATIONS_CAPACITY'];
  if(changedConcepts.has('TIME')||operationsMeasures.some(concept=>changedConcepts.has(concept)))affectedQuestions.add('operationsPeriodConfirmed');
  if(changedConcepts.has('OPERATIONS_COMPLETED')||changedConcepts.has('OPERATIONS_HOURS'))affectedQuestions.add('operationsHoursBasisConfirmed');
  if(changedConcepts.has('OPERATIONS_COMPLETED')||changedConcepts.has('OPERATIONS_CYCLE_HOURS'))affectedQuestions.add('operationsCycleTimeBasisConfirmed');
  if(changedConcepts.has('OPERATIONS_ERRORS')||changedConcepts.has('OPERATIONS_INSPECTED')){affectedQuestions.add('operationsErrorsAreDefectiveUnits');affectedQuestions.add('operationsInspectionPopulationConfirmed');}
  if(changedConcepts.has('OPERATIONS_COMPLETED')||changedConcepts.has('OPERATIONS_HOURS'))affectedQuestions.add('operationsLaborPopulationConfirmed');
  if(changedConcepts.has('OPERATIONS_COMPLETED')||changedConcepts.has('OPERATIONS_CYCLE_HOURS'))affectedQuestions.add('operationsCyclePopulationConfirmed');
  setConfirming(true);setConfirmed(false);setCreatedViewId(null);setMessage('');
  try{
   const fieldsResponse=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/confirm-fields',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'OPERATIONS',versionId:handoffVersionId,mappings})});
   if(!fieldsResponse.ok)throw new Error(fieldsResponse.status===409?'The prepared Operations version changed. Return to Studio and reload the dataset.':'Operations field meanings could not be saved.');
   const refreshedResponse=await dashboardAuthenticatedFetch(api+'/datasets',{cache:'no-store'});
   if(!refreshedResponse.ok)throw new Error('Operations could not reload its saved confirmations after field interpretation.');
   const refreshedData=await refreshedResponse.json() as {datasets:OperationsDatasetInfo[]};
   const refreshedDataset=refreshedData.datasets.find(item=>item.id===handoffDatasetId);
   if(!refreshedDataset||refreshedDataset.latestVersionId!==handoffVersionId)throw new Error('The prepared Operations version changed. Return to Studio and reload the dataset.');
   const interpretationRefreshResponse=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/operations-interpretation?versionId='+encodeURIComponent(handoffVersionId),{cache:'no-store'});
   if(!interpretationRefreshResponse.ok)throw new Error('Operations could not reload its corrected field interpretations.');
   const interpretationRefreshBody=await interpretationRefreshResponse.json() as {interpretation:{fields:{name:string;concept:string;confidence:number;evidence:string;confirmationStatus:'AUTO_CONFIRMED'|'USER_CONFIRMED'|'NEEDS_CONFIRMATION';alternatives:{concept:string;confidence:number;evidence:string}[];ambiguous:boolean}[]}};
   const refreshedFields=interpretationRefreshBody.interpretation.fields.map(field=>({sourceField:field.name,proposedConcept:field.concept,confidence:field.confidence,evidence:field.evidence,confirmationStatus:field.confirmationStatus,alternatives:field.alternatives,ambiguous:field.ambiguous}));
   const currentRules=refreshedDataset.operationsRulesStale?defaultRules:refreshedDataset.metricRules??defaultRules;
   setDatasetInfo({...refreshedDataset,suggestedMappings:refreshedFields,confirmedMappings:mappings,metricRules:currentRules,operationsMappingsStale:false,operationsRulesStale:false});
   const invalidatedQuestions=new Set([...affectedQuestions].filter(key=>!editedRuleChoices.has(key)));
   setRuleChoices(current=>({...current,...Object.fromEntries([...invalidatedQuestions].map(key=>[key,'']))}));
   setAssumptions(current=>current.map(item=>{
    if(invalidatedQuestions.has(item.key))return {...item,value:'Unresolved',evidence:'The supporting Operations field mapping changed. Confirm this assumption before relying on its dependent metric.',inferred:false};
    if(editedRuleChoices.has(item.key))return {...item,value:ruleChoices[item.key]==='true'?'Yes':ruleChoices[item.key]==='false'?'No':'Unresolved',evidence:ruleChoices[item.key]===''?'You cleared this answer; it remains unconfirmed.':'Confirmed by you for the current Operations field mappings.',inferred:false};
    return item;
   }));
   const rules={
    ...currentRules,versionId:handoffVersionId,
    operationsPeriodConfirmed:invalidatedQuestions.has('operationsPeriodConfirmed')||ruleChoices.operationsPeriodConfirmed===''?undefined:ruleChoices.operationsPeriodConfirmed==='true',
    operationsHoursBasisConfirmed:invalidatedQuestions.has('operationsHoursBasisConfirmed')||ruleChoices.operationsHoursBasisConfirmed===''?undefined:ruleChoices.operationsHoursBasisConfirmed==='true',
    operationsCycleTimeBasisConfirmed:invalidatedQuestions.has('operationsCycleTimeBasisConfirmed')||ruleChoices.operationsCycleTimeBasisConfirmed===''?undefined:ruleChoices.operationsCycleTimeBasisConfirmed==='true',
    operationsErrorsAreDefectiveUnits:invalidatedQuestions.has('operationsErrorsAreDefectiveUnits')||ruleChoices.operationsErrorsAreDefectiveUnits===''?undefined:ruleChoices.operationsErrorsAreDefectiveUnits==='true',
    operationsLaborPopulationConfirmed:invalidatedQuestions.has('operationsLaborPopulationConfirmed')||ruleChoices.operationsLaborPopulationConfirmed===''?undefined:ruleChoices.operationsLaborPopulationConfirmed==='true',
    operationsCyclePopulationConfirmed:invalidatedQuestions.has('operationsCyclePopulationConfirmed')||ruleChoices.operationsCyclePopulationConfirmed===''?undefined:ruleChoices.operationsCyclePopulationConfirmed==='true',
    operationsInspectionPopulationConfirmed:invalidatedQuestions.has('operationsInspectionPopulationConfirmed')||ruleChoices.operationsInspectionPopulationConfirmed===''?undefined:ruleChoices.operationsInspectionPopulationConfirmed==='true'
   };
   const response=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/confirm-metric-rules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'OPERATIONS',rules})});
   if(!response.ok)throw new Error(response.status===409?'The prepared Operations version changed. Return to Studio and reload the dataset.':'Operations business rules could not be saved.');
   setDatasetInfo(current=>current?{...current,metricRules:rules}:current);
   setEditedRuleChoices(new Set());
   setConfirmed(true);setRetryNonce(value=>value+1);
   setMessage(invalidatedQuestions.size?'Operations field meanings saved. Dependent confirmations not re-entered were cleared; their metrics remain unavailable until confirmed.':'Operations field meanings and business answers saved. Recalculating analysis for this current data…');
  }catch(error){setMessage(error instanceof Error?error.message:'Unable to save Operations confirmations.');}
  finally{setConfirming(false);}
 }
 const outcomes=analysis?.outcomes??[];
 const ready=new Set(outcomes.filter(item=>item.status==='READY').map(item=>item.key));
 const operationsReady=ready.size>0;
 const needsStudio=Boolean(message&&(/Return to Studio|review the current dataset/i.test(message)));
 const canRetry=Boolean(autoStart&&handoffDatasetId&&handoffVersionId&&confirmed&&!busy&&canAnalyze&&canCreate&&job&&(
  ['FAILED','CANCELLED'].includes(job.status)||
  job.status==='COMPLETED'&&!job.result?.viewId
 ));
 const operationsQuestionMappings=datasetInfo?.suggestedMappings.map(mapping=>({
  sourceField:mapping.sourceField,
  canonicalConcept:fieldChoices[mapping.sourceField]??datasetInfo.confirmedMappings.find(item=>item.sourceField===mapping.sourceField)?.canonicalConcept??''
 }))??[];
 const mappedOperationsConcepts=new Set(operationsQuestionMappings.map(mapping=>mapping.canonicalConcept));
 return <DashboardSetupFrame title="Operations dashboard" description="Add your data in Studio, confirm any operations details that need your input, and create your Operations dashboard." objective="Operations" journeyStage={job?.result?.viewId?'DASHBOARD_READY':job?.result?.requiredQuestionsUnanswered?.length?'DOMAIN_CONFIRMATION':busy||confirmed||analysis?'DASHBOARD_GENERATION':'DOMAIN_CONFIRMATION'} actions={<>
  <DashboardPreparationProgress
   upload={{status:'complete',detail:'Your data is ready.'}}
   validation={{status:autoStart&&handoffDatasetId&&handoffVersionId?'complete':'waiting',detail:autoStart&&handoffDatasetId&&handoffVersionId?'Your data has passed Studio checks.':'Waiting for data from Studio.'}}
   preparation={{status:datasetInfo?'complete':'waiting',detail:datasetInfo?'Studio has finished preparing your data.':'Starts when your data is ready.'}}
   calculation={{status:busy?'active':analysis?.status==='READY'?'complete':analysis?'attention':confirmed?'active':'waiting',detail:busy?'Calculating your available results…':analysis?'Your results are ready.':confirmed?'Starting calculations…':'Starts after the required details are confirmed.'}}}
   generation={{status:job?.result?.viewId?'complete':job?.status==='FAILED'||job?.status==='CANCELLED'?'attention':analysis?.status==='READY'?'active':'waiting',detail:job?.result?.viewId?'Your Operations dashboard is ready.':job?.status==='FAILED'||job?.status==='CANCELLED'?'Dashboard creation needs attention.':analysis?.status==='READY'?'Preparing your dashboard from the available results.':'Starts after the required details are confirmed.'}}
  />
<a href={root}>My dashboards</a><button type="button" onClick={onExit} disabled={busy}>Choose a different objective</button></>}>
  {autoStart&&handoffDatasetId&&handoffVersionId?<section className="av-card" aria-label="Operations field and rule confirmations" style={{padding:20,border:'1px solid #d6e1eb',borderRadius:12,marginTop:16}}>
   <h2>Confirm Operations fields and rules</h2>
   <p>These Operations-specific meanings and assumptions are confirmed here, after Studio hands over the current data version.</p>
   {confirmationLoading?<p role="status">Loading prepared Operations data…</p>:null}
   {datasetInfo?<>
    {datasetInfo.operationsMappingsStale||datasetInfo.operationsRulesStale?<p role="status">Saved Operations confirmations belong to a different current data version. They are not reused; review the current field interpretations and confirm the dependent business assumptions again.</p>:null}
    <h3>Column meanings</h3>
    {structureSummary?<p role="status"><strong>Inferred row grain:</strong> {structureSummary.rowGrain.level}{structureSummary.rowGrain.keyField?' using '+structureSummary.rowGrain.keyField:''}. {structureSummary.rowGrain.evidence}<br/><strong>Population evidence:</strong> Workforce fields: {structureSummary.populationEvidence.workforceFields.join(', ')||'not identified'}; work-scope fields: {structureSummary.populationEvidence.workScopeFields.join(', ')||'not identified'}; inspection fields: {structureSummary.populationEvidence.inspectionFields.join(', ')||'not identified'}.</p>:null}
    {datasetInfo.suggestedMappings.map(mapping=><label key={mapping.sourceField} style={{display:'block',marginTop:12,paddingBottom:10,borderBottom:'1px solid #e4eaf0'}}><strong>{mapping.sourceField}</strong><small style={{display:'block'}}>Suggested meaning: {mapping.proposedConcept==='UNKNOWN'?'Unresolved':mapping.proposedConcept} · match certainty {Math.round(mapping.confidence*100)}% · {mapping.confirmationStatus==='AUTO_CONFIRMED'?'matched automatically':mapping.confirmationStatus==='USER_CONFIRMED'?'confirmed by you':'needs confirmation'}{mapping.ambiguous?' · ambiguous':''}</small><small style={{display:'block',color:'#526273'}}>{mapping.evidence}</small>{mapping.alternatives.length?<small style={{display:'block',color:'#526273'}}>Alternatives: {mapping.alternatives.map(item=>item.concept+' ('+Math.round(item.confidence*100)+'%)').join(', ')}</small>:null}<select aria-label={'Operations meaning of '+mapping.sourceField} value={fieldChoices[mapping.sourceField]??datasetInfo.confirmedMappings.find(item=>item.sourceField===mapping.sourceField&&OPERATIONS_ALLOWED_FIELD_CONCEPTS.has(item.canonicalConcept))?.canonicalConcept??''} disabled={!canAnalyze||confirming||confirmationLoading||busy} onChange={event=>setFieldChoices(current=>({...current,[mapping.sourceField]:event.target.value}))} style={{display:'block',width:'100%',padding:8,marginTop:4}}><option value="">Leave unassigned — it can be suggested again; choose Do not use to exclude it</option>{[...OPERATIONS_BASE_FIELD_CONCEPTS,...OPERATIONS_FIELD_CONCEPTS].map(concept=><option key={concept} value={concept}>{concept==='IGNORE'?'Do not use for business metrics':concept}</option>)}</select></label>)}
    <h3 style={{marginTop:20}}>Operations questions and suggested answers</h3>
    <p>Saved answers are preserved. The system does not guess reporting-period, time-basis or defect-count meaning when the prepared data cannot establish it.</p>
    {OPERATIONS_RULE_FIELDS.filter(field=>operationsQuestionIsApplicable(field.key,mappedOperationsConcepts)).map(field=><div key={field.key} style={{display:'block',marginTop:12}}><label htmlFor={'operations-rule-'+field.key}>{field.label}</label><small style={{display:'block',color:'#526273'}}>{operationsQuestions.find(question=>question.key===field.key)?.detail}</small><small style={{display:'block',color:'#526273'}}>{operationsQuestionFieldContext(field.key,datasetInfo.suggestedMappings.map(mapping=>({sourceField:mapping.sourceField,canonicalConcept:fieldChoices[mapping.sourceField]??datasetInfo.confirmedMappings.find(item=>item.sourceField===mapping.sourceField)?.canonicalConcept??''})))}</small><select id={'operations-rule-'+field.key} aria-label={field.label} value={ruleChoices[field.key]??''} disabled={!canAnalyze||confirming||confirmationLoading||busy} onChange={event=>{setRuleChoices(current=>({...current,[field.key]:event.target.value}));setEditedRuleChoices(current=>new Set([...current,field.key]));setAssumptions(current=>current.map(item=>item.key===field.key?{...item,value:event.target.value===''?'Unresolved':event.target.value==='true'?'Yes':'No',evidence:'Edited by you; save to apply this answer.',inferred:false}:item));}} style={{display:'block',width:'100%',padding:8,marginTop:4}}><option value="">Choose an answer</option>{field.choices.map(choice=><option key={choice} value={choice}>{choice==='true'?'Yes':'No'}</option>)}</select><small style={{display:'block',marginTop:4,color:'#526273'}}>{assumptions.find(item=>item.key===field.key)?.evidence??'No inference evidence recorded.'}</small></div>)}
    <button type="button" disabled={!canAnalyze||confirming||confirmationLoading||busy||!datasetInfo} onClick={()=>void confirmDomainDetails()} style={{marginTop:18}}>{confirming?'Saving Operations confirmations…':confirmed?'Save answers and recalculate analysis':'Confirm Operations details and start analysis'}</button>
   </>:null}
  </section>:null}
  <section className="av-card" aria-live="polite" aria-label="Operations preparation status" style={{padding:20,border:'1px solid #d6e1eb',borderRadius:12,marginTop:16}}>
   <h2>Your Operations dashboard</h2>
   <p>Your data was added and prepared in Studio. This step confirms the operations details needed to build your dashboard.</p>
   {!autoStart||!handoffDatasetId||!handoffVersionId?<p role="status">Go back to Studio to add and prepare your data before continuing.</p>:null}
   {!canAnalyze||!canCreate?<p role="alert">Your workspace role does not allow analysis or dashboard creation. Ask a workspace owner to grant the required access.</p>:null}
   {busy?<p role="status">{message||'Preparing Operations dashboard…'}</p>:message?<p role="status">{message}</p>:null}
   {analysis?<section aria-label="Your available Operations results"><h3>Your available Operations results</h3><p>{operationsReady?'Available Operations metrics are ready and can be included in your dashboard.':'No Operations metrics are ready yet. Each metric remains unavailable only when its own source fields or required confirmation are missing.'}</p>{job?.result?.optionalQuestionsUnanswered?.length?<p role="status">Metric-specific confirmations are optional for dashboard generation. Productivity, cycle-time and defect-rate ratios remain unavailable until their period and measurement basis are confirmed; standalone totals can still be shown.</p>:null}<ul>{OPERATIONS_METRICS.map(metric=>{const outcome=outcomes.find(item=>item.key===metric.key);return <li key={metric.key}><strong>{metric.label}:</strong> {outcome?.status==='READY'&&typeof outcome.value==='number'?outcome.value.toLocaleString():outcome?.reason??outcome?.status??'Not available for this current data'}</li>;})}</ul></section>:null}
   <details><summary>Operational calculation requirements</summary><ul>
    <li>Confirm row grain and exactly one source field for each required operational concept.</li>
    <li>Confirm measures cover the same observation period and are not duplicated across rows.</li>
    <li>Labor hours must refer to the same completed-work period; cycle hours must represent total hours for the completed jobs counted.</li>
    <li>Defect rate requires confirmation that error counts represent distinct defective inspected units, not incidents or repeated errors.</li>
    <li>Working time, completion status and defect meaning are never inferred from arbitrary IDs or row labels.</li>
   </ul></details>
   {createdViewId?<p><button type="button" disabled={busy||confirming} onClick={()=>onCreatedRef.current(createdViewId)}>Open Operations dashboard</button></p>:null}
   {needsStudio?<p><button type="button" onClick={onExit}>Return to Studio to select the current data</button></p>:null}
   {canRetry?<p><button type="button" onClick={()=>{setCreatedViewId(null);setMessage('Retrying Operations analysis for the same current data version…');setJob(null);setRetryNonce(value=>value+1);}}>Retry Operations analysis</button></p>:null}
  </section>
 </DashboardSetupFrame>;
}
