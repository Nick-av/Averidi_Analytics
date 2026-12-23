"use client";
import{FormEvent,useState}from"react";
import{useRouter}from"next/navigation";
import Link from"next/link";
import PasswordField from"./PasswordField";

export default function LoginForm({returnTo}:{returnTo:string}){
 const[email,setEmail]=useState(""),[password,setPassword]=useState(""),[error,setError]=useState(""),[loading,setLoading]=useState(false);
 const router=useRouter();
 async function submit(e:FormEvent){
  e.preventDefault();if(loading)return;setError("");setLoading(true);
  try{
   const q=await fetch("/api/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,password})});
   const d=await q.json().catch(()=>({}));
   if(!q.ok){setError(typeof d.error==="string"?d.error:"Unable to sign in. Please try again.");return}
   router.push(returnTo);router.refresh();
  }catch{setError("Unable to connect. Please check your connection and try again.")}
  finally{setLoading(false)}
 }
 return <form className="card auth-card" onSubmit={submit} noValidate>
  <p className="eyebrow">ACCOUNT</p><h1>Sign in</h1><p className="auth-intro">Access your Sales Solutions account.</p>
  <div className="auth-fields">
   <div className="auth-field"><label htmlFor="login-email">Email</label><input id="login-email" name="email" className="input" type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} required/></div>
   <PasswordField id="login-password" name="password" label="Password" value={password} onChange={setPassword} autoComplete="current-password"/>
  </div>
  {error&&<div className="error auth-error" role="alert" aria-live="polite">{error}</div>}
  <button className="button auth-submit" type="submit" disabled={loading} aria-busy={loading}>{loading?"Signing in…":"Sign in"}</button>
  <div className="auth-links"><Link href="/account/forgot-password">Forgot your password?</Link><Link href="/account/signup">Create an account</Link></div>
 </form>
}
