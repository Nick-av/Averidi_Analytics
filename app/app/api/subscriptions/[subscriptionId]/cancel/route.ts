import { NextResponse } from "next/server";
import Stripe from "stripe";
import { db } from "@/lib/db/prisma";
import { getSessionUser, sameOrigin } from "@/lib/auth";
import { notifyUser } from "@/lib/notifications";

type StripeSubscriptionPeriod={
  current_period_end?:number;
  items?:{data?:Array<{current_period_end?:number}>};
};

function providerPeriodEnd(subscription:Stripe.Subscription){
  const value=subscription as unknown as StripeSubscriptionPeriod;
  const seconds=value.current_period_end??value.items?.data?.map(x=>x.current_period_end).find(Boolean);
  return seconds?new Date(seconds*1000):null;
}

export async function POST(req:Request,{params}:{params:Promise<{subscriptionId:string}>}){
  if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
  const user=await getSessionUser();
  if(!user)return NextResponse.json({error:"Sign in required."},{status:401});
  if(!process.env.STRIPE_SECRET_KEY)return NextResponse.json({error:"Stripe is not configured."},{status:503});

  const{subscriptionId}=await params;
  const subscription=await db.subscription.findFirst({
    where:{id:subscriptionId,userId:user.id},
    include:{orderItem:{select:{orderId:true,serviceNameSnapshot:true}},service:{select:{slug:true,name:true}}},
  });
  if(!subscription)return NextResponse.json({error:"Subscription not found."},{status:404});
  if(subscription.status==="CANCELLED"){
    return NextResponse.json({ok:true,status:"CANCELLED",cancelEffectiveAt:subscription.cancelEffectiveAt??subscription.cancelledAt});
  }
  if(subscription.cancelAtPeriodEnd){
    return NextResponse.json({ok:true,status:"CANCELLATION_SCHEDULED",cancelEffectiveAt:subscription.cancelEffectiveAt??subscription.currentPeriodEnd});
  }
  if(!subscription.providerSubscriptionId)return NextResponse.json({error:"This subscription is not active with the payment provider yet."},{status:409});
  if(!["ACTIVE","PAST_DUE"].includes(subscription.status)){
    return NextResponse.json({error:"Only an active recurring subscription can be scheduled for cancellation."},{status:409});
  }

  const stripe=new Stripe(process.env.STRIPE_SECRET_KEY);
  try{
    const provider=await stripe.subscriptions.update(subscription.providerSubscriptionId,{cancel_at_period_end:true});
    const effectiveAt=subscription.currentPeriodEnd??providerPeriodEnd(provider);
    if(!effectiveAt){
      await stripe.subscriptions.update(subscription.providerSubscriptionId,{cancel_at_period_end:false}).catch(()=>undefined);
      return NextResponse.json({error:"The current paid billing-period end is not available yet. Please try again shortly."},{status:409});
    }
    const now=new Date();
    const updated=await db.subscription.update({
      where:{id:subscription.id},
      data:{status:"CANCELLATION_SCHEDULED",cancelAtPeriodEnd:true,cancelRequestedAt:now,cancelEffectiveAt:effectiveAt},
    });
    await db.auditLog.create({
      data:{
        userId:user.id,
        orderId:subscription.orderItem?.orderId??null,
        actorRole:"CUSTOMER",
        action:"SUBSCRIPTION_CANCELLATION_SCHEDULED",
        metadata:JSON.stringify({subscriptionId:subscription.id,providerSubscriptionId:subscription.providerSubscriptionId,effectiveAt:effectiveAt.toISOString()}),
      },
    });
    const product=subscription.service.slug==="averidi-analyst"?"Averidi Analyst":"Monthly Analytics";
    await notifyUser(user.id,"SUBSCRIPTION_CANCELLATION_SCHEDULED",product+" cancellation scheduled","Your "+product+" subscription will end at the close of the current paid billing period on "+effectiveAt.toISOString().slice(0,10)+". No further monthly charge should be created after cancellation takes effect. The current paid period is normally non-refundable and is not prorated.",subscription.orderItem?.orderId);
    return NextResponse.json({ok:true,status:updated.status,cancelEffectiveAt:updated.cancelEffectiveAt});
  }catch(error){
    return NextResponse.json({error:error instanceof Error?error.message:"Unable to schedule subscription cancellation."},{status:502});
  }
}
