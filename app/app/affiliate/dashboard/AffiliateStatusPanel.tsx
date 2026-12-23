"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function AffiliateStatusPanel({
  name, status, reviewNote, termsVersion, currentTermsVersion,
}: {
  name: string;
  status: string;
  reviewNote: string | null;
  termsVersion: string | null;
  currentTermsVersion: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [acceptedVersion, setAcceptedVersion] = useState(termsVersion);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  async function signOut() {
    setBusy(true);
    try {
      const response = await fetch("/api/affiliate/auth/logout", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: "{}" });
      if (response.ok) router.push("/affiliate/login");
    } finally { setBusy(false); }
  }
  async function acceptTerms() {
    setAccepting(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/affiliate/dashboard", {
        method: "PATCH", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acceptCurrentTerms: true }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to record terms acceptance.");
      setAcceptedVersion(data.termsVersion);
      setMessage("The current affiliate program terms have been accepted.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to record terms acceptance.");
    } finally { setAccepting(false); }
  }
  const messageText = status === "PENDING"
    ? "Your application has been received and is awaiting manual review. You can sign in here at any time to check its status. We will email you when a decision has been made."
    : status === "REJECTED"
      ? "Your application was not approved. If you have questions about the decision, contact support@averidi.com."
      : "Your affiliate account is currently suspended. Contact support@averidi.com if you need assistance.";
  const termsNeedAcceptance = status !== "REJECTED" && acceptedVersion !== currentTermsVersion;
  return <main className="portal-shell"><section className="card auth-card">
    <p className="eyebrow">AFFILIATE PARTNER PORTAL</p><h1>Welcome, {name}.</h1>
    <p className="muted">ACCOUNT STATUS</p><h2>{status}</h2><p>{messageText}</p>
    {status === "REJECTED" && reviewNote && <p>Review note: {reviewNote}</p>}
    {termsNeedAcceptance && <section className="statusBar">
      <h3>Updated affiliate programme terms</h3>
      <p>Please review and accept the current terms before your application can be approved or your account reinstated.</p>
      <p><Link href="/affiliate/terms" target="_blank" rel="noopener noreferrer">Review current affiliate programme terms (version {currentTermsVersion})</Link></p>
      <button className="button" type="button" disabled={accepting} onClick={() => void acceptTerms()}>{accepting ? "Recording acceptance…" : "I have read and accept the current terms"}</button>
    </section>}
    {error && <p className="error auth-error" role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    <div className="cta-row"><Link className="button secondary" href="/affiliate">Program information</Link><button className="button" type="button" disabled={busy} onClick={() => void signOut()}>{busy ? "Signing out…" : "Sign out"}</button></div>
  </section></main>;
}
