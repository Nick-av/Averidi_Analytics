"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
export default function AffiliateRegistrationStart() {
 const [email,setEmail]=useState(""),[message,setMessage]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();setBusy(true);setError("");setMessage("");try{
  const response=await fetch("/api/affiliate/registration/request",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email})});
  const data=await response.json();if(!response.ok)throw new Error(data.error||"Unable to send the verification email.");
  setMessage(data.message||"Check your inbox for a verification link.");setEmail("");
 }catch(reason){setError(reason instanceof Error?reason.message:"Unable to send the verification email.");}finally{setBusy(false);}}
 return <main className="shell auth-shell"><form className="card auth-card affiliate-form-card" onSubmit={submit}>
  <p className="eyebrow">AVERIDI AFFILIATE PROGRAM</p><h1>Start your affiliate application.</h1>
  <p className="auth-intro">Enter your email address. We’ll send you a verification link before you complete your application.</p>
  <div className="auth-field"><label htmlFor="affiliate-registration-email">Email address</label><input className="input" id="affiliate-registration-email" type="email" autoComplete="email" maxLength={254} required value={email} onChange={e=>setEmail(e.target.value)}/></div>
  {error&&<div className="error auth-error" role="alert">{error}</div>}{message&&<p role="status" className="affiliate-help">{message}</p>}
  <button className="button auth-submit" type="submit" disabled={busy}>{busy?"Sending…":"Send verification link"}</button>
  <p className="affiliate-help affiliate-form-foot">Already have an affiliate account? <Link href="/affiliate/login">Sign in</Link>.</p>
 </form></main>;
}