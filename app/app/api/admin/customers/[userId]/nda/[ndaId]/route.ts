import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { isAdmin } from "../../../../auth";
import { readNdaPdf } from "@/lib/nda";

export async function GET(req:Request,{params}:{params:Promise<{userId:string;ndaId:string}>}){
  const {userId,ndaId}=await params;
  if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});
  const document=await db.ndaDocument.findFirst({where:{id:ndaId,userId},select:{name:true,path:true,mimeType:true}});
  if(!document)return NextResponse.json({error:"NDA document not found."},{status:404});
  try{
    const bytes=await readNdaPdf(document.path);
    return new Response(bytes,{headers:{
      "Content-Type":document.mimeType||"application/pdf",
      "Content-Disposition":'attachment; filename="'+document.name.replace(/["\\\r\n]/g,"_")+'"',
      "Cache-Control":"private, no-store",
      "X-Content-Type-Options":"nosniff",
    }});
  }catch{
    return NextResponse.json({error:"NDA document is unavailable."},{status:404});
  }
}
