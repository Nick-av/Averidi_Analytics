import { db } from "@/lib/db/prisma";
import { metricSeries } from "./series";
import { analystFailure } from "./failure";

export async function loadAnalystBusinessSummary(workspaceId:string,limit?:number){
 const metrics=await db.analystMetric.findMany({where:{workspaceId,active:true,approvedAt:{not:null},dataset:{active:true}},orderBy:[{dataset:{name:"asc"}},{name:"asc"},{id:"asc"}],include:{dataset:{select:{name:true,versions:{orderBy:{version:"desc"},take:1,select:{id:true,status:true,approvedAt:true}}}},goals:{where:{active:true},orderBy:{createdAt:"desc"},take:1}}});
 const selected=limit===undefined?metrics:metrics.slice(0,limit),cards=[];
 for(const metric of selected){
  const base={metricId:metric.id,datasetId:metric.datasetId,datasetName:metric.dataset.name,name:metric.name,format:metric.format,goal:metric.goals[0]??null};
  let status="READY",notes:string[]=[],current:number|null=null,previous:number|null=null,change:number|null=null,currentPeriod="",previousPeriod="",sourceFile="",sourceVersionId="",points:Array<{period:string;value:number}>=[];
  const latest=metric.dataset.versions[0];
  if(!latest||latest.status!=="APPROVED"||!latest.approvedAt){status="PREPARING";notes=["The latest dataset version is not approved. Earlier values are not presented as current."]}
  else try{
   const series=await metricSeries(metric.datasetId,metric.id),now=series.points.at(-1),before=series.points.at(-2);
   current=now?.value??null;previous=before?.value??null;currentPeriod=now?.periodLabel??"";previousPeriod=before?.periodLabel??"";sourceFile=now?.sourceFile??"";sourceVersionId=now?.versionId??"";points=series.points.slice(-12).map(p=>({period:p.periodLabel,value:p.value}));notes=[...series.periodQuality.warnings];
   if(current===null){status="NO_DATA";notes.push("No usable approved metric values are available.")}
   if(series.periodQuality.monthly&&!series.periodQuality.missingMonths.length&&!series.periodQuality.incompletePeriods.length&&now&&before&&before.value!==0)change=(now.value-before.value)/Math.abs(before.value)*100;
   if(change!==null&&!Number.isFinite(change)){change=null;notes.push("Percent change exceeds the supported numeric range.")}
   else if(change===null)notes.push(before?.value===0?"Percent change is undefined because the previous value is zero.":"Percent change needs consecutive complete monthly periods and a usable non-zero prior value.");
  }catch(error){status="FAILED";notes=[analystFailure(error,"business-summary","calculation").body.error]}
  cards.push({...base,status,notes,current,previous,change,currentPeriod,previousPeriod,sourceFile,sourceVersionId,points});
 }
 const datasets=await db.analyticsDataset.findMany({where:{workspaceId,active:true},select:{id:true,versions:{orderBy:{version:"desc"},take:1,select:{id:true,status:true,approvedAt:true}}}});
 const currentVersionIds=datasets.flatMap(d=>d.versions[0]?.status==="APPROVED"&&d.versions[0].approvedAt?[d.versions[0].id]:[]);
 const [anomalies,forecasts]=await Promise.all([
  db.analystAnomaly.findMany({where:{workspaceId,datasetVersionId:{in:currentVersionIds},metric:{active:true,approvedAt:{not:null}}},orderBy:[{createdAt:"desc"},{id:"asc"}],take:20,include:{metric:{select:{name:true,format:true}},dataset:{select:{name:true}}}}),
  db.analystForecast.findMany({where:{workspaceId,status:"READY",datasetVersionId:{in:currentVersionIds},metric:{active:true,approvedAt:{not:null}}},orderBy:[{updatedAt:"desc"},{id:"asc"}],take:20,include:{metric:{select:{name:true,format:true}},dataset:{select:{name:true}}}}),
 ]);
 return {cards,anomalies,forecasts,coverage:{totalMetrics:metrics.length,selectedMetrics:selected.length,omittedMetrics:metrics.length-selected.length,failedMetrics:cards.filter(c=>c.status==="FAILED").length,unavailableMetrics:cards.filter(c=>c.status!=="READY").length,limit:limit??null,order:"Dataset name, metric name, then metric ID"}};
}
