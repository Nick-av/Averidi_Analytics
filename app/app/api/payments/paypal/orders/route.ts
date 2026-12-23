import {NextResponse} from "next/server";
import {sameOrigin,getClientIp,consumeRateLimit} from "@/lib/auth";
import {getAuthorizedOrder} from "@/lib/orders/authorization";
import {db} from "@/lib/db/prisma";
import {paypalConfigured,paypalRequest} from "@/lib/paypal";

type PayPalOrder={id:string;status:string};

export async function POST(req:Request){
 if(!sameOrigin(req))return NextResponse.json({error:"Invalid request origin."},{status:403});
 const limit=await consumeRateLimit("order:paypal:"+getClientIp(req),10,60*60*1000);
 if(!limit.allowed)return NextResponse.json({error:"Too many payment attempts. Please try again later."},{status:429,headers:{"Retry-After":String(limit.retryAfter)}});
 try{
  if(!paypalConfigured())return NextResponse.json({error:"PayPal is not configured."},{status:503});
  const body=await req.json() as {orderId?:string};const orderId=String(body.orderId||"");
  const authorized=await getAuthorizedOrder(req,orderId,"");
  if(!authorized)return NextResponse.json({error:"Order not found."},{status:404});
  const order=await db.order.findUnique({where:{id:authorized.order.id},include:{service:true}});
  if(!order)return NextResponse.json({error:"Order not found."},{status:404});
  if(order.paymentStatus==="NOT_APPLICABLE"||order.price<=0)return NextResponse.json({error:"No one-time payment is due."},{status:409});
  if(["PAID","PARTIALLY_REFUNDED","REFUNDED"].includes(order.paymentStatus))return NextResponse.json({error:"This order is already settled."},{status:409});
  if(order.paymentStatus==="PENDING"&&order.paymentSessionId){
   if(order.paymentSessionId.startsWith("PAYPAL-")){
    const providerId=order.paymentSessionId.slice(7);
    const existing=await paypalRequest<PayPalOrder>("/v2/checkout/orders/"+encodeURIComponent(providerId));
    if(["CREATED","PAYER_ACTION_REQUIRED","APPROVED"].includes(existing.status))return NextResponse.json({orderId:providerId});
   }
   return NextResponse.json({error:"A payment session is already in progress. Please complete it or try again later."},{status:409});
  }
  const claimed=await db.order.updateMany({where:{id:order.id,paymentStatus:{in:["UNPAID","FAILED"]}},data:{paymentStatus:"PENDING",paymentSessionId:null}});
  if(!claimed.count)return NextResponse.json({error:"A payment session is already being prepared. Please try again in a moment."},{status:409});
  try{
   const paypalOrder=await paypalRequest<PayPalOrder>("/v2/checkout/orders",{
    method:"POST",
    headers:{"PayPal-Request-Id":"averidi-"+order.id},
    body:JSON.stringify({
     intent:"CAPTURE",
     purchase_units:[{
      reference_id:order.id,
      custom_id:order.id,
      description:"Averidi order AV-"+order.number,
      amount:{currency_code:order.currency.toUpperCase(),value:order.price.toFixed(2)}
     }],
    }),
   });
   await db.order.update({where:{id:order.id},data:{paymentSessionId:"PAYPAL-"+paypalOrder.id}});
   return NextResponse.json({orderId:paypalOrder.id});
  }catch(error){
   await db.order.updateMany({where:{id:order.id,paymentStatus:"PENDING"},data:{paymentStatus:"UNPAID",paymentSessionId:null}});
   throw error;
  }
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Unable to start PayPal payment."},{status:500});}
}
