import type { Metadata } from "next";
import AffiliateAuthForm from "../AffiliateAuthForm";
export const metadata: Metadata = { title: "Affiliate Account Recovery", robots: { index: false, follow: false } };
export default function AffiliateForgotPasswordPage() { return <main className="portal-shell"><AffiliateAuthForm mode="forgot" /></main>; }
