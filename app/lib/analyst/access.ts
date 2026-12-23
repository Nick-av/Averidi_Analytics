import { db } from "@/lib/db/prisma";
import { analystConfigReady } from "@/lib/server-secrets";

export const ANALYST_SERVICE_SLUG="averidi-analyst";
export const ANALYST_ACTIVE_STATUSES=["ACTIVE","CANCELLATION_SCHEDULED"];
export const ANALYST_BILLING_OPEN_STATUSES=["ACTIVE","PAST_DUE","CANCELLATION_SCHEDULED"];
export const ANALYST_ACCESS_OVERRIDES=["DEFAULT","FORCE_ENABLED","FORCE_DISABLED"] as const;
export type AnalystAccessOverride=typeof ANALYST_ACCESS_OVERRIDES[number];
export function analystEnabled(){return process.env.ANALYST_ENABLED==="true"}
export function analystOperational(){return analystEnabled()&&analystConfigReady()}
function bounded(name:string,fallback:number,max:number){const n=Number(process.env[name]||fallback);return Number.isInteger(n)&&n>0&&n<=max?n:fallback}
export function analystMonthlyLimit(){return bounded("ANALYST_MONTHLY_QUESTION_LIMIT",100,10000)}
export function analystDatasetLimit(){return bounded("ANALYST_DATASET_LIMIT",5,100)}
export function analystModelRunLimit(){return bounded("ANALYST_MONTHLY_MODEL_RUN_LIMIT",20,1000)}
export function analystSourceLimit(){return bounded("ANALYST_SOURCE_LIMIT",5,100)}
export async function getEligibleAnalystSubscription(userId:string){const subscription=await db.subscription.findFirst({where:{userId,status:{in:ANALYST_ACTIVE_STATUSES},service:{slug:ANALYST_SERVICE_SLUG}},include:{service:true},orderBy:{createdAt:"desc"}});if(!subscription)return null;const effectiveEnd=subscription.cancelEffectiveAt??subscription.currentPeriodEnd;if(subscription.status==="CANCELLATION_SCHEDULED"&&effectiveEnd&&effectiveEnd.getTime()<=Date.now()){const now=new Date();await db.subscription.updateMany({where:{id:subscription.id,status:"CANCELLATION_SCHEDULED"},data:{status:"CANCELLED",cancelAtPeriodEnd:false,cancelEffectiveAt:effectiveEnd,cancelledAt:now}});await db.analyticsWorkspace.updateMany({where:{userId},data:{retentionDueAt:new Date(now.getTime()+90*24*60*60*1000)}});await db.auditLog.create({data:{userId,actorRole:"SYSTEM",action:"ANALYST_SUBSCRIPTION_RECONCILED_ENDED",metadata:JSON.stringify({subscriptionId:subscription.id,effectiveEnd:effectiveEnd.toISOString(),reason:"Local cancellation period elapsed before provider deletion webhook."})}}).catch(()=>undefined);return null}return subscription}
export async function getAnalystAccess(userId:string){
 const user=await db.user.findUnique({where:{id:userId},select:{analystAccessOverride:true}});
 if(!user)return {allowed:false,override:"DEFAULT" as AnalystAccessOverride,subscription:null};
 const override=ANALYST_ACCESS_OVERRIDES.includes(user.analystAccessOverride as AnalystAccessOverride)?user.analystAccessOverride as AnalystAccessOverride:"DEFAULT";
 const subscription=await getEligibleAnalystSubscription(userId);
 if(override==="FORCE_DISABLED")return {allowed:false,override,subscription};
 if(override==="FORCE_ENABLED")return {allowed:true,override,subscription};
 return {allowed:Boolean(subscription),override,subscription};
}
export async function requireAnalystWorkspace(userId:string){if(!analystEnabled())return null;const access=await getAnalystAccess(userId);if(!access.allowed)return null;if(access.override!=="FORCE_ENABLED"&&!analystConfigReady())return null;const workspace=await db.analyticsWorkspace.upsert({where:{userId},create:{userId},update:{retentionDueAt:null}});return {workspace,subscription:access.subscription,accessOverride:access.override}}
