"use client";
import{FormEvent,useEffect,useState}from"react";
import Link from"next/link";
import PasswordField from"@/components/auth/PasswordField";

export default function Reset(){
 const[token,setToken]=useState(""),[password,setPassword]=useState(""),[message,setMessage]=useState(""),[error,setError]=useState(""),[loading,setLoading]=useState(false);
 useEffect(()=>{const timer=window.setTimeout(()=>setToken(new URLSearchParams(window.location.search).get("token")||""),0);return()=>window.clearTimeout(timer)},[]);
 async function submit(e:FormEvent){e.preventDefault();if(loading)return;setError("");setMessage("");if(!token){setError("This reset link is invalid or expired.");return}setLoading(true);try{const r=await fetch("/api/auth/password-reset/confirm",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({token,password})});const d=await r.json().catch(()=>({}));if(!r.ok){setError(typeof d.error==="string"?d.error:"Unable to update password. Please request a new reset link.");return}setMessage("Password updated. You can sign in again.");}catch{setError("Unable to connect. Please check your connection and try again.")}finally{setLoading(false)}}
 return <main className="shell auth-shell"><form className="card auth-card" onSubmit={submit}><p className="eyebrow">ACCOUNT</p><h1>Choose a new password</h1><p className="auth-intro">Use a password between 8 and 128 characters.</p><PasswordField id="new-password" name="password" label="New password" value={password} onChange={setPassword} autoComplete="new-password" placeholder="8–128 characters"/>{error&&<div className="error auth-error" role="alert" aria-live="polite">{error}</div>}{message&&<div className="auth-success" role="status" aria-live="polite">{message}</div>}{message?<Link className="button auth-submit auth-button-link" href="/account/login">Sign in</Link>:<button className="button auth-submit" type="submit" disabled={loading}>{loading?"Updating…":"Update password"}</button>}<div className="auth-links"><Link href="/account/forgot-password">Request a new reset link</Link></div></form></main>
}
