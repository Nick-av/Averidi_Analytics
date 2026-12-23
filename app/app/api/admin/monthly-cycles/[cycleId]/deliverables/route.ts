import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { sameOrigin } from "@/lib/auth";
import { isAdmin } from "../../../auth";
import { mkdir, unlink, writeFile } from "fs/promises";
import path from "path";
import { resolveUploadPath } from "@/lib/storage";
import { notifyUser } from "@/lib/notifications";

export async function POST(req:Request,{params}:{params:Promise<{cycleId:string}>}){
  if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
  if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});
  const{cycleId}=await params;
  const cycle=await db.monthlyCycle.findUnique({
    where:{id:cycleId},
    include:{files:{where:{role:"DELIVERABLE"}},subscription:{include:{orderItem:{select:{orderId:true}}}}},
  });
  if(!cycle)return NextResponse.json({error:"Monthly cycle not found."},{status:404});
  if(cycle.dataDeletedAt)return NextResponse.json({error:"Cycle data has already been deleted."},{status:409});
  if(cycle.status==="SERVICE_ISSUE")return NextResponse.json({error:"Resolve the service issue before delivering a monthly output."},{status:409});

  const data=await req.formData();
  const file=data.get("file");
  if(!(file instanceof File)||!file.size)return NextResponse.json({error:"Select a monthly deliverable."},{status:400});
  if(file.size>50*1024*1024)return NextResponse.json({error:"Deliverable is larger than 50 MB."},{status:400});

  const version=cycle.files.reduce((max,x)=>Math.max(max,x.version),0)+1;
  const safe=file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
  const rel=path.join("uploads","monthly",cycleId,"deliverables","v"+version+"-"+crypto.randomUUID()+"-"+safe);
  const absolute=resolveUploadPath(rel);
  await mkdir(path.dirname(absolute),{recursive:true});
  try{
    await writeFile(absolute,Buffer.from(await file.arrayBuffer()));
    const created=await db.$transaction(async tx=>{
      const deliverable=await tx.cycleFile.create({
        data:{cycleId,role:"DELIVERABLE",version,name:file.name,path:rel,size:file.size,mimeType:file.type||"application/octet-stream"},
      });
      await tx.monthlyCycle.update({where:{id:cycleId},data:{status:"DELIVERED",deliveredAt:cycle.deliveredAt??new Date()}});
      await tx.auditLog.create({
        data:{
          userId:cycle.subscription.userId,
          orderId:cycle.subscription.orderItem?.orderId??null,
          actorRole:"ADMIN",
          action:"MONTHLY_DELIVERABLE_UPLOADED",
          metadata:JSON.stringify({cycleId,cycleFileId:deliverable.id,version,name:file.name}),
        },
      });
      return deliverable;
    });
    await notifyUser(cycle.subscription.userId,"MONTHLY_CYCLE_DELIVERED","Monthly Analytics cycle delivered","A Monthly Analytics output is ready for download for the current paid cycle.",cycle.subscription.orderItem?.orderId).catch(()=>undefined);
    return NextResponse.json({ok:true,deliverable:created});
  }catch(error){
    await unlink(absolute).catch(()=>undefined);
    return NextResponse.json({error:error instanceof Error?error.message:"Unable to store the monthly deliverable."},{status:500});
  }
}
