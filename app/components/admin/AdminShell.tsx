"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const groups = [
  { label: "Business", items: [["Overview", "/admin"], ["Orders", "/admin/orders"], ["Customers", "/admin/customers"], ["Leads", "/admin/leads"], ["Quotes", "/admin/quotes"], ["Support", "/admin/support"]] },
  { label: "Averidi Analyst", items: [["Analyst operations", "/admin/analyst"]] },
  { label: "Dashboard", items: [["Dashboard Admin", "/dashboard/app/admin"]] },
  { label: "Management", items: [["Services", "/admin/services"], ["Content", "/admin/content"], ["Portfolio", "/admin/portfolio"], ["Analytics", "/admin/analytics"]] },
  { label: "Affiliate program", items: [["Affiliates", "/admin/affiliates"], ["Affiliate payouts", "/admin/affiliate-payouts"]] },
  { label: "Finance & system", items: [["Refunds", "/admin/refunds"], ["Billing & readiness", "/admin/billing"]] },
] as const;

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [sessionValidated, setSessionValidated] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [signOutBusy, setSignOutBusy] = useState(false);
  const [signOutError, setSignOutError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/admin/session", { credentials: "include", cache: "no-store" })
      .then((response) => {
        if (!active) return;
        if (!response.ok) {
          router.replace("/admin/login");
          return;
        }
        setSessionValidated(true);
      })
      .catch(() => {
        if (active) router.replace("/admin/login");
      });
    return () => { active = false; };
  }, [router]);

  useEffect(() => {
    const syncUnread=(event:Event)=>{
      const detail=(event as CustomEvent<{unread?:number}>).detail;
      if(typeof detail?.unread==="number")setUnreadNotifications(detail.unread);
    };
    window.addEventListener("averidi:admin-notifications",syncUnread);
    return()=>window.removeEventListener("averidi:admin-notifications",syncUnread);
  },[]);

  useEffect(() => {
    if (pathname === "/admin/login" || !sessionValidated) return;
    let active = true;
    const refreshNotifications = async () => {
      try {
        const response = await fetch("/api/admin/notifications", { credentials: "include", cache: "no-store" });
        if (!response.ok || !active) return;
        const data = await response.json();
        if (active) setUnreadNotifications(Number(data.unread) || 0);
      } catch {}
    };
    void refreshNotifications();
    const interval = window.setInterval(() => { void refreshNotifications(); }, 30000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [pathname, sessionValidated]);

  async function signOut() {
    if (signOutBusy) return;
    setSignOutBusy(true);
    setSignOutError("");
    try {
      const response = await fetch("/api/admin/session", {
        method: "DELETE",
        credentials: "include",
      });
      if (!response.ok) throw new Error("Unable to sign out. Please try again.");
      router.replace("/admin/login");
      router.refresh();
    } catch {
      setSignOutError("Unable to sign out. Please try again.");
    } finally {
      setSignOutBusy(false);
    }
  }

  if (pathname === "/admin/login") return <>{children}</>;
  if (!sessionValidated) {
    return (
      <main className="admin-shell">
        <div className="admin-loading">Checking admin session…</div>
      </main>
    );
  }

  return (
    <div className="admin-app">
      <aside className="admin-sidebar">
        <div className="admin-sidebar-brand">
          <Link href="/admin">Averidi</Link>
          <span>ADMIN</span>
        </div>
        <nav>
          {groups.map((group) => (
            <section key={group.label}>
              <p>{group.label}</p>
              {group.items.map(([label, href]) => (
                <Link
                  key={href}
                  href={href}
                  className={pathname === href || (href !== "/admin" && pathname.startsWith(href + "/")) ? "active" : ""}
                >
                  <span>{label}</span>
                  {href === "/admin" && unreadNotifications > 0 && <strong className="admin-nav-badge" aria-label={unreadNotifications + " unread admin notifications"}>{unreadNotifications > 99 ? "99+" : unreadNotifications}</strong>}
                </Link>
              ))}
            </section>
          ))}
        </nav>
        {signOutError && <p className="error" role="alert">{signOutError}</p>}
        <button className="admin-signout" type="button" onClick={signOut} disabled={signOutBusy}>
          {signOutBusy ? "Signing out…" : "Sign out"}
        </button>
      </aside>
      <div className="admin-app-main">{children}</div>
    </div>
  );
}
