import { NextResponse } from "next/server";
import Stripe from "stripe";
import { sameOrigin } from "@/lib/auth";
import { db } from "@/lib/db/prisma";
import { isAdmin } from "../auth";
import { completeRefund } from "@/lib/refund-processing";
import { notifyOrder } from "@/lib/notifications";
import { formatRefundMoney, remainingRefundableAmount } from "@/lib/refunds";
import { paypalConfigured, paypalRequest } from "@/lib/paypal";

export async function GET(req:Request){
  if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});
  const rows=await db.refundRequest.findMany({include:{order:true,user:true},orderBy:{createdAt:"desc"}});
  return NextResponse.json(rows.map(({user,order,...refund})=>{
    const safeUser=user?((({passwordHash:_passwordHash,...safe})=>safe)(user)):{name:"Former customer",email:refund.customerEmail};
    const safeOrder=order??{id:"",number:refund.orderNumber,currency:refund.currency,createdAt:refund.createdAt,workStatus:"ARCHIVED",paymentStatus:"ARCHIVED"};
    return{...refund,user:safeUser,order:safeOrder};
  }));
}

export async function POST(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
  if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});

  const body=await req.json();
  const id=String(body.id??"");
  const decision=String(body.decision??"");
  const decisionReason=String(body.decisionReason??"").trim().slice(0,2000);
  const request=await db.refundRequest.findUnique({where:{id},include:{order:true}});
  if(!request)return NextResponse.json({error:"Refund request not found."},{status:404});
  if(!request.orderId||!request.order)return NextResponse.json({error:"This historical refund record is no longer attached to an actionable order."},{status:409});
  if(request.status!=="REQUESTED")return NextResponse.json({error:"This refund request has already been acted on."},{status:409});

  if(decision==="REJECT"){
    if(!decisionReason)return NextResponse.json({error:"Record the reason for rejecting the refund request."},{status:400});
    const updated=await db.refundRequest.updateMany({
      where:{id,status:"REQUESTED"},
      data:{status:"REJECTED",decisionReason,resolvedAt:new Date()},
    });
    if(!updated.count)return NextResponse.json({error:"This refund request is already being handled."},{status:409});
    await db.auditLog.create({
      data:{userId:request.userId,orderId:request.orderId,actorRole:"ADMIN",action:"REFUND_REJECTED",metadata:JSON.stringify({refundRequestId:id,policyPercentage:request.policyPercentage,policyAmountCents:request.policyAmountCents,decisionReason})},
    });
    await notifyOrder(request.orderId,"REFUND_REJECTED","Refund request reviewed","Your cancellation remains recorded, but the refund request was not approved. Reason: "+decisionReason);
    return NextResponse.json({ok:true,status:"REJECTED"});
  }

  if(decision!=="APPROVE")return NextResponse.json({error:"Invalid decision."},{status:400});
  const payments=await db.paymentRecord.findMany({
    where:{orderId:request.orderId,provider:{in:["stripe","paypal"]},status:{in:["PAID","PARTIALLY_REFUNDED"]}},
    orderBy:{createdAt:"desc"},
  });
  const payment=payments.find(p=>p.amount*100-p.refundedAmountCents>0);
  if(!payment)return NextResponse.json({error:"No refundable payment record remains."},{status:409});
  if(payment.provider==="stripe"&&!process.env.STRIPE_SECRET_KEY)return NextResponse.json({error:"Stripe is not configured."},{status:503});
  if(payment.provider==="paypal"&&!paypalConfigured())return NextResponse.json({error:"PayPal is not configured."},{status:503});

  const remainingCents=remainingRefundableAmount(payment.amount*100,payment.refundedAmountCents);
  const requestedOverride=body.approvedAmount===undefined||body.approvedAmount===null||body.approvedAmount===""?null:Number(body.approvedAmount);
  const approvedAmountCents=requestedOverride===null?request.policyAmountCents:Math.round(requestedOverride*100);
  if(!Number.isFinite(approvedAmountCents)||approvedAmountCents<=0)return NextResponse.json({error:"Approved refund amount must be greater than zero."},{status:400});
  if(approvedAmountCents>remainingCents)return NextResponse.json({error:"Approved refund amount cannot exceed the remaining paid amount."},{status:400});

  const isException=approvedAmountCents!==request.policyAmountCents;
  const exceptionReason=String(body.exceptionReason??"").trim().slice(0,2000);
  if(isException&&!exceptionReason){
    return NextResponse.json({error:"Record an exception reason when approving an amount different from the published policy amount."},{status:400});
  }
  const approvalReason=decisionReason||(
    isException
      ?"Approved as a documented exception to the standard cancellation policy."
      :"Approved under the published cancellation/refund policy."
  );

  const claimed=await db.refundRequest.updateMany({
    where:{id,status:"REQUESTED"},
    data:{
      status:"PROCESSING",
      approvedAmountCents,
      paymentRecordId:payment.id,
      decisionReason:approvalReason,
      exceptionReason:isException?exceptionReason:null,
    },
  });
  if(!claimed.count)return NextResponse.json({error:"This refund request is already being handled."},{status:409});

  try{
    let providerRefund:{id:string;status:string|null};
    if(payment.provider==="paypal"){
      if(!payment.providerPaymentIntentId)throw new Error("No refundable PayPal capture found.");
      providerRefund=await paypalRequest<{id:string;status:string}>(
        "/v2/payments/captures/"+encodeURIComponent(payment.providerPaymentIntentId)+"/refund",
        {
          method:"POST",
          headers:{"PayPal-Request-Id":"averidi-refund-"+request.id,"Prefer":"return=representation"},
          body:JSON.stringify({
            amount:{value:(approvedAmountCents/100).toFixed(2),currency_code:request.order.currency.toUpperCase()},
            custom_id:request.id,
            note_to_payer:"Averidi order refund",
          }),
        },
      );
    }else{
      const stripe=new Stripe(process.env.STRIPE_SECRET_KEY!);
      let paymentIntentId=payment.providerPaymentIntentId;
      if(!paymentIntentId){
        if(!payment.providerId)throw new Error("Stripe checkout session is missing.");
        const session=await stripe.checkout.sessions.retrieve(payment.providerId);
        paymentIntentId=typeof session.payment_intent==="string"?session.payment_intent:session.payment_intent?.id??null;
        if(paymentIntentId)await db.paymentRecord.update({where:{id:payment.id},data:{providerPaymentIntentId:paymentIntentId}});
      }
      if(!paymentIntentId)throw new Error("No refundable Stripe payment intent found.");
      const stripeRefund=await stripe.refunds.create(
        {payment_intent:paymentIntentId,amount:approvedAmountCents,metadata:{averidiRefundRequestId:request.id,orderId:request.orderId}},
        {idempotencyKey:"averidi-refund-"+request.id},
      );
      providerRefund={id:stripeRefund.id,status:stripeRefund.status};
    }

    await db.refundRequest.update({where:{id:request.id},data:{providerRefundId:providerRefund.id}});
    await db.auditLog.create({
      data:{
        userId:request.userId,orderId:request.orderId,actorRole:"ADMIN",action:isException?"REFUND_EXCEPTION_APPROVED":"REFUND_APPROVED",
        metadata:JSON.stringify({refundRequestId:request.id,policyPercentage:request.policyPercentage,policyAmountCents:request.policyAmountCents,approvedAmountCents,exceptionReason:isException?exceptionReason:null,providerRefundId:providerRefund.id,providerStatus:providerRefund.status??"UNKNOWN"}),
      },
    });

    if(providerRefund.status==="succeeded"||providerRefund.status==="COMPLETED"){
      const completed=await completeRefund(request.id,providerRefund.id,approvedAmountCents);
      if(completed.changed)await notifyOrder(request.orderId,"REFUND_COMPLETED","Refund completed","A refund of "+formatRefundMoney(approvedAmountCents,request.order.currency)+" has been completed for your order.");
      return NextResponse.json({ok:true,status:"COMPLETED",approvedAmountCents,providerRefundId:providerRefund.id});
    }

    if(providerRefund.status&&["failed","canceled","FAILED","CANCELLED"].includes(providerRefund.status)){
      await db.refundRequest.update({where:{id:request.id},data:{status:"FAILED",decisionReason:approvalReason+" Payment provider status: "+providerRefund.status+".",resolvedAt:new Date()}});
      await db.auditLog.create({data:{userId:request.userId,orderId:request.orderId,actorRole:"SYSTEM",action:"REFUND_PROVIDER_FAILED",metadata:JSON.stringify({refundRequestId:request.id,providerRefundId:providerRefund.id,providerStatus:providerRefund.status??"UNKNOWN"})}});
      await notifyOrder(request.orderId,"REFUND_FAILED","Refund could not be completed","The payment provider could not complete the approved refund. Averidi will review the payment record.");
      return NextResponse.json({error:"The payment provider could not complete the refund.",status:"FAILED"},{status:502});
    }

    await notifyOrder(request.orderId,"REFUND_PROCESSING","Refund processing","Your refund of "+formatRefundMoney(approvedAmountCents,request.order.currency)+" has been approved and is processing with the payment provider.");
    return NextResponse.json({ok:true,status:"PROCESSING",approvedAmountCents,providerRefundId:providerRefund.id});
  }catch(error){
    await db.refundRequest.updateMany({where:{id:request.id,status:"PROCESSING"},data:{status:"REQUESTED"}});
    await db.auditLog.create({data:{userId:request.userId,orderId:request.orderId,actorRole:"SYSTEM",action:"REFUND_PROVIDER_ERROR",metadata:JSON.stringify({refundRequestId:request.id,error:error instanceof Error?error.message:"Refund provider error"})}});
    return NextResponse.json({error:error instanceof Error?error.message:"Unable to process the refund."},{status:502});
  }
}
