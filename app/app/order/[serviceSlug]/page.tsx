import Link from "next/link";
import {notFound} from "next/navigation";
import OrderForm from "@/components/order/OrderForm";
import {BRAND} from "@/lib/brand";
import {orderCatalog} from "@/lib/orders/catalog";
import {getSessionUser} from "@/lib/auth";

export default async function Page({params,searchParams}:{params:Promise<{serviceSlug:string}>;searchParams:Promise<{option?:string}>}){
 const{serviceSlug}=await params;
 const{option}=await searchParams;
 const user=await getSessionUser();
 if(!orderCatalog.some(service=>service.slug===serviceSlug))notFound();
 return <main className="transaction-shell">
  <header className="transaction-header"><Link href="/" className="brand">{BRAND.name}</Link><span>PROJECT ORDER</span></header>
  <section className="transaction-intro"><div><p className="eyebrow">BUILD YOUR PROJECT</p><h1>Select the work your project needs.</h1><p>Choose the services needed for this project. Any specific option you chose earlier is preselected.</p></div><div className="transaction-steps"><span className="active">01 Services</span><span>02 Project</span><span>03 Data &amp; details</span><span>04 Contact &amp; order</span></div></section>
  <OrderForm services={orderCatalog} initialServiceSlug={serviceSlug} initialServiceOption={option} initialCustomer={user?{name:user.name,email:user.email,phone:user.phone??""}:null}/>
 </main>;
}
