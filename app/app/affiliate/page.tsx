import Link from "next/link";
import type { Metadata } from "next";
import { getAffiliateSession } from "@/lib/affiliate/auth";

export const metadata: Metadata = {
  title: "Affiliate Program",
  description: "Learn about the Averidi Affiliate Program and apply to become an affiliate partner.",
};

export default async function AffiliateProgramPage() {
  const affiliateAccount = await getAffiliateSession();
  return (
    <main>
      <section className="page-hero affiliate-hero">
        <p className="eyebrow">PARTNER WITH AVERIDI</p>
        <h1>Help businesses make better decisions with data.</h1>
        <p className="affiliate-lead">
          Know businesses that could benefit from clearer reporting, practical analytics, or a better dashboard?
          Introduce them to Averidi through our affiliate program.
        </p>
        <div className="cta-row">
          <Link className="button" href="/affiliate/apply">Apply to become an affiliate</Link>
          <Link className="button secondary" href="/affiliate/terms">Read program terms</Link>
          {affiliateAccount ? <Link className="button secondary" href="/affiliate/dashboard">Affiliate dashboard</Link> : <Link className="button secondary" href="/affiliate/login">Affiliate sign in</Link>}
        </div>
      </section>

      <section className="section affiliate-section">
        <div className="section-heading">
          <p className="eyebrow">HOW IT WORKS</p>
          <h2>A straightforward referral process.</h2>
          <p>Approved affiliates receive one referral link. A referred visitor can then choose the Averidi service that suits their needs.</p>
        </div>
        <div className="affiliate-steps">
          <article className="affiliate-step">
            <span>01</span>
            <h3>Apply</h3>
            <p>Verify your email, then tell us about your audience, your channels, and how you plan to introduce Averidi.</p>
          </article>
          <article className="affiliate-step">
            <span>02</span>
            <h3>Get reviewed</h3>
            <p>Every application is reviewed manually. Referral links become active after approval.</p>
          </article>
          <article className="affiliate-step">
            <span>03</span>
            <h3>Share your link</h3>
            <p>Share your single Averidi referral link. Visitors choose between a custom dashboard project and the Averidi Dashboard subscription.</p>
          </article>
          <article className="affiliate-step">
            <span>04</span>
            <h3>Referral activity is recorded</h3>
            <p>Valid referral clicks and customer account associations are recorded under the program rules.</p>
          </article>
        </div>
      </section>

      <section className="section tinted affiliate-section">
        <div className="affiliate-callout">
          <div>
            <p className="eyebrow">READY TO PARTNER?</p>
            <h2>Apply to join the Averidi Affiliate Program.</h2>
            <p>Applications are open. We review each application before activating a referral link.</p>
          </div>
          <Link className="button" href="/affiliate/apply">Start your application</Link>
        </div>
      </section>
    </main>
  );
}
