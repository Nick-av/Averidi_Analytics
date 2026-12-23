"use client";
import { useState } from "react";

type Row={
  id:string;status:string;reason:string;
  paidAmountCents:number;policyPercentage:number;policyAmountCents:number;
  approvedAmountCents?:number|null;refundedAmountCents?:number|null;
  decisionReason?:string|null;exceptionReason?:string|null;providerRefundId?:string|null;
  createdAt:string;resolvedAt?:string|null;
  order:{id:string;number:number;currency:string;createdAt:string;workStatus:string;paymentStatus:string};
  user:{name:string;email:string};
};

const money=(cents:number,currency:string)=>currency+" "+(Math.max(0,cents)/100).toFixed(2);

export default function Refunds(){
  const[rows,setRows]=useState<Row[]>([]);
  const[m,setM]=useState("");
  const[amounts,setAmounts]=useState<Record<string,string>>({});
  const[exceptions,setExceptions]=useState<Record<string,string>>({});
  const[busy,setBusy]=useState("");

  async function load(){
    const r=await fetch("/api/admin/refunds",{credentials:"include"});
    const d=await r.json();
    r.ok?setRows(d):setM(d.error);
  }

  async function decide(row:Row,decision:"APPROVE"|"REJECT",override=false){
    let decisionReason="";
    if(decision==="REJECT"){
      decisionReason=window.prompt("Reason for rejecting this refund request:")?.trim()||"";
      if(!decisionReason)return;
    }
    const approvedAmount=override?Number(amounts[row.id]??""):undefined;
    const exceptionReason=override?(exceptions[row.id]??"").trim():"";
    if(override&&(approvedAmount===undefined||!Number.isFinite(approvedAmount)||approvedAmount<=0)){
      setM("Enter a valid exception refund amount.");
      return;
    }
    if(override&&!exceptionReason){
      setM("Record the exception reason before approving a different amount.");
      return;
    }
    const label=override
      ?money(Math.round((approvedAmount??0)*100),row.order.currency)+" as an exception"
      :money(row.policyAmountCents,row.order.currency)+" under the standard policy";
    if(decision==="APPROVE"&&!window.confirm("Approve "+label+" for order #"+row.order.number+"?"))return;

    setBusy(row.id);setM("");
    try{
      const r=await fetch("/api/admin/refunds",{
        method:"POST",credentials:"include",headers:{"content-type":"application/json"},
        body:JSON.stringify({id:row.id,decision,decisionReason,approvedAmount:override?approvedAmount:undefined,exceptionReason:override?exceptionReason:undefined}),
      });
      const d=await r.json();
      if(!r.ok)throw Error(d.error||"Unable to update refund.");
      setM(d.status==="PROCESSING"?"Refund approved and processing.":"Updated.");
      await load();
    }catch(e){
      setM(e instanceof Error?e.message:"Unable to update refund.");
    }finally{setBusy("")}
  }

  return <main className="shell"><div className="card">
    <h1>Cancellation &amp; refund requests</h1>
    <p className="muted">Standard one-time policy: 100% within 24 hours, 50% after 24 hours through 72 hours, normally no refund after 72 hours. Any different approved amount requires a documented exception.</p>
    
    <button className="button" onClick={load}>Load requests</button>
    {m&&<p>{m}</p>}
    {rows.map(x=><article className="card" key={x.id}>
      <div className="row"><span><b>Order #{x.order.number} · {x.user.name}</b><br/><span className="muted">{x.user.email}</span></span><b>{x.status}</b></div>
      <p><b>Customer reason:</b> {x.reason}</p>
      <div className="admin-grid">
        <div><span className="muted">Paid amount</span><p><b>{money(x.paidAmountCents,x.order.currency)}</b></p></div>
        <div><span className="muted">Policy at request time</span><p><b>{x.policyPercentage}% · {money(x.policyAmountCents,x.order.currency)}</b></p></div>
        <div><span className="muted">Requested</span><p>{new Date(x.createdAt).toLocaleString()}</p></div>
        <div><span className="muted">Order/payment</span><p>{x.order.workStatus} · {x.order.paymentStatus}</p></div>
      </div>
      {x.approvedAmountCents!=null&&<p><b>Approved amount:</b> {money(x.approvedAmountCents,x.order.currency)}</p>}
      {x.refundedAmountCents!=null&&<p><b>Refunded amount:</b> {money(x.refundedAmountCents,x.order.currency)}</p>}
      {x.decisionReason&&<p><b>Decision:</b> {x.decisionReason}</p>}
      {x.exceptionReason&&<p><b>Exception reason:</b> {x.exceptionReason}</p>}
      {x.providerRefundId&&<p className="muted">Stripe refund: {x.providerRefundId}</p>}
      {x.status==="REQUESTED"&&<>
        <div className="cta-row">
          {x.policyAmountCents>0&&<button className="button" disabled={busy===x.id} onClick={()=>decide(x,"APPROVE")}>Approve policy refund</button>}
          <button className="button secondary" disabled={busy===x.id} onClick={()=>decide(x,"REJECT")}>Reject refund</button>
        </div>
        <hr/>
        <p><b>Exception approval</b></p>
        <p className="muted">Use only for documented circumstances such as Averidi non-performance, duplicate/billing error, mandatory legal rights, or another exceptional case. The amount cannot exceed the remaining paid amount.</p>
        <div className="admin-grid">
          <label>Approved amount<input className="input" type="number" min="0.01" max={x.paidAmountCents/100} step="0.01" value={amounts[x.id]??""} onChange={e=>setAmounts({...amounts,[x.id]:e.target.value})}/></label>
          <label>Exception reason<textarea className="input" maxLength={2000} value={exceptions[x.id]??""} onChange={e=>setExceptions({...exceptions,[x.id]:e.target.value})}/></label>
        </div>
        <button className="button secondary" disabled={busy===x.id} onClick={()=>decide(x,"APPROVE",true)}>Approve exception amount</button>
      </>}
    </article>)}
  </div></main>;
}
