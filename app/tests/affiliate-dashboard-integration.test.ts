import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { createDashboardAffiliateReferralToken, verifyDashboardAffiliateReferralToken, verifyDashboardAffiliateEventSignature } from "../lib/affiliate/dashboard-integration";
import { recordAffiliateDashboardAppCommission } from "../lib/affiliate/commissions";
import type { Prisma } from "@prisma/client";

test("Dashboard referral handoff is signed and survives delayed delivery after a valid click", () => {
 const previous=process.env.AVERIDI_DASHBOARD_AFFILIATE_SECRET;
 const secret="test-dashboard-affiliate-secret-with-more-than-32-bytes";
 process.env.AVERIDI_DASHBOARD_AFFILIATE_SECRET=secret;
 try {
  const issuedAt=new Date(Date.now()-45*24*60*60*1000);
  const clickExpiresAt=new Date(issuedAt.getTime()+30*24*60*60*1000);
  const token=createDashboardAffiliateReferralToken("cm123456789012345678901234",issuedAt,clickExpiresAt);
  const claims=verifyDashboardAffiliateReferralToken(token);
  assert.equal(claims?.clickId,"cm123456789012345678901234");
  assert.equal(claims?.issuedAt,issuedAt.getTime());
  assert.equal(verifyDashboardAffiliateReferralToken(token+"x"),null);
 } finally {
  if(previous===undefined)delete process.env.AVERIDI_DASHBOARD_AFFILIATE_SECRET;
  else process.env.AVERIDI_DASHBOARD_AFFILIATE_SECRET=previous;
 }
});

test("Dashboard event signature is timestamp-bound and rejects stale or modified payloads", () => {
 const previous=process.env.AVERIDI_DASHBOARD_AFFILIATE_SECRET;
 const secret="test-dashboard-affiliate-secret-with-more-than-32-bytes";
 process.env.AVERIDI_DASHBOARD_AFFILIATE_SECRET=secret;
 try {
  const raw=JSON.stringify({eventId:"dashboard-signup:test",eventType:"CUSTOMER_REGISTERED"});
  const timestamp=String(Math.floor(Date.now()/1000));
  const signature=createHmac("sha256",secret).update(timestamp+"."+raw).digest("hex");
  assert.equal(verifyDashboardAffiliateEventSignature(raw,timestamp,signature),true);
  assert.equal(verifyDashboardAffiliateEventSignature(raw+" ",timestamp,signature),false);
  assert.equal(verifyDashboardAffiliateEventSignature(raw,timestamp,signature,Date.now()+301000),false);
 } finally {
  if(previous===undefined)delete process.env.AVERIDI_DASHBOARD_AFFILIATE_SECRET;
  else process.env.AVERIDI_DASHBOARD_AFFILIATE_SECRET=previous;
 }
});

test("Dashboard SaaS paid invoices use the configured recurring commission rate and ledger", async () => {
 const paidAt=new Date("2026-12-07T10:00:00.000Z");
 const referralId="dashboard-referral-1";
 let referralReads=0;
 const commissionRows:Record<string,unknown>[]=[];
 const tx={
  affiliateDashboardReferral:{
   findUnique:async()=>{
    referralReads++;
    if(referralReads===1)return {id:referralId,affiliateId:"affiliate-1",status:"ACTIVE",attributedAt:new Date("2026-12-01T00:00:00.000Z"),
     affiliate:{status:"APPROVED",termsVersion:"terms-v2"},subscriptionCommissionStartedAt:null,subscriptionCommissionEndsAt:null};
    return {id:referralId,affiliateId:"affiliate-1",subscriptionCommissionStartedAt:paidAt,subscriptionCommissionEndsAt:new Date("2027-12-07T10:00:00.000Z")};
   },
   updateMany:async()=>({count:1}),
  },
  affiliateProgramSettings:{findUnique:async()=>({averidiDashboardCommissionBps:1500,subscriptionCommissionMonths:12,termsVersion:"terms-v2",holdingPeriodMonths:1})},
  affiliateCommission:{
   findUnique:async()=>null,
   createMany:async({data}:{data:Record<string,unknown>[]})=>{commissionRows.push(data[0]);return {count:1};},
  },
 } as unknown as Prisma.TransactionClient;
 const created=await recordAffiliateDashboardAppCommission(tx,{
  dashboardUserId:"dashboard-user-1",providerPaymentId:"in_test_payment",paymentProvider:"stripe",
  paidAmountMinor:BigInt(1172),currency:"USD",paidAt,dashboardSubscriptionId:"sub_test_subscription",dashboardWorkspaceId:"workspace_test",
 });
 assert.equal(created,true);
 const commissionRow=commissionRows[0];
 assert.equal(commissionRow.productType,"AVERIDI_DASHBOARD");
 assert.equal(commissionRow.commissionRateBps,1500);
 assert.equal(commissionRow.commissionAmountMinor,BigInt(176));
 assert.equal(commissionRow.referralId,null);
 assert.equal(commissionRow.dashboardReferralId,referralId);
 assert.equal(commissionRow.dashboardSubscriptionId,"sub_test_subscription");
 assert.equal(commissionRow.dashboardWorkspaceId,"workspace_test");
 assert.equal(commissionRow.sourcePaymentKey,"dashboard:stripe:in_test_payment");
});
