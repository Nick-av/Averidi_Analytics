"use client";
import{FormEvent,useState}from"react";
import Link from"next/link";
import PasswordField from"@/components/auth/PasswordField";

export default function Signup(){
 const[name,setName]=useState(""),[email,setEmail]=useState(""),[password,setPassword]=useState(""),[error,setError]=useState(""),[loading,setLoading]=useState(false),[done,setDone]=useState(false);
 async function submit(e:FormEvent){
  e.preventDefault();if(loading)return;setError("");setLoading(true);
  try{const q=await fetch("/api/auth/signup",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,email,password})});const d=await q.json().catch(()=>({}));if(!q.ok){setError(typeof d.error==="string"?d.error:"Unable to create account. Please try again.");return}setDone(true)}
  catch{setError("Unable to connect. Please check your connection and try again.")}finally{setLoading(false)}
 }
 if(done)return <main className="shell auth-shell"><div className="card auth-card"><p className="eyebrow">ACCOUNT</p><h1>Check your email</h1><p className="auth-intro">Your account was created. Use the verification link we sent to your email before signing in.</p><div className="auth-links"><Link href="/account/login">Back to sign in</Link></div></div></main>;
 return <main className="shell auth-shell"><form className="card auth-card" onSubmit={submit} noValidate><p className="eyebrow">ACCOUNT</p><h1>Create account</h1><p className="auth-intro">Create an account to manage your Sales Solutions work.</p><div className="auth-fields"><div className="auth-field"><label htmlFor="signup-name">Name</label><input id="signup-name" name="name" className="input" value={name} onChange={e=>setName(e.target.value)} autoComplete="name" maxLength={100} required/></div><div className="auth-field"><label htmlFor="signup-email">Email</label><input id="signup-email" name="email" className="input" type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} required/></div><PasswordField id="signup-password" name="password" label="Password" value={password} onChange={setPassword} autoComplete="new-password" placeholder="8–128 characters"/></div>{error&&<div className="error auth-error" role="alert" aria-live="polite">{error}</div>}<button className="button auth-submit" type="submit" disabled={loading} aria-busy={loading}>{loading?"Creating account…":"Create account"}</button><div className="auth-links"><span>Already have an account?</span><Link href="/account/login">Sign in</Link></div></form></main>
}
