import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { db } from "@/lib/db/prisma";

const money=(amount:number,currency:string)=>new Intl.NumberFormat("en-US",{style:"currency",currency:currency.toUpperCase()}).format(amount);
const date=(value:Date)=>new Intl.DateTimeFormat("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"}).format(value);
const status=(value:string)=>value.replaceAll("_"," ").toLowerCase().replace(/\b\w/g,x=>x.toUpperCase());

export default async function Invoices(){
  const user=await getSessionUser();
  if(!user)return <main className="shell"><div className="card"><h1>Sign in required</h1></div></main>;
  const rows=await db.invoice.findMany({where:{userId:user.id},include:{order:{select:{id:true,number:true}},quote:{select:{number:true,title:true}}},orderBy:{issuedAt:"desc"}});
  return <main className="shell commercial-page">
    <header className="commercial-head"><div><p className="eyebrow">COMMERCIAL</p><h1>Invoices & payments</h1><p>Review invoice status and the project or quote associated with each charge.</p></div></header>
    {!rows.length?<div className="portal-empty"><h2>No invoices yet</h2><p>Invoices will appear here when they are issued for your account.</p></div>:
    <div className="commercial-list">{rows.map(invoice=><article className="commercial-card" key={invoice.id}>
      <div className="commercial-card-main">
        <div className="commercial-card-top"><span>Invoice {invoice.number}</span><span className={"commercial-status status-"+invoice.status.toLowerCase()}>{status(invoice.status)}</span></div>
        <h2>{money(invoice.amount,invoice.currency)}</h2>
        <div className="commercial-meta"><span><small>Issued</small><b>{date(invoice.issuedAt)}</b></span>{invoice.dueAt&&<span><small>Due</small><b>{date(invoice.dueAt)}</b></span>}{invoice.paidAt&&<span><small>Paid</small><b>{date(invoice.paidAt)}</b></span>}</div>
        {invoice.quote&&<p className="commercial-service">Quote #{invoice.quote.number} · {invoice.quote.title}</p>}
      </div>
      <div className="commercial-actions">{invoice.order?<Link className="button secondary" href={"/orders/"+invoice.order.id}>Open project #{invoice.order.number}</Link>:<span className="muted">No project action is required from this invoice.</span>}</div>
    </article>)}</div>}
  </main>;
}
