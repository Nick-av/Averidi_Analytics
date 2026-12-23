"use client";
import { useState } from "react";
export function AnalystDownloads(){
 const [busy,setBusy]=useState(""),[error,setError]=useState("");
 async function download(kind:"report"|"export"){
  setBusy(kind);setError("");
  try{
   const response=await fetch("/api/analyst/"+kind,{cache:"no-store"});
   if(!response.ok){const body=await response.json().catch(()=>null);throw new Error(body?.error||"Unable to download this file. Please try again.")}
   const expected=kind==="report"?"application/pdf":"text/csv";
   if(!response.headers.get("content-type")?.startsWith(expected))throw new Error("The download did not contain the expected file. Please try again.");
   const blob=await response.blob();if(!blob.size)throw new Error("The download was empty. Please try again.");
   const url=URL.createObjectURL(blob),link=document.createElement("a");link.href=url;link.download=kind==="report"?"averidi-analyst-business-report.pdf":"averidi-analyst-business-summary.csv";document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),5000);
  }catch(e){setError(e instanceof Error?e.message:"Unable to download this file. Please try again.")}finally{setBusy("")}
 }
 return <div className="analyst-downloads"><div className="analyst-toolbar"><button className="button secondary" type="button" disabled={!!busy} onClick={()=>download("report")}>{busy==="report"?"Preparing PDF…":"Download business report"}</button><button className="button secondary" type="button" disabled={!!busy} onClick={()=>download("export")}>{busy==="export"?"Preparing CSV…":"Export verified CSV"}</button></div>{error&&<p className="error" role="alert">{error}</p>}</div>;
}
