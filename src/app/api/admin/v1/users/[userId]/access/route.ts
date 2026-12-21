import {NextResponse} from "next/server";
import {z} from "zod";
import {authorizeDashboardAdmin} from "../../../../../../../server/admin-access";
import {dashboardDb} from "../../../../../../../server/db";
import {setAuditActor} from "../../../../../../../features/audit/context";
import {analysisJson} from "../../../../../../../features/analysis/http";
type C={params:Promise<{userId:string}>};
const schema=z.object({accountSuspended:z.boolean(),reason:z.string().trim().min(8).max(500)}).strict();
export async function PUT(request:Request,c:C){
 const actor=await authorizeDashboardAdmin(request,"dashboard:manage");
 if(!actor)return NextResponse.json({error:"FORBIDDEN"},{status:403,headers:{"Cache-Control":"no-store"}});
 const origin=request.headers.get("origin");if(origin&&origin!==new URL(request.url).origin)return NextResponse.json({error:"CROSS_ORIGIN_REQUEST"},{status:403,headers:{"Cache-Control":"no-store"}});
 let body:unknown;try{body=await analysisJson(request);}catch{return NextResponse.json({error:"INVALID_JSON"},{status:400,headers:{"Cache-Control":"no-store"}});}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"INVALID_USER_ACCESS_CHANGE"},{status:400,headers:{"Cache-Control":"no-store"}});
 const {userId}=await c.params;
 const result=await dashboardDb.$transaction(async tx=>{await setAuditActor(tx,actor);const prior=await tx.dashboardUser.findUnique({where:{id:userId},select:{id:true,accountSuspended:true}});if(!prior)return null;
 const user=await tx.dashboardUser.update({where:{id:userId},data:{accountSuspended:parsed.data.accountSuspended},select:{id:true,accountSuspended:true}});
 let revokedSessions=0;if(parsed.data.accountSuspended){const revoked=await tx.dashboardSession.updateMany({where:{userId,revokedAt:null},data:{revokedAt:new Date()}});revokedSessions=revoked.count;}
 await tx.dashboardAdminAudit.create({data:{actorIssuer:actor.issuer,actorSubject:actor.subject,action:parsed.data.accountSuspended?"ADMIN_USER_SUSPEND":"ADMIN_USER_RESTORE",details:JSON.stringify({userId,previous:prior.accountSuspended,next:user.accountSuspended,reason:parsed.data.reason,revokedSessions})}});
 return {user,revokedSessions};
 });
 return result?NextResponse.json(result,{headers:{"Cache-Control":"no-store"}}):NextResponse.json({error:"NOT_FOUND"},{status:404,headers:{"Cache-Control":"no-store"}});
}
