import { NextResponse } from "next/server";
import { cronSecretReady } from "@/lib/server-secrets";
import { analystEnabled } from "@/lib/analyst/access";
import { deliverDueAnalystSummaries } from "@/lib/analyst/proactive";
import { processNextAnalystModelJob } from "@/lib/analyst/advanced";

export async function POST(req:Request){
  if(!cronSecretReady())return NextResponse.json({error:"Cron is not securely configured."},{status:503});
  if(req.headers.get("authorization")!=="Bearer "+process.env.CRON_SECRET)return NextResponse.json({error:"Unauthorized."},{status:401});
  if(!analystEnabled())return NextResponse.json({ok:true,disabled:true,delivered:0,skipped:0,failed:0});
  const now=new Date();
  const summaries=await deliverDueAnalystSummaries(now);
  const modelJob=await processNextAnalystModelJob(now);
  return NextResponse.json({ok:true,...summaries,modelJob});
}
