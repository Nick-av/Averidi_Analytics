"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import SignOut from "@/components/account/SignOut";

const nav = [
  ["Dashboard", "/account"],
  ["Orders", "/account/orders"],
  ["Files", "/account/files"],
  ["Deliverables", "/account/deliverables"],
  ["Messages", "/account/messages"],
  ["Invoices & Payments", "/account/invoices"],
  ["Quotes", "/account/quotes"],
  ["Subscriptions", "/account/subscriptions"],
  ["Averidi Analyst", "/account/analyst"],
  ["Profile & Company", "/account/profile"],
  ["Support", "/support"],
] as const;

const authRoutes = new Set(["/account/login", "/account/signup", "/account/forgot-password", "/account/reset-password", "/account/verify"]);

function isActive(pathname: string, href: string) {
  if (href === "/account") return pathname === "/account";
  if (href === "/account/analyst") return pathname === href || pathname.startsWith("/account/analyst/");
  if (href === "/account/orders" && pathname.startsWith("/orders/")) return true;
  return pathname === href || pathname.startsWith(href + "/");
}

export default function AccountPortalShell({ children, unread = 0, impersonating = false, customerName = "" }: { children: React.ReactNode; unread?: number; impersonating?: boolean; customerName?: string }) {
  const pathname = usePathname();
  if (authRoutes.has(pathname)) return <>{children}</>;

  return <div className="portal-shell">
    {impersonating&&<div className="portal-impersonation" role="status"><strong>Viewing as {customerName}</strong><SignOut impersonating className="button secondary"/></div>}
    <header className="portal-header">
      <div><Link className="brand" href="/">Averidi</Link><span>Customer portal</span></div>
      <SignOut impersonating={impersonating}/>
    </header>
    <div className="portal-layout">
      <aside aria-label="Account navigation">
        <nav className="portal-nav" aria-label="Customer account">
          <p className="eyebrow">ACCOUNT</p>
          {nav.map(([label, href]) => {
            const active = isActive(pathname, href);
            return <Link href={href} key={href} className={active ? "active" : undefined} aria-current={active ? "page" : undefined}><span>{label}</span>{href === "/account/messages" && unread > 0 && <strong className="portal-message-badge" aria-label={unread + " unread message" + (unread === 1 ? "" : "s")}>{unread > 99 ? "99+" : unread}</strong>}</Link>;
          })}
        </nav>
      </aside>
      <section className="portal-main">{children}</section>
    </div>
  </div>;
}
