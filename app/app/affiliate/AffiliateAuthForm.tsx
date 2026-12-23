"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import styles from "./AffiliateAuthForm.module.css";

type Mode = "login" | "forgot" | "reset";
export default function AffiliateAuthForm({ mode, token = "" }: { mode: Mode; token?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      const action = mode === "login" ? "login" : mode === "forgot" ? "forgot-password" : "reset-password";
      if (mode === "reset") {
        if (password !== confirmPassword) throw new Error("The passwords do not match.");
      }
      const payload: Record<string, string> = {};
      if (mode === "login" || mode === "forgot") payload.email = email;
      if (mode === "login" || mode === "reset") payload.password = password;
      if (token) payload.token = token;
      const response = await fetch("/api/affiliate/auth/" + action, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to complete the request.");
      if (mode === "login" || mode === "reset") {
        router.push("/affiliate/dashboard");
        return;
      }
      setMessage(data.message || "If the affiliate account is eligible, an email will be sent shortly.");
      setEmail("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to complete the request.");
    } finally { setBusy(false); }
  }

  const titles: Record<Mode, string> = { login: "Affiliate sign in", forgot: "Recover your affiliate account", reset: "Choose a new password" };
  const descriptions: Record<Mode, string> = {
    login: "Sign in to your separate Averidi affiliate account.",
    forgot: "Enter your affiliate account email. If an account exists, we will send a password reset link.",
    reset: "Choose a new password for your affiliate account.",
  };
  return (
    <section className={styles.card}>
      <p className="eyebrow">AVERIDI AFFILIATE PORTAL</p>
      <h1>{titles[mode]}</h1>
      <p>{descriptions[mode]}</p>
      <form onSubmit={submit}>
        {(mode === "login" || mode === "forgot") && (
          <label>Email address<input type="email" required maxLength={254} autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        )}
        {(mode === "login" || mode === "reset") && (
          <label>{mode === "login" ? "Password" : "New password"}<input type="password" required minLength={mode === "login" ? 1 : 10} maxLength={128} autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} /></label>
        )}
        {mode === "reset" && (
          <label>Confirm new password<input type="password" required minLength={10} maxLength={128} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /></label>
        )}
        {error && <p className={styles.error} role="alert">{error}</p>}
        {message && <p className={styles.success} role="status">{message}</p>}
        <button className="button" type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : mode === "forgot" ? "Send recovery link" : "Reset password"}</button>
      </form>
      <nav className={styles.links}>
        {mode !== "login" && <Link href="/affiliate/login">Affiliate sign in</Link>}
        {mode !== "forgot" && <Link href="/affiliate/forgot-password">Forgot password?</Link>}
                <Link href="/affiliate">Affiliate program</Link>
      </nav>
    </section>
  );
}
