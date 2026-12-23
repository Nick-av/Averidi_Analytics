"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

function sourceGroup(referrer: string, utmSource: string | null) {
  const value = (utmSource || referrer).toLowerCase();
  if (value.includes("chatgpt.com") || value.includes("openai.com")) return "ai:chatgpt";
  if (value.includes("perplexity.ai")) return "ai:perplexity";
  if (value.includes("copilot.microsoft.com")) return "ai:copilot";
  if (value.includes("bing.com")) return "search:bing";
  if (value.includes("google.")) return "search:google";
  return value ? "referral:other" : "direct";
}

export default function PageView() {
  const pathname=usePathname();
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const referrer = document.referrer || "";
    const entry=!sessionStorage.getItem("averidi_pageview_started");
    sessionStorage.setItem("averidi_pageview_started","1");
    const metadata = {
      referrer: referrer.slice(0, 1000) || null,
      utmSource: params.get("utm_source"),
      utmMedium: params.get("utm_medium"),
      utmCampaign: params.get("utm_campaign"),
      sourceGroup: sourceGroup(referrer, params.get("utm_source")),
      entry,
    };
    fetch("/api/analytics", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ event: "PAGE_VIEW", path: pathname, metadata }),
      keepalive:true,
    }).catch(() => {});
  }, [pathname]);
  return null;
}
