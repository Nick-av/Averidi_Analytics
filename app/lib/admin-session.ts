import{createHmac,timingSafeEqual}from"crypto";
const COOKIE="sbr_admin";
export const IMPERSONATION_COOKIE="sbr_admin_customer";
const ADMIN_MAX_AGE_MS=8*60*60*1000;
function secret(){return process.env.ADMIN_TOKEN||""}
function sign(payload:string){const s=secret();if(!s)throw new Error("Admin session signing is not configured.");return createHmac("sha256",s).update(payload).digest("hex")}
function validSignature(payload:string,sig:string){const s=secret();if(!s||!/^[a-f0-9]{64}$/.test(sig))return false;const expected=createHmac("sha256",s).update(payload).digest("hex");return sig.length===expected.length&&timingSafeEqual(Buffer.from(sig),Buffer.from(expected))}
export function createAdminSession(){const ts=String(Date.now());return ts+"."+sign(ts)}
export function verifyAdminSession(value:string){const i=value.indexOf(".");if(i<1)return false;const ts=value.slice(0,i),sig=value.slice(i+1),time=Number(ts);if(!/^\d+$/.test(ts)||!Number.isFinite(time)||Date.now()-time>ADMIN_MAX_AGE_MS||time>Date.now()+60*1000)return false;return validSignature(ts,sig)}
export function createImpersonationSession(userId:string){const ts=String(Date.now()),payload=userId+"."+ts;return payload+"."+sign(payload)}
export function verifyImpersonationSession(value:string){const parts=value.split(".");if(parts.length!==3)return null;const[userId,ts,sig]=parts,time=Number(ts),payload=userId+"."+ts;if(!userId||!/^\d+$/.test(ts)||!Number.isFinite(time)||Date.now()-time>ADMIN_MAX_AGE_MS||time>Date.now()+60*1000||!validSignature(payload,sig))return null;return userId}
export{COOKIE};
