import type { Metadata } from "next";
import AffiliateAuthForm from "../AffiliateAuthForm";
export const metadata: Metadata = { title: "Affiliate Sign In", robots: { index: false, follow: false } };
export default function AffiliateLoginPage() { return <main className="portal-shell"><AffiliateAuthForm mode="login" /></main>; }
