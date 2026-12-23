import {NextResponse} from "next/server";
import {z} from "zod";
import {authorizeDashboardAdmin} from "../../../../../../../server/admin-access";
import {dashboardDb} from "../../../../../../../server/db";
import {setAuditActor} from "../../../../../../../features/audit/context";
import {analysisJson} from "../../../../../../../features/analysis/http";
type C={params:Promise<{workspaceId:string}>};
const schema=z.object({email:z.string().trim().email().max(254),role:z.enum(["OWNER","ADMINISTRATOR","EDITOR","VIEWER"]),reason:z.string().trim().min(8).max(500)}).strict();
export async function GET(request:Request,c:C){
 const actor=await authorizeDashboardAdmin(request,"dashboard:read");if(!actor)return NextResponse.json({error:"FORBIDDEN"},{status:403,headers:{"Cache-Control":"no-store"}});
 const {workspaceId}=await c.params;
 const members=await dashboardDb.dashboardMembership.findMany({where:{workspaceId},orderBy:[{role:"asc"},{id:"asc"}],select:{id:true,role:true,user:{select:{id:true,email:true,displayName:true,emailVerifiedAt:true,accountSuspended:true,createdAt:true}}}});
 return NextResponse.json({members},{headers:{"Cache-Control":"private, no-store"}});
}
export async function POST(request:Request,c:C){
 const actor=await authorizeDashboardAdmin(request,"dashboard:manage");if(!actor)return NextResponse.json({error:"FORBIDDEN"},{status:403,headers:{"Cache-Control":"no-store"}});
 const origin=request.headers.get("origin");if(origin&&origin!==new URL(request.url).origin)return NextResponse.json({error:"CROSS_ORIGIN_REQUEST"},{status:403,headers:{"Cache-Control":"no-store"}});
 let body:unknown;try{body=await analysisJson(request);}catch{return NextResponse.json({error:"INVALID_JSON"},{status:400,headers:{"Cache-Control":"no-store"}});}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"INVALID_MEMBERSHIP"},{status:400,headers:{"Cache-Control":"no-store"}});
 const {workspaceId}=await c.params;
 const result=await dashboardDb.$transaction(async tx=>{
  await setAuditActor(tx,actor);
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`dashboard-membership:${workspaceId}`},0))`;
  if(!await tx.dashboardWorkspace.findUnique({where:{id:workspaceId},select:{id:true}}))return {error:"NOT_FOUND" as const};
  const user=await tx.dashboardUser.findUnique({where:{email:parsed.data.email.toLowerCase()},select:{id:true,email:true,displayName:true,erasureRequestedAt:true,accountSuspended:true}});
  if(!user||user.erasureRequestedAt||user.accountSuspended)return {error:"USER_NOT_AVAILABLE" as const};
  const existing=await tx.dashboardMembership.findUnique({where:{userId_workspaceId:{userId:user.id,workspaceId}}});
  if(existing)return {error:"MEMBERSHIP_EXISTS" as const};
  const membership=await tx.dashboardMembership.create({data:{workspaceId,userId:user.id,role:parsed.data.role},select:{id:true,role:true,user:{select:{id:true,email:true,displayName:true,emailVerifiedAt:true,accountSuspended:true}}}});
  await tx.dashboardAdminAudit.create({data:{actorIssuer:actor.issuer,actorSubject:actor.subject,workspaceId,action:"ADMIN_WORKSPACE_MEMBER_ADDED",details:JSON.stringify({membershipId:membership.id,userId:user.id,email:user.email,role:membership.role,reason:parsed.data.reason})}});
  return {membership};
 });
 const status="error" in result?result.error==="NOT_FOUND"?404:result.error==="MEMBERSHIP_EXISTS"?409:422:201;
 return NextResponse.json(result,{status,headers:{"Cache-Control":"no-store"}});
}
