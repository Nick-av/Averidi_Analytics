"use client";

import {useState} from "react";
import {useRouter} from "next/navigation";

type Option={name:string};

export default function ServiceOptionOrder({serviceSlug,options}:{serviceSlug:string;options:Option[]}){
 const router=useRouter();
 const[selected,setSelected]=useState("");
 function order(){
  if(!selected)return;
  router.push("/order/"+serviceSlug+"?option="+encodeURIComponent(selected));
 }
 return <div id="select-service" className="service-option-order">
  <label htmlFor={"service-option-"+serviceSlug}>Select service</label>
  <select id={"service-option-"+serviceSlug} className="input" value={selected} onChange={e=>setSelected(e.target.value)}>
   <option value="">Select service</option>
   {options.map(option=><option key={option.name} value={option.name}>{option.name}</option>)}
  </select>
  <button className="button" type="button" onClick={order} disabled={!selected}>Order selected service ↗</button>
 </div>;
}
