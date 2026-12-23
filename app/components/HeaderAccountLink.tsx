"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

export default function HeaderAccountLink({ onNavigate }: { onNavigate?: () => void }){
  const [authenticated,setAuthenticated]=useState(false);
  useEffect(()=>{
    let active=true;
    fetch("/api/auth/session",{cache:"no-store"})
      .then(response=>{if(active)setAuthenticated(response.ok);})
      .catch(()=>{if(active)setAuthenticated(false);});
    return ()=>{active=false;};
  },[]);
  return <Link href={authenticated?"/account":"/account/login"} onClick={onNavigate}>{authenticated?"Account":"Login"}</Link>;
}
