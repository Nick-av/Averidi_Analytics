"use client";
import Link from "next/link";
import {useEffect,useMemo,useState} from "react";
import AdminCreateOrder from "@/components/admin/AdminCreateOrder";

type OrderItem={id:string;serviceNameSnapshot:string;optionName?:string|null;billingType:string};type Order={id:string;number:number;price:number;currency:string;paymentStatus:string;workStatus:string;createdAt:string;user:{name:string;email:string};service:{name:string;category:string};items:OrderItem[];files:{id:string}[];deliverables:{id:string}[]};
type Customer={id:string;name:string;email:string};
type Service={id:string;slug:string;name:string;price:number;currency:string;active:boolean;orderQuestionnaire:string};

const ws=["DATA_REQUIRED","DATA_REVIEW","ANALYSIS","QUALITY_REVIEW","DELIVERED","COMPLETED","WAITING_FOR_CUSTOMER","REVISION_REQUESTED","ON_HOLD","CANCELLED"];
const ps=["ALL","UNPAID","PENDING","PAID","FAILED","REFUNDED","NOT_APPLICABLE"];
const label=(v:string)=>v.replaceAll("_"," ").toLowerCase().replace(/\b\w/g,x=>x.toUpperCase());
const workStatusLabel=(order:Pick<Order,"workStatus"|"files">)=>order.workStatus==="DATA_REQUIRED"&&order.files.length>0?"Data received — awaiting commencement":label(order.workStatus);
const money=(n:number,c:string)=>new Intl.NumberFormat("en-US",{style:"currency",currency:c||"USD",maximumFractionDigits:0}).format(n);
const date=(v:string)=>new Intl.DateTimeFormat("en-US",{month:"short",day:"numeric",year:"numeric"}).format(new Date(v));

export default function AdminOrders(){
 const[o,setO]=useState<Order[]>([]),[customers,setCustomers]=useState<Customer[]>([]),[services,setServices]=useState<Service[]>([]);
 const[q,setQ]=useState(""),[s,setS]=useState("ALL"),[p,setP]=useState("ALL"),[loading,setLoading]=useState(true),[error,setError]=useState(""),[created,setCreated]=useState("");

 async function load(){
   setLoading(true);setError("");
   try{
     const [or,cr,sr]=await Promise.all([
       fetch("/api/admin/orders",{credentials:"include",cache:"no-store"}),
       fetch("/api/admin/customers",{credentials:"include",cache:"no-store"}),
       fetch("/api/admin/services",{credentials:"include",cache:"no-store"})
     ]);
     const [od,cd,sd]=await Promise.all([or.json(),cr.json(),sr.json()]);
     if(!or.ok)throw Error(od.error||"Unable to load orders.");
     if(!cr.ok)throw Error(cd.error||"Unable to load customers.");
     if(!sr.ok)throw Error(sd.error||"Unable to load services.");
     setO(od);setCustomers(cd);setServices(sd.filter((x:Service)=>x.active));
   }catch(e){setError(e instanceof Error?e.message:"Unable to load orders.")}finally{setLoading(false)}
 }
 useEffect(()=>{const timer=window.setTimeout(()=>{void load()},0);return()=>window.clearTimeout(timer)},[]);

 const rows=useMemo(()=>o.filter(x=>{const z=q.trim().toLowerCase(),m=!z||String(x.number).includes(z)||x.user.name.toLowerCase().includes(z)||x.user.email.toLowerCase().includes(z)||(x.items.some(i=>(i.optionName||i.serviceNameSnapshot).toLowerCase().includes(z))||x.service.name.toLowerCase().includes(z));return m&&(s==="ALL"||x.workStatus===s)&&(p==="ALL"||x.paymentStatus===p)}),[o,q,s,p]);

 return <main className="admin-shell">
  <header className="admin-top"><div><p className="eyebrow">ADMIN / ORDERS</p><h1>Order operations</h1><p>Review projects, payment state, customer data, delivery and workflow status from one place.</p></div><div className="admin-top-actions"><Link className="button secondary" href="/admin">Admin home</Link><button className="button" onClick={load}>{loading?"Refreshing…":"Refresh"}</button></div></header>

  <AdminCreateOrder customers={customers} services={services} onCreated={async message=>{setCreated(message);if(message)await load()}} onError={setError}/>

  {created&&<div className="summary-note" role="status">{created}</div>}
  {error&&<div className="error admin-alert">{error} {error==="Unauthorized."&&<Link href="/admin/login">Sign in</Link>}</div>}
  <section className="admin-stat-grid"><div><span>Total orders</span><strong>{o.length}</strong></div><div><span>Active</span><strong>{o.filter(x=>!["COMPLETED","CANCELLED"].includes(x.workStatus)).length}</strong></div><div><span>Awaiting customer</span><strong>{o.filter(x=>x.workStatus==="WAITING_FOR_CUSTOMER").length}</strong></div><div><span>Payment outstanding</span><strong>{o.filter(x=>!["PAID","NOT_APPLICABLE"].includes(x.paymentStatus)).length}</strong></div></section>
  <section className="admin-toolbar"><input className="input" placeholder="Search order, customer, email or service…" value={q} onChange={e=>setQ(e.target.value)}/><select className="input" value={s} onChange={e=>setS(e.target.value)}><option value="ALL">All work statuses</option>{ws.map(x=><option key={x} value={x}>{label(x)}</option>)}</select><select className="input" value={p} onChange={e=>setP(e.target.value)}>{ps.map(x=><option key={x} value={x}>{x==="ALL"?"All payment statuses":label(x)}</option>)}</select></section>
  <section className="admin-orders-card"><div className="admin-table-head"><div><span className="eyebrow">PROJECT QUEUE</span><h2>{rows.length} order{rows.length===1?"":"s"}</h2></div><span>Newest first</span></div>{loading?<div className="admin-empty">Loading orders…</div>:rows.length===0?<div className="admin-empty"><h3>No matching orders</h3><p>Change the search or filters to view other orders.</p></div>:<div className="admin-order-table">{rows.map(x=><Link className="admin-order-row" href={"/admin/orders/"+x.id} key={x.id}><div className="admin-order-number"><b>#{x.number}</b><span>{date(x.createdAt)}</span></div><div className="admin-order-customer"><b>{x.user.name}</b><span>{x.user.email}</span></div><div className="admin-order-service"><b>{x.items.length?x.items.map(i=>i.optionName||i.serviceNameSnapshot).join(" + "):x.service.name}</b><span>{x.items.length?x.items.length+" selected item"+(x.items.length===1?"":"s"):x.service.category}</span></div><div className="admin-order-meta"><span className={"admin-pill "+x.paymentStatus.toLowerCase()}>{label(x.paymentStatus)}</span><span className={"admin-status "+x.workStatus.toLowerCase()}>{workStatusLabel(x)}</span></div><div className="admin-order-value"><b>{money(x.price,x.currency)}</b><span>{x.files.length} file{x.files.length===1?"":"s"} · {x.deliverables.length} deliverable{x.deliverables.length===1?"":"s"}</span></div><strong className="admin-arrow">→</strong></Link>)}</div>}</section>
 </main>
}
