"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function SignOut({impersonating=false,className="button"}:{impersonating?:boolean;className?:string}){
 const router=useRouter(),[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function signOut(){
  if(busy)return;
  setBusy(true);setError("");
  try{
   if(impersonating){
    const response=await fetch("/api/admin/impersonation/exit",{method:"POST"});
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(data.error||"Unable to exit customer view. Please retry.");
    window.location.assign(data.redirect==="/admin/login"?"/admin/login":"/admin/customers");
    return;
   }
   const response=await fetch("/api/auth/logout",{method:"POST"});
   if(!response.ok)throw new Error("Unable to sign out. Please retry.");
   router.push("/account");router.refresh();
  }catch(e){setError(e instanceof Error?e.message:"Unable to sign out. Please retry.");setBusy(false)}
 }
 return <><button className={className} type="button" disabled={busy} onClick={signOut}>{busy?"Please wait…":impersonating?"Exit customer view":"Sign out"}</button>{error&&<span className="error" role="alert">{error}</span>}</>;
}
