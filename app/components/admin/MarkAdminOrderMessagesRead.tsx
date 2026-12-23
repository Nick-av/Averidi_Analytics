"use client";
import { useEffect } from "react";

export default function MarkAdminOrderMessagesRead({orderId}:{orderId:string}){
  useEffect(()=>{
    fetch("/api/admin/orders/"+orderId+"/messages/read",{method:"POST",credentials:"include"})
      .then(response=>response.ok?response.json():null)
      .then(data=>{
        if(data&&typeof data.unread==="number"){
          window.dispatchEvent(new CustomEvent("averidi:admin-notifications",{detail:{unread:data.unread}}));
        }
      })
      .catch(()=>{});
  },[orderId]);
  return null;
}
