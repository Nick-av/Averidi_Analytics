import { db } from "@/lib/db/prisma";
import { recordAffiliateRefundReversal } from "@/lib/affiliate/adjustments";

export async function completeRefund(refundRequestId:string,providerRefundId:string,refundedAmountCents:number){
  const result = await db.$transaction(async tx=>{
    const request=await tx.refundRequest.findUnique({where:{id:refundRequestId}});
    if(!request)throw new Error("Refund request not found.");
    const orderId=request.orderId;
    if(!orderId)throw new Error("Refund request is no longer attached to an actionable order.");
    if(!request.paymentRecordId){
      if(request.status==="COMPLETED")return{changed:false,orderId,userId:request.userId,paymentStatus:null as string|null,affiliate:null};
      throw new Error("Refund request is not linked to a payment record.");
    }

    const payment=await tx.paymentRecord.findUnique({where:{id:request.paymentRecordId}});
    if(!payment||payment.orderId!==orderId)throw new Error("Refund payment record not found.");
    if(request.status==="COMPLETED"){
      return{
        changed:false,
        orderId,
        userId:request.userId,
        paymentStatus:null as string|null,
        affiliate:{
          provider:payment.provider,
          providerPaymentIds:[payment.providerPaymentIntentId??"",payment.providerId??""],
          cumulativeRefundedMinor:BigInt(payment.refundedAmountCents),
          currency:payment.currency,
        },
      };
    }
    const amountCents=Math.max(0,Math.min(Math.floor(refundedAmountCents),payment.amount*100-payment.refundedAmountCents));
    if(amountCents<=0)throw new Error("No refundable payment amount remains.");

    const paymentRefundedCents=payment.refundedAmountCents+amountCents;
    await tx.paymentRecord.update({
      where:{id:payment.id},
      data:{
        refundedAmountCents:paymentRefundedCents,
        status:paymentRefundedCents>=payment.amount*100?"REFUNDED":"PARTIALLY_REFUNDED",
      },
    });

    const payments=await tx.paymentRecord.findMany({
      where:{orderId,provider:{in:["stripe","paypal"]}},
      select:{amount:true,refundedAmountCents:true,status:true},
    });
    const totalPaidCents=payments.filter(p=>["PAID","PARTIALLY_REFUNDED","REFUNDED"].includes(p.status)).reduce((n,p)=>n+p.amount*100,0);
    const totalRefundedCents=payments.reduce((n,p)=>n+p.refundedAmountCents,0);
    const paymentStatus=totalPaidCents>0&&totalRefundedCents>=totalPaidCents?"REFUNDED":"PARTIALLY_REFUNDED";

    await tx.order.update({where:{id:orderId},data:{paymentStatus}});
    if(payment.invoiceId){
      await tx.invoice.update({
        where:{id:payment.invoiceId},
        data:{status:paymentStatus==="REFUNDED"?"REFUNDED":"PARTIALLY_REFUNDED"},
      });
    }
    await tx.refundRequest.update({
      where:{id:request.id},
      data:{
        status:"COMPLETED",
        providerRefundId,
        refundedAmountCents:amountCents,
        resolvedAt:new Date(),
      },
    });
    await tx.auditLog.create({
      data:{
        userId:request.userId,orderId,actorRole:"SYSTEM",action:"REFUND_COMPLETED",
        metadata:JSON.stringify({refundRequestId:request.id,providerRefundId,refundedAmountCents:amountCents,paymentStatus}),
      },
    });
    return{
      changed:true,
      orderId,
      userId:request.userId,
      paymentStatus,
      affiliate:{
        provider:payment.provider,
        providerPaymentIds:[payment.providerPaymentIntentId??"",payment.providerId??""],
        cumulativeRefundedMinor:BigInt(paymentRefundedCents),
        currency:payment.currency,
      },
    };
  });

  // Refund/payment records commit independently from affiliate accounting.
  // A provider webhook retry can retry the idempotent adjustment if this fails.
  if(result.affiliate){
    await db.$transaction((tx)=>recordAffiliateRefundReversal(tx,{
      ...result.affiliate!,
      sourceReference:providerRefundId,
    }));
  }
  return {
    changed: result.changed,
    orderId: result.orderId,
    userId: result.userId,
    paymentStatus: result.paymentStatus,
  };
}
