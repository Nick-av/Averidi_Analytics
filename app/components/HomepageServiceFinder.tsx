"use client";
import {useState} from "react";
import Link from "next/link";
import {finderNeeds, type FinderNeed} from "@/lib/services/finder";

const choices: {id:FinderNeed; label:string}[]=[
 {id:"sales",label:"Sales"},
 {id:"customers",label:"Customers"},
 {id:"marketing",label:"Marketing"},
 {id:"kpi",label:"Overall performance"},
 {id:"forecast",label:"Future performance"},
 {id:"unsure",label:"I'm not sure"},
];

export default function HomepageServiceFinder(){
 const [selected,setSelected]=useState<FinderNeed[]>([]);
 function toggle(id:FinderNeed){
  setSelected(current=>current.includes(id)?current.filter(x=>x!==id):id==="unsure"?["unsure"]:[...current.filter(x=>x!=="unsure"),id]);
 }
 const valid=selected.length>0&&selected.every(id=>finderNeeds.some(need=>need.id===id));
 return <div className="finder-ui">
  <div className="finder-ui-head"><span>WHAT ARE YOU TRYING TO UNDERSTAND?</span><b>01 / 02</b></div>
  <p className="finder-ui-hint">Select one or more areas.</p>
  <div className="finder-options">{choices.map(({id,label})=><button key={id} type="button" aria-pressed={selected.includes(id)} className={selected.includes(id)?"selected":""} onClick={()=>toggle(id)}>{label}{selected.includes(id)&&<b aria-hidden="true">✓</b>}</button>)}</div>
  <div className="finder-second"><small>NEXT: YOUR DATA</small><span>Data availability · Quality · Historical records · Separate outputs</span></div>
  <div className="finder-ui-foot"><span>We&apos;ll match your needs to specific services.</span>{valid?<Link className="finder-continue" href={"/start?needs="+encodeURIComponent(selected.join(","))}>Continue <span aria-hidden="true">→</span></Link>:<span className="finder-continue-disabled">Select an area to continue</span>}</div>
 </div>;
}
