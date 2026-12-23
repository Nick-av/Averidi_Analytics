import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { getSessionUser,sameOrigin } from "@/lib/auth";
import { analystEnabled,requireAnalystWorkspace } from "@/lib/analyst/access";
import { nextSummaryRun,refreshProactiveAnalytics } from "@/lib/analyst/proactive";

const conditions=new Set(["ABOVE","BELOW","PERCENT_INCREASE_AT_LEAST","PERCENT_DECREASE_AT_LEAST"]);

export async function GET(){
  const user=await getSessionUser();if(!user)return NextResponse.json({error:"Unauthorized."},{status:401});
  const context=await requireAnalystWorkspace(user.id);if(!context)return NextResponse.json({error:"Averidi Analyst access is required."},{status:403});
  const workspace=context.workspace;
  const [insights,alertRules,alertEvents,schedule,summaries]=await Promise.all([
    db.analystInsight.findMany({where:{workspaceId:workspace.id},orderBy:{createdAt:"desc"},take:100,include:{dataset:{select:{name:true}},metric:{select:{name:true}}}}),
    db.analystAlertRule.findMany({where:{workspaceId:workspace.id},orderBy:{createdAt:"desc"},include:{dataset:{select:{name:true}},metric:{select:{name:true,aggregation:true}}}}),
    db.analystAlertEvent.findMany({where:{rule:{workspaceId:workspace.id}},orderBy:{createdAt:"desc"},take:100,include:{rule:{include:{dataset:{select:{name:true}},metric:{select:{name:true}}}}}}),
    db.analystSummarySchedule.findUnique({where:{workspaceId:workspace.id}}),
    db.analystSummary.findMany({where:{workspaceId:workspace.id},orderBy:{createdAt:"desc"},take:24}),
  ]);
  return NextResponse.json({insights,alertRules,alertEvents,schedule,summaries});
}

export async function POST(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
  if(!analystEnabled())return NextResponse.json({error:"Averidi Analyst is not enabled."},{status:503});
  const user=await getSessionUser();if(!user)return NextResponse.json({error:"Unauthorized."},{status:401});
  const context=await requireAnalystWorkspace(user.id);if(!context)return NextResponse.json({error:"An active Averidi Analyst subscription is required."},{status:403});
  const body=await req.json().catch(()=>({})),action=String(body.action??"");
  if(action==="CREATE_ALERT"){
    const datasetId=String(body.datasetId??""),metricId=String(body.metricId??""),condition=String(body.condition??""),threshold=Number(body.threshold);
    if(!conditions.has(condition)||!Number.isFinite(threshold)||(condition.startsWith("PERCENT_")&&threshold<0))return NextResponse.json({error:"Choose a valid alert condition and threshold. Percentage thresholds use a non-negative magnitude."},{status:400});
    const dataset=await db.analyticsDataset.findFirst({where:{id:datasetId,workspaceId:context.workspace.id,active:true},include:{versions:{orderBy:{version:"desc"},take:1}}});
    if(!dataset)return NextResponse.json({error:"Dataset not found."},{status:404});
    const latest=dataset.versions[0];
    if(!latest||latest.status!=="APPROVED"||!latest.approvedAt)return NextResponse.json({error:"The latest dataset version must be approved before alerts can be created."},{status:409});
    const metric=await db.analystMetric.findFirst({where:{id:metricId,datasetId,workspaceId:context.workspace.id,active:true,approvedAt:{not:null}}});
    if(!metric)return NextResponse.json({error:"Approved metric not found."},{status:404});
    const duplicate=await db.analystAlertRule.findFirst({where:{workspaceId:context.workspace.id,datasetId,metricId,condition,threshold}});
    if(duplicate)return NextResponse.json({error:"An identical alert rule already exists."},{status:409});
    const rule=await db.analystAlertRule.create({data:{workspaceId:context.workspace.id,datasetId,metricId,condition,threshold}});
    let evaluation:any=null;try{evaluation=await refreshProactiveAnalytics(datasetId)}catch{}
    await db.auditLog.create({data:{userId:user.id,actorRole:"CUSTOMER",action:"ANALYST_ALERT_CREATED",metadata:JSON.stringify({ruleId:rule.id,datasetId,metricId,condition,threshold})}});
    return NextResponse.json({ok:true,rule,evaluation});
  }
  if(action==="SAVE_MESSAGE"){
    const messageId=String(body.messageId??"");
    const message=await db.analystMessage.findFirst({where:{id:messageId,role:"ASSISTANT",conversation:{workspaceId:context.workspace.id}},include:{run:{include:{datasetVersion:{include:{dataset:true}}}}}});
    if(!message?.run)return NextResponse.json({error:"Verified Analyst answer not found."},{status:404});
    const source="SAVED_ANSWER:"+message.id,dedupeKey="saved-answer:"+message.id;
    const existing=await db.analystInsight.findUnique({where:{dedupeKey}});
    if(existing&&existing.workspaceId===context.workspace.id)return NextResponse.json({ok:true,insight:existing,alreadySaved:true});
    if(existing)return NextResponse.json({error:"Saved insight key conflict."},{status:409});
    const insight=await db.analystInsight.create({data:{workspaceId:context.workspace.id,datasetId:message.run.datasetVersion.datasetId,datasetVersionId:message.run.datasetVersionId,source,dedupeKey,title:message.run.question.slice(0,120),body:message.body,evidenceJson:message.evidenceJson||message.run.resultJson}});
    await db.auditLog.create({data:{userId:user.id,actorRole:"CUSTOMER",action:"ANALYST_INSIGHT_SAVED",metadata:JSON.stringify({insightId:insight.id,messageId})}});
    return NextResponse.json({ok:true,insight});
  }
  if(action==="ACK_ALERT"){
    const eventId=String(body.eventId??"");
    const event=await db.analystAlertEvent.findFirst({where:{id:eventId,rule:{workspaceId:context.workspace.id}}});
    if(!event)return NextResponse.json({error:"Alert event not found."},{status:404});
    await db.analystAlertEvent.update({where:{id:event.id},data:{acknowledgedAt:new Date()}});
    return NextResponse.json({ok:true});
  }
  return NextResponse.json({error:"Unsupported proactive Analyst action."},{status:400});
}

export async function PATCH(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
  if(!analystEnabled())return NextResponse.json({error:"Averidi Analyst is not enabled."},{status:503});
  const user=await getSessionUser();if(!user)return NextResponse.json({error:"Unauthorized."},{status:401});
  const context=await requireAnalystWorkspace(user.id);if(!context)return NextResponse.json({error:"An active Averidi Analyst subscription is required."},{status:403});
  const body=await req.json().catch(()=>({})),action=String(body.action??"");
  if(action==="SCHEDULE"){
    const enabled=body.enabled===true,emailEnabled=body.emailEnabled!==false,cadence=String(body.cadence??"MONTHLY").toUpperCase(),dayOfMonth=Math.trunc(Number(body.dayOfMonth??1)),dayOfWeek=Math.trunc(Number(body.dayOfWeek??1)),hourUtc=Math.trunc(Number(body.hourUtc));
    if(!["DAILY","WEEKLY","MONTHLY"].includes(cadence)||!Number.isInteger(dayOfMonth)||dayOfMonth<1||dayOfMonth>28||!Number.isInteger(dayOfWeek)||dayOfWeek<0||dayOfWeek>6||!Number.isInteger(hourUtc)||hourUtc<0||hourUtc>23)return NextResponse.json({error:"Choose a valid daily, weekly or monthly summary schedule."},{status:400});
    const now=new Date(),schedule=await db.analystSummarySchedule.upsert({where:{workspaceId:context.workspace.id},create:{workspaceId:context.workspace.id,enabled,emailEnabled,cadence,dayOfMonth,dayOfWeek,hourUtc,nextRunAt:enabled?nextSummaryRun(now,dayOfMonth,hourUtc,cadence,dayOfWeek):null},update:{enabled,emailEnabled,cadence,dayOfMonth,dayOfWeek,hourUtc,nextRunAt:enabled?nextSummaryRun(now,dayOfMonth,hourUtc,cadence,dayOfWeek):null}});
    await db.auditLog.create({data:{userId:user.id,actorRole:"CUSTOMER",action:"ANALYST_SUMMARY_SCHEDULE_UPDATED",metadata:JSON.stringify({enabled,emailEnabled,cadence,dayOfMonth,dayOfWeek,hourUtc})}});
    return NextResponse.json({ok:true,schedule});
  }
  if(action==="ALERT_STATUS"){
    const ruleId=String(body.ruleId??""),enabled=body.enabled===true;
    const rule=await db.analystAlertRule.findFirst({where:{id:ruleId,workspaceId:context.workspace.id}});
    if(!rule)return NextResponse.json({error:"Alert rule not found."},{status:404});
    await db.analystAlertRule.update({where:{id:rule.id},data:{enabled}});
    return NextResponse.json({ok:true});
  }
  return NextResponse.json({error:"Unsupported proactive Analyst update."},{status:400});
}

export async function DELETE(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
  if(!analystEnabled())return NextResponse.json({error:"Averidi Analyst is not enabled."},{status:503});
  const user=await getSessionUser();if(!user)return NextResponse.json({error:"Unauthorized."},{status:401});
  const context=await requireAnalystWorkspace(user.id);if(!context)return NextResponse.json({error:"An active Averidi Analyst subscription is required."},{status:403});
  const url=new URL(req.url),ruleId=url.searchParams.get("ruleId")||"",insightId=url.searchParams.get("insightId")||"";
  if(insightId){
    const insight=await db.analystInsight.findFirst({where:{id:insightId,workspaceId:context.workspace.id}});
    if(!insight||!insight.source.startsWith("SAVED_ANSWER:"))return NextResponse.json({error:"Saved insight not found."},{status:404});
    await db.analystInsight.delete({where:{id:insight.id}});
    await db.auditLog.create({data:{userId:user.id,actorRole:"CUSTOMER",action:"ANALYST_INSIGHT_REMOVED",metadata:JSON.stringify({insightId})}});
    return NextResponse.json({ok:true});
  }
  const rule=await db.analystAlertRule.findFirst({where:{id:ruleId,workspaceId:context.workspace.id}});
  if(!rule)return NextResponse.json({error:"Alert rule not found."},{status:404});
  await db.analystAlertRule.delete({where:{id:rule.id}});
  await db.auditLog.create({data:{userId:user.id,actorRole:"CUSTOMER",action:"ANALYST_ALERT_DELETED",metadata:JSON.stringify({ruleId})}});
  return NextResponse.json({ok:true});
}
