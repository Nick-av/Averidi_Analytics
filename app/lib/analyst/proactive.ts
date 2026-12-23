import { db } from "@/lib/db/prisma";
import { notifyUser } from "@/lib/notifications";
import { metricSeries } from "./series";
import { getAnalystAccess } from "./access";
import { prioritizeMateriality } from "./materiality";

function percentChange(current:number,previous:number){return previous===0?null:((current-previous)/Math.abs(previous))*100}
function fmt(value:number){return Number.isInteger(value)?value.toLocaleString():value.toLocaleString(undefined,{maximumFractionDigits:2})}
export function analystAlertTriggered(condition:string,threshold:number,current:number,change:number|null){
  return condition==="ABOVE"?current>threshold:condition==="BELOW"?current<threshold:condition==="PERCENT_INCREASE_AT_LEAST"?change!==null&&change>=Math.abs(threshold):condition==="PERCENT_DECREASE_AT_LEAST"?change!==null&&change<=-Math.abs(threshold):false;
}
export async function refreshProactiveAnalytics(datasetId:string){
  const dataset=await db.analyticsDataset.findUnique({where:{id:datasetId},include:{workspace:{include:{user:{select:{id:true}}}},metrics:{where:{active:true,approvedAt:{not:null}}},alertRules:{where:{enabled:true},include:{metric:true}}}});
  if(!dataset)return {insights:0,alerts:0,reason:"Dataset not found."};let insights=0,alerts=0;
  for(const metric of dataset.metrics){let series;try{series=await metricSeries(dataset.id,metric.id)}catch{continue}const current=series.points.at(-1),previous=series.points.at(-2);if(!current)continue;const comparable=series.periodQuality.monthly&&!series.periodQuality.missingMonths.length&&!series.periodQuality.incompletePeriods.length,change=comparable&&previous&&previous.value!==0?percentChange(current.value,previous.value):null,evidence={metric:{id:metric.id,name:metric.name,fieldName:metric.fieldName,aggregation:metric.aggregation},current:{version:current.version,sourceFile:current.sourceFile,periodStart:current.periodStart,periodEnd:current.periodEnd,periodLabel:current.periodLabel,value:current.value},previous:previous?{version:previous.version,sourceFile:previous.sourceFile,periodStart:previous.periodStart,periodEnd:previous.periodEnd,periodLabel:previous.periodLabel,value:previous.value}:null,percentChange:change,periodMode:dataset.periodMode,periodWarnings:series.periodQuality.warnings};
    if(previous&&comparable){const direction=current.value===previous.value?"unchanged":current.value>previous.value?"increased":"decreased",body=metric.name+" "+direction+" from "+fmt(previous.value)+" to "+fmt(current.value)+(change===null?" (percentage change is unavailable because the prior value is zero).":" ("+(change>=0?"+":"")+change.toFixed(1)+"%).");await db.analystInsight.upsert({where:{dedupeKey:"auto-period:"+current.versionId+":"+current.periodLabel+":"+metric.id},create:{workspaceId:dataset.workspaceId,datasetId:dataset.id,datasetVersionId:current.versionId,previousVersionId:previous.versionId,metricId:metric.id,source:"AUTO_MONTHLY_COMPARISON",dedupeKey:"auto-period:"+current.versionId+":"+current.periodLabel+":"+metric.id,title:metric.name+" period comparison",body,evidenceJson:JSON.stringify(evidence)},update:{previousVersionId:previous.versionId,title:metric.name+" period comparison",body,evidenceJson:JSON.stringify(evidence),savedAt:new Date()}});insights++}
    for(const rule of dataset.alertRules.filter(r=>r.metricId===metric.id)){if(!analystAlertTriggered(rule.condition,rule.threshold,current.value,change))continue;const basis=rule.condition.startsWith("PERCENT_")?(change===null?"unavailable":change.toFixed(1)+"%"):fmt(current.value),title=metric.name+" alert",body="Alert condition "+rule.condition.toLowerCase().replaceAll("_"," ")+" "+rule.threshold+" was met. Calculated value: "+basis+".",event=await db.analystAlertEvent.upsert({where:{ruleId_datasetVersionId:{ruleId:rule.id,datasetVersionId:current.versionId}},create:{ruleId:rule.id,datasetVersionId:current.versionId,previousVersionId:previous?.versionId??null,value:current.value,previousValue:previous?.value??null,percentChange:change,title,body,evidenceJson:JSON.stringify({...evidence,rule:{condition:rule.condition,threshold:rule.threshold}})},update:{previousVersionId:previous?.versionId??null,value:current.value,previousValue:previous?.value??null,percentChange:change,title,body,evidenceJson:JSON.stringify({...evidence,rule:{condition:rule.condition,threshold:rule.threshold}})}});if(!event.notifiedAt){await notifyUser(dataset.workspace.user.id,"ANALYST_ALERT",title,body,undefined,"analyst-alert/"+event.id);await db.analystAlertEvent.update({where:{id:event.id},data:{notifiedAt:new Date()}})}alerts++}
  }
  await db.auditLog.create({data:{userId:dataset.workspace.user.id,actorRole:"SYSTEM",action:"ANALYST_PROACTIVE_REFRESHED",metadata:JSON.stringify({datasetId,insights,alerts})}});return {insights,alerts};
}

export function nextSummaryRun(now:Date,dayOfMonth:number,hourUtc:number,cadence="MONTHLY",dayOfWeek=1){
  const hour=Math.max(0,Math.min(23,Math.trunc(hourUtc))),mode=["DAILY","WEEKLY","MONTHLY"].includes(cadence)?cadence:"MONTHLY";
  if(mode==="DAILY"){let candidate=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate(),hour,0,0,0));if(candidate.getTime()<=now.getTime())candidate=new Date(candidate.getTime()+86400000);return candidate}
  if(mode==="WEEKLY"){const dow=Math.max(0,Math.min(6,Math.trunc(dayOfWeek))),candidate=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate(),hour,0,0,0));let add=(dow-candidate.getUTCDay()+7)%7;if(add===0&&candidate.getTime()<=now.getTime())add=7;candidate.setUTCDate(candidate.getUTCDate()+add);return candidate}
  const day=Math.max(1,Math.min(28,Math.trunc(dayOfMonth)));let candidate=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),day,hour,0,0,0));if(candidate.getTime()<=now.getTime())candidate=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,day,hour,0,0,0));return candidate;
}
function summaryPeriod(now:Date,cadence:string){return cadence==="DAILY"?now.toISOString().slice(0,10):cadence==="WEEKLY"?"week-"+now.toISOString().slice(0,10):now.toISOString().slice(0,7)}

export async function deliverDueAnalystSummaries(now=new Date()){
  const schedules=await db.analystSummarySchedule.findMany({where:{enabled:true,nextRunAt:{lte:now}},include:{workspace:{include:{user:{select:{id:true,email:true,name:true}}}}}});
  let delivered=0,skipped=0,failed=0;
  for(const schedule of schedules){
    if(!(await getAnalystAccess(schedule.workspace.user.id)).allowed){
      await db.analystSummarySchedule.update({where:{id:schedule.id},data:{nextRunAt:nextSummaryRun(now,schedule.dayOfMonth,schedule.hourUtc,schedule.cadence,schedule.dayOfWeek)}});
      skipped++;continue;
    }
    const period=summaryPeriod(now,schedule.cadence);
    const since=schedule.lastRunAt??new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-1,1));
    const insights=await db.analystInsight.findMany({where:{workspaceId:schedule.workspaceId,source:"AUTO_MONTHLY_COMPARISON",createdAt:{gt:since}},orderBy:{createdAt:"desc"},take:20,include:{dataset:{select:{name:true}}}});
    if(!insights.length){
      await db.analystSummarySchedule.update({where:{id:schedule.id},data:{lastRunAt:now,nextRunAt:nextSummaryRun(now,schedule.dayOfMonth,schedule.hourUtc,schedule.cadence,schedule.dayOfWeek)}});
      skipped++;continue;
    }
    const lines=insights.map(i=>{let periodLabel="";try{const e=JSON.parse(i.evidenceJson);if(e?.current?.periodStart&&e?.current?.periodEnd)periodLabel=" ["+String(e.current.periodStart).slice(0,10)+" to "+String(e.current.periodEnd).slice(0,10)+"]"}catch{}return "• "+i.dataset.name+periodLabel+": "+i.body});
    const title="Averidi Analyst "+schedule.cadence.toLowerCase()+" summary · "+period;
    const body=["Your verified analytics summary:",...lines,"","Open Averidi Analyst to inspect the underlying evidence and source periods."].join("\n");
    const sourceVersionIds=[...new Set(insights.map(i=>i.datasetVersionId))];
    const evidenceJson=JSON.stringify({insightIds:insights.map(i=>i.id),sourceVersionIds,generatedAt:now});
    let summary=await db.analystSummary.findUnique({where:{workspaceId_period:{workspaceId:schedule.workspaceId,period}}});
    if(!summary)summary=await db.analystSummary.create({data:{workspaceId:schedule.workspaceId,period,title,body,evidenceJson,sourceVersionIdsJson:JSON.stringify(sourceVersionIds)}});
    let ok=true;
    if(schedule.emailEnabled){
      const {sendEmail}=await import("@/lib/notifications");
      ok=await sendEmail(schedule.workspace.user.email,summary.title,summary.body,"analyst-summary/"+summary.id);
    }
    if(ok){
      await db.$transaction([
        db.analystSummary.update({where:{id:summary.id},data:{deliveredAt:now}}),
        db.analystSummarySchedule.update({where:{id:schedule.id},data:{lastRunAt:now,nextRunAt:nextSummaryRun(now,schedule.dayOfMonth,schedule.hourUtc,schedule.cadence,schedule.dayOfWeek)}}),
        db.auditLog.create({data:{userId:schedule.workspace.user.id,actorRole:"SYSTEM",action:"ANALYST_SUMMARY_DELIVERED",metadata:JSON.stringify({summaryId:summary.id,period,emailEnabled:schedule.emailEnabled})}}),
      ]);delivered++;
    }else failed++;
  }
  return {delivered,skipped,failed};
}


export async function buildBusinessPulse(datasetId:string){
  const dataset=await db.analyticsDataset.findUnique({where:{id:datasetId},include:{metrics:{where:{active:true,approvedAt:{not:null}}},goals:{where:{active:true}}}});
  if(!dataset)throw new Error("Dataset not found.");
  const items:Array<{metricId:string;metricName:string;current:number;previous:number|null;percentChange:number|null;absoluteChange:number|null;goal:number|null;goalGap:number|null;period:string}>=[]; 
  for(const metric of dataset.metrics){
    try{
      const series=await metricSeries(dataset.id,metric.id),current=series.points.at(-1),previous=series.points.at(-2);if(!current)continue;
      const comparable=series.periodQuality.monthly&&!series.periodQuality.missingMonths.length&&!series.periodQuality.incompletePeriods.length;
      const change=comparable&&previous&&previous.value!==0?percentChange(current.value,previous.value):null,goal=dataset.goals.find(g=>g.metricId===metric.id)?.target??null;
      items.push({metricId:metric.id,metricName:metric.name,current:current.value,previous:previous?.value??null,percentChange:change,absoluteChange:previous?current.value-previous.value:null,goal,goalGap:goal===null?null:current.value-goal,period:current.periodLabel});
    }catch{}
  }
  const ranked=[...items].filter(x=>x.percentChange!==null).sort((a,b)=>Math.abs(b.percentChange!)-Math.abs(a.percentChange!));
  const latestVersion=await db.analyticsDatasetVersion.findFirst({where:{datasetId,status:"APPROVED"},orderBy:{version:"desc"},select:{id:true}});
  const anomalies=await db.analystAnomaly.findMany({where:{datasetId,datasetVersionId:latestVersion?.id??""},orderBy:{createdAt:"desc"},take:10,include:{metric:{select:{name:true}}}});
  const priorities:string[]=[];
  for(const a of anomalies.slice(0,3))priorities.push(a.metric.name+" is statistically unusual in the latest prepared period.");
  for(const x of ranked.filter(x=>x.percentChange!==null&&x.percentChange!<0&&!/cost|expense|churn|defect|complaint/i.test(x.metricName)).slice(0,3))if(!priorities.some(p=>p.startsWith(x.metricName+" ")))priorities.push(x.metricName+" decreased "+Math.abs(x.percentChange!).toFixed(1)+"% versus the prior prepared period.");
  for(const x of items.filter(x=>x.goalGap!==null&&(/cost|expense|churn|defect|complaint/i.test(x.metricName)?x.goalGap!>0:x.goalGap!<0)).sort((a,b)=>a.goalGap!-b.goalGap!).slice(0,3))if(!priorities.some(p=>p.startsWith(x.metricName+" ")))priorities.push(x.metricName+" is "+fmt(Math.abs(x.goalGap!))+(x.goalGap!>0?" above":" below")+" its configured target.");
  const leaders=ranked.slice(0,5),materiality=prioritizeMateriality(items.map(x=>({...x,anomalyScore:anomalies.find(a=>a.metricId===x.metricId)?.score??null})));
  return{datasetId,datasetName:dataset.name,metrics:items.length,priorities:priorities.slice(0,5),materiality,largestMovements:leaders,anomalies:anomalies.map(a=>({metricName:a.metric.name,value:a.value,expected:a.expected,score:a.score})),items};
}

