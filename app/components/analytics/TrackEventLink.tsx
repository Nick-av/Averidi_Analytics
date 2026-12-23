"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useCallback } from "react";

export default function TrackEventLink({
  href,
  event,
  metadata,
  className,
  children,
}: {
  href: string;
  event: string;
  metadata?: Record<string, string>;
  className?: string;
  children: ReactNode;
}) {
  const track = useCallback(() => {
    fetch("/api/analytics", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ event, path: location.pathname, metadata }),
      keepalive: true,
    }).catch(() => {});
  }, [event, metadata]);

  return (
    <Link href={href} className={className} onClick={track}>
      {children}
    </Link>
  );
}
