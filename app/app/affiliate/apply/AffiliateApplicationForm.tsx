"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";

const channels = [
  ["website", "Website"],
  ["blog", "Blog"],
  ["linkedin", "LinkedIn"],
  ["youtube", "YouTube"],
  ["podcast", "Podcast"],
  ["newsletter", "Newsletter"],
  ["instagram", "Instagram"],
  ["facebook", "Facebook"],
  ["x", "X"],
  ["other", "Other"],
] as const;

export default function AffiliateApplicationForm({ email, termsVersion }: { email: string; termsVersion: string }) {
  const [name, setName] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [promotionChannels, setPromotionChannels] = useState<string[]>([]);
  const [promotionPlan, setPromotionPlan] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [companyWebsite, setCompanyWebsite] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  function toggleChannel(channel: string) {
    setPromotionChannels((current) => current.includes(channel)
      ? current.filter((item) => item !== channel)
      : [...current, channel]);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/affiliate/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          websiteUrl,
          promotionChannels,
          promotionPlan,
          acceptTerms,
          termsVersion,
          companyWebsite,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(typeof data.error === "string" ? data.error : "Unable to submit your application. Please try again.");
        return;
      }
      setSubmitted(true);
    } catch {
      setError("Unable to connect. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  if (submitted) {
    return (
      <main className="shell auth-shell">
        <section className="card auth-card affiliate-form-card">
          <p className="eyebrow">APPLICATION RECEIVED</p>
          <h1>Thank you for applying.</h1>
          <p className="auth-intro">Your application has been received and is pending manual review. You can now sign in to your affiliate account to view its status.</p>
          <p className="affiliate-help">Questions? Contact <a href="mailto:support@averidi.com">support@averidi.com</a>.</p>
          <div className="auth-links"><Link href="/affiliate/dashboard">View your application status</Link><Link href="/affiliate">Back to the Affiliate Program</Link></div>
        </section>
      </main>
    );
  }

  return (
    <main className="shell auth-shell affiliate-apply-shell">
      <form className="card auth-card affiliate-form-card" onSubmit={submit}>
        <p className="eyebrow">AVERIDI AFFILIATE PROGRAM</p>
        <h1>Apply to become an affiliate.</h1>
        <p className="auth-intro">Your email is verified. Complete the details below to submit your application for manual review.</p>

        <p className="affiliate-help">Verified email: <strong>{email}</strong></p>
        <div className="affiliate-form-grid">
          <div className="auth-field">
            <label htmlFor="affiliate-name">Full name</label>
            <input className="input" id="affiliate-name" name="name" autoComplete="name" maxLength={100} value={name} onChange={(event) => setName(event.target.value)} required />
          </div>
          <div className="auth-field">
            <label htmlFor="affiliate-website">Website or primary profile <span>(optional)</span></label>
            <input className="input" id="affiliate-website" name="websiteUrl" type="url" placeholder="https://" maxLength={500} value={websiteUrl} onChange={(event) => setWebsiteUrl(event.target.value)} />
          </div>
        </div>

        <fieldset className="affiliate-fieldset">
          <legend>Where do you plan to promote Averidi?</legend>
          <div className="affiliate-channel-grid">
            {channels.map(([value, label]) => (
              <label className="affiliate-checkbox" key={value}>
                <input type="checkbox" checked={promotionChannels.includes(value)} onChange={() => toggleChannel(value)} />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="auth-field">
          <label htmlFor="affiliate-plan">How will you introduce Averidi to your audience?</label>
          <textarea className="input affiliate-textarea" id="affiliate-plan" name="promotionPlan" minLength={30} maxLength={2000} rows={6} value={promotionPlan} onChange={(event) => setPromotionPlan(event.target.value)} placeholder="Describe your audience, the type of content or recommendations you plan to share, and how Averidi fits." required />
          <p className="affiliate-help">{promotionPlan.length}/2,000 characters (minimum 30).</p>
        </div>

        <div className="affiliate-honeypot" aria-hidden="true">
          <label htmlFor="affiliate-company-website">Company website</label>
          <input id="affiliate-company-website" tabIndex={-1} autoComplete="off" value={companyWebsite} onChange={(event) => setCompanyWebsite(event.target.value)} />
        </div>

        <p className="affiliate-help">You are accepting program terms version {termsVersion}.</p>
        <label className="affiliate-terms-check">
          <input type="checkbox" checked={acceptTerms} onChange={(event) => setAcceptTerms(event.target.checked)} required />
          <span>I have read and agree to the <Link href="/affiliate/terms" target="_blank" rel="noopener noreferrer">Averidi Affiliate Program terms</Link>.</span>
        </label>

        {error && <div className="error auth-error" role="alert" aria-live="polite">{error}</div>}
        <button className="button auth-submit" type="submit" disabled={loading} aria-busy={loading}>{loading ? "Submitting application…" : "Submit application"}</button>
        <p className="affiliate-help affiliate-form-foot">Already applied? For help, contact <a href="mailto:support@averidi.com">support@averidi.com</a>.</p>
      </form>
    </main>
  );
}
