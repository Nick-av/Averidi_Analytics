"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import styles from "./AffiliateDashboard.module.css";

type CommissionAdjustment = { id: string; type: string; amountMinor: string; currency: string; currencyExponent: number; createdAt: string; reason: string | null };
type Commission = { id: string; productType: string; status: string; amountMinor: string; currency: string; currencyExponent: number; paidAt: string; availableAt: string; adjustmentNetMinor: string; adjustments: CommissionAdjustment[] };
type Payout = { id: string; periodStart: string; periodEnd: string; amountMinor: string; currency: string; currencyExponent: number; status: string; method: string; paypalTransactionId: string | null; paidAt: string | null; createdAt: string };
type CurrencyTotal = { currency: string; exponent: number; pending: string; available: string; paid: string; adjusted: string };
type MinimumPayout = { amountMinor: string; currency: string; exponent: number };
type ProductTotal = { productType: string; currency: string; exponent: number; pending: string; available: string; paid: string };
type Props = { affiliate: { status: string; termsVersion: string | null; currentTermsVersion: string; referralCode: string | null; paypalEmail: string | null; referralLink: string | null; clicks: number; referrals: number; convertedReferrals: number; dashboardReferrals: number; convertedDashboardReferrals: number; minimumPayout: MinimumPayout | null; totals: CurrencyTotal[]; productBreakdown: ProductTotal[]; commissions: Commission[]; commissionNextCursor: string | null; payouts: Payout[]; payoutNextCursor: string | null } };

function money(minor: string, currency: string, exponent: number) {
  try {
    const amount = BigInt(minor);
    const negative = amount < BigInt(0);
    const absolute = negative ? -amount : amount;
    const divisor = BigInt(10) ** BigInt(exponent);
    const whole = absolute / divisor;
    const fractionMinor = absolute % divisor;
    const fraction = exponent ? new Intl.NumberFormat(undefined, { useGrouping: false, minimumIntegerDigits: exponent, maximumFractionDigits: 0 }).format(fractionMinor) : "";
    const currencyParts = new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      minimumFractionDigits: exponent,
      maximumFractionDigits: exponent,
    }).formatToParts(negative ? -1 : 1);
    const wholeText = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(whole);
    return currencyParts.map((part) => {
      if (part.type === "integer") return wholeText;
      if (part.type === "fraction") return fraction;
      if (part.type === "group") return "";
      return part.value;
    }).join("");
  } catch {
    return currency + " " + minor;
  }
}
function date(value: string) { return new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric" }).format(new Date(value)); }
function label(value: string) { return value.toLowerCase().replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()); }

export default function AffiliateDashboard({ affiliate }: Props) {
  const router = useRouter();
  const [paypalEmail, setPaypalEmail] = useState(affiliate.paypalEmail ?? "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [acceptedTermsVersion, setAcceptedTermsVersion] = useState(affiliate.termsVersion);
  const [acceptingTerms, setAcceptingTerms] = useState(false);
  const [commissionRows, setCommissionRows] = useState(affiliate.commissions);
  const [commissionCursor, setCommissionCursor] = useState(affiliate.commissionNextCursor);
  const [commissionLoading, setCommissionLoading] = useState(false);
  const [payoutRows, setPayoutRows] = useState(affiliate.payouts);
  const [payoutCursor, setPayoutCursor] = useState(affiliate.payoutNextCursor);
  const [payoutLoading, setPayoutLoading] = useState(false);

  async function logout() {
    try {
      const response = await fetch("/api/affiliate/auth/logout", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: "{}" });
      if (!response.ok) throw new Error("Unable to sign out.");
      router.push("/affiliate/login");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to sign out.");
    }
  }

  async function acceptCurrentTerms() {
    setAcceptingTerms(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/affiliate/dashboard", {
        method: "PATCH", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acceptCurrentTerms: true }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to record terms acceptance.");
      setAcceptedTermsVersion(data.termsVersion);
      setMessage("The current affiliate program terms have been accepted.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to record terms acceptance.");
    } finally { setAcceptingTerms(false); }
  }

  async function copyLink() {
    if (!affiliate.referralLink) return;
    try { await navigator.clipboard.writeText(affiliate.referralLink); setCopied(true); window.setTimeout(() => setCopied(false), 1800); }
    catch { setError("Unable to copy the referral link. Please copy it manually."); }
  }

  async function loadMore(section: "commissions" | "payouts") {
    const cursor = section === "commissions" ? commissionCursor : payoutCursor;
    if (!cursor) return;
    if (section === "commissions") setCommissionLoading(true); else setPayoutLoading(true);
    setError("");
    try {
      const response = await fetch("/api/affiliate/dashboard?section=" + section + "&cursor=" + encodeURIComponent(cursor), { credentials: "include", cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load more history.");
      if (section === "commissions") {
        setCommissionRows((current) => [...current, ...(data.items as Commission[])]);
        setCommissionCursor(data.nextCursor ?? null);
      } else {
        setPayoutRows((current) => [...current, ...(data.items as Payout[])]);
        setPayoutCursor(data.nextCursor ?? null);
      }
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to load more history."); }
    finally { if (section === "commissions") setCommissionLoading(false); else setPayoutLoading(false); }
  }

  async function savePaypal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setMessage(""); setError("");
    try {
      const response = await fetch("/api/affiliate/dashboard", { method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paypalEmail }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to update PayPal details.");
      setPaypalEmail(data.paypalEmail); setMessage("PayPal payout email updated.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to update PayPal details."); }
    finally { setSaving(false); }
  }

  return (
    <div className={styles.dashboard}>
      <div style={{ display: "flex", justifyContent: "flex-end" }}><button type="button" className={styles.loadMore} onClick={() => void logout()}>Sign out</button></div>
      {acceptedTermsVersion !== affiliate.currentTermsVersion && (
        <section className={styles.statusBar} role="alert">
          <div><span>UPDATED PROGRAM TERMS</span><strong>Acceptance required</strong></div>
          <p>The affiliate program terms have been updated. Review the current version before continuing to use your referral link or earning new commissions.</p>
          <p><Link href="/affiliate/terms" target="_blank" rel="noopener noreferrer">Review affiliate program terms (version {affiliate.currentTermsVersion})</Link></p>
          <button className="button" type="button" disabled={acceptingTerms} onClick={() => void acceptCurrentTerms()}>{acceptingTerms ? "Recording acceptance…" : "I have read and accept the current terms"}</button>
        </section>
      )}
      <section className={styles.statusBar}>
        <div><span>ACCOUNT STATUS</span><strong>{label(affiliate.status)}</strong></div>
        <p>{affiliate.status === "APPROVED" ? (acceptedTermsVersion === affiliate.currentTermsVersion ? "Your referral link is active." : "Your referral link is paused until you accept the current program terms.") : affiliate.status === "PENDING" ? "Your application is being reviewed. Your referral link is not active until approval." : affiliate.status === "SUSPENDED" ? "Your affiliate account is suspended. Contact support for assistance." : "Your application was not approved. Contact support if you need clarification."}</p>
      </section>

      <section className={styles.metrics}>
        <article><span>Referral clicks</span><strong>{affiliate.clicks.toLocaleString()}</strong></article>
        <article><span>Website referrals</span><strong>{affiliate.referrals.toLocaleString()}</strong></article>
        <article><span>Dashboard referrals</span><strong>{affiliate.dashboardReferrals.toLocaleString()}</strong></article>
        <article><span>Converted website referrals</span><strong>{affiliate.convertedReferrals.toLocaleString()}</strong></article>
        <article><span>Dashboard subscribers</span><strong>{affiliate.convertedDashboardReferrals.toLocaleString()}</strong></article>
        <article><span>Website conversion</span><strong>{affiliate.referrals ? ((affiliate.convertedReferrals / affiliate.referrals) * 100).toFixed(1) + "%" : "—"}</strong></article>
        <article><span>Dashboard conversion</span><strong>{affiliate.dashboardReferrals ? ((affiliate.convertedDashboardReferrals / affiliate.dashboardReferrals) * 100).toFixed(1) + "%" : "—"}</strong></article>
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHead}><div><p className="eyebrow">YOUR REFERRAL LINK</p><h2>Share Averidi</h2></div><span className={styles.muted}>One link for both eligible offerings</span></div>
        {affiliate.referralLink && affiliate.status === "APPROVED" ? <div className={styles.linkRow}><input aria-label="Your affiliate referral link" readOnly value={affiliate.referralLink} /><button type="button" onClick={copyLink}>{copied ? "Copied" : "Copy link"}</button></div> : <p className={styles.muted}>Your referral link will be available here after your application is approved.</p>}
        {affiliate.status === "APPROVED" && affiliate.referralCode && <p className={styles.small}>Referral code: <strong>{affiliate.referralCode}</strong></p>}
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHead}><div><p className="eyebrow">COMMISSION SUMMARY</p><h2>Your earnings</h2></div><span className={styles.muted}>Amounts remain separated by currency</span></div>
        {affiliate.totals.length === 0 ? <p className={styles.muted}>Commission activity will appear here when eligible customer payments are recorded.</p> : <div className={styles.currencyGrid}>{affiliate.totals.map((total) => <article className={styles.currencyCard} key={total.currency + ":" + total.exponent}><h3>{total.currency}</h3><dl><div><dt>Pending / on hold</dt><dd>{money(total.pending, total.currency, total.exponent)}</dd></div><div><dt>Available commissions</dt><dd>{money(total.available, total.currency, total.exponent)}</dd></div><div><dt>Paid</dt><dd>{money(total.paid, total.currency, total.exponent)}</dd></div><div><dt>Net adjustments</dt><dd>{money(total.adjusted, total.currency, total.exponent)}</dd></div></dl></article>)}</div>}
        <div className={styles.productRates}><div><strong>Custom Dashboards</strong><span>10% on the first qualifying purchase</span>{affiliate.productBreakdown.filter((item) => item.productType === "CUSTOM_DASHBOARD").map((item) => <small key={item.currency + ":" + item.exponent}>{item.currency}: pending {money(item.pending, item.currency, item.exponent)} · available {money(item.available, item.currency, item.exponent)} · paid {money(item.paid, item.currency, item.exponent)}</small>)}</div><div><strong>Averidi Dashboard</strong><span>15% on eligible subscription payments during the first 12 months</span>{affiliate.productBreakdown.filter((item) => item.productType === "AVERIDI_DASHBOARD").map((item) => <small key={item.currency + ":" + item.exponent}>{item.currency}: pending {money(item.pending, item.currency, item.exponent)} · available {money(item.available, item.currency, item.exponent)} · paid {money(item.paid, item.currency, item.exponent)}</small>)}</div></div>
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHead}><div><p className="eyebrow">COMMISSION ACTIVITY</p><h2>Commission history</h2></div><span className={styles.muted}>50 records per page</span></div>
        {commissionRows.length === 0 ? <p className={styles.muted}>No commissions have been recorded yet.</p> : <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Product</th><th>Payment date</th><th>Commission</th><th>Status</th><th>Adjustments</th></tr></thead><tbody>{commissionRows.map((commission) => <tr key={commission.id}><td>{commission.productType === "CUSTOM_DASHBOARD" ? "Custom Dashboard" : "Averidi Dashboard"}</td><td>{date(commission.paidAt)}</td><td>{money(commission.amountMinor, commission.currency, commission.currencyExponent)}</td><td><span className={styles.pill}>{label(commission.status)}</span></td><td>{commission.adjustments.length === 0 ? "—" : <div>{commission.adjustments.map((adjustment) => <div key={adjustment.id}><strong>{label(adjustment.type)}</strong>: {money(adjustment.amountMinor, adjustment.currency, adjustment.currencyExponent)}<small>{date(adjustment.createdAt)}{adjustment.reason ? " · " + adjustment.reason : ""}</small></div>)}</div>}</td></tr>)}</tbody></table></div>}{commissionCursor && <button className={styles.loadMore} type="button" onClick={() => loadMore("commissions")} disabled={commissionLoading}>{commissionLoading ? "Loading…" : "Load older commissions"}</button>}
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHead}><div><p className="eyebrow">PAYOUT HISTORY</p><h2>Payments to you</h2></div><span className={styles.muted}>Monthly · PayPal</span></div>
        {payoutRows.length === 0 ? <p className={styles.muted}>Your payout history will appear here when a payout is prepared.</p> : <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Period</th><th>Amount</th><th>Status</th><th>Paid date</th><th>Reference</th></tr></thead><tbody>{payoutRows.map((payout) => <tr key={payout.id}><td>{date(payout.periodStart)} – {date(payout.periodEnd)}</td><td>{money(payout.amountMinor, payout.currency, payout.currencyExponent)}</td><td><span className={styles.pill}>{label(payout.status)}</span></td><td>{payout.paidAt ? date(payout.paidAt) : "—"}</td><td>{payout.paypalTransactionId || "—"}</td></tr>)}</tbody></table></div>}{payoutCursor && <button className={styles.loadMore} type="button" onClick={() => loadMore("payouts")} disabled={payoutLoading}>{payoutLoading ? "Loading…" : "Load older payouts"}</button>}
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHead}><div><p className="eyebrow">PAYOUT DETAILS</p><h2>PayPal account</h2></div></div>
        <form className={styles.paypalForm} onSubmit={savePaypal}><label htmlFor="affiliate-paypal-email">PayPal email address</label><div><input id="affiliate-paypal-email" type="email" required maxLength={254} autoComplete="email" autoCapitalize="none" spellCheck={false} value={paypalEmail} onChange={(event) => setPaypalEmail(event.target.value)} placeholder="payments@example.com" /><button type="submit" disabled={saving || affiliate.status === "REJECTED"}>{saving ? "Saving…" : "Save PayPal email"}</button></div><p className={styles.small}>Payouts are handled monthly. Program minimum payout: {affiliate.minimumPayout ? money(affiliate.minimumPayout.amountMinor, affiliate.minimumPayout.currency, affiliate.minimumPayout.exponent) + " " + affiliate.minimumPayout.currency : "Set by the program"}; balances are displayed separately by currency.</p>{message && <p className={styles.success} role="status">{message}</p>}{error && <p className={styles.error} role="alert">{error}</p>}</form>
      </section>
      <p className={styles.support}>Need help with your affiliate account? <Link href="mailto:support@averidi.com">Contact support@averidi.com</Link>.</p>
    </div>
  );
}
