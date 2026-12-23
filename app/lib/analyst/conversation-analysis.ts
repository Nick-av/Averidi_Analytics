import { executeAnalystPlan, type AnalystPlan } from "./engine";
import type { AnalystRow } from "./ingest";
import type { FieldContext, MetricContext } from "./intelligence";
import { deterministicInterpretation } from "./intelligence";

type PreparedField=FieldContext&{approvedAt:Date|null};
export function exploreDataset(rows:AnalystRow[],fields:PreparedField[],metrics:MetricContext[]){
 const base:AnalystPlan={canAnswer:true,reason:"Explore available prepared data.",tool:"summary",metricField:null,dimensionField:null,dateField:null,aggregation:"count",periodAStart:null,periodAEnd:null,periodBStart:null,periodBEnd:null,limit:5};
 const summary=executeAnalystPlan(rows,base,fields),findings:Array<{label:string;result:unknown;plan:AnalystPlan}>=[],limitations=[...summary.limitations];
 for(const metric of metrics.slice(0,4)){
  const plan={...base,tool:"aggregate" as const,metricField:metric.fieldName,aggregation:metric.aggregation as AnalystPlan["aggregation"]};
  try{const executed=executeAnalystPlan(rows,plan,fields);findings.push({label:metric.name,result:executed.result,plan});limitations.push(...executed.limitations);}catch{limitations.push("The available records did not support a calculation for "+metric.name+".");}
 }
 const date=fields.filter(f=>f.role==="DATE");let period:string|null=null;
 if(date.length===1){const values=rows.map(r=>String(r[date[0].sourceName]||"")).filter(d=>!Number.isNaN(Date.parse(d))).sort();if(values.length)period=values[0].slice(0,10)+" to "+values.at(-1)!.slice(0,10);}
 const answer=["I found "+rows.length.toLocaleString()+" records"+(period?", covering "+period:"")+".",...findings.map(f=>deterministicInterpretation(f.result,[])),"What would you like to investigate"+(findings.length?" — a change in "+findings[0].label+", a breakdown by segment, or unusual values":" first")+"?"].join("\n\n");
 return {answer,result:{tool:"dataset_exploration",rowCount:rows.length,period,findings:findings.map(({label,result})=>({label,result}))},limitations,plan:findings.length===1?findings[0].plan:null};
}
