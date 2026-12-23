import type { Metadata } from "next";
import AffiliateAuthForm from "../AffiliateAuthForm";
export const metadata: Metadata = { title: "Reset Affiliate Password", robots: { index: false, follow: false } };
export default async function AffiliateResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const params = await searchParams;
  return <main className="portal-shell"><AffiliateAuthForm mode="reset" token={typeof params.token === "string" ? params.token : ""} /></main>;
}
