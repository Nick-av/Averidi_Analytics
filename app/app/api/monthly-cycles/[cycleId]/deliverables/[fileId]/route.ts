import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { getSessionUser } from "@/lib/auth";
import { getAuthorizedOrder } from "@/lib/orders/authorization";
import { readFile } from "fs/promises";
import { resolveUploadPath } from "@/lib/storage";

export async function GET(req:Request,{params}:{params:Promise<{cycleId:string;fileId:string}>}){
  const{cycleId,fileId}=await params;
  const file=await db.cycleFile.findFirst({
    where:{id:fileId,cycleId,role:"DELIVERABLE"},
    include:{cycle:{include:{subscription:{include:{orderItem:{select:{orderId:true}}}}}}},
  });
  if(!file)return NextResponse.json({error:"Monthly deliverable not found."},{status:404});

  const user=await getSessionUser();
  const owner=user?.id===file.cycle.subscription.userId;
  const orderId=file.cycle.subscription.orderItem?.orderId;
  const orderAuthorized=orderId
    ?await getAuthorizedOrder(req,orderId,new URL(req.url).searchParams.get("token")??"")
    :null;
  if(!owner&&!orderAuthorized)return NextResponse.json({error:"Monthly deliverable not found."},{status:404});

  try{
    const bytes=await readFile(resolveUploadPath(file.path));
    return new Response(bytes,{headers:{
      "Content-Type":file.mimeType||"application/octet-stream",
      "Content-Disposition":'attachment; filename="'+file.name.replace(/["\\\r\n]/g,"_")+'"',
      "Cache-Control":"private, no-store",
    }});
  }catch{
    return NextResponse.json({error:"Monthly deliverable is unavailable."},{status:404});
  }
}
