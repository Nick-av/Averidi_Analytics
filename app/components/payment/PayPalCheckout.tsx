"use client";
import {useRef,useState} from "react";
import {useRouter} from "next/navigation";
import Script from "next/script";

type PayPalWindow=Window&{paypal?:{createInstance:(options:Record<string,unknown>)=>Promise<any>}};

export default function PayPalCheckout({orderId,currency,clientId,sandbox}:{orderId:string;currency:string;clientId:string;sandbox:boolean}){
 const [ready,setReady]=useState(false),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const initialized=useRef(false),paypalOrderId=useRef("");
 const router=useRouter();

 async function createOrder(){
  const response=await fetch("/api/payments/paypal/orders",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({orderId})});
  const data=await response.json();
  if(!response.ok)throw new Error(data.error||"Unable to start PayPal payment.");
  paypalOrderId.current=data.orderId as string;
  return {orderId:paypalOrderId.current};
 }
 async function release(paypalOrderId:string){
  await fetch("/api/payments/paypal/orders/"+encodeURIComponent(paypalOrderId),{method:"DELETE",headers:{"content-type":"application/json"},body:JSON.stringify({orderId})}).catch(()=>{});
 }
 async function capture(providerOrderId:string){
  const response=await fetch("/api/payments/paypal/orders/"+encodeURIComponent(providerOrderId)+"/capture",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({orderId})});
  const data=await response.json();
  if(!response.ok)throw new Error(data.error||"Unable to confirm PayPal payment.");
  paypalOrderId.current="";
  router.push("/payment/success?orderId="+encodeURIComponent(orderId));
 }
 async function initialize(){
  if(initialized.current)return;initialized.current=true;
  try{
   const paypal=(window as PayPalWindow).paypal;if(!paypal)throw new Error("PayPal checkout could not be loaded.");
   const sdk=await paypal.createInstance({clientId,components:["paypal-payments","paypal-guest-payments"],pageType:"checkout"});
   const methods=await sdk.findEligibleMethods({currencyCode:currency});
   const paypalButton=document.getElementById("averidi-paypal-button");
   if(methods.isEligible("paypal")&&paypalButton){
    const session=sdk.createPayPalOneTimePaymentSession({
     onApprove:async(data:{orderId:string})=>capture(data.orderId),
     onCancel:(data:{orderId?:string})=>{setBusy(false);const id=data.orderId||paypalOrderId.current;paypalOrderId.current="";if(id)void release(id);},
     onError:(e:{message?:string})=>{setBusy(false);setError(e.message||"PayPal payment could not be completed.");},
    });
    paypalButton.hidden=false;
    paypalButton.addEventListener("click",async()=>{setError("");setBusy(true);try{await session.start({presentationMode:"auto"},createOrder());}catch(e){setBusy(false);setError(e instanceof Error?e.message:"PayPal payment could not be started.");}});
   }
   const guestButton=document.getElementById("averidi-paypal-guest-button");
   if(methods.isEligible("card")&&guestButton){
    const session=await sdk.createPayPalGuestOneTimePaymentSession({
     onApprove:async(data:{orderId:string})=>capture(data.orderId),
     onComplete:()=>{},
     onCancel:(data:{orderId?:string})=>{setBusy(false);const id=data.orderId||paypalOrderId.current;paypalOrderId.current="";if(id)void release(id);},
     onError:(e:{message?:string})=>{setBusy(false);setError(e.message||"Card payment could not be completed.");},
     onWarn:()=>{},
    });
    guestButton.hidden=false;
    guestButton.addEventListener("click",async()=>{setError("");setBusy(true);try{await session.start({presentationMode:"auto",targetElement:guestButton},createOrder());}catch(e){setBusy(false);setError(e instanceof Error?e.message:"Card payment could not be started.");}});
   }
   setReady(true);
  }catch(e){initialized.current=false;setError(e instanceof Error?e.message:"PayPal checkout is unavailable.");}
 }
 const src=(sandbox?"https://www.sandbox.paypal.com":"https://www.paypal.com")+"/web-sdk/v6/core";
 return <div className="paypal-checkout">
  <Script src={src} strategy="afterInteractive" onLoad={()=>void initialize()}/>
  <div className="paypal-choice">
   <paypal-button id="averidi-paypal-button" type="pay" hidden></paypal-button>
   <paypal-basic-card-container><paypal-basic-card-button id="averidi-paypal-guest-button" hidden></paypal-basic-card-button></paypal-basic-card-container>
  </div>
  {!ready&&!error&&<small>Loading PayPal payment options…</small>}
  {busy&&<small>Secure payment in progress…</small>}
  {error&&<p className="error">{error}</p>}
 </div>;
}

declare module "react"{
 namespace JSX{
  interface IntrinsicElements{
   "paypal-button":React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>,HTMLElement>&{type?:string;hidden?:boolean};
   "paypal-basic-card-container":React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>,HTMLElement>;
   "paypal-basic-card-button":React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>,HTMLElement>&{hidden?:boolean};
  }
 }
}
