import {NextResponse} from "next/server";
import {z} from "zod";
import {authorizeDashboardAdmin} from "../../../../../../../../server/admin-access";
import {dashboardDb} from "../../../../../../../../server/db";
import {setAuditActor} from "../../../../../../../../features/audit/context";
import {analysisJson} from "../../../../../../../../features/analysis/http";
type C={params:Promise<{workspaceId:string;membershipId:string}>};
const schema=z.object({role:z.enum(["OWNER","ADMINISTRATOR","EDITOR","VIEWER"]),reason:z.string().trim().min(8).max(500)}).strict();
const reasonSchema=z.object({reason:z.string().trim().min(8).max(500)}).strict();
async function readBody(request:Request){try{return await analysisJson(request);}catch{return null;}}
export async function PUT(request:Request,c:C){
 const actor=await authorizeDashboardAdmin(request,"dashboard:manage");if(!actor)return NextResponse.json({error:"FORBIDDEN"},{status:403,headers:{"Cache-Control":"no-store"}});
 const origin=request.headers.get("origin");if(origin&&origin!==new URL(request.url).origin)return NextResponse.json({error:"CROSS_ORIGIN_REQUEST"},{status:403,headers:{"Cache-Control":"no-store"}});
 const parsed=schema.safeParse(await readBody(request));if(!parsed.success)return NextResponse.json({error:"INVALID_MEMBERSHIP"},{status:400,headers:{"Cache-Control":"no-store"}});
 const {workspaceId,membershipId}=await c.params;
 const result=await dashboardDb.$transaction(async tx=>{
  await setAuditActor(tx,actor);
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`dashboard-membership:${workspaceId}`},0))`;
  const prior=await tx.dashboardMembership.findFirst({where:{id:membershipId,workspaceId},select:{id:true,role:true,userId:true}});
  if(!prior)return {error:"NOT_FOUND" as const};
  if(prior.role==="OWNER"&&parsed.data.role!=="OWNER"&&await tx.dashboardMembership.count({where:{workspaceId,role:"OWNER"}})<=1)return {error:"LAST_OWNER" as const};
  const membership=await tx.dashboardMembership.update({where:{id:membershipId},data:{role:parsed.data.role},select:{id:true,role:true,user:{select:{id:true,email:true,displayName:true}}}});
  await tx.dashboardAdminAudit.create({data:{actorIssuer:actor.issuer,actorSubject:actor.subject,workspaceId,action:"ADMIN_WORKSPACE_MEMBER_ROLE_CHANGED",details:JSON.stringify({membershipId,userId:prior.userId,previousRole:prior.role,nextRole:membership.role,reason:parsed.data.reason})}});
  return {membership};
 });
 return NextResponse.json(result,{status:"error" in result?result.error==="NOT_FOUND"?404:409:200,headers:{"Cache-Control":"no-store"}});
}
export async function DELETE(request:Request,c:C){
 const actor=await authorizeDashboardAdmin(request,"dashboard:manage");if(!actor)return NextResponse.json({error:"FORBIDDEN"},{status:403,headers:{"Cache-Control":"no-store"}});
 const origin=request.headers.get("origin");if(origin&&origin!==new URL(request.url).origin)return NextResponse.json({error:"CROSS_ORIGIN_REQUEST"},{status:403,headers:{"Cache-Control":"no-store"}});
 const parsed=reasonSchema.safeParse(await readBody(request));if(!parsed.success)return NextResponse.json({error:"INVALID_MEMBERSHIP"},{status:400,headers:{"Cache-Control":"no-store"}});
 const {workspaceId,membershipId}=await c.params;
 const result=await dashboardDb.$transaction(async tx=>{
  await setAuditActor(tx,actor);
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`dashboard-membership:${workspaceId}`},0))`;
  const prior=await tx.dashboardMembership.findFirst({where:{id:membershipId,workspaceId},select:{id:true,role:true,userId:true}});
  if(!prior)return {error:"NOT_FOUND" as const};
  if(prior.role==="OWNER"&&await tx.dashboardMembership.count({where:{workspaceId,role:"OWNER"}})<=1)return {error:"LAST_OWNER" as const};
  await tx.dashboardMembership.delete({where:{id:membershipId}});
  await tx.dashboardAdminAudit.create({data:{actorIssuer:actor.issuer,actorSubject:actor.subject,workspaceId,action:"ADMIN_WORKSPACE_MEMBER_REMOVED",details:JSON.stringify({membershipId,userId:prior.userId,role:prior.role,reason:parsed.data.reason})}});
  return {removed:true};
 });
 return NextResponse.json(result,{status:"error" in result?result.error==="NOT_FOUND"?404:409:200,headers:{"Cache-Control":"no-store"}});
}
