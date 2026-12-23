"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

type Cycle={
  id:string;periodStart:string;periodEnd:string;status:string;dataReceivedAt?:string|null;waitingForCustomerAt?:string|null;
  deliveredAt?:string|null;serviceIssueAt?:string|null;serviceIssueReason?:string|null;resolutionType?:string|null;
  resolutionNote?:string|null;resolutionRecordedAt?:string|null;resolutionCompletedAt?:string|null;notes?:string|null;files:{id:string;name:string;size:number;mimeType:string;version:number;createdAt:string}[];
};
type Subscription={
  id:string;status:string;amount:number;amountCents?:number|null;currency:string;currentPeriodStart?:string|null;currentPeriodEnd?:string|null;
  cancelAtPeriodEnd:boolean;cancelRequestedAt?:string|null;cancelEffectiveAt?:string|null;cancelledAt?:string|null;
  service:{name:string;slug:string};orderItem?:{orderId:string;serviceNameSnapshot:string;optionName?:string|null}|null;cycles:Cycle[];
};
const dateOnly=(v:string)=>new Intl.DateTimeFormat("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"}).format(new Date(v));
const label=(v:string)=>v.replaceAll("_"," ").toLowerCase().replace(/\b\w/g,x=>x.toUpperCase());

export default function Subs(){
  const[rows,setRows]=useState<Subscription[]>([]);
  const[m,setM]=useState("");
  const[busy,setBusy]=useState("");

  async function load(){
    const r=await fetch("/api/account/subscriptions",{cache:"no-store"});
    const d=await r.json();
    if(r.ok)setRows(d);else setM(d.error||"Unable to load subscriptions.");
  }
  useEffect(()=>{const timer=window.setTimeout(()=>{void load()},0);return()=>window.clearTimeout(timer)},[]);

  async function uploadCycle(e:React.FormEvent<HTMLFormElement>,cycleId:string){
    e.preventDefault();setBusy(cycleId);setM("");
    try{
      const form=new FormData(e.currentTarget);
      const r=await fetch("/api/monthly-cycles/"+cycleId+"/files",{method:"POST",body:form});
      const d=await r.json();
      if(!r.ok)throw Error(d.error||"Unable to upload cycle data.");
      setM("Monthly cycle data uploaded.");
      e.currentTarget.reset();
      await load();
    }catch(error){setM(error instanceof Error?error.message:"Unable to upload cycle data.")}
    finally{setBusy("")}
  }

  async function cancel(subscription:Subscription){
    const end=subscription.currentPeriodEnd?dateOnly(subscription.currentPeriodEnd):"the end of the current paid billing period";
    if(!window.confirm("Schedule cancellation for "+end+"? The current paid period is normally non-refundable and is not prorated."))return;
    setBusy(subscription.id);setM("");
    try{
      const r=await fetch("/api/subscriptions/"+subscription.id+"/cancel",{method:"POST",headers:{"content-type":"application/json"},body:"{}"});
      const d=await r.json();
      if(!r.ok)throw Error(d.error||"Unable to schedule cancellation.");
      setM("Cancellation scheduled. "+subscription.service.name+" remains available through the current paid billing period.");
      await load();
    }catch(e){setM(e instanceof Error?e.message:"Unable to schedule cancellation.")}
    finally{setBusy("")}
  }

  return <main className="shell commercial-page">
    <header className="commercial-head"><div><p className="eyebrow">COMMERCIAL</p><h1>Subscriptions</h1><p>Manage Averidi recurring products independently. Averidi Analyst is software; Monthly Analytics is the separate human-led recurring service.</p></div></header>
    {m&&<div className="summary-note" role="status" aria-live="polite">{m}</div>}
    {!rows.length&&<div className="portal-empty"><h2>No subscription history yet</h2><p>Averidi Analyst can be subscribed to directly from its workspace. Monthly Analytics is ordered separately as a recurring professional service.</p></div>}
    <div className="commercial-subscriptions">{rows.map(s=><section className="commercial-card subscription-card" key={s.id}>
      <div className="commercial-card-top"><div><span>SUBSCRIPTION</span><h2>{s.service.name}</h2></div><span className={"commercial-status status-"+s.status.toLowerCase()}>{label(s.status)}</span></div>
      <div className="subscription-summary"><span><small>Price</small><b>{s.currency} {((s.amountCents??s.amount*100)/100).toFixed(2)}/month</b></span>{s.currentPeriodStart&&s.currentPeriodEnd&&<span><small>Current paid period</small><b>{dateOnly(s.currentPeriodStart)} – {dateOnly(s.currentPeriodEnd)}</b></span>}{s.cancelAtPeriodEnd&&s.cancelEffectiveAt&&<span><small>Ends</small><b>{dateOnly(s.cancelEffectiveAt)}</b></span>}</div>
      <div className="subscription-actions">{s.orderItem&&<Link className="button secondary" href={"/orders/"+s.orderItem.orderId}>Open project workspace</Link>}{s.service.slug==="averidi-analyst"&&["ACTIVE","CANCELLATION_SCHEDULED"].includes(s.status)&&<><Link className="button" href="/account/analyst">Open Averidi Analyst</Link><Link className="button secondary" href="/account/analyst/overview">Overview</Link><Link className="button secondary" href="/account/analyst/insights">Insights & alerts</Link><Link className="button secondary" href="/account/analyst/advanced">Advanced</Link></>}{s.service.slug==="monthly-analytics"&&<Link className="button secondary" href="/services/monthly-analytics">View service</Link>}</div>
      {s.cancelAtPeriodEnd&&s.cancelEffectiveAt&&<div className="summary-note"><b>Cancellation scheduled</b><p>Your subscription is scheduled to end on {dateOnly(s.cancelEffectiveAt)}, at the close of the current paid billing period. The current period remains active and is normally non-refundable and is not prorated. No further monthly charge should be created after cancellation takes effect.</p></div>}
      {s.status==="CANCELLED"&&<div className="summary-note"><b>Subscription ended</b><p>{s.cancelledAt?"Ended "+dateOnly(s.cancelledAt)+". ":""}No future monthly billing is due for this subscription.</p></div>}
      {s.status==="PAST_DUE"&&<div className="summary-note"><b>Payment needs attention</b><p>The payment provider could not complete the current monthly charge. The subscription remains marked past due until the payment issue is resolved.</p></div>}
      {["ACTIVE","PAST_DUE"].includes(s.status)&&!s.cancelAtPeriodEnd&&<div className="subscription-management"><button className="button secondary" type="button" disabled={busy===s.id} onClick={()=>cancel(s)}>{busy===s.id?"Scheduling…":"Cancel at end of paid period"}</button></div>}
      {s.service.slug==="monthly-analytics"&&<><h2>Monthly cycles</h2>
      {!s.cycles.length&&<p className="muted">No paid cycle has been recorded yet.</p>}
      {s.cycles.map(c=><div className="card" key={c.id}>
        <div className="row"><span><b>{dateOnly(c.periodStart)} – {dateOnly(c.periodEnd)}</b><br/><small>{label(c.status)}</small></span>{c.deliveredAt&&<span>Delivered {dateOnly(c.deliveredAt)}</span>}</div>
        {c.status==="WAITING_FOR_CUSTOMER"&&<div className="summary-note"><b>Waiting for your data or information</b><p>{c.notes||"Averidi needs additional customer information before this cycle can continue."}</p></div>}
        {c.status==="SERVICE_ISSUE"&&<div className="summary-note"><b>Averidi service issue</b><p>{c.serviceIssueReason||"An issue affecting this cycle is being reviewed case by case."}</p>{c.resolutionRecordedAt&&c.resolutionNote&&<p><b>{c.resolutionCompletedAt?"Resolution completed":"Resolution recorded"}:</b> {c.resolutionNote}</p>}</div>}
        {c.files.map(file=><p key={file.id}><a href={"/api/monthly-cycles/"+c.id+"/deliverables/"+file.id}>Download v{file.version} · {file.name} ↗</a></p>)}
        {!c.deliveredAt&&c.status!=="SERVICE_ISSUE"&&<form onSubmit={e=>uploadCycle(e,c.id)}><label className="field">Cycle data files<input type="file" name="files" multiple required accept=".csv,.xlsx,.xls,.json,.txt,.pdf"/></label><button className="button" type="submit" disabled={busy===c.id}>{busy===c.id?"Uploading…":"Upload cycle data"}</button></form>}
      </div>)}</>}
    </section>)}</div>
  </main>;
}
