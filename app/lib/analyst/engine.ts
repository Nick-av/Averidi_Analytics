import { AnalystInputError } from "./input-error";
import { readFile } from "fs/promises";
import { resolveUploadPath } from "@/lib/storage";
import type { AnalystRow } from "./ingest";
import { businessChangePoints,businessConcentration,businessMix,businessPareto,businessSeasonality,businessTrend,businessVariance } from "./business-tools";

import { calculateMetric, numericMetricValue } from "./metric-computation";
import type { DerivedMetric } from "./derived-metrics";
export type AnalystFilter={field:string;operator:"eq"|"gte"|"lte";value:string|number|boolean};
export type AnalystPlan={
  canAnswer:boolean;reason:string;tool:"summary"|"aggregate"|"group_by"|"compare_periods"|"distribution"|"correlation"|"drivers"|"trend"|"concentration"|"pareto"|"mix"|"variance"|"seasonality"|"change_points";
  metricField:string|null;dimensionField:string|null;dateField:string|null;
  aggregation:"sum"|"average"|"count"|"min"|"max";periodAStart:string|null;periodAEnd:string|null;
  periodBStart:string|null;periodBEnd:string|null;limit:number;filters?:AnalystFilter[];sortDirection?:"asc"|"desc";
};

type ApprovedField={sourceName:string;label:string;dataType:string;role:string;semanticKey:string|null;approvedAt:Date|null;derivedMetric?:DerivedMetric};
const numeric=numericMetricValue;
function boundary(value:string,end=false){return Date.parse(value.length===10?value+(end?"T23:59:59.999Z":"T00:00:00.000Z"):value)}
function inPeriod(row:AnalystRow,dateField:string,start:string,end:string){
  const raw=row[dateField];if(raw===null||raw===undefined)return false;
  const t=Date.parse(String(raw));if(Number.isNaN(t))return false;
  return t>=boundary(start)&&t<=boundary(end,true);
}
export async function loadDatasetRows(path:string){
  const parsed=JSON.parse(await readFile(resolveUploadPath(path),"utf8")) as {rows?:AnalystRow[]};
  if(!Array.isArray(parsed.rows))throw new Error("Normalized dataset is invalid.");
  return parsed.rows;
}
export function filterAnalystRows(rows:AnalystRow[],filters:AnalystFilter[],fields:ApprovedField[]){
 const allowed=new Map(fields.filter(f=>f.approvedAt!==null&&f.role!=="IGNORE"&&!f.derivedMetric).map(f=>[f.sourceName,f]));
 if(filters.length>8)throw new AnalystInputError("This analysis supports at most eight filters.");
 for(const filter of filters)if(!allowed.has(filter.field)||!["eq","gte","lte"].includes(filter.operator)||!["string","number","boolean"].includes(typeof filter.value))throw new AnalystInputError("The requested filter is not approved for analysis.");
 return rows.filter(row=>filters.every(filter=>{
  const raw=row[filter.field];if(raw===null||raw===undefined)return false;
  if(filter.operator==="eq")return String(raw).trim().toLowerCase()===String(filter.value).trim().toLowerCase();
  const isDate=allowed.get(filter.field)?.dataType==="DATE",actual=isDate?Date.parse(String(raw)):numeric(raw),expected=isDate?boundary(String(filter.value),filter.operator==="lte"):numeric(filter.value);
  if(actual===null||expected===null||!Number.isFinite(actual)||!Number.isFinite(expected))throw new AnalystInputError("The requested filter requires a valid numeric or date value.");
  return filter.operator==="gte"?actual>=expected:actual<=expected;
 }));
}
function executeCorePlan(rows:AnalystRow[],plan:AnalystPlan,fields:ApprovedField[]){
 if(!plan.canAnswer)throw new AnalystInputError("An unsupported plan cannot be executed.");
 const sourceRows=rows.length;rows=filterAnalystRows(rows,plan.filters||[],fields);
 if(!rows.length)throw new AnalystInputError("No prepared records match the requested filters.");
 const aggregate=(input:AnalystRow[],field:string|null,kind:AnalystPlan["aggregation"])=>calculateMetric(input,field,kind,fields);
  const allowed=new Set(fields.filter(f=>f.approvedAt!==null&&f.role!=="IGNORE").map(f=>f.sourceName));
  for(const field of [plan.metricField,plan.dimensionField,plan.dateField])if(field&&!allowed.has(field))throw new AnalystInputError("The requested field is not approved for analysis.");
  const limitations:string[]=[];
 if(plan.filters?.length)limitations.push("Applied filters: "+plan.filters.map(f=>f.field+" "+f.operator+" "+String(f.value)).join(", ")+". Matched "+rows.length+" of "+sourceRows+" source rows.");
 const definition=fields.find(f=>f.sourceName===plan.metricField)?.derivedMetric;
 const nonAdditive=plan.aggregation!=="sum"||!!definition&&definition.formula!=="SUM_DIFFERENCE";
 if(nonAdditive&&["mix","pareto","concentration","drivers","variance"].includes(plan.tool))throw new AnalystInputError("This contribution or share analysis requires an additive measure. Use a grouped comparison for averages, rates or ratios.");
 if(definition&&["distribution","correlation"].includes(plan.tool))throw new AnalystInputError("This operation requires an observed row-level numeric field rather than an aggregate derived KPI.");
 const compute=(input:AnalystRow[])=>aggregate(input,plan.metricField,plan.aggregation);
  if(plan.tool==="summary"){
    const result={rowCount:rows.length,fields:fields.map(f=>({field:f.sourceName,label:f.label,type:f.dataType,role:f.role,semanticKey:f.semanticKey}))};
    return {result,limitations};
  }
  if(plan.tool==="aggregate"){
    return {result:{tool:"aggregate",field:plan.metricField,aggregation:plan.aggregation,value:aggregate(rows,plan.metricField,plan.aggregation),rowsConsidered:rows.length},limitations};
  }
  if(plan.tool==="group_by"){
    if(!plan.dimensionField)throw new AnalystInputError("A grouping field is required.");
    const groups=new Map<string,AnalystRow[]>();
    for(const row of rows){const key=String(row[plan.dimensionField]??"Unknown");const list=groups.get(key)||[];list.push(row);groups.set(key,list)}
    const values=[...groups.entries()].map(([group,groupRows])=>({group,value:aggregate(groupRows,plan.metricField,plan.aggregation),rows:groupRows.length})).sort((a,b)=>plan.sortDirection==="asc"?Number(a.value)-Number(b.value):Number(b.value)-Number(a.value)).slice(0,Math.max(1,Math.min(plan.limit||10,20)));
    return {result:{tool:"group_by",dimension:plan.dimensionField,field:plan.metricField,aggregation:plan.aggregation,sortDirection:plan.sortDirection||"desc",values},limitations};
  }
  if(plan.tool==="distribution"){
    if(!plan.metricField)throw new AnalystInputError("A numeric field is required for distribution analysis.");
    const values=rows.map(r=>numeric(r[plan.metricField!])).filter((v):v is number=>v!==null);
    if(!values.length)throw new AnalystInputError("The selected field has no numeric values.");
    const sorted=[...values].sort((a,b)=>a-b),q=(p:number)=>{const x=(sorted.length-1)*p,l=Math.floor(x),u=Math.ceil(x);return l===u?sorted[l]:sorted[l]+(sorted[u]-sorted[l])*(x-l)};
    return {result:{tool:"distribution",field:plan.metricField,count:values.length,missing:rows.length-values.length,min:sorted[0],p25:q(.25),median:q(.5),mean:values.reduce((a,b)=>a+b,0)/values.length,p75:q(.75),max:sorted.at(-1)},limitations};
  }
  if(plan.tool==="correlation"){
    if(!plan.metricField||!plan.dimensionField)throw new AnalystInputError("Two numeric fields are required for correlation analysis.");
    const pairs=rows.map(r=>[numeric(r[plan.metricField!]),numeric(r[plan.dimensionField!])] as const).filter((p):p is readonly [number,number]=>p[0]!==null&&p[1]!==null);
    if(pairs.length<3)throw new AnalystInputError("Not enough complete numeric pairs for correlation analysis.");
    const xm=pairs.reduce((s,p)=>s+p[0],0)/pairs.length,ym=pairs.reduce((s,p)=>s+p[1],0)/pairs.length;let num=0,xd=0,yd=0;
    for(const [x,y] of pairs){num+=(x-xm)*(y-ym);xd+=(x-xm)**2;yd+=(y-ym)**2}
    limitations.push("Correlation describes association and does not establish causation.");
    return {result:{tool:"correlation",fieldA:plan.metricField,fieldB:plan.dimensionField,completePairs:pairs.length,pearsonCorrelation:xd&&yd?num/Math.sqrt(xd*yd):null},limitations};
  }
  if(plan.tool==="trend"||plan.tool==="seasonality"||plan.tool==="change_points"){
    if(!plan.metricField||!plan.dateField)throw new AnalystInputError("This time analysis requires a metric and approved date field.");
    if(plan.tool==="trend")return{result:businessTrend(rows,plan.metricField,plan.dateField,compute),limitations};
    if(plan.tool==="seasonality"){const result=businessSeasonality(rows,plan.metricField,plan.dateField,compute);return{result,limitations:[...limitations,...result.limitations,"Seasonality summarizes recurring calendar patterns in observed history; it does not prove the pattern will continue."]}}
    const result=businessChangePoints(rows,plan.metricField,plan.dateField,compute);return{result,limitations:[...limitations,...result.limitations]};
  }
  if(plan.tool==="concentration"||plan.tool==="pareto"||plan.tool==="mix"){
    if(!plan.metricField||!plan.dimensionField)throw new AnalystInputError("This business analysis requires a metric and dimension.");
    if(plan.tool==="concentration")return{result:businessConcentration(rows,plan.metricField,plan.dimensionField,compute),limitations};
    if(plan.tool==="pareto"){const result=businessPareto(rows,plan.metricField,plan.dimensionField,compute);return{result,limitations:[...limitations,...result.limitations]}}
    return{result:businessMix(rows,plan.metricField,plan.dimensionField,compute),limitations};
  }
  if(plan.tool==="variance"){
    if(!plan.metricField||!plan.dimensionField||!plan.dateField||!plan.periodAStart||!plan.periodAEnd||!plan.periodBStart||!plan.periodBEnd)throw new AnalystInputError("Variance analysis requires a metric, dimension, date and two complete periods.");
    return{result:businessVariance(rows,plan.metricField,plan.dimensionField,plan.dateField,plan.periodAStart,plan.periodAEnd,plan.periodBStart,plan.periodBEnd,compute),limitations:[...limitations,"Variance decomposition identifies where measured changes occurred; it does not by itself establish causes."]};
  }
  if(plan.tool==="drivers"){
    if(!plan.metricField||!plan.dimensionField||!plan.dateField||!plan.periodAStart||!plan.periodAEnd||!plan.periodBStart||!plan.periodBEnd)throw new AnalystInputError("Driver analysis requires a metric, business dimension and two complete periods.");
    const a=rows.filter(r=>inPeriod(r,plan.dateField!,plan.periodAStart!,plan.periodAEnd!)),b=rows.filter(r=>inPeriod(r,plan.dateField!,plan.periodBStart!,plan.periodBEnd!)),groups=new Set([...a,...b].map(r=>String(r[plan.dimensionField!]??"Unknown")));
    const values=[...groups].map(group=>{const ar=a.filter(r=>String(r[plan.dimensionField!]??"Unknown")===group),br=b.filter(r=>String(r[plan.dimensionField!]??"Unknown")===group),av=ar.length?Number(aggregate(ar,plan.metricField,plan.aggregation)):0,bv=br.length?Number(aggregate(br,plan.metricField,plan.aggregation)):0;return {group,periodA:av,periodB:bv,change:bv-av}}).sort((x,y)=>Math.abs(y.change)-Math.abs(x.change)).slice(0,Math.max(1,Math.min(plan.limit||10,20)));
    const totalA=Number(aggregate(a,plan.metricField,plan.aggregation)),totalB=Number(aggregate(b,plan.metricField,plan.aggregation));limitations.push("Contribution analysis identifies where a measured change occurred; it does not by itself prove the underlying cause.");
    return {result:{tool:"drivers",metric:plan.metricField,dimension:plan.dimensionField,periodA:{start:plan.periodAStart,end:plan.periodAEnd,value:totalA},periodB:{start:plan.periodBStart,end:plan.periodBEnd,value:totalB},totalChange:totalB-totalA,contributors:values},limitations};
  }
  if(!plan.dateField||!plan.periodAStart||!plan.periodAEnd||!plan.periodBStart||!plan.periodBEnd)throw new AnalystInputError("Two complete date periods are required.");
  const a=rows.filter(r=>inPeriod(r,plan.dateField!,plan.periodAStart!,plan.periodAEnd!));
  const b=rows.filter(r=>inPeriod(r,plan.dateField!,plan.periodBStart!,plan.periodBEnd!));
  if(!a.length||!b.length)limitations.push("One or both comparison periods contain few or no matching rows.");
  const av=aggregate(a,plan.metricField,plan.aggregation),bv=aggregate(b,plan.metricField,plan.aggregation);
  const change=typeof av==="number"&&av!==0?(Number(bv)-Number(av))/Math.abs(Number(av))*100:null;
  return {result:{tool:"compare_periods",field:plan.metricField,dateField:plan.dateField,aggregation:plan.aggregation,periodA:{start:plan.periodAStart,end:plan.periodAEnd,value:av,rows:a.length},periodB:{start:plan.periodBStart,end:plan.periodBEnd,value:bv,rows:b.length},percentChange:change},limitations};
}


export function executeAnalystPlan(rows:AnalystRow[],plan:AnalystPlan,fields:ApprovedField[]){
 const execution=executeCorePlan(rows,plan,fields),field=fields.find(f=>f.sourceName===plan.metricField);
 if(field?.derivedMetric&&execution.result&&typeof execution.result==="object")Object.assign(execution.result,{metricLabel:field.label,format:field.derivedMetric.format});
 return execution;
}
