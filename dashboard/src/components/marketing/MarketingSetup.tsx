'use client';

import {useEffect,useRef,useState} from 'react';
import type {ReactNode} from 'react';
import {dashboardAuthenticatedFetch} from '../../lib/dashboard-authenticated-fetch';
import {formatDashboardMetricValue} from '../../engines/metrics/format';
import {customerErrorMessage} from '../../features/errors/customer-message';
import {useWorkspacePermission} from '../workspace/WorkspacePermissions';
import DashboardSetupFrame from '../studio/DashboardSetupFrame';
import DashboardPreparationProgress from '../studio/DashboardPreparationProgress';
import {MARKETING_AUTO_MAPPING_CONFIDENCE,MARKETING_FIELD_CONCEPTS,MARKETING_BASE_FIELD_CONCEPTS,MARKETING_METRICS} from '../../engines/marketing/contracts';

type MarketingOutcome={key:string;label?:string;status:string;value?:number|null;reason?:string;definition?:{format:'CURRENCY'|'COUNT'|'PERCENT'|'MULTIPLE'};lineage?:{currency?:string|null}};
type MarketingAnalysis={id:string;status:string;quality?:{status?:string};outcomes?:MarketingOutcome[]}|null;
type MarketingJob={id:string;status:string;progress?:number;result?:{viewId?:string;templateUnavailable?:boolean;upgradeRequired?:boolean;dashboardLimitReached?:boolean}}|null;
type MarketingDatasetInfo={id:string;latestVersionId:string|null;suggestedMappings:{sourceField:string;proposedConcept:string;confidence?:number;evidence?:string}[];confirmedMappings:{sourceField:string;canonicalConcept:string}[];metricRules:Record<string,unknown>|null};
type MarketingIdentification={interpretation:{sourceMetadata:{provider:'GOOGLE_ADS'|'GOOGLE_ANALYTICS'|'UNKNOWN';apiVersions:string[];timezone:string|null;evidence:string[]};attribution:{sourceReported:boolean;revenueField:string|null;conversionField:string|null;evidence:string[]};revenueBasis:{reportedField:string|null;basis:'GROSS'|'NET'|'UNKNOWN';grossField:string|null;netField:string|null;adjustmentFields:string[];evidence:string};acquisitionPopulation:{entityField:string|null;acquisitionField:string|null;sourceAttributed:boolean;status:'SAFE'|'AMBIGUOUS'|'NO_ENTITY_ID'|'NO_ACQUISITION_FIELD';overlapRows:number;evidence:string};spendAggregation:{status:'SAFE'|'DEDUPLICATED'|'AMBIGUOUS'|'NOT_PRESENT';field:string|null;campaignField:string|null;dateField:string|null;channelField:string|null;conversionField:string|null;deduplicatedGroups:number;evidence:string[]};currency:{field:string|null;values:string[];mode:'SINGLE'|'MULTI'|'UNSPECIFIED';conflict:boolean;evidence:string};rowGrain:{level:'CONVERSION'|'CAMPAIGN_DAY'|'CAMPAIGN'|'RECORD'|'UNKNOWN';keyFields:string[];evidence:string};fields:{name:string;concept:string;confidence:number;evidence:string}[];confirmedMappings:{sourceField:string;canonicalConcept:string;confidence:number;evidence:string}[];ambiguousFields:string[];dateCandidates:{field:string;score:number;evidence:string}[];warnings:string[];relationships:{from:string;relation:string;to:string;evidence:string;confidence:number}[];grainKeys:{fields:string[];unique:boolean;confidence:number;evidence:string}[]}};
type MarketingSetupProps={
 workspaceId:string;
 onExit:()=>void;
 onCreated:(viewId:string)=>void;
 handoffDatasetId?:string;
 handoffVersionId?:string;
 autoStart?:boolean;
 navigation?:ReactNode;
};

export default function MarketingSetup({workspaceId,onExit,onCreated,handoffDatasetId,handoffVersionId,autoStart=false,navigation}:MarketingSetupProps){
 const canAnalyze=useWorkspacePermission('analysis.manage');
 const canCreate=useWorkspacePermission('views.manage');
 const api='/dashboard/app/api/workspaces/'+encodeURIComponent(workspaceId);
 const [analysis,setAnalysis]=useState<MarketingAnalysis>(null);
 const [job,setJob]=useState<MarketingJob>(null);
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 const [started,setStarted]=useState(false);
 const [retryNonce,setRetryNonce]=useState(0);
 const [datasetInfo,setDatasetInfo]=useState<MarketingDatasetInfo|null>(null);
 const [identification,setIdentification]=useState<MarketingIdentification['interpretation']|null>(null);
 const [fieldChoices,setFieldChoices]=useState<Record<string,string>>({});
 const [confirmationLoading,setConfirmationLoading]=useState(false);
 const [confirming,setConfirming]=useState(false);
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
   .then(async response=>{if(!response.ok)throw new Error('Unable to load the prepared dataset details for Marketing confirmation.');return response.json() as Promise<{datasets:MarketingDatasetInfo[]}>;})
   .then(async data=>{
    if(!active)return;
    const found=data.datasets.find(item=>item.id===handoffDatasetId);
    if(!found||found.latestVersionId!==handoffVersionId)throw new Error('The handed-off Marketing dataset version is no longer active. Return to Studio and select the current data.');
    const configKey=handoffDatasetId+':'+handoffVersionId;
    if(autoConfiguredVersion.current===configKey)return;
    autoConfiguredVersion.current=configKey;
    const identificationResponse=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/marketing-identification?versionId='+encodeURIComponent(handoffVersionId),{cache:'no-store'});
    if(!identificationResponse.ok)throw new Error(identificationResponse.status===409?'The prepared Marketing version changed. Return to Studio and select the current version.':'Marketing could not interpret the prepared dataset.');
    const identified=await identificationResponse.json() as MarketingIdentification;
    if(!active)return;
    setIdentification(identified.interpretation);
    const suggestedMappings=identified.interpretation.fields.map(field=>({sourceField:field.name,proposedConcept:field.concept,confidence:field.confidence,evidence:field.evidence}));
    setDatasetInfo({...found,suggestedMappings});
    const safeExisting=found.confirmedMappings.filter(item=>[...MARKETING_BASE_FIELD_CONCEPTS,...MARKETING_FIELD_CONCEPTS].includes(item.canonicalConcept as never));
    const automaticSources=new Set(identified.interpretation.confirmedMappings.map(item=>item.sourceField));
    const existingSources=new Set(safeExisting.map(item=>item.sourceField));
    const inferredFieldChoices=Object.fromEntries([...identified.interpretation.confirmedMappings.filter(item=>item.confidence>=MARKETING_AUTO_MAPPING_CONFIDENCE&&!identified.interpretation.ambiguousFields.includes(item.sourceField)).map(item=>[item.sourceField,item.canonicalConcept]),...safeExisting.map(item=>[item.sourceField,item.canonicalConcept])]);
    setFieldChoices(inferredFieldChoices);
    const mappings=identified.interpretation.fields.flatMap(field=>{const canonicalConcept=inferredFieldChoices[field.name];return canonicalConcept&&(!automaticSources.has(field.name)||existingSources.has(field.name))?[{sourceField:field.name,canonicalConcept}]:[];});
    const baseRules=found.metricRules??{};
    const existingTimezone=typeof baseRules.timezone==='string'?baseRules.timezone:null;
    const inferredRules={versionId:handoffVersionId,timezone:identified.interpretation.sourceMetadata.timezone??existingTimezone,units:baseRules.units??{}};
    if(mappings.length){
     const fieldsResponse=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/confirm-fields',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'MARKETING',versionId:handoffVersionId,mappings})});
     if(!fieldsResponse.ok)throw new Error(fieldsResponse.status===409?'The prepared Marketing version changed. Return to Studio and select the current version.':'Marketing could not save suggested field meanings.');
    }
    if(mappings.length){
     const rulesResponse=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/confirm-metric-rules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'MARKETING',rules:inferredRules})});
     if(!rulesResponse.ok)throw new Error(rulesResponse.status===409?'The prepared Marketing version changed. Return to Studio and select the current version.':'Marketing could not save its version-bound automatic settings.');
    }
    setConfirmed(true);
    setMessage(mappings.length?'Marketing field meanings were saved. Currency, attribution and spend handling are inferred from source evidence; independent Marketing calculations are starting.':'No high-confidence field mappings were available. Marketing will still analyse the prepared data and report only calculations supported by source evidence; review an ambiguous field only if needed.');
   })
   .catch(error=>{autoConfiguredVersion.current=null;if(active)setMessage(error instanceof Error?error.message:'Unable to complete automatic Marketing configuration.');})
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
  setStarted(true);
  setBusy(true);
  setMessage('Starting Marketing analysis for the current data version…');

  async function readResponse(response:Response){
   const body=await response.json().catch(()=>({}));
   if(!response.ok){
    if(body.error==='CONFIRMATION_REQUIRED'){
     setConfirmed(false);
     throw Error('The current Marketing field mappings or version-bound configuration need refreshing. Review only ambiguous field meanings below.');
    }
    throw Error(customerErrorMessage(typeof body.error==='string'?body.error:'',response.status,'analysis'));
   }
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
     else if(result?.templateUnavailable){setConfirmed(false);setMessage('The current data does not yet support a Marketing dashboard metric. Review the available results and correct any genuinely ambiguous field mappings below.');}
     else setMessage('Marketing analysis completed without returning a dashboard ID. Return to Studio to review your data and try again.');
     return;
    }
    if(['FAILED','CANCELLED'].includes(currentJob?.status??'')){
     setMessage('Marketing analysis did not finish successfully. Review the prepared data and Marketing field mappings here before retrying.');
     return;
    }
    setMessage('Waiting for the Marketing analysis job to become available…');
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
     body:JSON.stringify({versionId,template:'MARKETING'})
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
  if(!canAnalyze||confirming||!datasetInfo||!handoffDatasetId||!handoffVersionId)return;
  if(datasetInfo.latestVersionId!==handoffVersionId){setMessage('The prepared Marketing version changed. Return to Studio and select the current version.');return;}
  const automaticSources=new Set(identification?.confirmedMappings.map(mapping=>mapping.sourceField)??[]);
  const existingSources=new Set(datasetInfo.confirmedMappings.filter(item=>[...MARKETING_BASE_FIELD_CONCEPTS,...MARKETING_FIELD_CONCEPTS].includes(item.canonicalConcept as never)).map(item=>item.sourceField));
  const mappings=datasetInfo.suggestedMappings.flatMap(mapping=>{
   const canonicalConcept=fieldChoices[mapping.sourceField];
   return canonicalConcept&&(!automaticSources.has(mapping.sourceField)||existingSources.has(mapping.sourceField))?[{sourceField:mapping.sourceField,canonicalConcept}]:[];
  });
  setConfirming(true);setMessage('');
  try{
   if(mappings.length){
    const response=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/confirm-fields',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'MARKETING',versionId:handoffVersionId,mappings})});
    if(!response.ok)throw new Error(response.status===409?'The prepared Marketing version changed. Return to Studio and reload the dataset.':'Marketing field corrections could not be saved.');
   }
   if(mappings.length){
    const baseRules=datasetInfo.metricRules??{};
    const existingTimezone=typeof baseRules.timezone==='string'?baseRules.timezone:null;
    const rules={versionId:handoffVersionId,timezone:identification?.sourceMetadata.timezone??existingTimezone,units:baseRules.units??{}};
    const rulesResponse=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/confirm-metric-rules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'MARKETING',rules})});
    if(!rulesResponse.ok)throw new Error('Marketing field corrections were saved, but the version-bound Marketing configuration could not be refreshed.');
   }
   setConfirmed(true);setMessage(mappings.length?'Marketing field corrections saved. Currency, attribution and spend handling remain automatic.':'No manual corrections were needed. Marketing is recalculating from the available source evidence and will leave unsupported measures unavailable.');
  }catch(error){setMessage(error instanceof Error?error.message:'Unable to save Marketing field corrections.');}
  finally{setConfirming(false);}
 }

 const outcomes=analysis?.outcomes??[];
 const ready=new Set(outcomes.filter(item=>item.status==='READY').map(item=>item.key));
 const marketingReady=ready.has('MARKETING_SPEND')&&ready.has('ATTRIBUTED_REVENUE')&&ready.has('MARKETING_ROI');
 const needsStudio=Boolean(message&&(/Return to Studio|review the current dataset/i.test(message)));
 const root='/dashboard/app/workspaces/'+encodeURIComponent(workspaceId);
 return <DashboardSetupFrame title="Marketing dashboard" description={confirmationLoading||busy||confirmed||analysis?.status==='READY'?'':"Add your data in Studio. Marketing interprets the prepared source automatically and asks for review only when a field meaning is genuinely ambiguous."} objective="Marketing" journeyStage={confirmationLoading||busy||confirmed||analysis?.status==='READY'?undefined:job?.result?.viewId?'DASHBOARD_READY':analysis?'DASHBOARD_GENERATION':'DOMAIN_CONFIRMATION'} navigation={navigation} status={<><DashboardPreparationProgress
   activity={confirmationLoading?'Interpreting':analysis?.status==='READY'?'Generating':busy?(job?.status==='QUEUED'?'Preparing':'Calculating'):undefined}
   upload={{status:'complete',detail:'Your data is ready.'}}
   validation={{status:autoStart&&handoffDatasetId&&handoffVersionId?'complete':'waiting',detail:autoStart&&handoffDatasetId&&handoffVersionId?'Your data has passed Studio checks.':'Waiting for data from Studio.'}}
   preparation={{status:datasetInfo?'complete':'waiting',detail:datasetInfo?'Studio has finished preparing your data.':'Starts when your data is ready.'}}
   calculation={{status:busy?'active':analysis?.status==='READY'?'complete':analysis?'attention':confirmed?'active':'waiting',detail:busy?'Calculating your available results…':analysis?'Your results are ready.':confirmed?'Starting calculations…':'Starts after automatic interpretation.'}}}
   generation={{status:job?.result?.viewId?'complete':job?.status==='FAILED'||job?.status==='CANCELLED'?'attention':analysis?.status==='READY'?'active':'waiting',detail:job?.result?.viewId?'Your Marketing dashboard is ready.':job?.status==='FAILED'||job?.status==='CANCELLED'?'Dashboard creation needs attention.':analysis?.status==='READY'?'Preparing your dashboard from the available results.':'Starts after automatic interpretation.'}}
  /></>} actions={<>
  
<div className="av-setup-actions"><a href={root}>My dashboards</a><button type="button" onClick={onExit} disabled={busy}>Choose a different objective</button></div></>}>
  {autoStart&&handoffDatasetId&&handoffVersionId&&!confirmationLoading&&!busy&&!confirmed&&analysis?.status!=='READY'?<section className="av-card av-setup-panel" aria-label="Marketing field mapping review">
   <h2>Review ambiguous Marketing fields</h2>
   <p>Marketing identifies fields from the current data's names and observed values. Only unambiguous mappings at or above the shared automatic-match certainty threshold ({Math.round(MARKETING_AUTO_MAPPING_CONFIDENCE*100)}%) are preselected. Lower-match certainty or ambiguous suggestions cannot become metric inputs unless you explicitly choose and confirm their meanings. Metric readiness is evaluated independently from source evidence. Source attribution is never inferred from campaign/channel co-occurrence; repeated spend is deduplicated only when identifiers prove the relationship; currency totals remain separate. Studio remains responsible for upload and preparation.</p>
   {datasetInfo?<>
    {identification?<section aria-label="Marketing automatic evidence"><h3>Automatic interpretation</h3><p>Source: {identification.sourceMetadata.provider} · API: {identification.sourceMetadata.apiVersions.join(', ')||'No connector metadata'}</p><p>Source timezone: {identification.sourceMetadata.timezone??'Not established'}</p><p>{identification.sourceMetadata.evidence.join(' ')}</p><p>Attribution: {identification.attribution.sourceReported?'Explicit source-attributed fields identified.':'Not established; generic conversions and revenue remain non-attributed.'}</p><p>Revenue basis: {identification.revenueBasis.basis}. {identification.revenueBasis.evidence}</p><p>Acquisition population: {identification.acquisitionPopulation.status}. {identification.acquisitionPopulation.evidence}</p><p>Spend aggregation: {identification.spendAggregation.status}. {identification.spendAggregation.evidence.join(' ')}</p><p>Currency: {identification.currency.values.join(', ')||'Not established'}. {identification.currency.evidence}</p><p>Observed row grain: {identification.rowGrain.level} — {identification.rowGrain.evidence}</p></section>:null}
    {identification?.warnings.length?<section aria-label="Marketing interpretation warnings"><h3>Automatic interpretation notes</h3><ul>{identification.warnings.map((warning,index)=><li key={index}>{warning}</li>)}</ul></section>:null}
    {identification?.dateCandidates.length>1?<section aria-label="Choose the Marketing analysis date"><h3>Choose the date field for Marketing analysis</h3><p>Several columns may represent dates. Select the one that should define the analysis timeline. This field mapping is saved with the prepared version; other date columns remain available for you to classify individually.</p><label>Analysis date<select aria-label="Analysis date field" value={identification.dateCandidates.find(candidate=>fieldChoices[candidate.field]==='TIME')?.field??''} disabled={!canAnalyze||confirming||confirmationLoading} onChange={event=>setFieldChoices(current=>({...current,...Object.fromEntries(identification.dateCandidates.map(candidate=>[candidate.field,candidate.field===event.target.value?'TIME':'']))}))} style={{display:'block',width:'100%',padding:8,marginTop:4}}><option value="">Choose a date field</option>{identification.dateCandidates.map(candidate=><option key={candidate.field} value={candidate.field}>{candidate.field} — {Math.round(candidate.score*100)}% confidence</option>)}</select></label><ul>{identification.dateCandidates.map(candidate=><li key={candidate.field}><strong>{candidate.field}</strong> — {candidate.evidence}</li>)}</ul></section>:null}
    {identification?.relationships.length?<details><summary>Related columns</summary><ul>{identification.relationships.map((relationship,index)=><li key={index}><strong>{relationship.from}</strong> {relationship.relation} <strong>{relationship.to}</strong> — {relationship.evidence}</li>)}</ul></details>:null}
    {identification?.grainKeys.length?<details><summary>What each row may represent</summary><ul>{identification.grainKeys.map((key,index)=><li key={index}><strong>{key.fields.join(' + ')}</strong> — distinct across all prepared rows · match certainty {Math.round(key.confidence*100)}%. {key.evidence}</li>)}</ul><p>These inferred keys support Marketing's automatic row-grain and repeated-spend checks. No row-grain confirmation is required; when the source does not establish a safe relationship, only the affected spend calculation is withheld.</p></details>:null}
    <h3>Column meanings</h3>
    {datasetInfo.suggestedMappings.filter(mapping=>identification?.ambiguousFields.includes(mapping.sourceField)||((mapping.confidence??0)<MARKETING_AUTO_MAPPING_CONFIDENCE&&mapping.proposedConcept!=='UNKNOWN')).map(mapping=><label key={mapping.sourceField} style={{display:'block',marginTop:10}}><strong>{mapping.sourceField}</strong><small style={{display:'block'}}>Suggested meaning: {mapping.proposedConcept} · match certainty {Math.round((mapping.confidence??0)*100)}%</small>{mapping.evidence?<small style={{display:'block',color:'#526273'}}>{mapping.evidence}</small>:null}<select aria-label={'Marketing meaning of '+mapping.sourceField} value={fieldChoices[mapping.sourceField]??''} disabled={!canAnalyze||confirming||confirmationLoading} onChange={event=>setFieldChoices(current=>({...current,[mapping.sourceField]:event.target.value}))} style={{display:'block',width:'100%',padding:8,marginTop:4}}><option value="">Choose a meaning</option>{[...MARKETING_BASE_FIELD_CONCEPTS,...MARKETING_FIELD_CONCEPTS].map(concept=><option key={concept} value={concept}>{concept==='IGNORE'?'Do not use for business metrics':concept}</option>)}</select></label>)}
    <button type="button" disabled={!canAnalyze||confirming||confirmationLoading||!datasetInfo} onClick={()=>void confirmDomainDetails()} style={{marginTop:18}}>{confirming?'Saving field mappings…':'Save field corrections and recalculate'}</button>
   </>:null}
  </section>:null}
  <section className="av-card av-setup-panel" aria-live="polite" aria-label="Marketing preparation status">
   <h2>Your Marketing dashboard</h2>
   <p>Your data was added and prepared in Studio. Marketing calculates each supported measure from source evidence and asks for correction only when a field meaning is ambiguous.</p>
   {!autoStart||!handoffDatasetId||!handoffVersionId?<p role="status">Go back to Studio to add and prepare your data before continuing.</p>:null}
   {!canAnalyze||!canCreate?<p role="alert">Your workspace role does not allow analysis or dashboard creation. Ask a workspace owner to grant the required access.</p>:null}
   {!busy&&message?<p role="status">{message}</p>:null}
   {analysis?<section aria-label="Your available Marketing results"><h3>Your available Marketing results</h3><p>{marketingReady?'The core source-supported Marketing measures are available.':'The dashboard only shows results that can be tied back to your source data. Unconfirmed attribution or repeated spend is not counted.'}</p><ul>{MARKETING_METRICS.map(metric=>{const outcome=outcomes.find(item=>item.key===metric.key);return <li key={metric.key}><strong>{metric.label}:</strong> {outcome?.status==='READY'&&typeof outcome.value==='number'?formatDashboardMetricValue(outcome.value,outcome.definition?.format??'COUNT','en-US',outcome.lineage?.currency??null):outcome?.reason??outcome?.status??'Not available for this current data'}</li>;})}</ul></section>:null}
   <details><summary>Marketing calculation requirements</summary><ul><li>Attributed conversions and revenue are reported only when source metadata or field semantics establish attribution. Generic conversions and revenue remain non-attributed measures.</li><li>Marketing spend is deduplicated only where campaign, date and conversion identifiers prove repeated spend represents one spend record.</li><li>Currency is inferred from source fields and monetary metrics are calculated separately for each currency. No conversion is assumed.</li><li>Customer acquisition cost (CAC) is calculated automatically only when source-attributed new-customer counts, unique customer identities without overlap, and compatible non-duplicated spend are established. No CAC confirmation is requested.</li><li>ROI is revenue-based and must not be presented as net-profit ROI.</li></ul></details>
   {needsStudio?<p><a className="av-button-primary" href={root+'/studio'}>Return to Studio to select the current data</a></p>:null}
   {started&&confirmed&&job?.status==='COMPLETED'&&!job.result?.viewId&&canAnalyze?<button type="button" disabled={busy} onClick={()=>{setJob(null);setAnalysis(null);setMessage('Retrying Marketing analysis for the same current data…');setRetryNonce(value=>value+1);}}>Retry Marketing analysis</button>:null}
  </section>
 </DashboardSetupFrame>;
}
