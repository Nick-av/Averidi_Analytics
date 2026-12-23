import { randomUUID } from "node:crypto";
import { db } from "@/lib/db/prisma";
import { ANALYST_QUESTION_HOURLY_LIMIT,ANALYST_QUESTION_WINDOW_MS } from "./limits";

export async function consumeAnalystQuestionRateLimit(userId:string,now=new Date()){
  const key="analyst:ask:"+userId,expiredBefore=new Date(now.getTime()-ANALYST_QUESTION_WINDOW_MS);
  // The unique-key upsert decides and increments in one statement, including first admission.
  const admitted=await db.$queryRaw<Array<{windowStartedAt:Date}>>`
    INSERT INTO "AuthRateLimit" (id,key,attempts,"windowStartedAt","updatedAt")
    VALUES (${randomUUID()},${key},1,${now},${now})
    ON CONFLICT (key) DO UPDATE SET
      attempts=CASE WHEN "AuthRateLimit"."windowStartedAt"<=${expiredBefore} THEN 1 ELSE "AuthRateLimit".attempts+1 END,
      "windowStartedAt"=CASE WHEN "AuthRateLimit"."windowStartedAt"<=${expiredBefore} THEN ${now} ELSE "AuthRateLimit"."windowStartedAt" END,
      "updatedAt"=${now}
    WHERE "AuthRateLimit"."windowStartedAt"<=${expiredBefore} OR "AuthRateLimit".attempts<${ANALYST_QUESTION_HOURLY_LIMIT}
    RETURNING "windowStartedAt"`;
  if(admitted.length)return {allowed:true,retryAfter:0};
  const existing=await db.authRateLimit.findUniqueOrThrow({where:{key}});
  return {allowed:false,retryAfter:Math.max(1,Math.ceil((ANALYST_QUESTION_WINDOW_MS-(now.getTime()-existing.windowStartedAt.getTime()))/1000))};
}

export type AnalystAllowance="questions"|"modelRuns";

async function ensureUsage(workspaceId:string,period:string){
  try{
    await db.analystUsage.upsert({where:{workspaceId_period:{workspaceId,period}},create:{workspaceId,period},update:{}});
  }catch{
    const existing=await db.analystUsage.findUnique({where:{workspaceId_period:{workspaceId,period}}});
    if(!existing)throw new Error("Unable to initialize Analyst usage.");
  }
}

export async function reserveAnalystAllowance(workspaceId:string,period:string,field:AnalystAllowance,limit:number){
  await ensureUsage(workspaceId,period);
  const updated=field==="questions"
    ?await db.analystUsage.updateMany({where:{workspaceId,period,questions:{lt:limit}},data:{questions:{increment:1}}})
    :await db.analystUsage.updateMany({where:{workspaceId,period,modelRuns:{lt:limit}},data:{modelRuns:{increment:1}}});
  if(!updated.count)return null;
  return db.analystUsage.findUnique({where:{workspaceId_period:{workspaceId,period}}});
}

export async function releaseAnalystAllowance(workspaceId:string,period:string,field:AnalystAllowance){
  if(field==="questions")await db.analystUsage.updateMany({where:{workspaceId,period,questions:{gt:0}},data:{questions:{decrement:1}}});
  else await db.analystUsage.updateMany({where:{workspaceId,period,modelRuns:{gt:0}},data:{modelRuns:{decrement:1}}});
}

export async function recordAnalystTokens(workspaceId:string,period:string,inputTokens:number,outputTokens:number){
  await ensureUsage(workspaceId,period);
  await db.analystUsage.update({
    where:{workspaceId_period:{workspaceId,period}},
    data:{inputTokens:{increment:Math.max(0,Math.trunc(inputTokens))},outputTokens:{increment:Math.max(0,Math.trunc(outputTokens))}},
  });
}
