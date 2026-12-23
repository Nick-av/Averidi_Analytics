import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { notifyUser } from "@/lib/notifications";
import { cronSecretReady } from "@/lib/server-secrets";

export async function POST(req:Request){
  const secret=process.env.CRON_SECRET;
  if(!cronSecretReady())return NextResponse.json({error:"Cron is not securely configured."},{status:503});
  if(req.headers.get("authorization")!=="Bearer "+secret)return NextResponse.json({error:"Unauthorized."},{status:401});

  const subscriptions=await db.subscription.findMany({
    where:{status:{in:["ACTIVE","CANCELLATION_SCHEDULED"]},currentPeriodStart:{not:null},currentPeriodEnd:{not:null}},
  });
  let recovered=0;
  for(const subscription of subscriptions){
    const periodStart=subscription.currentPeriodStart!;
    const periodEnd=subscription.currentPeriodEnd!;
    const exists=await db.monthlyCycle.findUnique({
      where:{subscriptionId_periodStart:{subscriptionId:subscription.id,periodStart}},
    });
    if(exists)continue;
    await db.monthlyCycle.create({
      data:{
        subscriptionId:subscription.id,
        periodStart,
        periodEnd,
        status:"DATA_REQUESTED",
        amountPaidCents:subscription.amount*100,
        currency:subscription.currency,
      },
    });
    await db.auditLog.create({
      data:{
        userId:subscription.userId,
        actorRole:"SYSTEM",
        action:"MONTHLY_CYCLE_RECOVERED",
        metadata:JSON.stringify({subscriptionId:subscription.id,periodStart:periodStart.toISOString(),periodEnd:periodEnd.toISOString()}),
      },
    });
    await notifyUser(subscription.userId,"MONTHLY_DATA_REQUESTED","Monthly analytics data requested","Your paid Monthly Analytics cycle is ready. Please upload the agreed data.");
    recovered++;
  }
  return NextResponse.json({ok:true,recovered});
}
