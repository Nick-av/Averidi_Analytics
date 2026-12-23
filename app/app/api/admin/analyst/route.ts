import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { sameOrigin } from "@/lib/auth";
import { isAdmin } from "../auth";
import { refreshProactiveAnalytics } from "@/lib/analyst/proactive";
import { refreshAdvancedAnalytics } from "@/lib/analyst/advanced";
import { ANALYST_SERVICE_SLUG, getAnalystAccess } from "@/lib/analyst/access";
const roles=new Set(["METRIC","DIMENSION","DATE","IGNORE"]);
const aggregations=new Set(["sum","average","count","min","max"]);
function metricKey(value:string){return value.toLowerCase().replace(/[^a-z0-9]+/g,"_").replace(/^_+|_+$/g,"").slice(0,64)}
export async function GET(req:Request){
  if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});
  const [workspaces,subscriptions,manualAccessUsers]=await Promise.all([db.analyticsWorkspace.findMany({orderBy:{updatedAt:"desc"},include:{user:{select:{id:true,name:true,email:true,companyName:true,analystAccessOverride:true}},datasets:{orderBy:{updatedAt:"desc"},include:{fields:{orderBy:{sourceName:"asc"}},versions:{orderBy:{version:"desc"},take:3}}},metrics:{orderBy:{name:"asc"}},conversations:{orderBy:{updatedAt:"desc"},take:10,include:{messages:{orderBy:{createdAt:"desc"},take:10}}},insights:{orderBy:{createdAt:"desc"},take:20,include:{dataset:{select:{name:true}},metric:{select:{name:true}}}},alertRules:{orderBy:{createdAt:"desc"},include:{dataset:{select:{name:true}},metric:{select:{name:true}},events:{orderBy:{createdAt:"desc"},take:5}}},summarySchedule:true,summaries:{orderBy:{createdAt:"desc"},take:12},forecasts:{orderBy:{updatedAt:"desc"},include:{dataset:{select:{name:true}},metric:{select:{name:true}},scenarios:true}},anomalies:{orderBy:{createdAt:"desc"},take:20,include:{dataset:{select:{name:true}},metric:{select:{name:true}}}},predictiveModels:{orderBy:{updatedAt:"desc"},take:20,include:{dataset:{select:{name:true}}}},dataSources:{orderBy:{updatedAt:"desc"},select:{id:true,name:true,type:true,active:true,lastReceivedAt:true,dataset:{select:{name:true}}}}}}),db.subscription.findMany({where:{service:{slug:ANALYST_SERVICE_SLUG}},orderBy:{createdAt:"desc"},select:{id:true,status:true,amount:true,amountCents:true,currency:true,currentPeriodStart:true,currentPeriodEnd:true,cancelAtPeriodEnd:true,cancelEffectiveAt:true,createdAt:true,user:{select:{id:true,name:true,email:true,companyName:true,analystAccessOverride:true}}}}),db.user.findMany({where:{role:"CUSTOMER",analystAccessOverride:{in:["FORCE_ENABLED","FORCE_DISABLED"]}},orderBy:{name:"asc"},select:{id:true,name:true,email:true,companyName:true,analystAccessOverride:true}})]);
  const subscriptionByUser=new Map<string,(typeof subscriptions)[number]>();
  for(const subscription of subscriptions)if(!subscriptionByUser.has(subscription.user.id))subscriptionByUser.set(subscription.user.id,subscription);
  const accessUsers=new Map<string,{id:string;name:string;email:string;companyName:string|null;analystAccessOverride:string}>();
  for(const subscription of subscriptions)accessUsers.set(subscription.user.id,subscription.user);
  for(const user of manualAccessUsers)accessUsers.set(user.id,user);
  const access=await Promise.all(Array.from(accessUsers.values()).map(async user=>{
    const subscription=subscriptionByUser.get(user.id);
    const override=user.analystAccessOverride;
    const eligibility=await getAnalystAccess(user.id);
    return {user,override,allowed:eligibility.allowed,source:override==="FORCE_ENABLED"?"MANUAL_GRANT":override==="FORCE_DISABLED"?"MANUAL_SUSPENSION":"SUBSCRIPTION",subscription:eligibility.subscription??subscription??null,workspaceExists:workspaces.some(workspace=>workspace.user.id===user.id)};
  }));
  return NextResponse.json({workspaces,subscriptions,access});
}
export async function PATCH(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
  if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});
  const body=await req.json().catch(()=>({}));const datasetId=String(body.datasetId??"");const fields=Array.isArray(body.fields)?body.fields:[];const periodMode=String(body.periodMode??"DATE_FIELD");
  if(!["DATE_FIELD","SOURCE_FILE"].includes(periodMode))return NextResponse.json({error:"Invalid monthly period mode."},{status:400});
  const dataset=await db.analyticsDataset.findUnique({where:{id:datasetId},include:{fields:true,versions:{orderBy:{version:"desc"},take:1}}});
  if(!dataset)return NextResponse.json({error:"Dataset not found."},{status:404});
  if(!fields.length)return NextResponse.json({error:"Review at least one field."},{status:400});
  const byName=new Map(dataset.fields.map(f=>[f.sourceName,f])),now=new Date();
  const approvedDateFields=fields.filter((item:any)=>String(item.role??"")==="DATE");
  if(periodMode==="DATE_FIELD"&&approvedDateFields.length!==1)return NextResponse.json({error:"Date-field period mode requires exactly one field with the Date role."},{status:400});
  const reviewed:any[]=[];
  const metricKeys=new Set<string>();
  for(const item of fields){
    const sourceName=String(item.sourceName??""),existing=byName.get(sourceName);if(!existing)return NextResponse.json({error:"Unknown dataset field: "+sourceName},{status:400});
    const role=String(item.role??"");if(!roles.has(role))return NextResponse.json({error:"Invalid field role."},{status:400});
    const label=String(item.label??sourceName).trim().slice(0,100)||sourceName;
    const semanticKey=String(item.semanticKey??"").trim().toLowerCase().replace(/[^a-z0-9_]+/g,"_").slice(0,80)||null;
    const aggregation=String(item.aggregation??"sum");if(role==="METRIC"&&!aggregations.has(aggregation))return NextResponse.json({error:"Invalid metric aggregation."},{status:400});
    const key=role==="METRIC"?metricKey(semanticKey||sourceName):null;
    if(key&&metricKeys.has(key))return NextResponse.json({error:"Two metric fields cannot use the same semantic key."},{status:400});
    if(key)metricKeys.add(key);
    reviewed.push({existing,sourceName,role,label,semanticKey,aggregation,key});
  }
  const latest=dataset.versions[0];
  await db.$transaction(async tx=>{
    await tx.analystMetric.updateMany({where:{datasetId},data:{active:false}});
    for(const item of reviewed){
      await tx.analyticsField.update({where:{id:item.existing.id},data:{label:item.label,semanticKey:item.semanticKey,role:item.role,approvedAt:now}});
      if(item.role==="METRIC")await tx.analystMetric.upsert({where:{datasetId_key:{datasetId:dataset.id,key:item.key}},create:{workspaceId:dataset.workspaceId,datasetId:dataset.id,key:item.key,name:item.label,fieldName:item.sourceName,aggregation:item.aggregation,format:"NUMBER",approvedAt:now},update:{name:item.label,fieldName:item.sourceName,aggregation:item.aggregation,active:true,approvedAt:now}});
    }
    await tx.analyticsDataset.update({where:{id:dataset.id},data:{periodMode}});
    if(latest)await tx.analyticsDatasetVersion.update({where:{id:latest.id},data:{status:"APPROVED",approvedAt:now}});
    await tx.auditLog.create({data:{actorRole:"ADMIN",action:"ANALYST_SEMANTIC_MODEL_ADMIN_OVERRIDE",metadata:JSON.stringify({datasetId,versionId:latest?.id??null,fieldCount:fields.length,periodMode})}});
  });
  let proactive:any=null,advanced:any=null,proactiveWarning:string|null=null,advancedWarning:string|null=null;
  try{proactive=await refreshProactiveAnalytics(dataset.id)}catch(error){proactiveWarning=error instanceof Error?error.message:"Proactive refresh failed.";await db.auditLog.create({data:{actorRole:"SYSTEM",action:"ANALYST_PROACTIVE_REFRESH_FAILED",metadata:JSON.stringify({datasetId,error:proactiveWarning})}})}
  try{advanced=await refreshAdvancedAnalytics(dataset.id)}catch(error){advancedWarning=error instanceof Error?error.message:"Advanced refresh failed.";await db.auditLog.create({data:{actorRole:"SYSTEM",action:"ANALYST_ADVANCED_REFRESH_FAILED",metadata:JSON.stringify({datasetId,error:advancedWarning})}})}
  return NextResponse.json({ok:true,proactive,advanced,proactiveWarning,advancedWarning});
}