import type { Metadata } from "next";
import { db } from "@/lib/db/prisma";

export const metadata: Metadata = {
  title: "Affiliate Program Terms",
  description: "Terms and commission rules for the Averidi Affiliate Program.",
};

export const dynamic = "force-dynamic";

export default async function AffiliateTermsPage() {
  const settings = await db.affiliateProgramSettings.findUnique({ where: { id: "default" }, select: { termsVersion: true } });
  const version = settings?.termsVersion || "2";

  return (
    <main className="shell affiliate-terms-shell">
      <section className="page-hero affiliate-terms-hero">
        <p className="eyebrow">AVERIDI AFFILIATE PROGRAM</p>
        <h1>Program terms.</h1>
        <p className="affiliate-help">Version {version}. Last updated: November 22, 2026. Review these rules before submitting an application.</p>
      </section>
      <article className="card affiliate-terms-card">
        <h2>1. Applications and approval</h2>
        <p>Applications are open and are reviewed manually. Submitting an application does not make an applicant an approved affiliate. Referral links become eligible to generate referrals only after approval. Averidi may reject, suspend, or reactivate an affiliate account.</p>

        <h2>2. Referral links and attribution</h2>
        <p>Each approved affiliate receives one general referral link. Visitors using that link arrive at Averidi and choose the product or service that meets their needs. The referral attribution window is 30 days from a valid affiliate click. The first valid referral attribution is retained and is not replaced by a later affiliate click. When a referred visitor creates or signs in to an account during the valid attribution period, the referral can be associated with that customer account for subsequent eligible activity.</p>

        <h2>3. Eligible products and commissions</h2>
        <p><strong>Custom Dashboard:</strong> a 10% commission applies only to the referred customer&apos;s first qualifying Custom Dashboard purchase.</p>
        <p><strong>Averidi Dashboard subscription:</strong> a 15% commission applies to each eligible subscription payment made during the first 12 months of the referred customer&apos;s subscription commission period.</p>
        <p>Commissions are calculated from the amount actually paid, in the payment&apos;s currency. The program does not combine different currencies into a single balance.</p>

        <h2>4. Commission holding period and payout threshold</h2>
        <p>Commissions are recorded as pending when earned and are subject to a one-calendar-month holding period after the successful payment. The minimum payout threshold is US$10. Balances below the threshold carry forward.</p>

        <h2>5. Payouts</h2>
        <p>Payouts are processed monthly through PayPal. Payments are sent manually by Averidi. A payout is marked paid only after the transfer has been confirmed. Affiliates are responsible for keeping their PayPal payout email accurate.</p>

        <h2>6. Refunds, chargebacks, and cancellations</h2>
        <p>Refunds and chargebacks may result in a corresponding commission reversal or adjustment. A subscription cancellation by itself does not reverse commissions that were already paid and were not refunded or charged back.</p>

        <h2>7. Accurate information and program integrity</h2>
        <p>Applicants and affiliates must provide accurate application and payout information. Averidi may review referral activity and take action where activity appears invalid, misleading, or inconsistent with the program. Referral attribution is not established solely by an IP address.</p>

        <h2>8. Promotion standards and disclosures</h2>
        <p>You must describe Averidi and the services accurately and must not make unsupported claims about features, results, pricing, availability, or likely commercial outcomes. You must clearly and conspicuously disclose your material connection to Averidi when promoting a referral link, in the manner required by the advertising and consumer-protection rules that apply to your audience and location. Do not disguise affiliate links, use spam, make unsolicited bulk communications, bid on Averidi trademarks in a misleading way, impersonate Averidi, or place referral links in content you do not control or have permission to use.</p>
        <p>Fabricated leads, cookie stuffing, forced clicks, misleading redirects, and attempts to manipulate attribution or payment records are not eligible. Do not create false or misleading referral activity or interfere with another affiliate&apos;s valid attribution.</p>

        <h2>9. Commission eligibility and adjustments</h2>
        <p>A commission is earned only when the relevant payment has been successfully completed, can be attributed to an eligible referral, and satisfies the product-specific rules above. Commission records remain subject to the holding period and to adjustments arising from refunds, chargebacks, disputes, duplicate payments, or documented corrections. A payment reversal may reduce or remove the corresponding commission. A subscription cancellation by itself does not reverse a previously earned commission where the underlying payment was not refunded or charged back.</p>
        <p>The program currently supports payment currencies as recorded by the payment provider. Different currencies are maintained separately. No exchange rate or conversion into another currency is promised by these terms. Where a payout currency or payment route is not operationally supported, the balance may remain recorded until a supported payout process is available.</p>

        <h2>10. Payout information and taxes</h2>
        <p>You must provide accurate PayPal payout details and promptly update them if they change. Payouts are made manually after the applicable minimum threshold is met and the payable balance is reconciled. A payout is not considered completed until Averidi has confirmed the transfer. You are responsible for determining and meeting tax, reporting, registration, and other legal obligations that apply to amounts you receive. Averidi may request information or withhold or report amounts where required by applicable law.</p>

        <h2>11. Relationship with Averidi and program changes</h2>
        <p>You participate as an independent affiliate and not as an employee, agent, franchisee, partner, or joint venturer of Averidi. You have no authority to bind Averidi, accept orders, make warranties, or incur obligations on Averidi&apos;s behalf. You may use Averidi&apos;s name and approved public materials only to identify and accurately promote the program; no ownership or general trademark licence is transferred.</p>
        <p>Averidi may reject applications, suspend referral activity, investigate suspected abuse, or end participation where reasonably necessary to protect the program, customers, or service. Suspension or termination does not automatically erase a commission already earned on a valid, completed payment; any applicable refund, chargeback, dispute, fraud review, or legal adjustment remains relevant. Changes to these terms will be published with a new version number. Affiliates must accept a materially updated version before their referral links and new commission eligibility are reactivated.</p>

        <h2>12. Questions</h2>
        <p>For questions about the program or an application, contact <a href="mailto:support@averidi.com">support@averidi.com</a>.</p>
      </article>
    </main>
  );
}
