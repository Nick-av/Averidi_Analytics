"use client";
import{FormEvent,useState}from"react";
import Link from"next/link";

export default function Forgot(){
 const[email,setEmail]=useState(""),[message,setMessage]=useState(""),[error,setError]=useState(""),[loading,setLoading]=useState(false);
 async function submit(e:FormEvent){e.preventDefault();if(loading)return;setMessage("");setError("");setLoading(true);try{const r=await fetch("/api/auth/password-reset/request",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email})});const d=await r.json().catch(()=>({}));if(!r.ok){setError(typeof d.error==="string"?d.error:"Unable to process the request.");return}setMessage("If an account exists for that email, a reset link has been sent.");}catch{setError("Unable to connect. Please check your connection and try again.")}finally{setLoading(false)}}
 return <main className="shell auth-shell"><form className="card auth-card" onSubmit={submit}><p className="eyebrow">ACCOUNT</p><h1>Reset password</h1><p className="auth-intro">Enter your email and we’ll send a password reset link if an account exists.</p><div className="auth-field"><label htmlFor="reset-email">Email</label><input id="reset-email" name="email" className="input" type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} required/></div>{error&&<div className="error auth-error" role="alert" aria-live="polite">{error}</div>}{message&&<p className="auth-success" role="status" aria-live="polite">{message}</p>}<button className="button auth-submit" type="submit" disabled={loading}>{loading?"Sending…":"Send reset link"}</button><div className="auth-links"><Link href="/account/login">Back to sign in</Link></div></form></main>
}
