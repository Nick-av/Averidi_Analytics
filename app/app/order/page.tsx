import Link from "next/link";
import OrderForm from "@/components/order/OrderForm";
import { BRAND } from "@/lib/brand";
import { orderCatalog } from "@/lib/orders/catalog";
import { parseOrderPreselection } from "@/lib/orders/preselection";
import { getSessionUser } from "@/lib/auth";

export default async function Page({searchParams}:{searchParams:Promise<{services?:string|string[]}>}) {
  const linked=parseOrderPreselection((await searchParams).services);
  const user = await getSessionUser();
  return <main className="transaction-shell">
    <header className="transaction-header"><Link href="/" className="brand">{BRAND.name}</Link><span>PROJECT ORDER</span></header>
    <section className="transaction-intro"><div><p className="eyebrow">BUILD YOUR PROJECT</p><h1>Select the services your project needs.</h1><p>Select services, share project details, and place your order.</p></div><div className="transaction-steps"><span className="active">01 Services</span><span>02 Project</span><span>03 Data &amp; details</span><span>04 Contact &amp; order</span></div></section>
    {linked.error&&<p className="field-error" role="alert">{linked.error}</p>}
    <OrderForm initialSelections={linked.selections} services={orderCatalog} initialCustomer={user ? { name:user.name, email:user.email, phone:user.phone ?? "" } : null}/>
  </main>;
}

