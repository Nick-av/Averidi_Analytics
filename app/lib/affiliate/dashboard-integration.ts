import {createHmac,timingSafeEqual} from "crypto";
import type {Prisma} from "@prisma/client";
import {recordAffiliateDashboardAppCommission} from "./commissions";
import {recordAffiliateDisputeClosed,recordAffiliateDisputeOpened,recordAffiliateRefundReversal} from "./adjustments";
type Tx=Prisma.TransactionClient;
export type DashboardReferralClaims={version:1;audience:"averidi-dashboard-signup";clickId:string;issuedAt:number;clickExpiresAt:number};
function secret(){const v=process.env.AVERIDI_DASHBOARD_AFFILIATE_SECRET?.trim()??"";return v.length>=32?v:null;}
function sign(v:string){const k=secret();if(!k)throw Error("Dashboard affiliate integration is not configured.");return createHmac("sha256",k).update(v).digest("hex");}
export function createDashboardAffiliateReferralToken(clickId:string,issuedAt:Date,clickExpiresAt:Date){const c:DashboardReferralClaims={version:1,audience:"averidi-dashboard-signup",clickId,issuedAt:issuedAt.getTime(),clickExpiresAt:clickExpiresAt.getTime()};const p=Buffer.from(JSON.stringify(c)).toString("base64url");return p+"."+sign(p);}
export function verifyDashboardAffiliateReferralToken(token:unknown):DashboardReferralClaims|null{
 if(typeof token!=="string"||token.length>2048)return null;const [p,s,...x]=token.split(".");if(!p||!s||x.length||!/^[a-f0-9]{64}$/.test(s))return null;
 let e:string;try{e=sign(p);}catch{return null;}if(e.length!==s.length||!timingSafeEqual(Buffer.from(e,"hex"),Buffer.from(s,"hex")))return null;
 try{const v=JSON.parse(Buffer.from(p,"base64url").toString("utf8")) as Partial<DashboardReferralClaims>;
 if(v.version!==1||v.audience!=="averidi-dashboard-signup"||typeof v.clickId!=="string"||!/^[A-Za-z0-9_-]{8,80}$/.test(v.clickId)||!Number.isSafeInteger(v.issuedAt)||!Number.isSafeInteger(v.clickExpiresAt)||v.issuedAt!<=0||v.clickExpiresAt!<=v.issuedAt!||v.issuedAt!>Date.now()+60000)return null;return v as DashboardReferralClaims;}catch{return null;}
}
export function verifyDashboardAffiliateEventSignature(raw:string,timestamp:string|null,supplied:string|null,now=Date.now()){
 if(!timestamp||!supplied||!/^\d{10}$/.test(timestamp)||!/^[a-f0-9]{64}$/.test(supplied)||Math.abs(now/1000-Number(timestamp))>300)return false;
 let e:string;try{e=sign(timestamp+"."+raw);}catch{return false;}return e.length===supplied.length&&timingSafeEqual(Buffer.from(e,"hex"),Buffer.from(supplied,"hex"));
}
export async function attachDashboardAffiliateReferral(tx:Tx,userId:string,token:unknown){
 const c=verifyDashboardAffiliateReferralToken(token);if(!c)return null;
 const old=await tx.affiliateDashboardReferral.findUnique({where:{dashboardUserId:userId}});if(old)return old.clickId===c.clickId?old:null;
 const click=await tx.affiliateClick.findUnique({where:{id:c.clickId},include:{affiliate:{select:{id:true,status:true,referralCode:true,termsVersion:true}}}});
 const settings=await tx.affiliateProgramSettings.findUnique({where:{id:"default"},select:{termsVersion:true}});
 if(!click||!settings||click.attributionExpiresAt.getTime()!==c.clickExpiresAt||click.attributionExpiresAt.getTime()<=c.issuedAt||click.affiliate.status!=="APPROVED"||!click.affiliate.referralCode||click.affiliate.termsVersion!==settings.termsVersion)return null;
 const used=await tx.affiliateDashboardReferral.findUnique({where:{clickId:click.id}});if(used)return used.dashboardUserId===userId?used:null;
 await tx.affiliateDashboardReferral.createMany({data:[{affiliateId:click.affiliate.id,dashboardUserId:userId,clickId:click.id,attributedAt:new Date(c.issuedAt),attributionExpiresAt:click.attributionExpiresAt}],skipDuplicates:true});
 return tx.affiliateDashboardReferral.findUnique({where:{dashboardUserId:userId}});
}
export async function processDashboardAffiliateEvent(tx:Tx,e:Record<string,unknown>){
 if(e.eventType==="CUSTOMER_REGISTERED"){if(typeof e.dashboardUserId!=="string")throw Error("Invalid registration event.");await attachDashboardAffiliateReferral(tx,e.dashboardUserId,e.clickToken);return;}
 if(e.eventType==="PAYMENT_SUCCEEDED"){
  if(typeof e.dashboardUserId!=="string"||!["stripe","paypal"].includes(String(e.provider))||typeof e.providerPaymentId!=="string"||typeof e.amountMinor!=="string"||!/^\d+$/.test(e.amountMinor)||typeof e.currency!=="string"||typeof e.paidAt!=="string"||typeof e.dashboardSubscriptionId!=="string"||typeof e.dashboardWorkspaceId!=="string")throw Error("Invalid payment event.");
  await attachDashboardAffiliateReferral(tx,e.dashboardUserId,e.clickToken);
  await recordAffiliateDashboardAppCommission(tx,{dashboardUserId:e.dashboardUserId,paymentProvider:e.provider as string,providerPaymentId:e.providerPaymentId,paidAmountMinor:BigInt(e.amountMinor),currency:e.currency,paidAt:new Date(e.paidAt),dashboardSubscriptionId:e.dashboardSubscriptionId,dashboardWorkspaceId:e.dashboardWorkspaceId});return;
 }
 if(e.eventType==="PAYMENT_REFUNDED"){
  if(!["stripe","paypal"].includes(String(e.provider))||!Array.isArray(e.providerPaymentIds)||!e.providerPaymentIds.every(v=>typeof v==="string")||typeof e.cumulativeRefundedMinor!=="string"||!/^\d+$/.test(e.cumulativeRefundedMinor)||typeof e.currency!=="string"||typeof e.sourceReference!=="string")throw Error("Invalid refund event.");
  await recordAffiliateRefundReversal(tx,{provider:e.provider as string,providerPaymentIds:e.providerPaymentIds as string[],cumulativeRefundedMinor:BigInt(e.cumulativeRefundedMinor),currency:e.currency,sourceReference:e.sourceReference});return;
 }
 if(e.eventType==="DISPUTE_OPENED"){
  if(!["stripe","paypal"].includes(String(e.provider))||!Array.isArray(e.providerPaymentIds)||!e.providerPaymentIds.every(v=>typeof v==="string")||typeof e.providerDisputeId!=="string"||typeof e.amountMinor!=="string"||!/^\d+$/.test(e.amountMinor)||typeof e.currency!=="string")throw Error("Invalid dispute event.");
  await recordAffiliateDisputeOpened(tx,{provider:e.provider as string,providerPaymentIds:e.providerPaymentIds as string[],providerDisputeId:e.providerDisputeId,amountMinor:BigInt(e.amountMinor),currency:e.currency,reason:typeof e.reason==="string"?e.reason:null});return;
 }
 if(e.eventType==="DISPUTE_CLOSED"){
  if(!["stripe","paypal"].includes(String(e.provider))||!Array.isArray(e.providerPaymentIds)||!e.providerPaymentIds.every(v=>typeof v==="string")||typeof e.providerDisputeId!=="string"||!["WON","LOST","OTHER"].includes(String(e.status))||typeof e.amountMinor!=="string"||!/^\d+$/.test(e.amountMinor)||typeof e.currency!=="string"||typeof e.sourceReference!=="string")throw Error("Invalid dispute closure event.");
  await recordAffiliateDisputeClosed(tx,{provider:e.provider as string,providerPaymentIds:e.providerPaymentIds as string[],providerDisputeId:e.providerDisputeId,status:e.status as "WON"|"LOST"|"OTHER",amountMinor:BigInt(e.amountMinor),currency:e.currency,sourceReference:e.sourceReference});return;
 }
 throw Error("Unsupported Dashboard affiliate event.");
}
