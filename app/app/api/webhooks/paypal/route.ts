import {NextResponse} from "next/server";
import {db} from "@/lib/db/prisma";
import {paypalRequest,paypalWebhookConfigured,verifyPayPalWebhook} from "@/lib/paypal";
import {notifyOrder} from "@/lib/notifications";
import {sendPaidOrderDocuments} from "@/lib/order-documents";
import {recordAnalyticsEvent} from "@/lib/analytics";
import {completeRefund} from "@/lib/refund-processing";
import { decimalAmountToMinor, recordAffiliateCustomDashboardCommission } from "@/lib/affiliate/commissions";
import { recordAffiliateDisputeClosed, recordAffiliateDisputeOpened } from "@/lib/affiliate/adjustments";

type Money={currency_code?:string;value?:string};
type CaptureResource={
  id?:string;
  status?:string;
  create_time?:string;
  custom_id?:string;
  amount?:Money;
  supplementary_data?:{related_ids?:{order_id?:string}};
};
type RefundResource={id?:string;status?:string;custom_id?:string;amount?:Money};
type PayPalDisputeResource={
  id?:string;
  status?:string;
  reason?:string;
  dispute_amount?:Money;
  disputed_transactions?:Array<{seller_transaction_id?:string;buyer_transaction_id?:string;seller_transaction_amount?:Money}>;
  dispute_outcome?:{outcome?:string;amount?:Money};
};
type PayPalEvent={id?:string;event_type?:string;resource?:CaptureResource|RefundResource|PayPalDisputeResource};
type PayPalOrder={purchase_units?:Array<{reference_id?:string;custom_id?:string}>};

async function averidiOrderId(resource:CaptureResource){
  if(resource.custom_id)return resource.custom_id;
  const providerOrderId=resource.supplementary_data?.related_ids?.order_id;
  if(!providerOrderId)return "";
  const providerOrder=await paypalRequest<PayPalOrder>("/v2/checkout/orders/"+encodeURIComponent(providerOrderId));
  const unit=providerOrder.purchase_units?.[0];
  return unit?.custom_id||unit?.reference_id||"";
}

async function recordCapture(resource:CaptureResource){
  const captureId=resource.id,providerOrderId=resource.supplementary_data?.related_ids?.order_id;
  if(!captureId||!providerOrderId)return;
  const orderId=await averidiOrderId(resource);
  if(!orderId)return;
  const order=await db.order.findUnique({where:{id:orderId},select:{id:true,userId:true,number:true,price:true,currency:true,paymentStatus:true,paymentSessionId:true,affiliateProductType:true}});
  if(!order)return;
  const amount=Number(resource.amount?.value),currency=resource.amount?.currency_code?.toUpperCase();
  if(!Number.isFinite(amount)||Math.abs(amount-order.price)>0.001||currency!==order.currency.toUpperCase())throw new Error("PayPal webhook payment amount did not match the order.");
  if(order.paymentSessionId&&order.paymentSessionId!=="PAYPAL-"+providerOrderId)throw new Error("PayPal webhook payment session did not match the order.");

  const paidAt=resource.create_time ? new Date(resource.create_time) : new Date();
  if(Number.isNaN(paidAt.getTime()))throw new Error("PayPal capture timestamp is invalid.");

  const recorded=await db.$transaction(async tx=>{
    const updated=await tx.order.updateMany({where:{id:order.id,paymentStatus:{in:["PENDING","UNPAID","FAILED"]}},data:{paymentStatus:"PAID",paymentSessionId:null}});
    if(!updated.count)return false;
    const invoice=await tx.invoice.create({data:{number:"INV-"+order.number,userId:order.userId,orderId:order.id,amount:order.price,currency:order.currency,status:"PAID",paidAt:new Date()}});
    await tx.paymentRecord.create({data:{orderId:order.id,invoiceId:invoice.id,provider:"paypal",providerId:providerOrderId,providerPaymentIntentId:captureId,amount:order.price,currency:order.currency,status:"PAID"}});
    return true;
  });

  if(recorded)await notifyOrder(order.id,"PAYMENT_RECEIVED","Payment received","Your payment has been received and your order is ready for processing.");
  await sendPaidOrderDocuments(order.id);
  if(recorded)await recordAnalyticsEvent({event:"ORDER_PAID",path:"/payment/success",metadata:{orderId:order.id,provider:"paypal",source:"webhook"}}).catch(()=>{});

  // The payment transaction is already committed. Affiliate ledger failures must
  // never roll back the successful PayPal payment; a webhook retry can safely retry
  // this idempotent commission write even when the order is already PAID.
  await db.$transaction((tx) => recordAffiliateCustomDashboardCommission(tx, {
    orderId: order.id,
    paymentProvider: "paypal",
    providerPaymentId: captureId,
    paidAmountMinor: decimalAmountToMinor(resource.amount!.value!, currency!),
    currency: currency!,
    paidAt,
  }));

}

async function failCapture(resource:CaptureResource){
  const orderId=await averidiOrderId(resource);
  if(!orderId)return;
  const providerOrderId=resource.supplementary_data?.related_ids?.order_id;
  const changed=await db.order.updateMany({
    where:{id:orderId,paymentStatus:"PENDING",...(providerOrderId?{paymentSessionId:"PAYPAL-"+providerOrderId}:{})},
    data:{paymentStatus:"FAILED",paymentSessionId:null},
  });
  if(changed.count)await notifyOrder(orderId,"PAYMENT_FAILED","Payment not completed","PayPal could not complete this payment. You can return to checkout and try again.");
}

async function recordRefund(resource:RefundResource){
  if(!resource.id)return;
  const request=resource.custom_id
    ?await db.refundRequest.findFirst({where:{OR:[{id:resource.custom_id},{providerRefundId:resource.id}]}})
    :await db.refundRequest.findUnique({where:{providerRefundId:resource.id}});
  if(!request?.orderId)return;
  const providerAmount=Number(resource.amount?.value);
  const amountCents=Number.isFinite(providerAmount)?Math.round(providerAmount*100):(request.approvedAmountCents??0);
  if(amountCents<=0)throw new Error("PayPal refund webhook did not include a valid amount.");
  const result=await completeRefund(request.id,resource.id,amountCents);
  if(result.changed)await notifyOrder(request.orderId,"REFUND_COMPLETED","Refund completed","Your approved refund has been completed by the payment provider.");
}

export async function POST(req:Request){
  if(!paypalWebhookConfigured())return NextResponse.json({error:"PayPal webhook is not configured."},{status:503});
  const rawBody=await req.text();
  try{
    if(!await verifyPayPalWebhook(rawBody,req.headers))return NextResponse.json({error:"Invalid PayPal signature."},{status:400});
  }catch{return NextResponse.json({error:"Unable to verify PayPal webhook."},{status:400})}

  let event:PayPalEvent;
  try{event=JSON.parse(rawBody) as PayPalEvent}catch{return NextResponse.json({error:"Invalid PayPal webhook payload."},{status:400})}

  try{
    if(event.event_type==="PAYMENT.CAPTURE.COMPLETED")await recordCapture(event.resource as CaptureResource);
    else if(event.event_type==="PAYMENT.CAPTURE.DENIED")await failCapture(event.resource as CaptureResource);
    else if(event.event_type==="PAYMENT.CAPTURE.REFUNDED")await recordRefund(event.resource as RefundResource);
    else if(
      event.event_type==="CUSTOMER.DISPUTE.CREATED" ||
      event.event_type==="CUSTOMER.DISPUTE.UPDATED" ||
      event.event_type==="CUSTOMER.DISPUTE.RESOLVED"
    ){
      const dispute=event.resource as PayPalDisputeResource;
      if(!dispute.id)throw new Error("PayPal dispute event is missing its dispute ID.");
      const paymentIds=[...new Set((dispute.disputed_transactions??[]).map((item)=>item.seller_transaction_id??"").filter(Boolean))];
      const money=dispute.dispute_amount??dispute.dispute_outcome?.amount;
      const currency=money?.currency_code?.toUpperCase();
      if(!paymentIds.length||!money?.value||!currency)throw new Error("PayPal dispute event is missing its transaction or amount details.");
      const amountMinor=decimalAmountToMinor(money.value,currency);
      if(event.event_type==="CUSTOMER.DISPUTE.RESOLVED"){
        const outcome=(dispute.dispute_outcome?.outcome??"").toUpperCase();
        const status=outcome==="BUYER_FAVOUR"||outcome==="BUYER_FAVOR"
          ?"LOST"
          :outcome==="SELLER_FAVOUR"||outcome==="SELLER_FAVOR"||outcome==="CANCELED_BY_BUYER"||outcome==="CANCELLED_BY_BUYER"
            ?"WON"
            :null;
        if(status){
          await db.$transaction((tx)=>recordAffiliateDisputeClosed(tx,{
            providerDisputeId:dispute.id!,
            provider:"paypal",
            providerPaymentIds:paymentIds,
            status,
            amountMinor,
            currency,
            sourceReference:dispute.id!,
          }));
        }else{
          await db.$transaction((tx)=>recordAffiliateDisputeOpened(tx,{
            providerDisputeId:dispute.id!,
            provider:"paypal",
            providerPaymentIds:paymentIds,
            amountMinor,
            currency,
            reason:"PayPal dispute resolved with an outcome requiring manual review: "+outcome,
          }));
        }
      }else{
        await db.$transaction((tx)=>recordAffiliateDisputeOpened(tx,{
          providerDisputeId:dispute.id!,
          provider:"paypal",
          providerPaymentIds:paymentIds,
          amountMinor,
          currency,
          reason:dispute.reason??null,
        }));
      }
    }
  }catch{return NextResponse.json({error:"Unable to update payment status."},{status:500})}

  return NextResponse.json({received:true});
}
