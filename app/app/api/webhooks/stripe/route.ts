import { NextResponse } from "next/server";
import Stripe from "stripe";
import { db } from "@/lib/db/prisma";
import { notifyOrder, notifyUser } from "@/lib/notifications";
import { completeRefund } from "@/lib/refund-processing";
import { sendPaidOrderDocuments } from "@/lib/order-documents";
import { sendSubscriptionPaymentReceipt } from "@/lib/payment-receipts";
import { recordAnalyticsEvent } from "@/lib/analytics";
import { recordAffiliateCustomDashboardCommission, recordAffiliateDashboardSubscriptionCommission } from "@/lib/affiliate/commissions";
import { recordAffiliateDisputeClosed, recordAffiliateDisputeOpened, recordAffiliateRefundReversal } from "@/lib/affiliate/adjustments";

type InvoiceLike = {
  id?: string;
  amount_paid?: number;
  currency?: string;
  created?: number;
  status_transitions?: { paid_at?: number | null };
  period_start?: number;
  period_end?: number;
  subscription?: string | { id?: string } | null;
  parent?: { subscription_details?: { subscription?: string | { id?: string } | null; metadata?: Record<string,string> } | null } | null;
  lines?: { data?: Array<{
    period?: { start?: number; end?: number };
    subscription?: string | { id?: string } | null;
    metadata?: Record<string, string>;
    parent?: { subscription_item_details?: { subscription?: string | { id?: string } | null } | null; subscription_details?: { subscription?: string | { id?: string } | null; metadata?: Record<string,string> } | null } | null;
  }> };
};

function stripeId(value: unknown) {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "id" in value && typeof (value as { id?: unknown }).id === "string") {
    return (value as { id: string }).id;
  }
  return "";
}

async function stripeInvoiceIdsForPaymentIntent(stripe: Stripe, paymentIntentId: string) {
  if (!paymentIntentId) return [];
  const invoiceIds = new Set<string>();
  let startingAfter: string | undefined;

  while (true) {
    const page = await stripe.invoicePayments.list({
      payment: { type: "payment_intent", payment_intent: paymentIntentId },
      limit: 100,
      ...(startingAfter ? { starting_after: startingAfter } : {}),
    });

    for (const invoicePayment of page.data) {
      if (invoicePayment.status === "paid") {
        const invoiceId = stripeId(invoicePayment.invoice);
        if (invoiceId) invoiceIds.add(invoiceId);
      }
    }

    if (!page.has_more) break;
    const lastPayment = page.data[page.data.length - 1];
    if (!lastPayment) break;
    startingAfter = lastPayment.id;
  }

  return [...invoiceIds];
}

function invoiceSubscription(invoice: InvoiceLike) {
  const line = invoice.lines?.data?.find((item) =>
    stripeId(item.parent?.subscription_item_details?.subscription) || stripeId(item.subscription),
  );
  return stripeId(invoice.parent?.subscription_details?.subscription)
    || stripeId(invoice.subscription)
    || stripeId(line?.parent?.subscription_item_details?.subscription)
    || stripeId(line?.subscription);
}

function invoiceAveridiSubscription(invoice: InvoiceLike) {
  return invoice.parent?.subscription_details?.metadata?.averidiSubscriptionId || invoice.lines?.data?.map((line) => line.metadata?.averidiSubscriptionId).find(Boolean) || "";
}

type StripeSubscriptionPeriod={current_period_end?:number;items?:{data?:Array<{current_period_end?:number}>}};
function providerPeriodEnd(subscription:Stripe.Subscription){
  const value=subscription as unknown as StripeSubscriptionPeriod;
  const seconds=value.current_period_end??value.items?.data?.map(x=>x.current_period_end).find(Boolean);
  return seconds?new Date(seconds*1000):null;
}

function invoicePeriod(invoice: InvoiceLike) {
  const line = invoice.lines?.data?.find((item) => item.period?.start && item.period?.end);
  const start = line?.period?.start ?? invoice.period_start;
  const end = line?.period?.end ?? invoice.period_end;
  if (!start || !end) return null;
  return { start: new Date(start * 1000), end: new Date(end * 1000) };
}

export async function POST(req: Request) {
  if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json({ error: "Stripe webhook is not configured." }, { status: 500 });
  }

  const signature = req.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing Stripe signature." }, { status: 400 });

  let event: Stripe.Event;
  try {
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    event = stripe.webhooks.constructEvent(
      await req.text(),
      signature,
      process.env.STRIPE_WEBHOOK_SECRET,
    );
  } catch {
    return NextResponse.json({ error: "Invalid Stripe signature." }, { status: 400 });
  }

  try {
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      const session = event.data.object as Stripe.Checkout.Session;
      const orderId = session.metadata?.orderId;
      const subscriptionId = session.metadata?.subscriptionId;

      if (orderId && !subscriptionId && session.payment_status === "paid") {
        const result = await db.$transaction(async (tx) => {
          const updated = await tx.order.updateMany({
            where: { id: orderId, paymentStatus: { in: ["PENDING", "UNPAID", "FAILED"] } },
            data: { paymentStatus: "PAID", paymentSessionId: null },
          });
          if (!updated.count) return false;

          const order = await tx.order.findUnique({
            where: { id: orderId },
            select: { userId: true, number: true, price: true, currency: true, affiliateProductType: true },
          });
          if (!order) throw new Error("Order not found while recording payment.");

          const invoice = await tx.invoice.create({
            data: {
              number: "INV-" + order.number,
              userId: order.userId,
              orderId,
              amount: order.price,
              currency: order.currency,
              status: "PAID",
              paidAt: new Date(),
            },
          });

          await tx.paymentRecord.create({
            data: {
              orderId,
              invoiceId: invoice.id,
              provider: "stripe",
              providerId: session.id,
              providerPaymentIntentId: stripeId(session.payment_intent) || null,
              amount: order.price,
              currency: order.currency,
              status: "PAID",
            },
          });

          return true;
        });

        if (result) {
          await notifyOrder(
            orderId,
            "PAYMENT_RECEIVED",
            "Payment received",
            "Your payment has been received and your order is ready for processing.",
          );
        }
        await sendPaidOrderDocuments(orderId);
        if(result)await recordAnalyticsEvent({event:"ORDER_PAID",path:"/payment/success",metadata:{orderId}}).catch(()=>{});

        // Affiliate accounting runs only after the payment, invoice and payment record commit.
        // Keep it independently retryable: a webhook retry can record the commission even
        // when the order was already marked PAID by an earlier delivery.
        const paidMinor = session.amount_total;
        const paidCurrency = (session.currency || "").toUpperCase();
        if (paidMinor !== null && paidMinor > 0 && paidCurrency) {
          await db.$transaction((tx) => recordAffiliateCustomDashboardCommission(tx, {
            orderId,
            paymentProvider: "stripe",
            providerPaymentId: stripeId(session.payment_intent) || session.id,
            paidAmountMinor: BigInt(paidMinor),
            currency: paidCurrency,
            paidAt: new Date(event.created * 1000),
          }));
        }

      }

      if (subscriptionId && session.subscription) {
        await db.subscription.update({
          where: { id: subscriptionId },
          data: {
            status: "ACTIVE",
            providerSubscriptionId: stripeId(session.subscription),
          },
        });
      }
    }

    if (event.type === "invoice.paid" || event.type === "invoice.payment_succeeded") {
      const invoice = event.data.object as unknown as InvoiceLike;
      const providerSubscriptionId = invoiceSubscription(invoice);
      const averidiSubscriptionId = invoiceAveridiSubscription(invoice);
      const period = invoicePeriod(invoice);
      const subscription = averidiSubscriptionId
        ? await db.subscription.findUnique({ where: { id: averidiSubscriptionId }, include:{service:true,user:true} })
        : providerSubscriptionId
          ? await db.subscription.findUnique({ where: { providerSubscriptionId }, include:{service:true,user:true} })
          : null;

      if (subscription && period) {
        if (invoice.id) {
          await sendSubscriptionPaymentReceipt({
            providerPaymentId: invoice.id,
            subscriptionId: subscription.id,
            userId: subscription.userId,
            customerName: subscription.user.name,
            companyName: subscription.user.companyName,
            email: subscription.user.email,
            productName: subscription.service.name,
            amountCents: invoice.amount_paid ?? subscription.amountCents ?? subscription.amount * 100,
            currency: (invoice.currency || subscription.currency).toUpperCase(),
            periodStart: period.start,
            periodEnd: period.end,
            paidAt: invoice.created ? new Date(invoice.created * 1000) : new Date(),
            paymentMethod: "Stripe",
          });
        }
        await db.subscription.update({
          where: { id: subscription.id },
          data: {
            status: subscription.cancelAtPeriodEnd ? "CANCELLATION_SCHEDULED" : "ACTIVE",
            providerSubscriptionId: providerSubscriptionId || subscription.providerSubscriptionId,
            currentPeriodStart: period.start,
            currentPeriodEnd: period.end,
            cancelEffectiveAt: subscription.cancelAtPeriodEnd ? (subscription.cancelEffectiveAt ?? period.end) : null,
          },
        });
        if(subscription.service.slug==="averidi-analyst"){await db.analyticsWorkspace.updateMany({where:{userId:subscription.userId},data:{retentionDueAt:null}});if(event.type==="invoice.paid")await recordAnalyticsEvent({event:"ANALYST_SUBSCRIPTION_PAID",path:"/account/analyst",userId:subscription.userId,metadata:{subscriptionId:subscription.id,invoiceId:invoice.id||null,amountCents:invoice.amount_paid??subscription.amountCents??subscription.amount*100,currency:(invoice.currency||subscription.currency).toUpperCase()}}).catch(()=>{});}
        if(subscription.service.slug==="monthly-analytics"){
        const existingCycle=await db.monthlyCycle.findUnique({
          where:{subscriptionId_periodStart:{subscriptionId:subscription.id,periodStart:period.start}},
        });
        await db.monthlyCycle.upsert({
          where: { subscriptionId_periodStart: { subscriptionId: subscription.id, periodStart: period.start } },
          update: {
            periodEnd: period.end,
            providerInvoiceId: invoice.id || existingCycle?.providerInvoiceId || null,
            amountPaidCents: invoice.amount_paid ?? existingCycle?.amountPaidCents ?? subscription.amount * 100,
            currency: (invoice.currency || existingCycle?.currency || subscription.currency).toUpperCase(),
          },
          create: {
            subscriptionId: subscription.id,
            periodStart: period.start,
            periodEnd: period.end,
            status: "DATA_REQUESTED",
            providerInvoiceId: invoice.id || null,
            amountPaidCents: invoice.amount_paid ?? subscription.amount * 100,
            currency: (invoice.currency || subscription.currency).toUpperCase(),
          },
        });
        if(!existingCycle){
          await db.auditLog.create({
            data:{
              userId:subscription.userId,
              actorRole:"SYSTEM",
              action:"MONTHLY_PAID_CYCLE_CREATED",
              metadata:JSON.stringify({subscriptionId:subscription.id,providerInvoiceId:invoice.id||null,periodStart:period.start.toISOString(),periodEnd:period.end.toISOString(),amountPaidCents:invoice.amount_paid??subscription.amount*100}),
            },
          });
          await notifyUser(subscription.userId,"MONTHLY_DATA_REQUESTED","Monthly analytics data requested","Your paid Monthly Analytics cycle is ready. Please upload the agreed data.");
        }
        }
      }

      // Process the affiliate ledger after subscription receipts, status and cycle updates.
      // If affiliate accounting fails, the provider can retry without rolling back payment work.
      if (
        subscription &&
        event.type === "invoice.paid" &&
        invoice.id &&
        Number.isInteger(invoice.amount_paid) &&
        (invoice.amount_paid ?? 0) > 0
      ) {
        await db.$transaction((tx) => recordAffiliateDashboardSubscriptionCommission(tx, {
          subscriptionId: subscription.id,
          providerPaymentId: invoice.id!,
          paymentProvider: "stripe",
          paidAmountMinor: BigInt(invoice.amount_paid!),
          currency: (invoice.currency || subscription.currency).toUpperCase(),
          paidAt: new Date((invoice.status_transitions?.paid_at ?? invoice.created ?? event.created) * 1000),
        }));
      }
    }

    if (event.type === "customer.subscription.updated") {
      const provider = event.data.object as Stripe.Subscription;
      const existing=await db.subscription.findUnique({where:{providerSubscriptionId:provider.id},include:{service:true}});
      if(existing){
        const effectiveAt=provider.cancel_at_period_end?(existing.currentPeriodEnd??providerPeriodEnd(provider)):null;
        const status=provider.cancel_at_period_end&&provider.status==="active"
          ?"CANCELLATION_SCHEDULED"
          :provider.status==="active"
            ?"ACTIVE"
            :provider.status==="past_due"
              ?"PAST_DUE"
              :provider.status.toUpperCase();
        await db.subscription.update({
          where:{id:existing.id},
          data:{
            status,
            cancelAtPeriodEnd:provider.cancel_at_period_end,
            cancelEffectiveAt:effectiveAt,
            cancelRequestedAt:provider.cancel_at_period_end?(existing.cancelRequestedAt??new Date()):null,
          },
        });
        if(existing.service.slug==="averidi-analyst"){
          if(status==="ACTIVE"||status==="CANCELLATION_SCHEDULED")await db.analyticsWorkspace.updateMany({where:{userId:existing.userId},data:{retentionDueAt:null}});
          else if(status==="PAST_DUE")await db.analyticsWorkspace.updateMany({where:{userId:existing.userId,retentionDueAt:null},data:{retentionDueAt:new Date(Date.now()+90*24*60*60*1000)}});
        }
      }
    }

    if (event.type === "customer.subscription.deleted") {
      const provider = event.data.object as Stripe.Subscription;
      const existing=await db.subscription.findUnique({where:{providerSubscriptionId:provider.id},include:{orderItem:{select:{orderId:true}},service:true}});
      if(existing){
        const now=new Date();
        const firstCancellation=existing.status!=="CANCELLED";
        await db.subscription.update({
          where:{id:existing.id},
          data:{status:"CANCELLED",cancelAtPeriodEnd:false,cancelEffectiveAt:existing.cancelEffectiveAt??existing.currentPeriodEnd??now,cancelledAt:existing.cancelledAt??now},
        });
        if(firstCancellation){
          await db.auditLog.create({
            data:{userId:existing.userId,orderId:existing.orderItem?.orderId??null,actorRole:"SYSTEM",action:"SUBSCRIPTION_CANCELLED",metadata:JSON.stringify({subscriptionId:existing.id,providerSubscriptionId:provider.id})},
          });
          if(existing.service.slug==="averidi-analyst"){await db.analyticsWorkspace.updateMany({where:{userId:existing.userId},data:{retentionDueAt:new Date(now.getTime()+90*24*60*60*1000)}});await notifyUser(existing.userId,"SUBSCRIPTION_CANCELLED","Averidi Analyst subscription ended","Your Averidi Analyst subscription has ended. Your Analyst workspace data is scheduled for deletion after the standard 90-day retention period unless you reactivate before then.");}else await notifyUser(existing.userId,"SUBSCRIPTION_CANCELLED","Monthly Analytics ended","Your Monthly Analytics subscription has ended. No further monthly billing will be created for this subscription.",existing.orderItem?.orderId);
        }
      }
    }

    if(event.type==="invoice.payment_failed"){
      const invoice=event.data.object as unknown as InvoiceLike;
      const providerSubscriptionId=invoiceSubscription(invoice);
      const averidiSubscriptionId=invoiceAveridiSubscription(invoice);
      const subscription=averidiSubscriptionId
        ?await db.subscription.findUnique({where:{id:averidiSubscriptionId},include:{orderItem:{select:{orderId:true}},service:true}})
        :providerSubscriptionId
          ?await db.subscription.findUnique({where:{providerSubscriptionId},include:{orderItem:{select:{orderId:true}},service:true}})
          :null;
      if(subscription){
        const firstFailure=subscription.status!=="PAST_DUE";
        await db.subscription.update({where:{id:subscription.id},data:{status:"PAST_DUE"}});
        if(subscription.service.slug==="averidi-analyst")await db.analyticsWorkspace.updateMany({where:{userId:subscription.userId,retentionDueAt:null},data:{retentionDueAt:new Date(Date.now()+90*24*60*60*1000)}});
        if(firstFailure)await notifyUser(subscription.userId,"SUBSCRIPTION_PAYMENT_FAILED",subscription.service.slug==="averidi-analyst"?"Averidi Analyst payment needs attention":"Monthly Analytics payment needs attention","The payment provider could not complete the current subscription charge. The subscription is marked past due until payment is resolved.",subscription.orderItem?.orderId);
      }
    }

    if (event.type === "charge.refunded") {
      const charge = event.data.object as Stripe.Charge;
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
      const paymentIntentId = stripeId(charge.payment_intent);
      const invoiceIds = await stripeInvoiceIdsForPaymentIntent(stripe, paymentIntentId);
      await db.$transaction((tx) => recordAffiliateRefundReversal(tx, {
        provider: "stripe",
        providerPaymentIds: [...invoiceIds, paymentIntentId],
        cumulativeRefundedMinor: BigInt(charge.amount_refunded),
        currency: charge.currency.toUpperCase(),
        sourceReference: charge.id,
      }));
    }

    if (
      event.type === "charge.dispute.created" ||
      event.type === "charge.dispute.updated" ||
      event.type === "charge.dispute.closed" ||
      event.type === "charge.dispute.funds_withdrawn" ||
      event.type === "charge.dispute.funds_reinstated"
    ) {
      const dispute = event.data.object as Stripe.Dispute;
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
      const chargeId = stripeId(dispute.charge);
      if (chargeId) {
        const charge = await stripe.charges.retrieve(chargeId);
        const paymentIntentId = stripeId(charge.payment_intent);
        const invoiceIds = await stripeInvoiceIdsForPaymentIntent(stripe, paymentIntentId);
        const providerPaymentIds = [...invoiceIds, paymentIntentId];
        if (event.type === "charge.dispute.closed" || event.type === "charge.dispute.funds_reinstated") {
          const status = event.type === "charge.dispute.funds_reinstated" || dispute.status === "won" ? "WON" : dispute.status === "lost" ? "LOST" : "OTHER";
          await db.$transaction((tx) => recordAffiliateDisputeClosed(tx, {
            providerDisputeId: dispute.id,
            provider: "stripe",
            providerPaymentIds,
            status,
            amountMinor: BigInt(dispute.amount),
            currency: dispute.currency.toUpperCase(),
            sourceReference: dispute.id,
          }));
        } else if (dispute.status === "won" || dispute.status === "lost") {
          const status = dispute.status === "won" ? "WON" : "LOST";
          await db.$transaction((tx) => recordAffiliateDisputeClosed(tx, {
            providerDisputeId: dispute.id,
            provider: "stripe",
            providerPaymentIds,
            status,
            amountMinor: BigInt(dispute.amount),
            currency: dispute.currency.toUpperCase(),
            sourceReference: dispute.id,
          }));
        } else {
          await db.$transaction((tx) => recordAffiliateDisputeOpened(tx, {
            providerDisputeId: dispute.id,
            provider: "stripe",
            providerPaymentIds,
            amountMinor: BigInt(dispute.amount),
            currency: dispute.currency.toUpperCase(),
            reason: dispute.reason,
          }));
        }
      }
    }

    if ((event.type as string) === "refund.updated" || (event.type as string) === "refund.failed") {
      const refund = event.data.object as Stripe.Refund;
      const requestId = refund.metadata?.averidiRefundRequestId;
      const request = requestId
        ? await db.refundRequest.findUnique({ where: { id: requestId } })
        : await db.refundRequest.findUnique({ where: { providerRefundId: refund.id } });

      if (request?.orderId) {
        if (refund.status === "succeeded") {
          const result = await completeRefund(request.id, refund.id, refund.amount);
          if (result.changed) {
            await notifyOrder(request.orderId, "REFUND_COMPLETED", "Refund completed", "Your approved refund has been completed by the payment provider.");
          }
        } else if (refund.status === "failed" || refund.status === "canceled") {
          const changed = await db.refundRequest.updateMany({
            where: { id: request.id, status: { notIn: ["COMPLETED", "FAILED"] } },
            data: { status: "FAILED", providerRefundId: refund.id, resolvedAt: new Date() },
          });
          if (changed.count) {
            await db.auditLog.create({
              data: {
                userId: request.userId,
                orderId: request.orderId,
                actorRole: "SYSTEM",
                action: "REFUND_PROVIDER_FAILED",
                metadata: JSON.stringify({ refundRequestId: request.id, providerRefundId: refund.id, providerStatus: refund.status }),
              },
            });
            await notifyOrder(request.orderId, "REFUND_FAILED", "Refund could not be completed", "The payment provider could not complete the approved refund. Averidi will review the payment record.");
          }
        }
      }
    }

    if (event.type === "checkout.session.async_payment_failed" || event.type === "checkout.session.expired") {
      const session = event.data.object as Stripe.Checkout.Session;
      const orderId = session.metadata?.orderId;
      const subscriptionId = session.metadata?.subscriptionId;
      if (subscriptionId) {
        const pending = await db.subscription.findFirst({ where: { id: subscriptionId, status: "PENDING" }, include: { service: true } });
        if (pending?.service.slug === "averidi-analyst") {
          const removed = await db.subscription.deleteMany({ where: { id: subscriptionId, status: "PENDING" } });
          if (removed.count) {
            await db.auditLog.create({
              data: {
                userId: pending.userId,
                actorRole: "SYSTEM",
                action: event.type === "checkout.session.expired" ? "SUBSCRIPTION_CHECKOUT_EXPIRED" : "SUBSCRIPTION_CHECKOUT_FAILED",
                metadata: JSON.stringify({ subscriptionId, checkoutSessionId: session.id, product: session.metadata?.product ?? null }),
              },
            });
          }
        } else if (pending) {
          await db.subscription.updateMany({ where: { id: subscriptionId, status: "PENDING" }, data: { status: "PENDING" } });
        }
      }
      if (orderId && !subscriptionId) {
        const result = await db.order.updateMany({
          where: { id: orderId, paymentStatus: { in: ["PENDING", "UNPAID"] } },
          data: { paymentStatus: "FAILED", paymentSessionId: null },
        });
        if (result.count) {
          await notifyOrder(
            orderId,
            "PAYMENT_FAILED",
            "Payment not completed",
            "Your payment session expired. You can return to checkout and try again.",
          );
        }
      }
    }
  } catch {
    return NextResponse.json({ error: "Unable to update payment status." }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
