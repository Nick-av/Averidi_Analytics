import type { CrossSignalOutcome } from "./cross-signal";
import type { InvestigationOutcome } from "./reasoning-loop";

export type MaterialityInput={metricId:string;metricName:string;current:number;previous:number|null;percentChange:number|null;absoluteChange:number|null;goal:number|null;goalGap:number|null;anomalyScore?:number|null};
export type PriorityItem={metricId:string;metricName:string;score:number;tier:"HIGH"|"MEDIUM"|"LOW";evidence:{movement:number|null;goalGapRatio:number|null;anomaly:number|null;crossSignal:number|null};reasons:string[];limitations:string[]};
export type MaterialityOutcome={priorities:PriorityItem[];method:string;limitations:string[]};

function clamp(n:number){return Math.max(0,Math.min(1,n))}
function movementScore(change:number|null){return change===null?null:clamp(Math.abs(change)/50)}
function goalScore(current:number,target:number|null,gap:number|null){if(target===null||gap===null)return null;const scale=Math.max(Math.abs(target),Math.abs(current),1);return clamp(Math.abs(gap)/scale)}
function anomalyScore(score:number|null|undefined){return score===null||score===undefined?null:clamp(Math.abs(score)/5)}
function crossScore(metricName:string,cross?:CrossSignalOutcome|null){if(!cross)return null;const matches=cross.findings.filter(x=>x.subject.toLowerCase()===metricName.toLowerCase()||x.subject.toLowerCase().includes(metricName.toLowerCase()));if(!matches.length)return null;return Math.max(...matches.map(x=>x.status==="CONVERGENT"?x.confidence:x.status==="CONFLICTING"?x.confidence*.7:x.confidence*.45))}
function weighted(parts:Array<[number|null,number]>){let total=0;for(const [v,w] of parts)if(v!==null)total+=v*w;return clamp(total)}
export function prioritizeMateriality(items:MaterialityInput[],cross?:CrossSignalOutcome|null,_investigation?:InvestigationOutcome|null):MaterialityOutcome{
 const priorities=items.map(item=>{const movement=movementScore(item.percentChange),goal=goalScore(item.current,item.goal,item.goalGap),anomaly=anomalyScore(item.anomalyScore),signal=crossScore(item.metricName,cross),score=weighted([[movement,.3],[goal,.35],[anomaly,.2],[signal,.15]]),reasons:string[]=[];
  if(goal!==null&&goal>=.1)reasons.push("Configured target gap is material relative to the target/current scale.");
  if(movement!==null&&movement>=.4)reasons.push("Observed period movement is large relative to the bounded movement scale.");
  if(anomaly!==null&&anomaly>=.5)reasons.push("Stored anomaly evidence is comparatively strong.");
  if(signal!==null&&signal>=.5)reasons.push("Independent analytical evidence increases the priority signal.");
  return{metricId:item.metricId,metricName:item.metricName,score,tier:score>=.67?"HIGH" as const:score>=.34?"MEDIUM" as const:"LOW" as const,evidence:{movement,goalGapRatio:goal,anomaly,crossSignal:signal},reasons,limitations:["Priority score ranks available evidence; it is not an estimate of financial loss, ROI, urgency or causal impact."]}});
 priorities.sort((a,b)=>b.score-a.score||a.metricName.localeCompare(b.metricName));
 return{priorities,method:"EVIDENCE_WEIGHTED_V1",limitations:["Materiality is relative to configured goals and observed analytical signals. Without business value, cost, margin or explicit risk weights, the engine does not claim monetary impact.","A large percentage movement can be low-value in absolute business terms; ranking should be interpreted with the available business context.","Conflicting cross-signal evidence is discounted rather than hidden."]};
}
