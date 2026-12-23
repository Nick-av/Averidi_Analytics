"use client";
import Link from "next/link";
import { FormEvent, useState } from "react";

type FormState={name:string;company:string;address:string;phone:string;email:string;reason:string};
const empty:FormState={name:"",company:"",address:"",phone:"",email:"",reason:""};

export default function ServiceProviderRequestForm(){
 const[form,setForm]=useState<FormState>(empty),[message,setMessage]=useState(""),[status,setStatus]=useState<"idle"|"success"|"error">("idle"),[submitting,setSubmitting]=useState(false);
 async function submit(event:FormEvent){event.preventDefault();if(submitting)return;setSubmitting(true);setMessage("");setStatus("idle");try{
  const response=await fetch("/api/support",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({requestType:"SERVICE_PROVIDER_INFORMATION",...form})}),data=await response.json();
  if(!response.ok)throw new Error(data.error||"Unable to send request.");
  setForm(empty);setMessage("Your request has been received. Averidi will provide the requested service provider information without delay.");setStatus("success");
 }catch(error){setMessage(error instanceof Error?error.message:"Unable to send request.");setStatus("error")}finally{setSubmitting(false)}}
 return <form onSubmit={submit} className="support-form">
  <label htmlFor="provider-name">Full name</label><input id="provider-name" className="input" required autoComplete="name" maxLength={120} value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/>
  <label htmlFor="provider-company">Company / organization</label><input id="provider-company" className="input" required autoComplete="organization" maxLength={160} value={form.company} onChange={e=>setForm({...form,company:e.target.value})}/>
  <label htmlFor="provider-address">Address</label><textarea id="provider-address" className="input" required rows={3} minLength={5} maxLength={500} value={form.address} onChange={e=>setForm({...form,address:e.target.value})}/>
  <label htmlFor="provider-phone">Phone number</label><input id="provider-phone" className="input" required type="tel" autoComplete="tel" minLength={5} maxLength={40} value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/>
  <label htmlFor="provider-email">Email address</label><input id="provider-email" className="input" required type="email" autoComplete="email" maxLength={254} value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/>
  <label htmlFor="provider-reason">Reason for request</label><textarea id="provider-reason" className="input" required rows={6} minLength={5} maxLength={3000} value={form.reason} onChange={e=>setForm({...form,reason:e.target.value})}/>
  <button className="button" type="submit" disabled={submitting}>{submitting?"Sending…":"Request Service Provider Information"}</button>
  <p className="muted">The information submitted through this form will be used to process and respond to your request and will be handled in accordance with the <Link href="/privacy">Averidi Privacy Policy</Link>.</p>
  {message&&<div className={status==="error"?"error":"success"} role={status==="error"?"alert":"status"} aria-live="polite">{message}</div>}
 </form>;
}
