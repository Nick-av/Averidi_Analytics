import type { Metadata } from "next";
import { getSessionContext } from "@/lib/auth";
import { db } from "@/lib/db/prisma";
import AccountPortalShell from "@/components/account/AccountPortalShell";

export const metadata: Metadata = {
  title: { default: "Account", template: "%s | Averidi" },
  robots: { index: false, follow: false },
};

export default async function AccountLayout({children}:{children:React.ReactNode}){
  const context = await getSessionContext();
  const user=context?.user;
  if (!user) return children;
  const unread = await db.message.count({ where: { order: { userId: user.id }, senderRole: "ADMIN", customerReadAt: null } });
  return <AccountPortalShell unread={unread} impersonating={context?.impersonating===true} customerName={user.name}>{children}</AccountPortalShell>;
}
