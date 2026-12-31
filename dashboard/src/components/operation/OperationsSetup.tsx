'use client';

import {useEffect,useRef,useState} from 'react';
import type {ReactNode} from 'react';
import {dashboardAuthenticatedFetch} from '../../lib/dashboard-authenticated-fetch';
import {customerErrorMessage} from '../../features/errors/customer-message';
import {useWorkspacePermission} from '../workspace/WorkspacePermissions';
import DashboardSetupFrame from '../studio/DashboardSetupFrame';
import DashboardPreparationProgress from '../studio/DashboardPreparationProgress';
import {OPERATIONS_FIELD_CONCEPTS,OPERATIONS_BASE_FIELD_CONCEPTS,OPERATIONS_METRICS} from '../../engines/operation/contracts';
import {operationsMappingConfirmationSource,type OperationsConcept} from '../../engines/operation/interpret';

type OperationsOutcome={key:string;label?:string;status:string;value?:number|null;reason?:string};
type OperationsAnalysis={id:string;status:string;quality?:{status?:string};outcomes?:OperationsOutcome[]}|null;
type OperationsJob={id:string;status:string;progress?:number;result?:{viewId?:string;templateUnavailable?:boolean;upgradeRequired?:boolean;dashboardLimitReached?:boolean}}|null;
type OperationsStructureSummary={rowGrain:{level:'LINE_ITEM'|'ORDER'|'RECORD'|'UNKNOWN';keyField:string|null;evidence:string};populationEvidence:{workforceFields:string[];workScopeFields:string[];inspectionFields:string[]};periodCoverage:{field:string;start:string|null;end:string|null;distinctPeriods:number;complete:boolean}[];repeatedTotals:{measureField:string;groupField:string;groupValue:string;value:number;rowCount:number;evidence:string}[];populationRelationships:{labor:{compatible:boolean;periodAligned:boolean;keyFields:string[];evidence:string};cycle:{compatible:boolean;periodAligned:boolean;keyFields:string[];evidence:string};inspection:{compatible:boolean;periodAligned:boolean;keyFields:string[];evidence:string}};cycleBasis:{field:string|null;basis:'TOTAL'|'PER_COMPLETION'|'UNKNOWN';evidence:string};defectSemantics:{field:string|null;basis:'DISTINCT_DEFECTIVE_UNITS'|'INCIDENTS_OR_ERRORS'|'UNKNOWN';evidence:string}};
type OperationsDatasetInfo={id:string;latestVersionId:string|null;suggestedMappings:{sourceField:string;proposedConcept:string;confidence:number;evidence:string;confirmationStatus:'AUTO_CONFIRMED'|'USER_CONFIRMED'|'NEEDS_CONFIRMATION';alternatives:{concept:string;confidence:number;evidence:string}[];ambiguous:boolean}[];confirmedMappings:{sourceField:string;canonicalConcept:string;confirmationSource?:'AUTO'|'USER'}[];metricRules:Record<string,unknown>|null;operationsMappingsStale?:boolean};
type OperationsSetupProps={
 workspaceId:string;
 onExit:()=>void;
 onCreated:(viewId:string)=>void;
 handoffDatasetId?:string;
 handoffVersionId?:string;
 autoStart?:boolean;
 navigation?:ReactNode;
};

const OPERATIONS_ALLOWED_FIELD_CONCEPTS=new Set<string>([...OPERATIONS_BASE_FIELD_CONCEPTS,...OPERATIONS_FIELD_CONCEPTS]);

export default function OperationsSetup({workspaceId,onExit,onCreated,handoffDatasetId,handoffVersionId,autoStart=false,navigation}:OperationsSetupProps){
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
   .then(async response=>{if(!response.ok)throw new Error('Unable to load the prepared dataset details for Operations field interpretation.');return response.json() as Promise<{datasets:OperationsDatasetInfo[]}>;})
   .then(async data=>{
    if(!active)return;
    const found=data.datasets.find(item=>item.id===handoffDatasetId);
    if(!found||found.latestVersionId!==handoffVersionId)throw new Error('The handed-off Operations dataset version is no longer active. Return to Studio and select the current data.');
    const interpretationResponse=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/operations-interpretation?versionId='+encodeURIComponent(handoffVersionId),{cache:'no-store'});
    if(!interpretationResponse.ok)throw new Error(interpretationResponse.status===409?'The prepared Operations version changed. Return to Studio and reload the dataset.':'Operations could not interpret the prepared dataset fields.');
    const interpretationBody=await interpretationResponse.json() as {interpretation:{fields:{name:string;concept:string;confidence:number;evidence:string;confirmationStatus:'AUTO_CONFIRMED'|'USER_CONFIRMED'|'NEEDS_CONFIRMATION';alternatives:{concept:string;confidence:number;evidence:string}[];ambiguous:boolean}[];autoConfirmedMappings:{sourceField:string;canonicalConcept:OperationsConcept;confidence:number;evidence:string}[];ambiguousFields:string[];warnings:string[];rowGrain:OperationsStructureSummary['rowGrain'];populationEvidence:OperationsStructureSummary['populationEvidence'];periodCoverage:OperationsStructureSummary['periodCoverage'];repeatedTotals:OperationsStructureSummary['repeatedTotals'];populationRelationships:OperationsStructureSummary['populationRelationships'];cycleBasis:OperationsStructureSummary['cycleBasis'];defectSemantics:OperationsStructureSummary['defectSemantics']}};
    const interpretation=interpretationBody.interpretation;
    setStructureSummary({rowGrain:interpretation.rowGrain,populationEvidence:interpretation.populationEvidence,periodCoverage:interpretation.periodCoverage,repeatedTotals:interpretation.repeatedTotals,populationRelationships:interpretation.populationRelationships,cycleBasis:interpretation.cycleBasis,defectSemantics:interpretation.defectSemantics});
    const operationsFields=interpretation.fields.map(field=>({sourceField:field.name,proposedConcept:field.concept,confidence:field.confidence,evidence:field.evidence,confirmationStatus:field.confirmationStatus,alternatives:field.alternatives,ambiguous:field.ambiguous}));
    const info:OperationsDatasetInfo={...found,suggestedMappings:operationsFields};
    setDatasetInfo(info);
    const suggestedChoices=Object.fromEntries(interpretation.autoConfirmedMappings.map(mapping=>[mapping.sourceField,mapping.canonicalConcept]));
    const confirmedChoices=Object.fromEntries(found.confirmedMappings.filter(item=>OPERATIONS_ALLOWED_FIELD_CONCEPTS.has(item.canonicalConcept)).map(item=>[item.sourceField,item.canonicalConcept]));
    const choices={...suggestedChoices,...confirmedChoices};
    setFieldChoices(choices);
    const configKey=handoffDatasetId+':'+handoffVersionId;
    const savedMappingAmbiguous=found.confirmedMappings.some(mapping=>interpretation.ambiguousFields.includes(mapping.sourceField));
    const hasSavedConfiguration=found.confirmedMappings.length>0&&!savedMappingAmbiguous&&!found.operationsMappingsStale;
    const shouldAutoConfigure=autoConfiguredVersion.current!==configKey&&interpretation.autoConfirmedMappings.length>0&&!savedMappingAmbiguous;
    if(hasSavedConfiguration&&!shouldAutoConfigure)setConfirmed(true);
    if(shouldAutoConfigure){
     const mappingsByField=new Map<string,{canonicalConcept:string;confirmationSource:'AUTO'|'USER'}>(interpretation.autoConfirmedMappings.map(mapping=>[mapping.sourceField,{canonicalConcept:mapping.canonicalConcept,confirmationSource:'AUTO'}]));
     for(const mapping of found.confirmedMappings)mappingsByField.set(mapping.sourceField,{canonicalConcept:mapping.canonicalConcept,confirmationSource:mapping.confirmationSource??'USER'});
     const mappings=[...mappingsByField].map(([sourceField,mapping])=>({sourceField,...mapping}));
     const fieldsResponse=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/confirm-fields',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'OPERATIONS',versionId:handoffVersionId,mappings})});
     if(!fieldsResponse.ok)throw new Error(fieldsResponse.status===409?'The prepared Operations version changed. Return to Studio and reload the dataset.':'Operations could not save the column meanings.');
     const refreshedResponse=await dashboardAuthenticatedFetch(api+'/datasets',{cache:'no-store'});
     if(!refreshedResponse.ok)throw new Error('Operations could not reload its saved field mappings after interpretation.');
     const refreshedData=await refreshedResponse.json() as {datasets:OperationsDatasetInfo[]};
     const refreshedDataset=refreshedData.datasets.find(item=>item.id===handoffDatasetId);
     if(!refreshedDataset||refreshedDataset.latestVersionId!==handoffVersionId)throw new Error('The prepared Operations version changed. Return to Studio and reload the dataset.');
     setDatasetInfo({...refreshedDataset,suggestedMappings:operationsFields,confirmedMappings:mappings,operationsMappingsStale:false});
     autoConfiguredVersion.current=configKey;
     setConfirmed(true);
     setMessage('Operations column meanings were saved automatically. Only ambiguous fields remain available for correction.');
    }else if(interpretation.warnings.length){
     setMessage(interpretation.warnings.join(' '));
    }
   })
   .catch(error=>{if(active)setMessage(error instanceof Error?error.message:'Unable to load Operations field interpretation.');})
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
   if(!response.ok){
    if(body.error==='CONFIRMATION_REQUIRED'){
     setConfirmed(false);
     throw Error('The current version-bound Operations field configuration is unavailable. Reload the prepared dataset and retry.');
    }
    throw Error(customerErrorMessage(typeof body.error==='string'?body.error:'',response.status,'analysis'));
   }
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
      if(deliveredView.current!==result.viewId){deliveredView.current=result.viewId;setCreatedViewId(null);setMessage('Operations dashboard created successfully.');onCreatedRef.current(result.viewId);}
     }else if(result?.upgradeRequired)setMessage('Analysis completed, but this workspace needs the required dashboard access before a dashboard can be created.');
     else if(result?.dashboardLimitReached)setMessage('Analysis completed, but the workspace has reached its dashboard limit.');
     else if(result?.templateUnavailable){setConfirmed(false);setMessage('The current data does not yet contain an independently supported Operations metric for this dashboard. Review the available Operations field mappings; missing measures remain unavailable rather than being inferred.');}
     else setMessage('Operations analysis completed without returning a dashboard ID. Return to Studio to review your data and try again.');
     return;
    }
    if(['FAILED','CANCELLED'].includes(currentJob?.status??'')){
     setMessage('Operations analysis did not finish successfully. Review the prepared data and Operations field mappings here before retrying.');
     return;
    }
    setMessage('Waiting for the Operations analysis job to become available…');
    timer=setTimeout(()=>void poll(),2000);
   }catch(error){
    if(active){setMessage(error instanceof Error?error.message:customerErrorMessage('NETWORK_ERROR',0,'analysis'));}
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
    if(active){setMessage(error instanceof Error?error.message:customerErrorMessage('NETWORK_ERROR',0,'analysis'));}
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
  const mappings=datasetInfo.suggestedMappings.flatMap(mapping=>{
   const canonicalConcept=fieldChoices[mapping.sourceField]??datasetInfo.confirmedMappings.find(item=>item.sourceField===mapping.sourceField&&OPERATIONS_ALLOWED_FIELD_CONCEPTS.has(item.canonicalConcept))?.canonicalConcept;
   return canonicalConcept?[{sourceField:mapping.sourceField,canonicalConcept,confirmationSource:operationsMappingConfirmationSource(mapping.sourceField,canonicalConcept as OperationsConcept,datasetInfo.confirmedMappings,datasetInfo.suggestedMappings)}]:[];
  });
  if(!mappings.some(mapping=>OPERATIONS_FIELD_CONCEPTS.includes(mapping.canonicalConcept as typeof OPERATIONS_FIELD_CONCEPTS[number]))){setMessage('No Operations measure has been established. Review suggested column meanings and correct only genuinely ambiguous fields.');return;}
  setConfirming(true);setConfirmed(false);setCreatedViewId(null);setMessage('');
  try{
   const response=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/confirm-fields',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'OPERATIONS',versionId:handoffVersionId,mappings})});
   if(!response.ok)throw new Error(response.status===409?'The prepared Operations version changed. Return to Studio and reload the dataset.':'Operations field meanings could not be saved.');
   const refreshed=await dashboardAuthenticatedFetch(api+'/datasets',{cache:'no-store'});
   if(!refreshed.ok)throw new Error('Operations could not reload its saved field mappings.');
   const body=await refreshed.json() as {datasets:OperationsDatasetInfo[]};
   const current=body.datasets.find(item=>item.id===handoffDatasetId);
   if(!current||current.latestVersionId!==handoffVersionId)throw new Error('The prepared Operations version changed. Return to Studio and reload the dataset.');
   const interpreted=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/operations-interpretation?versionId='+encodeURIComponent(handoffVersionId),{cache:'no-store'});
   if(!interpreted.ok)throw new Error('Operations could not refresh its prepared-data interpretation.');
   const interpretedBody=await interpreted.json() as {interpretation:{fields:{name:string;concept:string;confidence:number;evidence:string;confirmationStatus:'AUTO_CONFIRMED'|'USER_CONFIRMED'|'NEEDS_CONFIRMATION';alternatives:{concept:string;confidence:number;evidence:string}[];ambiguous:boolean}[]}};
   const suggestions=interpretedBody.interpretation.fields.map(field=>({sourceField:field.name,proposedConcept:field.concept,confidence:field.confidence,evidence:field.evidence,confirmationStatus:field.confirmationStatus,alternatives:field.alternatives,ambiguous:field.ambiguous}));
   setDatasetInfo({...current,suggestedMappings:suggestions,confirmedMappings:mappings,operationsMappingsStale:false});
   setConfirmed(true);setRetryNonce(value=>value+1);
   setMessage('Operations field mappings saved. Recalculating supported measures independently from the prepared records.');
  }catch(error){setMessage(error instanceof Error?error.message:'Unable to save Operations field mappings.');}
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
 return <DashboardSetupFrame title="Operations dashboard" description={confirmationLoading||busy||confirmed||analysis?.status==='READY'?'':"Add your data in Studio. Operations interprets prepared records and calculates each supported measure independently."} objective="Operations" journeyStage={confirmationLoading||busy||confirmed||analysis?.status==='READY'?undefined:job?.result?.viewId?'DASHBOARD_READY':analysis?'DASHBOARD_GENERATION':'DOMAIN_CONFIRMATION'} navigation={navigation} status={<><DashboardPreparationProgress
   activity={confirmationLoading?'Interpreting':analysis?.status==='READY'?'Generating':busy?(job?.status==='QUEUED'?'Preparing':'Calculating'):undefined}
   upload={{status:'complete',detail:'Your data is ready.'}}
   validation={{status:autoStart&&handoffDatasetId&&handoffVersionId?'complete':'waiting',detail:autoStart&&handoffDatasetId&&handoffVersionId?'Your data has passed Studio checks.':'Waiting for data from Studio.'}}
   preparation={{status:datasetInfo?'complete':'waiting',detail:datasetInfo?'Studio has finished preparing your data.':'Starts when your data is ready.'}}
   calculation={{status:busy?'active':analysis?.status==='READY'?'complete':analysis?'attention':confirmed?'active':'waiting',detail:busy?'Calculating your available results…':analysis?'Your results are ready.':confirmed?'Starting calculations…':'Starts when prepared data is ready.'}}}
   generation={{status:job?.result?.viewId?'complete':job?.status==='FAILED'||job?.status==='CANCELLED'?'attention':analysis?.status==='READY'?'active':'waiting',detail:job?.result?.viewId?'Your Operations dashboard is ready.':job?.status==='FAILED'||job?.status==='CANCELLED'?'Dashboard creation needs attention.':analysis?.status==='READY'?'Preparing your dashboard from the available results.':'Starts when supported metrics are calculated.'}}
  /></>} actions={<>
  
<div className="av-setup-actions"><a href={root}>My dashboards</a><button type="button" onClick={onExit} disabled={busy}>Choose a different objective</button></div></>}>
  {autoStart&&handoffDatasetId&&handoffVersionId&&!confirmationLoading&&!busy&&!confirmed&&analysis?.status!=='READY'?<section className="av-card av-setup-panel" aria-label="Operations field interpretation">
   <h2>Operations field interpretation</h2>
   <p>Fields are interpreted automatically from prepared records. Review or correct only genuinely ambiguous column meanings.</p>
   {datasetInfo?<>
    {datasetInfo.operationsMappingsStale?<p role="status">Saved field mappings belong to a different data version. The current prepared records are interpreted again.</p>:null}
    <h3>Column meanings</h3>
    {structureSummary?<p role="status"><strong>Inferred row grain:</strong> {structureSummary.rowGrain.level}{structureSummary.rowGrain.keyField?' using '+structureSummary.rowGrain.keyField:''}. {structureSummary.rowGrain.evidence}<br/><strong>Population evidence:</strong> Workforce fields: {structureSummary.populationEvidence.workforceFields.join(', ')||'not identified'}; work-scope fields: {structureSummary.populationEvidence.workScopeFields.join(', ')||'not identified'}; inspection fields: {structureSummary.populationEvidence.inspectionFields.join(', ')||'not identified'}. <strong>Relationship checks:</strong> labor — {structureSummary.populationRelationships.labor.evidence}; cycle — {structureSummary.populationRelationships.cycle.evidence}; inspection — {structureSummary.populationRelationships.inspection.evidence}.</p>:null}
    {structureSummary?.periodCoverage.length?<p role="status"><strong>Period coverage:</strong> {structureSummary.periodCoverage.map(period=>period.field+': '+(period.start??'unknown')+' to '+(period.end??'unknown')+' ('+period.distinctPeriods+' distinct dates'+(period.complete?', complete':', incomplete')+')').join('; ')}.</p>:null}
    {structureSummary?<p role="status"><strong>Cycle-time basis:</strong> {structureSummary.cycleBasis.basis} — {structureSummary.cycleBasis.evidence} <strong>Defect-unit semantics:</strong> {structureSummary.defectSemantics.basis} — {structureSummary.defectSemantics.evidence}</p>:null}
    {structureSummary?.repeatedTotals.length?<div role="status"><strong>Potential repeated aggregate totals:</strong><ul>{structureSummary.repeatedTotals.map((item,index)=><li key={item.measureField+item.groupField+item.groupValue+index}>{item.measureField} repeats {item.value} across {item.rowCount} rows for {item.groupField} {item.groupValue}. {item.evidence}</li>)}</ul></div>:null}
    {datasetInfo.suggestedMappings.map(mapping=><label key={mapping.sourceField} style={{display:'block',marginTop:12,paddingBottom:10,borderBottom:'1px solid #e4eaf0'}}><strong>{mapping.sourceField}</strong><small style={{display:'block'}}>Suggested meaning: {mapping.proposedConcept==='UNKNOWN'?'Unresolved':mapping.proposedConcept} · match certainty {Math.round(mapping.confidence*100)}% · {mapping.confirmationStatus==='AUTO_CONFIRMED'?'matched automatically':mapping.confirmationStatus==='USER_CONFIRMED'?'confirmed by you':'needs confirmation'}{mapping.ambiguous?' · ambiguous':''}</small><small style={{display:'block',color:'#526273'}}>{mapping.evidence}</small>{mapping.alternatives.length?<small style={{display:'block',color:'#526273'}}>Alternatives: {mapping.alternatives.map(item=>item.concept+' ('+Math.round(item.confidence*100)+'%)').join(', ')}</small>:null}<select aria-label={'Operations meaning of '+mapping.sourceField} value={fieldChoices[mapping.sourceField]??datasetInfo.confirmedMappings.find(item=>item.sourceField===mapping.sourceField&&OPERATIONS_ALLOWED_FIELD_CONCEPTS.has(item.canonicalConcept))?.canonicalConcept??''} disabled={!canAnalyze||confirming||confirmationLoading||busy} onChange={event=>setFieldChoices(current=>({...current,[mapping.sourceField]:event.target.value}))} style={{display:'block',width:'100%',padding:8,marginTop:4}}><option value="">Leave unassigned — it can be suggested again; choose Do not use to exclude it</option>{[...OPERATIONS_BASE_FIELD_CONCEPTS,...OPERATIONS_FIELD_CONCEPTS].map(concept=><option key={concept} value={concept}>{concept==='IGNORE'?'Do not use for business metrics':concept}</option>)}</select></label>)}
    <button type="button" disabled={!canAnalyze||confirming||confirmationLoading||busy||!datasetInfo} onClick={()=>void confirmDomainDetails()} style={{marginTop:18}}>{confirming?'Saving field mappings…':confirmed?'Save field corrections and recalculate':'Apply field mappings and start analysis'}</button>
   </>:null}
  </section>:null}
  <section className="av-card av-setup-panel" aria-live="polite" aria-label="Operations preparation status">
   <h2>Your Operations dashboard</h2>
   <p>Your data was added and prepared in Studio. Operations evaluates each supported measure from the records and available relationships.</p>
   {!autoStart||!handoffDatasetId||!handoffVersionId?<p role="status">Go back to Studio to add and prepare your data before continuing.</p>:null}
   {!canAnalyze||!canCreate?<p role="alert">Your workspace role does not allow analysis or dashboard creation. Ask a workspace owner to grant the required access.</p>:null}
   {!busy&&message?<p role="status">{message}</p>:null}
   {analysis?<section aria-label="Your available Operations results"><h3>Your available Operations results</h3><p>{operationsReady?'Available Operations metrics are ready and can be included in your dashboard.':'No Operations metrics are ready yet. Each metric remains unavailable only when its own source evidence or required fields are missing.'}</p><ul>{OPERATIONS_METRICS.map(metric=>{const outcome=outcomes.find(item=>item.key===metric.key);return <li key={metric.key}><strong>{metric.label}:</strong> {outcome?.status==='READY'&&typeof outcome.value==='number'?outcome.value.toLocaleString():outcome?.reason??outcome?.status??'Not available for this current data'}</li>;})}</ul></section>:null}
   <details><summary>Operational calculation requirements</summary><ul>
    <li>Row grain is inferred only where prepared identifiers establish it; unknown grain does not disable unrelated measures.</li>
    <li>Each measure is checked for complete, nonnegative values and repeated order totals before aggregation.</li>
    <li>Productivity and cycle-time ratios use the same selected records for numerator and denominator.</li>
    <li>Operational errors remain separate from defective units; defect rate requires explicit defect semantics and inspected-unit records.</li>
   </ul></details>
   {createdViewId?<p><button type="button" disabled={busy||confirming} onClick={()=>onCreatedRef.current(createdViewId)}>Open Operations dashboard</button></p>:null}
   {needsStudio?<p><button type="button" onClick={onExit}>Return to Studio to select the current data</button></p>:null}
   {canRetry?<p><button type="button" onClick={()=>{setCreatedViewId(null);setMessage('Retrying Operations analysis for the same current data version…');setJob(null);setRetryNonce(value=>value+1);}}>Retry Operations analysis</button></p>:null}
  </section>
 </DashboardSetupFrame>;
}
