"use client";
import { useState,type FormEvent } from "react";
import { useRouter } from "next/navigation";
export default function AffiliateEmailVerificationForm({token,existingAccount}:{token:string;existingAccount:boolean}){
 const router=useRouter();const [password,setPassword]=useState(""),[confirmPassword,setConfirmPassword]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();setError("");if(password!==confirmPassword){setError("The passwords do not match.");return;}setBusy(true);try{
  const response=await fetch("/api/affiliate/registration/verify",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({token,password,existingAccount})});
  const data=await response.json();if(!response.ok)throw new Error(data.error||"Unable to verify your email address.");router.push(existingAccount?"/affiliate/dashboard":"/affiliate/apply");router.refresh();
 }catch(reason){setError(reason instanceof Error?reason.message:"Unable to verify your email address.");}finally{setBusy(false);}}
 return <main className="portal-shell"><section className="card auth-card"><p className="eyebrow">AVERIDI AFFILIATE PROGRAM</p><h1>Verify your email and set a password.</h1>
  <p className="auth-intro">Create the password for your separate affiliate account to continue. If you already submitted an application, you will be taken to its status page.</p>
  <form onSubmit={submit}><div className="auth-field"><label htmlFor="affiliate-new-password">Password</label><input className="input" id="affiliate-new-password" name="new-password" type="password" autoComplete="new-password" minLength={10} maxLength={128} required value={password} onChange={e=>setPassword(e.target.value)}/></div>
  <div className="auth-field"><label htmlFor="affiliate-confirm-password">Confirm password</label><input className="input" id="affiliate-confirm-password" name="confirm-password" type="password" autoComplete="new-password" minLength={10} maxLength={128} required value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)}/></div>
  {error&&<div className="error auth-error" role="alert">{error}</div>}<button className="button auth-submit" type="submit" disabled={busy||!token}>{busy?"Verifying…":"Verify email and continue"}</button></form>
 </section></main>;
}