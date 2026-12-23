import type { AnalystRow } from "./ingest";
export type BusinessTool="trend"|"concentration"|"pareto"|"mix"|"variance"|"cohort_retention"|"funnel"|"seasonality"|"change_points";
import {numericMetricValue} from "./metric-computation";
const num=numericMetricValue;
type Compute=(rows:AnalystRow[])=>number;
function date(v:unknown){const t=Date.parse(String(v??""));return Number.isNaN(t)?null:new Date(t)}
function sum(rows:AnalystRow[],field:string){return rows.reduce((s,r)=>s+(num(r[field])??0),0)}
function groups(rows:AnalystRow[],field:string){const m=new Map<string,AnalystRow[]>();for(const r of rows){const k=String(r[field]??"Unknown"),a=m.get(k)||[];a.push(r);m.set(k,a)}return m}
function monthKey(d:Date){return d.getUTCFullYear()+"-"+String(d.getUTCMonth()+1).padStart(2,"0")}
export function businessTrend(rows:AnalystRow[],metric:string,dateField:string,compute:Compute=rs=>sum(rs,metric)){
 const buckets=new Map<string,AnalystRow[]>();for(const row of rows){const d=date(row[dateField]);if(!d)continue;const key=monthKey(d),bucket=buckets.get(key)||[];bucket.push(row);buckets.set(key,bucket)}
 const points=[...buckets].sort((a,b)=>a[0].localeCompare(b[0])).map(([period,bucket])=>({period,value:compute(bucket)}));
 const changes=points.slice(1).map((point,i)=>({period:point.period,absolute:point.value-points[i].value,percent:points[i].value===0?null:(point.value-points[i].value)/Math.abs(points[i].value)*100}));
 return{tool:"trend",metric,grain:"MONTH",points,changes};
}
export function businessConcentration(rows:AnalystRow[],metric:string,dimension:string,compute:Compute=rs=>sum(rs,metric)){const values=[...groups(rows,dimension)].map(([group,rs])=>({group,value:compute(rs)})).sort((a,b)=>b.value-a.value),total=values.reduce((s,x)=>s+x.value,0),shares=values.map(x=>({...x,share:total===0?null:x.value/total*100}));return{tool:"concentration",metric,dimension,total,top1Share:shares[0]?.share??null,top5Share:total===0?null:shares.slice(0,5).reduce((s,x)=>s+x.value,0)/total*100,herfindahl:total===0?null:shares.reduce((s,x)=>s+(x.value/total)**2,0),values:shares.slice(0,20)}}
export function businessPareto(rows:AnalystRow[],metric:string,dimension:string,compute:Compute=rs=>sum(rs,metric)){const values=[...groups(rows,dimension)].map(([group,rs])=>({group,value:compute(rs)})).sort((a,b)=>b.value-a.value),total=values.reduce((s,x)=>s+x.value,0);let cumulative=0,count80=0;for(const x of values){if(total>0&&cumulative<.8*total)count80++;cumulative+=x.value}return{tool:"pareto",metric,dimension,total,groupCount:values.length,groupsShown:Math.min(values.length,20),groupsTo80Percent:total>0?count80:0,values:values.slice(0,20).map(x=>({group:x.group,value:x.value,share:total===0?null:x.value/total*100})),limitations:["The 80% threshold is calculated across all observed groups; displayed values are limited to the top 20 groups."]}}
export function businessMix(rows:AnalystRow[],metric:string,dimension:string,compute:Compute=rs=>sum(rs,metric)){const c=businessConcentration(rows,metric,dimension,compute);return{tool:"mix",metric,dimension,total:c.total,values:c.values.map(x=>({group:x.group,value:x.value,share:x.share}))}}
export function businessVariance(rows:AnalystRow[],metric:string,dimension:string,dateField:string,aStart:string,aEnd:string,bStart:string,bEnd:string,compute:Compute=rs=>sum(rs,metric)){
 const within=(input:AnalystRow[],start:string,end:string)=>input.filter(row=>{
  const d=date(row[dateField]);
  return !!d&&d.getTime()>=Date.parse(start+"T00:00:00Z")&&d.getTime()<=Date.parse(end+"T23:59:59.999Z");
 });
 const a=within(rows,aStart,aEnd),b=within(rows,bStart,bEnd);
 const keys=new Set([...a,...b].map(row=>String(row[dimension]??"Unknown")));
 const values=[...keys].map(group=>{
  const ar=a.filter(row=>String(row[dimension]??"Unknown")===group),av=ar.length?compute(ar):0;
  const br=b.filter(row=>String(row[dimension]??"Unknown")===group),bv=br.length?compute(br):0;
  const change=bv-av;
  return{group,periodA:av,periodB:bv,change,percent:av===0?null:change/Math.abs(av)*100};
 }).sort((x,y)=>Math.abs(y.change)-Math.abs(x.change));
 return{tool:"variance",metric,dimension,periodA:{start:aStart,end:aEnd,value:a.length?compute(a):0},periodB:{start:bStart,end:bEnd,value:b.length?compute(b):0},values:values.slice(0,20)};
}
export function businessSeasonality(rows:AnalystRow[],metric:string,dateField:string,compute:Compute=rs=>sum(rs,metric)){
 const trend=businessTrend(rows,metric,dateField,compute),buckets=new Map<number,number[]>();
 for(const point of trend.points){const month=Number(point.period.slice(5)),values=buckets.get(month)||[];values.push(point.value);buckets.set(month,values)}
 return{tool:"seasonality",metric,values:[...buckets].sort((a,b)=>a[0]-b[0]).map(([month,values])=>({month,total:values.reduce((a,b)=>a+b,0),observations:values.length,average:values.reduce((a,b)=>a+b,0)/values.length})),limitations:["Seasonality averages comparable monthly metric values across observed years. Missing months are not assumed to be zero.",...(trend.points.length<24?["Fewer than two years of monthly history are available; a recurring seasonal pattern is not established."]:[])]};
}
export function businessChangePoints(rows:AnalystRow[],metric:string,dateField:string,compute:Compute=rs=>sum(rs,metric)){const trend=businessTrend(rows,metric,dateField,compute),changes=trend.changes.filter(x=>x.percent!==null),abs=changes.map(x=>Math.abs(x.percent!)).sort((a,b)=>a-b),median=abs.length?abs[Math.floor(abs.length/2)]:0,threshold=Math.max(20,median*3);return{tool:"change_points",metric,method:"ROBUST_RELATIVE_CHANGE",thresholdPercent:threshold,points:changes.filter(x=>Math.abs(x.percent!)>=threshold).sort((a,b)=>Math.abs(b.percent!)-Math.abs(a.percent!)).slice(0,10),limitations:["Change points flag unusually large period-to-period movements; they do not establish causes."]}}
export function businessFunnel(rows:AnalystRow[],stageField:string){const counts=[...groups(rows,stageField)].map(([stage,rs])=>({stage,count:rs.length})).sort((a,b)=>b.count-a.count);return{tool:"funnel",stageField,stages:counts,limitations:["Stage order is not inferred from labels. Conversion rates require an explicitly governed stage order."]}}
export function businessCohortRetention(rows:AnalystRow[],entityField:string,dateField:string){const byEntity=groups(rows,entityField),cohorts=new Map<string,{entities:Set<string>;active:Map<number,Set<string>>}>();for(const [entity,rs] of byEntity){const ds=rs.map(r=>date(r[dateField])).filter((d):d is Date=>!!d).sort((a,b)=>a.getTime()-b.getTime());if(!ds.length)continue;const first=ds[0],cohort=monthKey(first),entry=cohorts.get(cohort)||{entities:new Set(),active:new Map()};entry.entities.add(entity);for(const d of ds){const age=(d.getUTCFullYear()-first.getUTCFullYear())*12+d.getUTCMonth()-first.getUTCMonth(),set=entry.active.get(age)||new Set<string>();set.add(entity);entry.active.set(age,set)}cohorts.set(cohort,entry)}return{tool:"cohort_retention",entityField,dateField,cohorts:[...cohorts].sort((a,b)=>a[0].localeCompare(b[0])).map(([cohort,x])=>({cohort,size:x.entities.size,retention:[...x.active].sort((a,b)=>a[0]-b[0]).map(([month,set])=>({month,active:set.size,rate:x.entities.size?set.size/x.entities.size*100:null}))}))}}

