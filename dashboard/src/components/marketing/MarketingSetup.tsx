'use client';

import {useEffect,useRef,useState} from 'react';
import {dashboardAuthenticatedFetch} from '../../lib/dashboard-authenticated-fetch';
import {formatDashboardMetricValue} from '../../engines/metrics/format';
import {customerErrorMessage} from '../../features/errors/customer-message';
import {useWorkspacePermission} from '../workspace/WorkspacePermissions';
import DashboardSetupFrame from '../studio/DashboardSetupFrame';
import DashboardPreparationProgress from '../studio/DashboardPreparationProgress';
import type {DashboardJourneyStage} from '../studio/dashboard-journey-contracts';
import {MARKETING_AUTO_MAPPING_CONFIDENCE,MARKETING_FIELD_CONCEPTS,MARKETING_BASE_FIELD_CONCEPTS,MARKETING_METRICS} from '../../engines/marketing/contracts';
import {marketingQuestions,type MarketingAssumption} from '../../engines/marketing/questions';
import {suggestmarketingAnswers} from '../../engines/marketing/smart-defaults';

type MarketingOutcome={key:string;label?:string;status:string;value?:number|null;reason?:string;definition?:{format:'CURRENCY'|'COUNT'|'PERCENT'|'MULTIPLE'};lineage?:{currency?:string|null}};
type MarketingAnalysis={id:string;status:string;quality?:{status?:string};outcomes?:MarketingOutcome[]}|null;
type MarketingJob={id:string;status:string;progress?:number;result?:{viewId?:string;templateUnavailable?:boolean;requiredQuestionsUnanswered?:string[];optionalQuestionsUnanswered?:string[];upgradeRequired?:boolean;dashboardLimitReached?:boolean}}|null;
type MarketingDatasetInfo={id:string;latestVersionId:string|null;suggestedMappings:{sourceField:string;proposedConcept:string;confidence?:number;evidence?:string}[];confirmedMappings:{sourceField:string;canonicalConcept:string}[];metricRules:Record<string,unknown>|null};
type MarketingIdentification={interpretation:{attribution:{sourceReported:boolean;revenueField:string|null;conversionField:string|null;evidence:string[]};spendAggregation:{status:'SAFE'|'DEDUPLICATED'|'AMBIGUOUS'|'NOT_PRESENT';field:string|null;campaignField:string|null;dateField:string|null;conversionField:string|null;deduplicatedGroups:number;evidence:string[]};currency:{field:string|null;values:string[];mode:'SINGLE'|'MULTI'|'UNSPECIFIED';evidence:string};rowGrain:{level:'CONVERSION'|'CAMPAIGN_DAY'|'CAMPAIGN'|'RECORD'|'UNKNOWN';keyFields:string[];evidence:string};fields:{name:string;concept:string;confidence:number;evidence:string}[];confirmedMappings:{sourceField:string;canonicalConcept:string;confidence:number;evidence:string}[];ambiguousFields:string[];dateCandidates:{field:string;score:number;evidence:string}[];warnings:string[];relationships:{from:string;relation:string;to:string;evidence:string;confidence:number}[];grainKeys:{fields:string[];unique:boolean;confidence:number;evidence:string}[]}};
type MarketingSetupProps={
 workspaceId:string;
 onExit:()=>void;
 onCreated:(viewId:string)=>void;
 handoffDatasetId?:string;
 handoffVersionId?:string;
 autoStart?:boolean;
};

export default function MarketingSetup({workspaceId,onExit,onCreated,handoffDatasetId,handoffVersionId,autoStart=false}:MarketingSetupProps){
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
 const [ruleChoices,setRuleChoices]=useState<Record<string,string>>({});
 const [marketingAssumptions,setMarketingAssumptions]=useState<MarketingAssumption[]>([]);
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
    const inferredFieldChoices=Object.fromEntries([...identified.interpretation.confirmedMappings.filter(item=>item.confidence>=MARKETING_AUTO_MAPPING_CONFIDENCE&&!identified.interpretation.ambiguousFields.includes(item.sourceField)).map(item=>[item.sourceField,item.canonicalConcept]),...safeExisting.map(item=>[item.sourceField,item.canonicalConcept])]);
    setFieldChoices(inferredFieldChoices);
    const savedRules=found.metricRules??{};
    const suggestions=suggestmarketingAnswers(savedRules,{fields:identified.interpretation.fields});
    setMarketingAssumptions(suggestions.assumptions);
    setRuleChoices({
     ...Object.fromEntries(marketingQuestions.map(question=>{const value=suggestions.answers[question.key];return [question.key,value===null||value===undefined?'':String(value)];})),
     currency:typeof savedRules.currency==='string'?savedRules.currency:''
    });
    const mappings=identified.interpretation.fields.flatMap(field=>{const canonicalConcept=inferredFieldChoices[field.name];return canonicalConcept?[{sourceField:field.name,canonicalConcept}]:[];});
    if(mappings.length){
     const baseRules=found.metricRules??{versionId:handoffVersionId,grain:'RECORD',currency:null,currencyMode:'UNSPECIFIED',revenueBasis:'UNKNOWN',costBasis:'UNKNOWN',refundsIncluded:null,discountsIncluded:null,taxIncluded:null,shippingIncluded:null,cancellationTreatment:'UNKNOWN',returnTreatment:'UNKNOWN',rowAmountsConfirmed:false};
     const answer=suggestions.answers;
     const inferredCurrencyMode=answer.currencyMode==='SINGLE'?'SINGLE':answer.currencyMode==='MULTI'?'MULTI':'UNSPECIFIED';
     const inferredCurrency=inferredCurrencyMode==='SINGLE'&&typeof baseRules.currency==='string'&&/^[A-Z]{3}$/.test(baseRules.currency)?baseRules.currency:null;
     // Explicitly saved values, including unresolved sentinels/null, take precedence over suggestions.
     const savedRulesForPreservation=baseRules as Record<string,unknown>;
     const keepSaved=(key:string,suggested:unknown)=>savedRulesForPreservation[key]!==undefined?savedRulesForPreservation[key]:suggested;
     const inferredRules={...baseRules,versionId:handoffVersionId,
      currencyMode:keepSaved('currencyMode',inferredCurrencyMode),currency:keepSaved('currency',inferredCurrency),
      marketingAttribution:keepSaved('marketingAttribution',answer.marketingAttribution==='SOURCE_REPORTED'?'SOURCE_REPORTED':'UNCONFIRMED'),
      revenueBasis:keepSaved('revenueBasis',answer.revenueBasis==='NET'||answer.revenueBasis==='GROSS'?answer.revenueBasis:'UNKNOWN'),
      marketingAcquisitionsConfirmed:keepSaved('marketingAcquisitionsConfirmed',typeof answer.marketingAcquisitionsConfirmed==='boolean'?answer.marketingAcquisitionsConfirmed:undefined),
      marketingSpendDeduplicated:keepSaved('marketingSpendDeduplicated',typeof answer.marketingSpendDeduplicated==='boolean'?answer.marketingSpendDeduplicated:undefined)};
     const fieldsResponse=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/confirm-fields',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'MARKETING',versionId:handoffVersionId,mappings})});
     if(!fieldsResponse.ok)throw new Error(fieldsResponse.status===409?'The prepared Marketing version changed. Return to Studio and select the current version.':'Marketing could not save suggested field meanings.');
     const rulesResponse=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/confirm-metric-rules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'MARKETING',rules:inferredRules})});
     if(!rulesResponse.ok)throw new Error(rulesResponse.status===409?'The prepared Marketing version changed. Return to Studio and select the current version.':'Marketing could not save suggested business rules.');
     setConfirmed(true);
     setMessage('Marketing suggestions saved. Analysis is recalculating; unresolved decisions will be shown for review before dashboard creation.');
    } else {
     setMessage('Review the proposed Marketing column meanings and choose at least one supported field before analysis can start.');
    }
   })
   .catch(error=>{autoConfiguredVersion.current=null;if(active)setMessage(error instanceof Error?error.message:'Unable to load Marketing confirmations.');})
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
   if(!response.ok)throw Error(body.error==='CONFIRMATION_REQUIRED'
    ?'This current data still needs your review. Review the Marketing fields and business rules below, then submit them again.'
    :customerErrorMessage(typeof body.error==='string'?body.error:'',response.status,'analysis'));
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
     else if(result?.requiredQuestionsUnanswered?.length){setConfirmed(false);const labels=result.requiredQuestionsUnanswered.map(key=>marketingQuestions.find(question=>question.key===key)?.label??key);setMessage('Analysis completed, but dashboard creation needs these Marketing answers: '+labels.join('; ')+'. Review the questions below and confirm again to recalculate.');}
     else if(result?.templateUnavailable){setConfirmed(false);setMessage('The current data does not yet contain the confirmed Marketing metrics required by this dashboard. Review the unresolved Marketing rules and available results below.');}
     else setMessage('Marketing analysis completed without returning a dashboard ID. Return to Studio to review your data and try again.');
     return;
    }
    if(['FAILED','CANCELLED'].includes(currentJob?.status??'')){
     setMessage('Marketing analysis did not finish successfully. Review the prepared data and Marketing-specific confirmations here before retrying.');
     return;
    }
    setMessage('Waiting for the Marketing analysis job to become available…');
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
     body:JSON.stringify({versionId,template:'MARKETING'})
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
  if(datasetInfo.latestVersionId!==handoffVersionId){setMessage('The prepared Marketing version changed. Return to Studio and select the current version.');return;}
  const mappings=datasetInfo.suggestedMappings.flatMap(mapping=>{
   const canonicalConcept=fieldChoices[mapping.sourceField];
   return canonicalConcept?[{sourceField:mapping.sourceField,canonicalConcept}]:[];
  });
  if(!mappings.length){setMessage('There are no confirmed Marketing field corrections to save. Automatic interpretation will use the available source evidence.');return;}
  setConfirming(true);setMessage('');
  try{
   const response=await dashboardAuthenticatedFetch(api+'/datasets/'+encodeURIComponent(handoffDatasetId)+'/confirm-fields',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'MARKETING',versionId:handoffVersionId,mappings})});
   if(!response.ok)throw new Error(response.status===409?'The prepared Marketing version changed. Return to Studio and reload the dataset.':'Marketing field corrections could not be saved.');
   setConfirmed(true);setMessage('Marketing field corrections saved. Automatic interpretation is recalculating the supported measures.');
  }catch(error){setMessage(error instanceof Error?error.message:'Unable to save Marketing field corrections.');}
  finally{setConfirming(false);}
 }

 const outcomes=analysis?.outcomes??[];
 const ready=new Set(outcomes.filter(item=>item.status==='READY').map(item=>item.key));
 const marketingReady=ready.has('MARKETING_SPEND')&&ready.has('ATTRIBUTED_REVENUE')&&ready.has('MARKETING_ROI');
 const needsStudio=Boolean(message&&(/Return to Studio|review the current dataset/i.test(message)));
 const root='/dashboard/app/workspaces/'+encodeURIComponent(workspaceId);
 const marketingJourneyStage:DashboardJourneyStage=job?.result?.viewId?'DASHBOARD_READY':confirmed&&started?'DASHBOARD_GENERATION':'DOMAIN_CONFIRMATION';
 return <DashboardSetupFrame title="Marketing dashboard" description="Add your data in Studio. Marketing interprets the prepared source automatically and asks for review only when a field meaning is genuinely ambiguous." objective="Marketing" journeyStage={job?.result?.viewId?'DASHBOARD_READY':job?.result?.requiredQuestionsUnanswered?.length?'DOMAIN_CONFIRMATION':busy||confirmed||analysis?'DASHBOARD_GENERATION':'DOMAIN_CONFIRMATION'} actions={<>
  <DashboardPreparationProgress
   upload={{status:'complete',detail:'Your data is ready.'}}
   validation={{status:autoStart&&handoffDatasetId&&handoffVersionId?'complete':'waiting',detail:autoStart&&handoffDatasetId&&handoffVersionId?'Your data has passed Studio checks.':'Waiting for data from Studio.'}}
   preparation={{status:datasetInfo?'complete':'waiting',detail:datasetInfo?'Studio has finished preparing your data.':'Starts when your data is ready.'}}
   calculation={{status:busy?'active':analysis?.status==='READY'?'complete':analysis?'attention':confirmed?'active':'waiting',detail:busy?'Calculating your available results…':analysis?'Your results are ready.':confirmed?'Starting calculations…':'Starts after the required details are confirmed.'}}}
   generation={{status:job?.result?.viewId?'complete':job?.status==='FAILED'||job?.status==='CANCELLED'?'attention':analysis?.status==='READY'?'active':'waiting',detail:job?.result?.viewId?'Your Marketing dashboard is ready.':job?.status==='FAILED'||job?.status==='CANCELLED'?'Dashboard creation needs attention.':analysis?.status==='READY'?'Preparing your dashboard from the available results.':'Starts after the required details are confirmed.'}}
  />
<a href={root}>My dashboards</a><button type="button" onClick={onExit} disabled={busy}>Choose a different objective</button></>}>
  {autoStart&&handoffDatasetId&&handoffVersionId?<section className="av-card" aria-label="Marketing field and rule confirmations" style={{padding:20,border:'1px solid #d6e1eb',borderRadius:12,marginTop:16}}>
   <h2>Review ambiguous Marketing fields</h2>
   <p>Marketing identifies fields from the current data's names and observed values. Only unambiguous mappings at or above the shared automatic-match certainty threshold ({Math.round(MARKETING_AUTO_MAPPING_CONFIDENCE*100)}%) are preselected. Lower-match certainty or ambiguous suggestions cannot become metric inputs unless you explicitly choose and confirm their meanings. Metric readiness is evaluated independently from source evidence. Source attribution is never inferred from campaign/channel co-occurrence; repeated spend is deduplicated only when identifiers prove the relationship; currency totals remain separate. Studio remains responsible for upload and preparation.</p>
   {confirmationLoading?<p role="status">Loading prepared Marketing data…</p>:null}
   {datasetInfo?<>
    {identification?<section aria-label="Marketing automatic evidence"><h3>Automatic interpretation</h3><p>Attribution: {identification.attribution.sourceReported?'Explicit source-attributed fields identified.':'Not established; generic conversions and revenue remain non-attributed.'}</p><p>Spend aggregation: {identification.spendAggregation.status}. {identification.spendAggregation.evidence.join(' ')}</p><p>Currency: {identification.currency.values.join(', ')||'Not established'}. {identification.currency.evidence}</p><p>Observed row grain: {identification.rowGrain.level} — {identification.rowGrain.evidence}</p></section>:null}
    {identification?.warnings.length?<section aria-label="Marketing interpretation warnings"><h3>Automatic interpretation notes</h3><ul>{identification.warnings.map((warning,index)=><li key={index}>{warning}</li>)}</ul></section>:null}
    {identification?.dateCandidates.length>1?<section aria-label="Choose the Marketing analysis date"><h3>Choose the date field for Marketing analysis</h3><p>Several columns may represent dates. Select the one that should define the analysis timeline. This choice is saved with the field confirmations; other date columns remain available for you to classify individually.</p><label>Analysis date<select aria-label="Analysis date field" value={identification.dateCandidates.find(candidate=>fieldChoices[candidate.field]==='TIME')?.field??''} disabled={!canAnalyze||confirming||confirmationLoading} onChange={event=>setFieldChoices(current=>({...current,...Object.fromEntries(identification.dateCandidates.map(candidate=>[candidate.field,candidate.field===event.target.value?'TIME':'']))}))} style={{display:'block',width:'100%',padding:8,marginTop:4}}><option value="">Choose a date field</option>{identification.dateCandidates.map(candidate=><option key={candidate.field} value={candidate.field}>{candidate.field} — {Math.round(candidate.score*100)}% confidence</option>)}</select></label><ul>{identification.dateCandidates.map(candidate=><li key={candidate.field}><strong>{candidate.field}</strong> — {candidate.evidence}</li>)}</ul></section>:null}
    {identification?.relationships.length?<details><summary>Related columns</summary><ul>{identification.relationships.map((relationship,index)=><li key={index}><strong>{relationship.from}</strong> {relationship.relation} <strong>{relationship.to}</strong> — {relationship.evidence}</li>)}</ul></details>:null}
    {identification?.grainKeys.length?<details><summary>What each row may represent</summary><ul>{identification.grainKeys.map((key,index)=><li key={index}><strong>{key.fields.join(' + ')}</strong> — distinct across all prepared rows · match certainty {Math.round(key.confidence*100)}%. {key.evidence}</li>)}</ul><p>These suggestions show which columns appear to identify records. Confirm their meaning before relying on them.</p></details>:null}
    <h3>Column meanings</h3>
    {datasetInfo.suggestedMappings.filter(mapping=>identification?.ambiguousFields.includes(mapping.sourceField)||((mapping.confidence??0)<MARKETING_AUTO_MAPPING_CONFIDENCE&&mapping.proposedConcept!=='UNKNOWN')).map(mapping=><label key={mapping.sourceField} style={{display:'block',marginTop:10}}><strong>{mapping.sourceField}</strong><small style={{display:'block'}}>Suggested meaning: {mapping.proposedConcept} · match certainty {Math.round((mapping.confidence??0)*100)}%</small>{mapping.evidence?<small style={{display:'block',color:'#526273'}}>{mapping.evidence}</small>:null}<select aria-label={'Marketing meaning of '+mapping.sourceField} value={fieldChoices[mapping.sourceField]??''} disabled={!canAnalyze||confirming||confirmationLoading} onChange={event=>setFieldChoices(current=>({...current,[mapping.sourceField]:event.target.value}))} style={{display:'block',width:'100%',padding:8,marginTop:4}}><option value="">Choose a meaning</option>{[...MARKETING_BASE_FIELD_CONCEPTS,...MARKETING_FIELD_CONCEPTS].map(concept=><option key={concept} value={concept}>{concept==='IGNORE'?'Do not use for business metrics':concept}</option>)}</select></label>)}
    <button type="button" disabled={!canAnalyze||confirming||confirmationLoading||!datasetInfo} onClick={()=>void confirmDomainDetails()} style={{marginTop:18}}>{confirming?'Saving Marketing confirmations…':confirmed?'Save Marketing answers and recalculate':'Save field corrections and recalculate'}</button>
   </>:null}
  </section>:null}
  <section className="av-card" aria-live="polite" aria-label="Marketing preparation status" style={{padding:20,border:'1px solid #d6e1eb',borderRadius:12,marginTop:16}}>
   <h2>Your Marketing dashboard</h2>
   <p>Your data was added and prepared in Studio. This step confirms the marketing details needed to build your dashboard.</p>
   {!autoStart||!handoffDatasetId||!handoffVersionId?<p role="status">Go back to Studio to add and prepare your data before continuing.</p>:null}
   {!canAnalyze||!canCreate?<p role="alert">Your workspace role does not allow analysis or dashboard creation. Ask a workspace owner to grant the required access.</p>:null}
   {busy?<p role="status">{message||'Preparing Marketing dashboard…'}</p>:message?<p role="status">{message}</p>:null}
   {analysis?<section aria-label="Your available Marketing results"><h3>Your available Marketing results</h3><p>{marketingReady?'The core source-supported Marketing measures are available.':'The dashboard only shows results that can be tied back to your source data. Unconfirmed attribution or repeated spend is not counted.'}</p><ul>{MARKETING_METRICS.map(metric=>{const outcome=outcomes.find(item=>item.key===metric.key);return <li key={metric.key}><strong>{metric.label}:</strong> {outcome?.status==='READY'&&typeof outcome.value==='number'?formatDashboardMetricValue(outcome.value,outcome.definition?.format??'COUNT','en-US',outcome.lineage?.currency??null):outcome?.reason??outcome?.status??'Not available for this current data'}</li>;})}</ul>{job?.result?.optionalQuestionsUnanswered?.includes('marketingAcquisitionsConfirmed')?<p role="status">CAC confirmation is optional for dashboard generation. CAC remains unavailable until source-attributed unique new-customer counts are confirmed without overlap across rows.</p>:null}</section>:null}
   <details><summary>Marketing calculation requirements</summary><ul><li>Conversions and revenue must be attributed by the source; attribution is never inferred.</li><li>Marketing spend is deduplicated only where campaign, date and conversion identifiers prove repeated spend represents one spend record.</li><li>Currency is inferred from source fields and monetary metrics are calculated separately for each currency. No conversion is assumed.</li><li>CAC is not part of the Marketing dashboard.</li><li>ROI is revenue-based and must not be presented as net-profit ROI.</li></ul></details>
   {needsStudio?<p><a className="av-button-primary" href={root+'/studio'}>Return to Studio to select the current data</a></p>:null}
   {started&&confirmed&&job?.status==='COMPLETED'&&!job.result?.viewId&&canAnalyze?<button type="button" disabled={busy} onClick={()=>{setJob(null);setAnalysis(null);setMessage('Retrying Marketing analysis for the same current data…');setRetryNonce(value=>value+1);}}>Retry Marketing analysis</button>:null}
  </section>
 </DashboardSetupFrame>;
}
