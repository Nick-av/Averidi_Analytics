"use client";

import { useState } from "react";
import Link from "next/link";
import {BRAND} from "@/lib/brand";

const inquiryOptions=[
  ["PRE_ORDER_CONSULTATION","Free consultation"],
  ["CUSTOM_PROJECT","Custom project or scope"],
  ["NDA_CONFIDENTIALITY","NDA or confidentiality before sharing data"],
  ["GENERAL","General question"],
];

export default function Contact(){
  const[s,setS]=useState({name:"",email:"",companyName:"",inquiryType:"PRE_ORDER_CONSULTATION",problem:"",dataAvailable:""});
  const[m,setM]=useState("");
  const[busy,setBusy]=useState(false);

  async function submit(e:React.FormEvent){
    e.preventDefault();
    setBusy(true);
    setM("");
    try{
      const r=await fetch("/api/leads",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(s)});
      const d=await r.json();
      setM(r.ok?"Thanks. We’ll review your message and get back to you.":d.error||"Unable to send.");
    }catch{
      setM("Unable to send right now. Please try again.");
    }finally{
      setBusy(false);
    }
  }

  return <main className="page-shell contact-page">
    <section className="contact-layout">
      <div className="contact-copy">
        <p className="eyebrow">GET STARTED</p>
        <h1>Tell us what you are trying to understand.</h1>
        <p>Use this form when you want to discuss a business problem or clarify your project requirements. A free consultation is separate from the paid $99 Data &amp; Business Check: the consultation helps clarify fit and scope, while the Check is an analytical diagnostic of your data and business question.</p>

        <div className="contact-trust-note">
          <p className="eyebrow">CONTACT INFORMATION</p>
          <p><strong>Email</strong><br/><a href={`mailto:${BRAND.contact.email}`}>{BRAND.contact.email}</a></p>
          <p><strong>Phone</strong><br/><a href={`tel:${BRAND.contact.phone}`}>{BRAND.contact.phoneDisplay}</a></p>
          <p><strong>Business address</strong><br/>{BRAND.name}<br/>{BRAND.contact.address.streetAddress}<br/>{BRAND.contact.address.addressLocality}, {BRAND.contact.address.addressRegion} {BRAND.contact.address.postalCode}<br/>{BRAND.contact.address.countryName}</p>
        </div>

        <div className="contact-paths">
          <Link href="/services"><span>01</span><b>I know what I need</b><small>Review the defined service scope and fixed price, then place an order.</small></Link>
          <Link href="/start"><span>02</span><b>I need a starting point</b><small>Use the service finder to identify relevant standard services.</small></Link>
          <Link href="/services/data-business-check"><span>03</span><b>I need an analytical diagnostic</b><small>Use the $99 Data &amp; Business Check to review what your data can support.</small></Link>
        </div>

        <div className="contact-trust-note">
          <p className="eyebrow">BEFORE YOU SHARE DATA</p>
          <p>You do not need to upload project data through this contact form. If confidentiality needs to be documented first, request an NDA or tell us that you have your own NDA for review. Averidi&apos;s standard NDA is mutual; a customer-provided NDA is reviewed before it is accepted or signed.</p>
          <p>Averidi operates as an online business data and analytics service. Project files are shared through the protected project workflow rather than through this general inquiry form.</p>
          <div className="about-trust-links"><Link className="text-link" href="/privacy">Privacy ↗</Link><Link className="text-link" href="/terms">Terms ↗</Link></div>
        </div>
      </div>

      <form className="contact-form" onSubmit={submit}>
        <div className="field"><label>Name</label><input className="input" required maxLength={200} value={s.name} onChange={e=>setS({...s,name:e.target.value})}/></div>
        <div className="field"><label>Email</label><input className="input" type="email" required maxLength={254} value={s.email} onChange={e=>setS({...s,email:e.target.value})}/></div>
        <div className="field"><label>Company</label><input className="input" maxLength={200} value={s.companyName} onChange={e=>setS({...s,companyName:e.target.value})}/></div>
        <div className="field">
          <label>What would you like to discuss?</label>
          <select className="input" value={s.inquiryType} onChange={e=>setS({...s,inquiryType:e.target.value})}>
            {inquiryOptions.map(([value,label])=><option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div className="field"><label>What would you like help with?</label><textarea className="textarea" rows={6} required maxLength={5000} value={s.problem} onChange={e=>setS({...s,problem:e.target.value})}/></div>
        <div className="field"><label>What data do you have?</label><input className="input" maxLength={5000} placeholder="Excel, CSV, Shopify, CRM, multiple sources, etc. — describe it; do not send files here." value={s.dataAvailable} onChange={e=>setS({...s,dataAvailable:e.target.value})}/></div>
        {m&&<div className={m.startsWith("Thanks")?"success":"error"} role="status">{m}</div>}
        <button className="button" disabled={busy}>{busy?"Sending…":"Start the conversation ↗"}</button>
      </form>
    </section>
  </main>;
}
