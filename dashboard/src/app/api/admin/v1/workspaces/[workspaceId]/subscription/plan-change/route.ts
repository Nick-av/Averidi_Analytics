import {NextResponse} from "next/server";
import {z} from "zod";
import {authorizeDashboardAdmin} from "../../../../../../../../server/admin-access";
import {dashboardDb} from "../../../../../../../../server/db";
import {applyDashboardSubscriptionChange} from "../../../../../../../../features/subscriptions/lifecycle";
import {adminChangeStripeSubscriptionPlan} from "../../../../../../../../features/billing/service";
import {adminChangePaypalSubscriptionPlan} from "../../../../../../../../features/billing/paypal-billing";
import {billingError} from "../../../../../../../../features/billing/http";
import {analysisJson} from "../../../../../../../../features/analysis/http";
type C={params:Promise<{workspaceId:string}>};
const schema=z.object({planCode:z.string().regex(/^[A-Z][A-Z0-9_]{1,39}$/),reason:z.string().trim().min(8).max(500)}).strict();
export async function POST(request:Request,c:C){
 const actor=await authorizeDashboardAdmin(request,"dashboard:manage");
 if(!actor)return NextResponse.json({error:"FORBIDDEN"},{status:403,headers:{"Cache-Control":"no-store"}});
 const origin=request.headers.get("origin");if(origin&&origin!==new URL(request.url).origin)return NextResponse.json({error:"CROSS_ORIGIN_REQUEST"},{status:403,headers:{"Cache-Control":"no-store"}});
 let body:unknown;try{body=await analysisJson(request);}catch{return NextResponse.json({error:"INVALID_JSON"},{status:400,headers:{"Cache-Control":"no-store"}});}
 const parsed=schema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"INVALID_PLAN_CHANGE"},{status:400,headers:{"Cache-Control":"no-store"}});
 const {workspaceId}=await c.params;
 try{
  const binding=await dashboardDb.dashboardBillingBinding.findUnique({where:{workspaceId},select:{customer:{select:{provider:true}}}});
  if(binding?.customer.provider==="STRIPE")return NextResponse.json(await adminChangeStripeSubscriptionPlan(workspaceId,parsed.data.planCode,actor,parsed.data.reason),{headers:{"Cache-Control":"no-store"}});
  if(binding?.customer.provider==="PAYPAL")return NextResponse.json(await adminChangePaypalSubscriptionPlan(workspaceId,parsed.data.planCode,actor,parsed.data.reason),{headers:{"Cache-Control":"no-store"}});
  const current=await dashboardDb.dashboardSubscription.findUnique({where:{workspaceId},select:{status:true,currentPeriodEnd:true}});
  const result=await applyDashboardSubscriptionChange(workspaceId,{planCode:parsed.data.planCode,status:current?.status??"INACTIVE",currentPeriodEnd:current?.currentPeriodEnd?.toISOString()??null,reason:parsed.data.reason},actor);
  return NextResponse.json(result,{status:result.ok?200:result.error==="NOT_FOUND"?404:result.error==="PROVIDER_MANAGED"?409:400,headers:{"Cache-Control":"no-store"}});
 }catch(error){return billingError(error);}
}
