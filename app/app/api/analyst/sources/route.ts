import { createHash,randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { consumeRateLimit,getSessionUser,sameOrigin } from "@/lib/auth";
import { analystEnabled,analystSourceLimit,requireAnalystWorkspace } from "@/lib/analyst/access";

function hashSecret(value:string){return createHash("sha256").update(value).digest("hex")}
function newSecret(){return "avd_"+randomBytes(32).toString("base64url")}
function endpoint(req:Request,id:string){const configured=process.env.NEXT_PUBLIC_URL?.trim();const origin=configured?configured.replace(/\/$/,""):new URL(req.url).origin;return origin+"/api/analyst/sources/"+id+"/ingest"}

export async function POST(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
  if(!analystEnabled())return NextResponse.json({error:"Averidi Analyst is not enabled."},{status:503});
  const user=await getSessionUser();if(!user)return NextResponse.json({error:"Unauthorized."},{status:401});
  const context=await requireAnalystWorkspace(user.id);if(!context)return NextResponse.json({error:"An active Averidi Analyst subscription is required."},{status:403});
  const rate=await consumeRateLimit("analyst:sources:"+user.id,20,60*60*1000);if(!rate.allowed)return NextResponse.json({error:"Live-source management rate limit exceeded."},{status:429,headers:{"Retry-After":String(rate.retryAfter)}});
  const body=await req.json().catch(()=>({})),datasetId=String(body.datasetId??""),name=String(body.name??"").trim().replace(/\s+/g," ");
  if(name.length<2||name.length>60)return NextResponse.json({error:"Source name must be between 2 and 60 characters."},{status:400});
  const dataset=await db.analyticsDataset.findFirst({where:{id:datasetId,workspaceId:context.workspace.id,active:true},include:{versions:{orderBy:{version:"desc"},take:1}}});
  if(!dataset||!dataset.versions[0]||dataset.versions[0].status!=="APPROVED"||!dataset.versions[0].approvedAt)return NextResponse.json({error:"Choose a prepared Analyst dataset first."},{status:409});
  const [duplicate,count]=await Promise.all([db.analystDataSource.findFirst({where:{workspaceId:context.workspace.id,name}}),db.analystDataSource.count({where:{workspaceId:context.workspace.id}})]);
  if(count>=analystSourceLimit())return NextResponse.json({error:"Your Analyst live-source allowance has been reached."},{status:409});
  if(duplicate)return NextResponse.json({error:"A live source with this name already exists."},{status:409});
  const secret=newSecret(),source=await db.analystDataSource.create({data:{workspaceId:context.workspace.id,datasetId,name,secretHash:hashSecret(secret)}});
  await db.auditLog.create({data:{userId:user.id,actorRole:"CUSTOMER",action:"ANALYST_DATA_SOURCE_CREATED",metadata:JSON.stringify({sourceId:source.id,datasetId,type:"WEBHOOK"})}});
  return NextResponse.json({ok:true,source:{id:source.id,name:source.name,datasetId:source.datasetId,type:source.type,active:source.active,endpoint:endpoint(req,source.id)},secret});
}

export async function PATCH(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
  if(!analystEnabled())return NextResponse.json({error:"Averidi Analyst is not enabled."},{status:503});
  const user=await getSessionUser();if(!user)return NextResponse.json({error:"Unauthorized."},{status:401});
  const context=await requireAnalystWorkspace(user.id);if(!context)return NextResponse.json({error:"An active Averidi Analyst subscription is required."},{status:403});
  const rate=await consumeRateLimit("analyst:sources:"+user.id,20,60*60*1000);if(!rate.allowed)return NextResponse.json({error:"Live-source management rate limit exceeded."},{status:429,headers:{"Retry-After":String(rate.retryAfter)}});
  const body=await req.json().catch(()=>({})),sourceId=String(body.sourceId??""),action=String(body.action??"");
  const source=await db.analystDataSource.findFirst({where:{id:sourceId,workspaceId:context.workspace.id}});
  if(!source)return NextResponse.json({error:"Live source not found."},{status:404});
  if(action==="ROTATE"){
    const secret=newSecret();await db.analystDataSource.update({where:{id:source.id},data:{secretHash:hashSecret(secret),active:true}});
    await db.auditLog.create({data:{userId:user.id,actorRole:"CUSTOMER",action:"ANALYST_DATA_SOURCE_SECRET_ROTATED",metadata:JSON.stringify({sourceId:source.id})}});
    return NextResponse.json({ok:true,secret,endpoint:endpoint(req,source.id)});
  }
  if(action==="STATUS"){
    const active=body.active===true;await db.analystDataSource.update({where:{id:source.id},data:{active}});
    await db.auditLog.create({data:{userId:user.id,actorRole:"CUSTOMER",action:"ANALYST_DATA_SOURCE_STATUS_UPDATED",metadata:JSON.stringify({sourceId:source.id,active})}});
    return NextResponse.json({ok:true});
  }
  return NextResponse.json({error:"Unsupported live-source action."},{status:400});
}

export async function DELETE(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
  if(!analystEnabled())return NextResponse.json({error:"Averidi Analyst is not enabled."},{status:503});
  const user=await getSessionUser();if(!user)return NextResponse.json({error:"Unauthorized."},{status:401});
  const context=await requireAnalystWorkspace(user.id);if(!context)return NextResponse.json({error:"An active Averidi Analyst subscription is required."},{status:403});
  const rate=await consumeRateLimit("analyst:sources:"+user.id,20,60*60*1000);if(!rate.allowed)return NextResponse.json({error:"Live-source management rate limit exceeded."},{status:429,headers:{"Retry-After":String(rate.retryAfter)}});
  const sourceId=new URL(req.url).searchParams.get("sourceId")||"";
  const source=await db.analystDataSource.findFirst({where:{id:sourceId,workspaceId:context.workspace.id}});
  if(!source)return NextResponse.json({error:"Live source not found."},{status:404});
  await db.analystDataSource.delete({where:{id:source.id}});
  await db.auditLog.create({data:{userId:user.id,actorRole:"CUSTOMER",action:"ANALYST_DATA_SOURCE_DELETED",metadata:JSON.stringify({sourceId:source.id,datasetId:source.datasetId})}});
  return NextResponse.json({ok:true});
}
