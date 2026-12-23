"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function MarkOrderMessagesRead({orderId}:{orderId:string}){
  const router=useRouter();

  useEffect(()=>{
    let active=true;
    fetch("/api/orders/"+orderId+"/messages/read",{method:"POST"})
      .then(response=>{
        if(response.ok&&active)router.refresh();
      })
      .catch(()=>{});
    return ()=>{active=false;};
  },[orderId,router]);

  return null;
}
