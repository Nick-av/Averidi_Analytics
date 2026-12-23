import { analystFailure } from "@/lib/analyst/failure";
import { queueAnalystModel } from "@/lib/analyst/model-queue";
import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { consumeRateLimit,getSessionUser,sameOrigin } from "@/lib/auth";
import { analystEnabled,analystModelRunLimit,requireAnalystWorkspace } from "@/lib/analyst/access";
import { createScenario,runAnomalyDetection,runForecast } from "@/lib/analyst/advanced";


export async function GET(){
  const user=await getSessionUser();if(!user)return NextResponse.json({error:"Unauthorized."},{status:401});
  const context=await requireAnalystWorkspace(user.id);if(!context)return NextResponse.json({error:"Averidi Analyst access is required."},{status:403});
  const workspace=context.workspace;
  const [forecasts,anomalies,models,modelJobs,dataSources]=await Promise.all([
    db.analystForecast.findMany({where:{workspaceId:workspace.id},orderBy:{updatedAt:"desc"},include:{dataset:{select:{name:true}},metric:{select:{name:true}},scenarios:{orderBy:{updatedAt:"desc"}}}}),
    db.analystAnomaly.findMany({where:{workspaceId:workspace.id},orderBy:{createdAt:"desc"},take:100,include:{dataset:{select:{name:true}},metric:{select:{name:true}}}}),
    db.analystPredictiveModel.findMany({where:{workspaceId:workspace.id},orderBy:{updatedAt:"desc"},take:50,include:{dataset:{select:{name:true}}}}),
    db.analystModelJob.findMany({where:{workspaceId:workspace.id},orderBy:{createdAt:"desc"},take:20,include:{dataset:{select:{name:true}}}}),
    db.analystDataSource.findMany({where:{workspaceId:workspace.id},orderBy:{updatedAt:"desc"},select:{id:true,datasetId:true,name:true,type:true,active:true,lastReceivedAt:true,createdAt:true,updatedAt:true,dataset:{select:{name:true}}}}),
  ]);
  return NextResponse.json({forecasts,anomalies,models,modelJobs,dataSources});
}

export async function POST(req:Request){
 try{return await advancedRequest(req)}catch(error){const failure=analystFailure(error,"advanced","admission");return NextResponse.json(failure.body,{status:failure.status})}
}
async function advancedRequest(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
  if(!analystEnabled())return NextResponse.json({error:"Averidi Analyst is not enabled."},{status:503});
  const user=await getSessionUser();if(!user)return NextResponse.json({error:"Unauthorized."},{status:401});
  const rate=await consumeRateLimit("analyst:advanced:"+user.id,30,60*60*1000);if(!rate.allowed)return NextResponse.json({error:"Advanced Analyst rate limit exceeded. Please try again later."},{status:429,headers:{"Retry-After":String(rate.retryAfter)}});
  const context=await requireAnalystWorkspace(user.id);if(!context)return NextResponse.json({error:"An active Averidi Analyst subscription is required."},{status:403});
  const body=await req.json().catch(()=>({})),action=String(body.action??""),datasetId=String(body.datasetId??"");
  const dataset=datasetId?await db.analyticsDataset.findFirst({where:{id:datasetId,workspaceId:context.workspace.id,active:true},include:{versions:{orderBy:{version:"desc"},take:1}}}):null;
  if(action!=="SCENARIO"&&!dataset)return NextResponse.json({error:"Dataset not found."},{status:404});
  if(action!=="SCENARIO"&&dataset&&(!dataset.versions[0]||dataset.versions[0].status!=="APPROVED"||!dataset.versions[0].approvedAt))return NextResponse.json({error:"The latest dataset version is still being prepared."},{status:409});
  if(action==="FORECAST"){
    const metricId=String(body.metricId??""),horizon=Math.trunc(Number(body.horizon??3));
    const metric=await db.analystMetric.findFirst({where:{id:metricId,datasetId,workspaceId:context.workspace.id,active:true,approvedAt:{not:null}}});
    if(!metric)return NextResponse.json({error:"Approved metric not found."},{status:404});
    try{const forecast=await runForecast(datasetId,metricId,horizon);return NextResponse.json({ok:true,forecast})}catch(e){const failure=analystFailure(e,"advanced",action.toLowerCase());return NextResponse.json(failure.body,{status:failure.status})}
  }
  if(action==="ANOMALY"){
    const metricId=String(body.metricId??"");
    const metric=await db.analystMetric.findFirst({where:{id:metricId,datasetId,workspaceId:context.workspace.id,active:true,approvedAt:{not:null}}});
    if(!metric)return NextResponse.json({error:"Approved metric not found."},{status:404});
    try{const result=await runAnomalyDetection(datasetId,metricId);await db.auditLog.create({data:{userId:user.id,actorRole:"CUSTOMER",action:"ANALYST_ANOMALY_CHECKED",metadata:JSON.stringify({datasetId,metricId,flagged:result.flagged})}});return NextResponse.json({ok:true,result})}catch(e){const failure=analystFailure(e,"advanced",action.toLowerCase());return NextResponse.json(failure.body,{status:failure.status})}
  }
  if(action==="MODEL"){
    const targetField=String(body.targetField??""),period=new Date().toISOString().slice(0,7),limit=analystModelRunLimit(),version=dataset!.versions[0];
    if(!targetField)return NextResponse.json({error:"Choose the business outcome you want Analyst to model."},{status:400});
    const field=await db.analyticsField.findFirst({where:{datasetId,sourceName:targetField,approvedAt:{not:null},role:{not:"IGNORE"}}});
    if(!field)return NextResponse.json({error:"The selected business outcome is not available in the prepared dataset."},{status:400});
    const job=await queueAnalystModel({workspaceId:context.workspace.id,datasetId,datasetVersionId:version.id,targetField,period,limit,userId:user.id,action:"ANALYST_PREDICTIVE_MODEL_QUEUED"});
    if(!job)return NextResponse.json({error:"Your monthly predictive-model run allowance has been reached."},{status:429});
    return NextResponse.json({ok:true,queued:true,job},{status:202});
  }
  if(action==="SCENARIO"){
    const forecastId=String(body.forecastId??""),name=String(body.name??"Scenario").trim().slice(0,60),adjustmentPercent=Number(body.adjustmentPercent);
    const forecast=await db.analystForecast.findFirst({where:{id:forecastId,workspaceId:context.workspace.id}});
    if(!forecast)return NextResponse.json({error:"Forecast not found."},{status:404});
    try{const scenario=await createScenario(forecast.id,name||"Scenario",adjustmentPercent);await db.auditLog.create({data:{userId:user.id,actorRole:"CUSTOMER",action:"ANALYST_SCENARIO_SAVED",metadata:JSON.stringify({forecastId:forecast.id,scenarioId:scenario.id,adjustmentPercent})}});return NextResponse.json({ok:true,scenario})}catch(e){const failure=analystFailure(e,"advanced",action.toLowerCase());return NextResponse.json(failure.body,{status:failure.status})}
  }
  return NextResponse.json({error:"Unsupported advanced Analyst action."},{status:400});
}
