import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { db } from "@/lib/db/prisma";

const money=(amount:number,currency:string)=>new Intl.NumberFormat("en-US",{style:"currency",currency:currency.toUpperCase()}).format(amount);
const date=(value:Date)=>new Intl.DateTimeFormat("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"}).format(value);
const status=(value:string)=>value.replaceAll("_"," ").toLowerCase().replace(/\b\w/g,x=>x.toUpperCase());

export default async function Quotes(){
  const user=await getSessionUser();
  if(!user)return <main className="shell"><div className="card"><h1>Sign in required</h1></div></main>;
  const rows=await db.quote.findMany({where:{userId:user.id},include:{service:true},orderBy:{createdAt:"desc"}});
  return <main className="shell commercial-page">
    <header className="commercial-head">
      <div><p className="eyebrow">COMMERCIAL</p><h1>Quotes</h1><p>Review proposals from Averidi and accept a quote when you are ready to start the project.</p></div>
      <Link className="button secondary" href="/services">Explore services</Link>
    </header>
    {!rows.length?<div className="portal-empty"><h2>No quotes yet</h2><p>Quotes prepared for your account will appear here.</p><Link href="/services">Explore Averidi services →</Link></div>:
    <div className="commercial-list">{rows.map(q=>{
      const expired=Boolean(q.validUntil&&q.validUntil<new Date());
      const canAccept=q.status==="SENT"&&!expired;
      return <article className="commercial-card" key={q.id}>
        <div className="commercial-card-main">
          <div className="commercial-card-top"><span>Quote #{q.number}</span><span className={"commercial-status status-"+q.status.toLowerCase()}>{expired&&q.status==="SENT"?"Expired":status(q.status)}</span></div>
          <h2>{q.title}</h2>
          {q.service&&<p className="commercial-service">{q.service.name}</p>}
          {q.description&&<p>{q.description}</p>}
          <div className="commercial-meta"><span><small>Amount</small><b>{money((q.amountCents??q.amount*100)/100,q.currency)}</b></span><span><small>Prepared</small><b>{date(q.createdAt)}</b></span>{q.validUntil&&<span><small>Valid until</small><b>{date(q.validUntil)}</b></span>}</div>
        </div>
        <div className="commercial-actions">
          {canAccept&&<form action={"/api/quotes/"+q.id+"/accept"} method="post"><button className="button" type="submit">Accept quote</button></form>}
          {expired&&q.status==="SENT"&&<p className="muted">This quote has expired. Contact Averidi if you need an updated proposal.</p>}
          {q.status==="ACCEPTED"&&<p className="commercial-confirmation">Accepted{q.acceptedAt?" "+date(q.acceptedAt):""}. Your project has been created.</p>}
        </div>
      </article>})}</div>}
  </main>;
}
