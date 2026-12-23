import {NextResponse} from "next/server";
import {z} from "zod";
import {analysisJson} from "../../../../../../../../features/analysis/http";
import {authorizeDashboardAdmin} from "../../../../../../../../server/admin-access";
import {dashboardDb} from "../../../../../../../../server/db";
import {adminCancelStripeSubscription} from "../../../../../../../../features/billing/service";
import {adminCancelPaypalSubscription} from "../../../../../../../../features/billing/paypal-billing";
import {billingError} from "../../../../../../../../features/billing/http";
type C={params:Promise<{workspaceId:string}>};
export async function POST(request:Request,c:C){
 const actor=await authorizeDashboardAdmin(request,"dashboard:manage");
 if(!actor)return NextResponse.json({error:"FORBIDDEN"},{status:403,headers:{"Cache-Control":"no-store"}});
 const origin=request.headers.get("origin");if(origin&&origin!==new URL(request.url).origin)return NextResponse.json({error:"CROSS_ORIGIN_REQUEST"},{status:403,headers:{"Cache-Control":"no-store"}});
 let body:unknown;try{body=await analysisJson(request);}catch{return NextResponse.json({error:"INVALID_JSON"},{status:400,headers:{"Cache-Control":"no-store"}});}
 const parsed=z.object({reason:z.string().trim().min(8).max(500)}).strict().safeParse(body);
 if(!parsed.success)return NextResponse.json({error:"INVALID_CANCELLATION_REASON"},{status:400,headers:{"Cache-Control":"no-store"}});
 const {workspaceId}=await c.params;
 try{
  const binding=await dashboardDb.dashboardBillingBinding.findUnique({where:{workspaceId},select:{customer:{select:{provider:true}}}});
  if(!binding)return NextResponse.json({error:"BILLING_BINDING_NOT_FOUND"},{status:404,headers:{"Cache-Control":"no-store"}});
  const result=binding.customer.provider==="STRIPE"?await adminCancelStripeSubscription(workspaceId,actor,parsed.data.reason):binding.customer.provider==="PAYPAL"?await adminCancelPaypalSubscription(workspaceId,actor,parsed.data.reason):null;
  if(!result)return NextResponse.json({error:"BILLING_BINDING_CONFLICT"},{status:409,headers:{"Cache-Control":"no-store"}});
  return NextResponse.json(result,{headers:{"Cache-Control":"no-store"}});
 }catch(error){return billingError(error);}
}
