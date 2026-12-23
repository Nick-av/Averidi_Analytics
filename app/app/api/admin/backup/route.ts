import { NextResponse } from "next/server";
import { isAdmin } from "../auth";
import { readFile } from "fs/promises";
import { createTemporaryPostgresDump } from "@/lib/backup";

export async function GET(req:Request){
  if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});
  let snapshot:Awaited<ReturnType<typeof createTemporaryPostgresDump>>|null=null;
  try{snapshot=await createTemporaryPostgresDump();const data=await readFile(snapshot.file);return new NextResponse(data,{headers:{"content-type":"application/octet-stream","content-disposition":'attachment; filename="averidi-database-backup.dump"',"cache-control":"private, no-store"}})}
  catch{return NextResponse.json({error:"Database backup is unavailable on this deployment."},{status:503})}
  finally{if(snapshot)await snapshot.cleanup().catch(()=>undefined)}
}
