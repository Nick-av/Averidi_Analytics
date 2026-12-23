const SANDBOX_API="https://api-m.sandbox.paypal.com";
const LIVE_API="https://api-m.paypal.com";

export function paypalConfigured(){
  return Boolean(process.env.PAYPAL_CLIENT_ID?.trim()&&process.env.PAYPAL_CLIENT_SECRET?.trim());
}
export function paypalClientId(){return process.env.PAYPAL_CLIENT_ID?.trim()||""}
export function paypalSandbox(){return process.env.PAYPAL_ENVIRONMENT!=="live"}
export function paypalApiBase(){return paypalSandbox()?SANDBOX_API:LIVE_API}

async function accessToken(){
  const clientId=process.env.PAYPAL_CLIENT_ID?.trim(),secret=process.env.PAYPAL_CLIENT_SECRET?.trim();
  if(!clientId||!secret)throw new Error("PayPal is not configured.");
  const response=await fetch(paypalApiBase()+"/v1/oauth2/token",{
    method:"POST",
    headers:{
      authorization:"Basic "+Buffer.from(clientId+":"+secret).toString("base64"),
      "content-type":"application/x-www-form-urlencoded",
    },
    body:"grant_type=client_credentials",
    cache:"no-store",
  });
  if(!response.ok)throw new Error("PayPal authentication failed.");
  const data=await response.json() as {access_token?:string};
  if(!data.access_token)throw new Error("PayPal did not return an access token.");
  return data.access_token;
}

export async function paypalRequest<T>(path:string,init:RequestInit={}){
  const token=await accessToken();
  const response=await fetch(paypalApiBase()+path,{
    ...init,
    headers:{
      authorization:"Bearer "+token,
      "content-type":"application/json",
      ...(init.headers||{}),
    },
    cache:"no-store",
  });
  const data=await response.json().catch(()=>({})) as T&{message?:string;details?:Array<{description?:string}>};
  if(!response.ok)throw new Error(data.details?.[0]?.description||data.message||"PayPal request failed.");
  return data;
}


export function paypalWebhookConfigured(){
  return paypalConfigured()&&Boolean(process.env.PAYPAL_WEBHOOK_ID?.trim());
}

export async function verifyPayPalWebhook(rawBody:string,headers:Headers){
  const webhookId=process.env.PAYPAL_WEBHOOK_ID?.trim();
  if(!webhookId)throw new Error("PayPal webhook is not configured.");
  const transmissionId=headers.get("paypal-transmission-id");
  const transmissionTime=headers.get("paypal-transmission-time");
  const certUrl=headers.get("paypal-cert-url");
  const authAlgo=headers.get("paypal-auth-algo");
  const transmissionSig=headers.get("paypal-transmission-sig");
  if(!transmissionId||!transmissionTime||!certUrl||!authAlgo||!transmissionSig)return false;
  let event:unknown;
  try{event=JSON.parse(rawBody);}catch{return false}
  const result=await paypalRequest<{verification_status?:string}>("/v1/notifications/verify-webhook-signature",{
    method:"POST",
    body:JSON.stringify({
      transmission_id:transmissionId,
      transmission_time:transmissionTime,
      cert_url:certUrl,
      auth_algo:authAlgo,
      transmission_sig:transmissionSig,
      webhook_id:webhookId,
      webhook_event:event,
    }),
  });
  return result.verification_status==="SUCCESS";
}
