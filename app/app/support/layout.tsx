import type { Metadata } from "next";
import { getSessionContext } from "@/lib/auth";
import { db } from "@/lib/db/prisma";
import AccountPortalShell from "@/components/account/AccountPortalShell";

export const metadata: Metadata = { title: "Support", robots: { index: false, follow: false } };

export default async function Layout({children}:{children:React.ReactNode}){
  const context = await getSessionContext();
  const user=context?.user;
  if (!user) return children;
  const unread = await db.notification.count({ where: { userId: user.id, readAt: null } });
  return <AccountPortalShell unread={unread} impersonating={context?.impersonating===true} customerName={user.name}>{children}</AccountPortalShell>;
}
