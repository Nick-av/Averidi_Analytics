import { createHash,timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { consumeRateLimit,getClientIp } from "@/lib/auth";
import { analystOperational,getAnalystAccess } from "@/lib/analyst/access";
import { ingestLiveSource } from "@/lib/analyst/live";

function hash(value:string){return createHash("sha256").update(value).digest()}
function hashHex(value:string){return createHash("sha256").update(value).digest("hex")}
async function duplicateResponse(sourceId:string,keyHash:string,payloadHash:string){
  const receipt=await db.analystDataReceipt.findUnique({where:{sourceId_idempotencyKeyHash:{sourceId,idempotencyKeyHash:keyHash}}});
  if(!receipt)return null;
  if(receipt.payloadHash!==payloadHash)return NextResponse.json({error:"This Idempotency-Key was already used with a different payload."},{status:409});
  if(!receipt.datasetVersionId)return NextResponse.json({ok:true,duplicate:true,processing:true},{status:202,headers:{"Retry-After":"2"}});
  const version=await db.analyticsDatasetVersion.findUnique({where:{id:receipt.datasetVersionId}});
  if(version&&version.status!=="APPROVED")return NextResponse.json({ok:true,duplicate:true,processing:true},{status:202,headers:{"Retry-After":"2"}});
  if(!version){await db.analystDataReceipt.deleteMany({where:{id:receipt.id,datasetVersionId:receipt.datasetVersionId}});return null}
  return version?NextResponse.json({ok:true,duplicate:true,autoApproved:version.status==="APPROVED",version:{id:version.id,version:version.version,status:version.status}}):null;
}
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){
  if(!analystOperational())return NextResponse.json({error:"Averidi Analyst is unavailable."},{status:503});
  const {id}=await params,source=await db.analystDataSource.findUnique({where:{id},include:{workspace:{select:{userId:true}},dataset:{select:{workspaceId:true,active:true}}}});
  if(!source||!source.active||!source.dataset.active||source.dataset.workspaceId!==source.workspaceId)return NextResponse.json({error:"Source not found."},{status:404});
  const rate=await consumeRateLimit("analyst:live:"+source.id+":"+getClientIp(req),120,60*60*1000);
  if(!rate.allowed)return NextResponse.json({error:"Live-source rate limit exceeded."},{status:429,headers:{"Retry-After":String(rate.retryAfter)}});
  const auth=req.headers.get("authorization")||"",secret=auth.startsWith("Bearer ")?auth.slice(7):"";
  const supplied=hash(secret),expected=Buffer.from(source.secretHash,"hex");
  if(!secret||supplied.length!==expected.length||!timingSafeEqual(supplied,expected))return NextResponse.json({error:"Unauthorized."},{status:401});
  const access=await getAnalystAccess(source.workspace.userId);
  if(!access.allowed)return NextResponse.json({error:"Averidi Analyst access is inactive."},{status:403});
  const idempotencyKey=(req.headers.get("idempotency-key")||"").trim();
  if(idempotencyKey.length<8||idempotencyKey.length>200)return NextResponse.json({error:"Idempotency-Key must be 8 to 200 characters."},{status:400});
  const keyHash=hashHex(idempotencyKey);
  if(!(req.headers.get("content-type")||"").toLowerCase().startsWith("application/json"))return NextResponse.json({error:"Content-Type must be application/json."},{status:415});
  const declared=Number(req.headers.get("content-length")||0);if(declared>5*1024*1024)return NextResponse.json({error:"Live payload exceeds 5 MB."},{status:413});
  const chunks:Uint8Array[]=[],reader=req.body?.getReader();let bytes=0;
  if(reader){try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>5*1024*1024){await reader.cancel();return NextResponse.json({error:"Live payload exceeds 5 MB."},{status:413})}chunks.push(value)}}catch{return NextResponse.json({error:"Unable to read live payload."},{status:400})}finally{reader.releaseLock()}}
  const text=Buffer.concat(chunks).toString("utf8");
  const payloadHash=hashHex(text),duplicate=await duplicateResponse(source.id,keyHash,payloadHash);if(duplicate)return duplicate;
  let body:any;try{body=JSON.parse(text)}catch{return NextResponse.json({error:"Body must be valid JSON."},{status:400})}
  try{const result=await ingestLiveSource(source.id,body?.rows,keyHash,payloadHash,source.secretHash);return NextResponse.json({ok:true,duplicate:false,autoApproved:result.autoApproved,version:{id:result.version.id,version:result.version.version,status:result.version.status}})}catch(e){const duplicate=await duplicateResponse(source.id,keyHash,payloadHash);if(duplicate)return duplicate;return NextResponse.json({error:e instanceof Error?e.message:"Unable to ingest live data."},{status:400})}
}
