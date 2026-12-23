"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";

type Note={id:string;title:string;body:string;createdAt:string|Date;readAt:string|Date|null;orderId?:string|null};

export default function DashboardNotifications({initial}:{initial:Note[]}){
 const router=useRouter();
 const[notes,setNotes]=useState(initial),[busy,setBusy]=useState("");
 const unread=notes.filter(n=>!n.readAt).length;
 async function mark(id:string){
  if(busy)return;setBusy(id);
  try{
   const r=await fetch("/api/notifications",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({id})});
   if(!r.ok)return;
   const now=new Date().toISOString();
   setNotes(current=>current.map(n=>id==="all"||n.id===id?{...n,readAt:n.readAt||now}:n));
   router.refresh();
  }finally{setBusy("")}
 }
 return <div>
  <div className="portal-section-head"><div><p className="eyebrow">NOTIFICATIONS</p><h2>Latest updates</h2></div>{unread>0&&<button className="button secondary" type="button" disabled={Boolean(busy)} onClick={()=>void mark("all")}>{busy==="all"?"Updating…":"Mark all read"}</button>}</div>
  {!notes.length?<p className="muted">No notifications yet.</p>:<div className="portal-notes">{notes.map(n=><article className={"portal-note "+(!n.readAt?"unread":"")} key={n.id}><span>{n.readAt?"":"NEW"}</span><div><b>{n.title}</b><p>{n.body}</p><div className="portal-note-actions">{n.orderId&&<Link href={"/orders/"+n.orderId} onClick={()=>{if(!n.readAt)void mark(n.id)}}>Open project →</Link>}{!n.readAt&&<button type="button" disabled={Boolean(busy)} onClick={()=>void mark(n.id)}>{busy===n.id?"Updating…":"Mark read"}</button>}</div></div><small>{new Date(n.createdAt).toLocaleDateString()}</small></article>)}</div>}
 </div>
}