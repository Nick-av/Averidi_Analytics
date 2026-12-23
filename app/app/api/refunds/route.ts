import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { sameOrigin } from "@/lib/auth";
import { getAuthorizedOrder } from "@/lib/orders/authorization";
import { notifyAdmin, notifyOrder } from "@/lib/notifications";
import { projectDataRetentionDueAt } from "@/lib/data-retention";
import { formatRefundMoney, isRefundablePaymentStatus, refundPolicyAt, refundPolicyLabel, remainingRefundableAmount } from "@/lib/refunds";

export async function POST(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
  const body=await req.json();
  const orderId=String(body.orderId??"");
  const reason=String(body.reason??"").trim().slice(0,3000);
  if(!reason)return NextResponse.json({error:"Please tell us why you are cancelling or requesting a refund."},{status:400});

  const authorized=await getAuthorizedOrder(req,orderId,String(body.accessToken??""));
  if(!authorized)return NextResponse.json({error:"Order not found."},{status:404});

  const order=await db.order.findUnique({
    where:{id:authorized.order.id},
    include:{user:{select:{email:true}},payments:true,refundRequests:{orderBy:{createdAt:"desc"}}},
  });
  if(!order||!isRefundablePaymentStatus(order.paymentStatus)){
    return NextResponse.json({error:"A paid one-time order is required for this cancellation/refund request."},{status:409});
  }
  if(order.price<=0)return NextResponse.json({error:"This order has no refundable one-time project payment."},{status:409});
  if(order.refundRequests.some(r=>["REQUESTED","PROCESSING","COMPLETED"].includes(r.status))){
    return NextResponse.json({error:"A cancellation/refund request is already being handled for this order."},{status:409});
  }

  const paymentRows=order.payments.filter(p=>["stripe","paypal"].includes(p.provider)&&["PAID","PARTIALLY_REFUNDED","REFUNDED"].includes(p.status));
  const paidAmountCents=paymentRows.reduce((sum,p)=>sum+p.amount*100,0);
  const alreadyRefundedCents=paymentRows.reduce((sum,p)=>sum+p.refundedAmountCents,0);
  const remainingCents=remainingRefundableAmount(paidAmountCents,alreadyRefundedCents);
  if(!paidAmountCents||!remainingCents)return NextResponse.json({error:"No refundable one-time payment remains on this order."},{status:409});

  const requestedAt=new Date();
  const policy=refundPolicyAt(order.createdAt,requestedAt,paidAmountCents);
  const policyAmountCents=Math.min(policy.amount,remainingCents);
  const shouldCancel=!["DELIVERED","COMPLETED","CANCELLED"].includes(order.workStatus);

  const refund=await db.$transaction(async tx=>{
    const created=await tx.refundRequest.create({
      data:{
        orderId:order.id,userId:order.userId,orderNumber:order.number,customerEmail:order.user.email,currency:order.currency,reason,status:"REQUESTED",
        paidAmountCents,policyPercentage:policy.percentage,policyAmountCents,
      },
    });
    if(shouldCancel){
      await tx.order.update({
        where:{id:order.id},
        data:{
          workStatus:"CANCELLED",
          cancelledAt:order.cancelledAt??requestedAt,
          projectDataRetentionDueAt:order.projectDataDeletedAt?null:projectDataRetentionDueAt(requestedAt),
        },
      });
    }
    await tx.auditLog.create({
      data:{
        userId:order.userId,orderId:order.id,actorRole:"CUSTOMER",action:"CANCELLATION_REFUND_REQUESTED",
        metadata:JSON.stringify({
          refundRequestId:created.id,
          orderCreatedAt:order.createdAt.toISOString(),
          requestedAt:requestedAt.toISOString(),
          elapsedHours:policy.elapsedHours,
          policyPercentage:policy.percentage,
          policyAmountCents,
          paidAmountCents,
          alreadyRefundedCents,
          remainingRefundableCents:remainingCents,
          workStatusBefore:order.workStatus,
          workStatusAfter:shouldCancel?"CANCELLED":order.workStatus,
        }),
      },
    });
    return created;
  });

  const policyText=refundPolicyLabel(policy.percentage);
  await Promise.all([
    notifyAdmin("REFUND_REQUESTED","Cancellation/refund requested","A customer requested cancellation/refund review for order #"+order.number+". "+policyText+".",order.id),
    notifyOrder(order.id,"REFUND_REQUESTED","Cancellation/refund request received","We received your request. "+policyText+". The policy amount recorded for review is "+formatRefundMoney(policyAmountCents,order.currency)+". Exceptions and mandatory legal rights are reviewed separately."),
  ]);

  return NextResponse.json({
    ok:true,
    id:refund.id,
    status:refund.status,
    policyPercentage:policy.percentage,
    policyAmountCents,
    currency:order.currency,
    cancelled:shouldCancel,
  });
}
