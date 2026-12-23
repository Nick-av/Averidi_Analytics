"use client";
import{useState}from"react";
export default function Quotes(){
  const[rows,setRows]=useState<any[]>([]),[e,setE]=useState(""),[saving,setSaving]=useState<string|null>(null);
  async function load(){
    const r=await fetch("/api/admin/quotes",{credentials:"include",cache:"no-store"});
    const d=await r.json();
    r.ok?setRows(d):setE(d.error);
  }
  async function save(q:any){
    setSaving(q.id);setE("");
    try{
      const r=await fetch("/api/admin/quotes",{method:"PATCH",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({quoteId:q.id,affiliateProductType:q.affiliateProductType??null})});
      const d=await r.json();
      if(!r.ok)setE(d.error||"Unable to save quote classification.");
    }catch{setE("Unable to save quote classification. Please try again.");}
    finally{setSaving(null);}
  }
  function change(id:string,value:string){
    setRows((current)=>current.map((q)=>q.id===id?{...q,affiliateProductType:value||null}:q));
  }
  return <main className="shell"><div className="card"><h1>Custom quotes</h1><button className="button secondary" onClick={load}>Load quotes</button>{e&&<p className="error">{e}</p>}{rows.map(q=><div className="row" key={q.id}><span><b>Quote #{q.number}</b> · {q.title}<br/><span className="muted">{q.currency||"USD"} {q.amount} · {q.status}</span><br/><label>Affiliate product classification <select className="input" value={q.affiliateProductType??""} disabled={!["DRAFT","SENT"].includes(q.status)||saving===q.id} onChange={ev=>change(q.id,ev.target.value)}><option value="">Not eligible</option><option value="CUSTOM_DASHBOARD">Custom Dashboard</option></select></label><button className="button secondary" type="button" disabled={!["DRAFT","SENT"].includes(q.status)||saving===q.id} onClick={()=>save(q)}>{saving===q.id?"Saving…":"Save classification"}</button></span></div>)}</div></main>
}