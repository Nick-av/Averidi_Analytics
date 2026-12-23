"use client";
import{useState}from"react";

type Props={id:string;name:string;label:string;value:string;onChange:(value:string)=>void;autoComplete:string;minLength?:number;required?:boolean;placeholder?:string;error?:string};

export default function PasswordField({id,name,label,value,onChange,autoComplete,minLength=8,required=true,placeholder,error}:Props){
 const[show,setShow]=useState(false);
 return <div className="auth-field">
   <div className="auth-label-row"><label htmlFor={id}>{label}</label><button type="button" className="password-toggle" onClick={()=>setShow(v=>!v)} aria-controls={id} aria-pressed={show}>{show?"Hide":"Show"}</button></div>
   <input id={id} name={name} className="input" type={show?"text":"password"} value={value} aria-invalid={Boolean(error)} aria-describedby={error?id+"-error":undefined} onChange={e=>onChange(e.target.value)} autoComplete={autoComplete} minLength={minLength} maxLength={128} required={required} placeholder={placeholder}/>{error&&<small id={id+"-error"} className="field-error" role="alert">{error}</small>}
 </div>
}
