import {NextResponse} from "next/server";
import {sameOrigin} from "@/lib/auth";
import {getAuthorizedOrder} from "@/lib/orders/authorization";
import {db} from "@/lib/db/prisma";
import {paypalRequest} from "@/lib/paypal";
import {notifyOrder} from "@/lib/notifications";
import {sendPaidOrderDocuments} from "@/lib/order-documents";
import {recordAnalyticsEvent} from "@/lib/analytics";

type Capture={id?:string;status:string;amount?:{currency_code?:string;value?:string}};
type PayPalCapture={id:string;status:string;purchase_units?:Array<{reference_id?:string;custom_id?:string;payments?:{captures?:Capture[]}}>} ;

export async function POST(req:Request,{params}:{params:Promise<{paypalOrderId:string}>}){
 if(!sameOrigin(req))return NextResponse.json({error:"Invalid request origin."},{status:403});
 try{
  const {paypalOrderId}=await params;const body=await req.json() as {orderId?:string};const orderId=String(body.orderId||"");
  const authorized=await getAuthorizedOrder(req,orderId,"");
  if(!authorized)return NextResponse.json({error:"Order not found."},{status:404});
  const order=await db.order.findUnique({where:{id:authorized.order.id},select:{id:true,userId:true,number:true,price:true,currency:true,paymentStatus:true,paymentSessionId:true}});
  if(!order)return NextResponse.json({error:"Order not found."},{status:404});
  if(["PAID","PARTIALLY_REFUNDED","REFUNDED"].includes(order.paymentStatus))return NextResponse.json({ok:true,status:order.paymentStatus});
  if(order.paymentSessionId!=="PAYPAL-"+paypalOrderId)return NextResponse.json({error:"PayPal payment session does not match this order."},{status:409});
  const current=await paypalRequest<PayPalCapture>("/v2/checkout/orders/"+encodeURIComponent(paypalOrderId));
  const captured=current.status==="COMPLETED"?current:await paypalRequest<PayPalCapture>("/v2/checkout/orders/"+encodeURIComponent(paypalOrderId)+"/capture",{method:"POST",headers:{"PayPal-Request-Id":"averidi-capture-"+order.id},body:"{}"});
  const unit=captured.purchase_units?.find(x=>x.custom_id===order.id||x.reference_id===order.id);
  const payment=unit?.payments?.captures?.find(x=>x.status==="COMPLETED");
  if(captured.status!=="COMPLETED"||!unit||!payment)return NextResponse.json({error:"PayPal has not confirmed this payment."},{status:409});
  const amount=Number(payment.amount?.value),currency=payment.amount?.currency_code?.toUpperCase();
  if(!Number.isFinite(amount)||Math.abs(amount-order.price)>0.001||currency!==order.currency.toUpperCase())return NextResponse.json({error:"PayPal payment amount did not match the order."},{status:409});
  const recorded=await db.$transaction(async(tx)=>{
   const updated=await tx.order.updateMany({where:{id:order.id,paymentStatus:{in:["PENDING","UNPAID","FAILED"]}},data:{paymentStatus:"PAID",paymentSessionId:null}});
   if(!updated.count)return false;
   const invoice=await tx.invoice.create({data:{number:"INV-"+order.number,userId:order.userId,orderId:order.id,amount:order.price,currency:order.currency,status:"PAID",paidAt:new Date()}});
   await tx.paymentRecord.create({data:{orderId:order.id,invoiceId:invoice.id,provider:"paypal",providerId:paypalOrderId,providerPaymentIntentId:payment.id||null,amount:order.price,currency:order.currency,status:"PAID"}});
   return true;
  });
  if(recorded){
   await notifyOrder(order.id,"PAYMENT_RECEIVED","Payment received","Your payment has been received and your order is ready for processing.");
   await sendPaidOrderDocuments(order.id);
   await recordAnalyticsEvent({event:"ORDER_PAID",path:"/payment/success",metadata:{orderId:order.id,provider:"paypal"}}).catch(()=>{});
  }
  return NextResponse.json({ok:true,status:"PAID"});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Unable to confirm PayPal payment."},{status:500});}
}
