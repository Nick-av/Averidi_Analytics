import type { AnalystRow } from "./ingest";
import { executeAnalystPlan } from "./engine";
import type { InvestigationPlan,InvestigationStep } from "./investigation-planner";
import { assessEvidenceSufficiency,remainingPlanCanCover,type EvidenceSufficiency } from "./evidence-sufficiency";
import type { EvidenceNeed } from "./question-understanding";

type ApprovedField={sourceName:string;label:string;dataType:string;role:string;semanticKey:string|null;approvedAt:Date|null;derivedMetric?:import("./derived-metrics").DerivedMetric};
export type HypothesisStatus="SUPPORTED"|"CONTRADICTED"|"INCONCLUSIVE";
export type InvestigationHypothesis={id:string;statement:string;kind:"SEGMENT_CONCENTRATION"|"UNUSUAL_SHIFT"|"SUSTAINED_MOVEMENT";status:HypothesisStatus;confidence:number;evidenceStepIds:string[];reason:string};
export type ExecutedInvestigationStep={id:string;tool:string;purpose:string;status:"COMPLETED"|"FAILED"|"SKIPPED";result?:unknown;limitations:string[];error?:string};
export type InvestigationOutcome={status:"COMPLETED"|"CLARIFICATION_REQUIRED"|"INSUFFICIENT_EVIDENCE";steps:ExecutedInvestigationStep[];hypotheses:InvestigationHypothesis[];stopReason:string;limitations:string[];evidenceSufficiency:EvidenceSufficiency|null};

function asRecord(v:unknown){return v&&typeof v==="object"?v as Record<string,unknown>:null}
function hypotheses(step:InvestigationStep,result:unknown):InvestigationHypothesis[]{const r=asRecord(result);if(!r)return[];const out:InvestigationHypothesis[]=[];
 if(step.plan.tool==="mix"||step.plan.tool==="concentration"){const values=Array.isArray(r.values)?r.values as Record<string,unknown>[]:[],top=values[0],share=Number(top?.share??r.top1Share);if(Number.isFinite(share)){const supported=share>50;out.push({id:"H-"+step.id+"-concentration",statement:"The measured outcome is concentrated in "+String(top?.group??step.plan.dimensionField??"one segment")+".",kind:"SEGMENT_CONCENTRATION",status:supported?"SUPPORTED":"CONTRADICTED",confidence:supported?Math.min(.95,.5+share/200):Math.max(.55,1-share/100),evidenceStepIds:[step.id],reason:"Largest observed share is "+share.toFixed(1)+"%. This describes concentration, not cause."})}}
 if(step.plan.tool==="change_points"){const points=Array.isArray(r.points)?r.points:[];out.push({id:"H-"+step.id+"-shift",statement:"The metric experienced an unusually large period-to-period shift.",kind:"UNUSUAL_SHIFT",status:points.length?"SUPPORTED":"CONTRADICTED",confidence:points.length?.85:.7,evidenceStepIds:[step.id],reason:points.length?"The deterministic change-point rule flagged at least one period.":"No period crossed the deterministic change-point threshold."})}
 if(step.plan.tool==="trend"){const changes=Array.isArray(r.changes)?r.changes as Record<string,unknown>[]:[],nums=changes.map(x=>Number(x.percent)).filter(Number.isFinite),recent=nums.slice(-3);if(recent.length>=2){const same=recent.every(x=>x>0)||recent.every(x=>x<0);out.push({id:"H-"+step.id+"-trend",statement:"The recent movement is sustained rather than isolated.",kind:"SUSTAINED_MOVEMENT",status:same?"SUPPORTED":"INCONCLUSIVE",confidence:same?.78:.55,evidenceStepIds:[step.id],reason:same?"Recent observed changes move in the same direction.":"Recent changes do not consistently move in one direction."})}}
 return out}
function mergeHypotheses(items:InvestigationHypothesis[]){const by=new Map<string,InvestigationHypothesis>();for(const h of items){const key=h.kind+"|"+h.statement;const old=by.get(key);if(!old)by.set(key,h);else by.set(key,{...h,confidence:Math.max(old.confidence,h.confidence),evidenceStepIds:[...new Set([...old.evidenceStepIds,...h.evidenceStepIds])]})}return[...by.values()]}
export function executeInvestigation(rows:AnalystRow[],plan:InvestigationPlan,fields:ApprovedField[],requiredEvidence:EvidenceNeed[]=[]):InvestigationOutcome{
 if(plan.clarificationRequired)return{status:"CLARIFICATION_REQUIRED",steps:[],hypotheses:[],stopReason:plan.clarificationReason||"Clarification is required.",limitations:[],evidenceSufficiency:null};
 const completed=new Set<string>(),steps:ExecutedInvestigationStep[]=[],pending=[...plan.steps.slice(0,plan.maxSteps)],found:InvestigationHypothesis[]=[],limitations=new Set<string>();
 for(const step of pending){
  if(steps.length>=plan.maxSteps)break;
  if(step.dependsOn.some(id=>!completed.has(id))){steps.push({id:step.id,tool:step.plan.tool,purpose:step.purpose,status:"SKIPPED",limitations:[],error:"A required prior step did not complete."});continue}
  try{const executed=executeAnalystPlan(rows,step.plan,fields);steps.push({id:step.id,tool:step.plan.tool,purpose:step.purpose,status:"COMPLETED",result:executed.result,limitations:executed.limitations});completed.add(step.id);
   if(step.plan.tool==="drivers"&&steps.length<plan.maxSteps){const result=executed.result as {contributors?:Array<{group:string;change:number}>},leader=result.contributors?.find(x=>x.change!==0);if(leader&&step.plan.dimensionField&&!pending.some(x=>x.id.startsWith("AD-"))){const followup:InvestigationStep={...step,id:"AD-"+step.id,question:"Inspect the historical movement of "+leader.group+".",purpose:"Check whether the largest measured contributor, "+leader.group+", has a persistent historical movement.",dependsOn:[step.id],plan:{...step.plan,tool:"trend",dimensionField:null,periodAStart:null,periodAEnd:null,periodBStart:null,periodBEnd:null,filters:[...(step.plan.filters||[]),{field:step.plan.dimensionField,operator:"eq",value:leader.group}]}};pending.splice(pending.indexOf(step)+1,0,followup);}}
   for(const l of executed.limitations)limitations.add(l);found.push(...hypotheses(step,executed.result));const current=assessEvidenceSufficiency(requiredEvidence,steps,mergeHypotheses(found)),remaining=pending.slice(pending.indexOf(step)+1,plan.maxSteps).filter(x=>x.dependsOn.every(id=>completed.has(id))).map(x=>x.plan.tool);if(requiredEvidence.length>0&&current.status==="SUFFICIENT"&&!pending.slice(pending.indexOf(step)+1).some(x=>x.id.startsWith("AD-"))&&!remainingPlanCanCover(current.missingEvidence,remaining))break}
  catch(error){steps.push({id:step.id,tool:step.plan.tool,purpose:step.purpose,status:"FAILED",limitations:[],error:error instanceof Error?error.message:"Step failed."})}
 }
 const hs=mergeHypotheses(found),successful=steps.filter(x=>x.status==="COMPLETED").length,supported=hs.filter(x=>x.status==="SUPPORTED").length,contradicted=hs.filter(x=>x.status==="CONTRADICTED").length;
 const status=successful?"COMPLETED":"INSUFFICIENT_EVIDENCE",stopReason=!successful?"No governed investigation step completed.":supported?"Bounded plan completed with evidence supporting "+supported+" measured hypothesis"+(supported===1?"":"es")+".":contradicted?"Bounded plan completed; tested hypotheses were contradicted or remained inconclusive.":"Bounded plan completed; evidence was descriptive and insufficient to support a tested hypothesis.";
 limitations.add("Hypotheses are evidence summaries, not causal conclusions. Causal claims require an appropriate identification design or experiment.");
 const evidenceSufficiency=assessEvidenceSufficiency(requiredEvidence,steps,hs);
 return{status,steps,hypotheses:hs,stopReason:evidenceSufficiency.status==="SUFFICIENT"?"Required evidence was collected within the bounded investigation.":stopReason,limitations:[...limitations],evidenceSufficiency};
}

