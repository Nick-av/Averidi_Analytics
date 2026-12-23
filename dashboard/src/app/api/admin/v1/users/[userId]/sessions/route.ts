import {NextResponse} from "next/server";
import {z} from "zod";
import {authorizeDashboardAdmin} from "../../../../../../../server/admin-access";
import {dashboardDb} from "../../../../../../../server/db";
import {setAuditActor} from "../../../../../../../features/audit/context";
import {analysisJson} from "../../../../../../../features/analysis/http";
type C={params:Promise<{userId:string}>};
const schema=z.object({reason:z.string().trim().min(8).max(500)}).strict();
export async function POST(request:Request,c:C){
 const actor=await authorizeDashboardAdmin(request,"dashboard:manage");
 if(!actor)return NextResponse.json({error:"FORBIDDEN"},{status:403,headers:{"Cache-Control":"no-store"}});
 const origin=request.headers.get("origin");if(origin&&origin!==new URL(request.url).origin)return NextResponse.json({error:"CROSS_ORIGIN_REQUEST"},{status:403,headers:{"Cache-Control":"no-store"}});
 let body:unknown;try{body=await analysisJson(request);}catch{return NextResponse.json({error:"INVALID_JSON"},{status:400,headers:{"Cache-Control":"no-store"}});}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"INVALID_SESSION_REVOCATION"},{status:400,headers:{"Cache-Control":"no-store"}});
 const {userId}=await c.params;
 const result=await dashboardDb.$transaction(async tx=>{await setAuditActor(tx,actor);if(!await tx.dashboardUser.findUnique({where:{id:userId},select:{id:true}}))return null;
 const revoked=await tx.dashboardSession.updateMany({where:{userId,revokedAt:null},data:{revokedAt:new Date()}});
 await tx.dashboardAdminAudit.create({data:{actorIssuer:actor.issuer,actorSubject:actor.subject,action:"ADMIN_USER_SESSIONS_REVOKE",details:JSON.stringify({userId,count:revoked.count,reason:parsed.data.reason})}});
 return {revokedSessions:revoked.count};
 });
 return result?NextResponse.json(result,{headers:{"Cache-Control":"no-store"}}):NextResponse.json({error:"NOT_FOUND"},{status:404,headers:{"Cache-Control":"no-store"}});
}
