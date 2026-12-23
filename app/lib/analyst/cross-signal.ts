import type { InvestigationOutcome,InvestigationHypothesis } from "./reasoning-loop";

export type ExternalAnalystSignal={id:string;family:"ANOMALY"|"FORECAST"|"GOAL"|"MODEL";metricField?:string|null;direction?:"UP"|"DOWN"|"FLAT"|null;strength:number;summary:string;sourceVersionIds?:string[]};
export type CrossSignalFinding={id:string;subject:string;status:"CONVERGENT"|"CONFLICTING"|"SINGLE_SOURCE";confidence:number;independentFamilies:string[];evidenceIds:string[];summary:string;limitations:string[]};
export type CrossSignalOutcome={findings:CrossSignalFinding[];conflicts:number;convergences:number;limitations:string[]};

function directionFromHypothesis(h:InvestigationHypothesis):"UP"|"DOWN"|"FLAT"|null{const r=h.reason.toLowerCase();return /decreas|declin|negative/.test(r)?"DOWN":/increas|grew|positive/.test(r)?"UP":null}
function clamp(n:number){return Math.max(0,Math.min(.99,n))}
export function correlateAnalystSignals(investigation:InvestigationOutcome|null|undefined,external:ExternalAnalystSignal[]=[]):CrossSignalOutcome{
 const findings:CrossSignalFinding[]=[],seen=new Set<string>();
 for(const h of investigation?.hypotheses??[]){
  const family="INVESTIGATION:"+h.kind,metric=((h.statement.match(/\b(revenue|profit|cost|sales|margin|orders?|customers?)\b/i)||[])[1]||"business metric").toLowerCase(),dir=directionFromHypothesis(h);
  const candidates=external.filter(x=>h.status==="SUPPORTED"&&x.family!=="FORECAST"&&!seen.has(x.id)&&(!x.metricField||x.metricField.toLowerCase()===metric||h.statement.toLowerCase().includes(x.metricField.toLowerCase())));
  const agreeing=candidates.filter(x=>!dir||!x.direction||x.direction===dir),conflicting=candidates.filter(x=>dir&&x.direction&&x.direction!==dir);
  const selected=conflicting[0]??agreeing[0];
  if(selected){seen.add(selected.id);const conflict=conflicting.includes(selected),families=[family,selected.family],confidence=clamp((h.confidence+selected.strength)/2+(conflict?0:.05));findings.push({id:"XS-"+h.id+"-"+selected.id,subject:metric,status:conflict?"CONFLICTING":"CONVERGENT",confidence,independentFamilies:families,evidenceIds:[...h.evidenceStepIds,selected.id],summary:conflict?"Independent evidence points in different directions; the discrepancy should remain unresolved until investigated.":"Independent analytical families point to a compatible measured pattern.",limitations:["Signal agreement increases evidential confidence but does not establish causation.","Signals from the same analytical family are not counted as independent corroboration."]})}
  else findings.push({id:"XS-"+h.id,subject:metric,status:"SINGLE_SOURCE",confidence:clamp(h.confidence),independentFamilies:[family],evidenceIds:h.evidenceStepIds,summary:h.status==="SUPPORTED"?"The measured pattern is supported by one analytical family only.":"The measured pattern is not independently corroborated.",limitations:["Single-source evidence should not be presented as cross-validated."]});
 }
 for(const x of external.filter(x=>!seen.has(x.id)))findings.push({id:"XS-"+x.id,subject:(x.metricField||"business metric").toLowerCase(),status:"SINGLE_SOURCE",confidence:clamp(x.strength),independentFamilies:[x.family],evidenceIds:[x.id],summary:x.summary,limitations:["Single-source evidence should not be presented as cross-validated."]});
 return{findings,conflicts:findings.filter(x=>x.status==="CONFLICTING").length,convergences:findings.filter(x=>x.status==="CONVERGENT").length,limitations:["Cross-signal intelligence correlates independent analytical evidence; it does not convert association into causation.","Conflicting signals are retained rather than averaged away."]};
}

function sourceVersions(input:any){const ids=new Set<string>();if(input?.datasetVersionId)ids.add(String(input.datasetVersionId));for(const raw of [input?.sourceVersionIds,input?.evidence?.sourceVersionIds])if(Array.isArray(raw))for(const id of raw)ids.add(String(id));for(const raw of [input?.sourceVersionIdsJson,input?.anomaly?.sourceVersionIdsJson])if(typeof raw==="string")try{const parsed=JSON.parse(raw);if(Array.isArray(parsed))for(const id of parsed)ids.add(String(id))}catch{}return[...ids]}
export function signalMatchesDatasetVersion(signal:ExternalAnalystSignal,currentVersionId:string){return !signal.sourceVersionIds?.length||signal.sourceVersionIds.includes(currentVersionId)}
export function anomalySignal(input:{id?:string;flagged:boolean;evidence?:any;anomaly?:any;datasetVersionId?:string;sourceVersionIdsJson?:string},metricField:string):ExternalAnalystSignal|null{
 if(!input.flagged)return null;const score=Math.abs(Number(input.evidence?.score??input.anomaly?.score??0)),threshold=Math.abs(Number(input.evidence?.threshold??3));return{id:"anomaly:"+(input.id??input.anomaly?.id??metricField),family:"ANOMALY",metricField,direction:Number(input.evidence?.current?.value??input.anomaly?.value)>=Number(input.evidence?.baseline?.median??input.anomaly?.expected)?"UP":"DOWN",strength:clamp(.6+Math.min(.35,score/Math.max(threshold,1)*.15)),summary:"Anomaly detection independently flagged the latest prepared value.",sourceVersionIds:sourceVersions({...input,...input.anomaly})}
}
export function forecastSignal(input:{id?:string;resultJson?:string;evaluationJson?:string;datasetVersionId?:string;sourceVersionIdsJson?:string},metricField:string):ExternalAnalystSignal|null{
 try{const r=JSON.parse(input.resultJson||"{}"),history=Array.isArray(r.history)?r.history:[],forecast=Array.isArray(r.forecast)?r.forecast:[];if(!history.length||!forecast.length)return null;const current=Number(history.at(-1)?.value),future=Number(forecast.at(-1)?.value);if(!Number.isFinite(current)||!Number.isFinite(future))return null;const change=future-current,scale=Math.max(Math.abs(current),1);return{id:"forecast:"+(input.id??metricField),family:"FORECAST",metricField,direction:Math.abs(change)/scale<.01?"FLAT":change>0?"UP":"DOWN",strength:.65,summary:"Validated forecast evidence projects "+(change>=0?"higher":"lower")+" values over its configured horizon.",sourceVersionIds:sourceVersions(input)}}catch{return null}
}

