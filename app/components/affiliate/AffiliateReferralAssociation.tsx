"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export default function AffiliateReferralAssociation() {
  const pathname = usePathname();

  useEffect(() => {
    void fetch("/api/affiliate/associate", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
    }).catch(() => {});
  }, [pathname]);

  return null;
}
