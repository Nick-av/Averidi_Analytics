import { redirect } from "next/navigation";
export default async function AffiliateActivatePage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const params = await searchParams;
  if (typeof params.token === "string" && /^[a-f0-9]{64}$/.test(params.token)) {
    redirect("/affiliate/verify-email?existing=1&token=" + encodeURIComponent(params.token));
  }
  redirect("/affiliate/apply");
}
