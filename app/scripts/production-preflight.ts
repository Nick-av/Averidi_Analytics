import { existsSync } from "fs";
import { productionReadiness } from "../lib/server-secrets";
import { runtimeReadiness } from "../lib/runtime-readiness";
import { verifyExternalIntegrations } from "../lib/integration-verification";
import { db } from "../lib/db/prisma";

async function main(){
  if(process.env.NODE_ENV!=="production")throw new Error("Production preflight must run with NODE_ENV=production.");
  if(!existsSync("package-lock.json"))throw new Error("A committed package-lock.json is required for a reproducible production dependency tree.");
  const configuration=productionReadiness(),runtime=await runtimeReadiness(),external=await verifyExternalIntegrations();
  const [affiliateSettings, termsAcceptanceRecords, affiliatesNeedingTermsAcceptance] = await Promise.all([
    db.affiliateProgramSettings.findUnique({ where: { id: "default" }, select: {
      customDashboardCommissionBps: true, averidiDashboardCommissionBps: true,
      attributionWindowDays: true, subscriptionCommissionMonths: true,
      holdingPeriodMonths: true, minimumPayoutAmountMinor: true,
      minimumPayoutCurrency: true, minimumPayoutCurrencyExponent: true,
      payoutFrequency: true, payoutMethod: true, termsVersion: true,
    } }),
    db.affiliateTermsAcceptance.count(),
    db.affiliate.count({ where: { status: "APPROVED", OR: [{ termsVersion: { not: "2" } }, { termsVersion: null }] } }),
  ]);
  const affiliate = {
    ready: !!affiliateSettings &&
      affiliateSettings.customDashboardCommissionBps === 1000 &&
      affiliateSettings.averidiDashboardCommissionBps === 1500 &&
      affiliateSettings.attributionWindowDays === 30 &&
      affiliateSettings.subscriptionCommissionMonths === 12 &&
      affiliateSettings.holdingPeriodMonths === 1 &&
      affiliateSettings.minimumPayoutAmountMinor === BigInt(1000) &&
      affiliateSettings.minimumPayoutCurrency === "USD" &&
      affiliateSettings.minimumPayoutCurrencyExponent === 2 &&
      affiliateSettings.payoutFrequency === "MONTHLY" &&
      affiliateSettings.payoutMethod === "PAYPAL" &&
      affiliateSettings.termsVersion === "2",
    settingsPresent: !!affiliateSettings,
    termsVersion: affiliateSettings?.termsVersion ?? null,
    termsAcceptanceRecords,
    affiliatesNeedingTermsAcceptance,
  };
  const result={configuration,runtime,external,affiliate};
  console.log(JSON.stringify(result,(_,value)=>typeof value==="bigint"?value.toString():value,2));
  if(!configuration.ready||!runtime.ready||!external.ok||!affiliate.ready)process.exitCode=1;
}
main().catch(error=>{console.error(error instanceof Error?error.message:error);process.exitCode=1}).finally(()=>db.$disconnect());
