"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export type ProfileState={name:string;email:string;companyName:string;industry:string;country:string;phone:string};

export default function ProfileForm({initialProfile,impersonating=false}:{initialProfile:ProfileState;impersonating?:boolean}){
 const router=useRouter(),[profile,setProfile]=useState(initialProfile),[message,setMessage]=useState(""),[saving,setSaving]=useState(false),[confirmDelete,setConfirmDelete]=useState(false),[deleting,setDeleting]=useState(false);
 async function save(event:FormEvent){event.preventDefault();if(saving||impersonating)return;setSaving(true);setMessage("");try{const updates={name:profile.name,companyName:profile.companyName,industry:profile.industry,country:profile.country,phone:profile.phone};const response=await fetch("/api/account/profile",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify(updates)}),data=await response.json();if(!response.ok)throw new Error(data.error||"Unable to save profile.");setProfile({name:data.user.name||"",email:data.user.email||"",companyName:data.user.companyName||"",industry:data.user.industry||"",country:data.user.country||"",phone:data.user.phone||""});setMessage("Profile saved.")}catch(error){setMessage(error instanceof Error?error.message:"Unable to save profile.")}finally{setSaving(false)}}
 async function deleteAccount(){if(deleting||impersonating)return;setDeleting(true);setMessage("");try{const response=await fetch("/api/account/delete",{method:"POST"}),data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||"Unable to delete account data.");router.push("/");router.refresh()}catch(error){setMessage(error instanceof Error?error.message:"Unable to delete account data.");setDeleting(false)}}
 return <main className="shell portal-form-page"><header className="portal-simple-head"><p className="eyebrow">ACCOUNT</p><h1>Profile & company</h1><p>Keep the contact and company details associated with your Averidi account up to date.</p></header><section className="card portal-form-card">
  {impersonating&&<div className="summary-note" role="status"><b>Read-only while viewing as customer</b><p>Profile and account-deletion changes are disabled in admin customer view.</p></div>}
  <form className="portal-form" onSubmit={save}>
   <label>Name<input className="input" value={profile.name} maxLength={120} required disabled={impersonating} onChange={e=>setProfile({...profile,name:e.target.value})}/></label>
   <label>Account email<input className="input" type="email" value={profile.email} readOnly aria-readonly="true"/></label>
   <p className="muted"><small>Your account email is used for sign-in and is not changed from this profile form.</small></p>
   <label>Company<input className="input" value={profile.companyName} maxLength={160} disabled={impersonating} onChange={e=>setProfile({...profile,companyName:e.target.value})}/></label>
   <label>Industry<input className="input" value={profile.industry} maxLength={120} disabled={impersonating} onChange={e=>setProfile({...profile,industry:e.target.value})}/></label>
   <label>Country<input className="input" value={profile.country} maxLength={120} disabled={impersonating} onChange={e=>setProfile({...profile,country:e.target.value})}/></label>
   <label>Phone<input className="input" type="tel" value={profile.phone} maxLength={40} autoComplete="tel" disabled={impersonating} onChange={e=>setProfile({...profile,phone:e.target.value})}/></label>
   <button className="button" type="submit" disabled={saving||impersonating}>{saving?"Saving…":"Save profile"}</button>
  </form>
  {message&&<p role="status" aria-live="polite">{message}</p>}
  <div className="portal-danger-zone"><h2>Delete account data</h2><p className="muted">This removes your profile identity and signs you out. Records Averidi must retain for completed transactions, legal obligations, or established retention periods are handled under the applicable retention policy.</p>
  {!confirmDelete?<button className="button secondary" type="button" disabled={impersonating} onClick={()=>setConfirmDelete(true)}>Delete account data</button>:<div className="summary-note" role="alert"><b>Confirm account data deletion</b><p>This action cannot be undone. Your profile identity will be removed and all active sessions will be signed out.</p><button className="button" type="button" disabled={deleting||impersonating} onClick={deleteAccount}>{deleting?"Deleting…":"Confirm deletion"}</button>{" "}<button className="button secondary" type="button" disabled={deleting} onClick={()=>setConfirmDelete(false)}>Cancel</button></div>}
  </div>
 </section></main>
}