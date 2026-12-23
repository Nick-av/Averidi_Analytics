import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { getSessionUser, sameOrigin, getClientIp, consumeRateLimit } from "@/lib/auth";
import { mkdir, unlink, writeFile } from "fs/promises";
import path from "path";
import { resolveUploadPath } from "@/lib/storage";
import { notifyAdmin } from "@/lib/notifications";
import { validateUploadFiles } from "@/lib/orders/files";

export async function POST(req:Request,{params}:{params:Promise<{cycleId:string}>}){
  if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
  const user=await getSessionUser();
  if(!user)return NextResponse.json({error:"Sign in required."},{status:401});
  const limit=await consumeRateLimit("monthly:upload:"+getClientIp(req),30,60*60*1000);
  if(!limit.allowed)return NextResponse.json({error:"Too many upload attempts. Please try again later."},{status:429,headers:{"Retry-After":String(limit.retryAfter)}});

  const{cycleId}=await params;
  const cycle=await db.monthlyCycle.findFirst({
    where:{id:cycleId,subscription:{userId:user.id}},
    include:{subscription:{include:{service:{select:{supportedFileTypes:true,maxFileSizeMb:true}},orderItem:{select:{orderId:true}}}}},
  });
  if(!cycle)return NextResponse.json({error:"Cycle not found."},{status:404});
  if(cycle.dataDeletedAt)return NextResponse.json({error:"Data for this monthly cycle has already been deleted."},{status:409});
  if(cycle.deliveredAt)return NextResponse.json({error:"New data cannot be added after this monthly cycle has been delivered."},{status:409});
  if(cycle.status==="SERVICE_ISSUE")return NextResponse.json({error:"This cycle has a service issue under review. Contact Support before adding new data."},{status:409});

  const data=await req.formData();
  const files=data.getAll("files").filter((x):x is File=>x instanceof File);
  if(!files.length)return NextResponse.json({error:"Select at least one file."},{status:400});
  const existing=await db.cycleFile.aggregate({where:{cycleId,role:"INPUT"},_count:{_all:true},_sum:{size:true}});
  const validation=await validateUploadFiles(files,cycle.subscription.service,existing._count._all,existing._sum.size??0);
  if(!validation.ok)return NextResponse.json({error:validation.error},{status:400});

  const dir=resolveUploadPath(path.join("uploads","monthly",cycleId));
  await mkdir(dir,{recursive:true});
  const writtenPaths:string[]=[];
  const createdIds:string[]=[];
  try{
    for(const file of files){
      const safe=file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
      const rel=path.join("uploads","monthly",cycleId,crypto.randomUUID()+"-"+safe);
      const absolute=resolveUploadPath(rel);
      await writeFile(absolute,Buffer.from(await file.arrayBuffer()));
      writtenPaths.push(absolute);
      const created=await db.cycleFile.create({data:{cycleId,role:"INPUT",name:file.name,path:rel,size:file.size,mimeType:file.type||"application/octet-stream"}});
      createdIds.push(created.id);
    }
    const now=new Date();
    await db.$transaction(async tx=>{
      await tx.monthlyCycle.update({
        where:{id:cycleId},
        data:{status:"DATA_RECEIVED",dataReceivedAt:now,waitingForCustomerAt:null},
      });
      await tx.auditLog.create({
        data:{
          userId:user.id,
          orderId:cycle.subscription.orderItem?.orderId??null,
          actorRole:"CUSTOMER",
          action:"MONTHLY_DATA_RECEIVED",
          metadata:JSON.stringify({cycleId,fileCount:createdIds.length}),
        },
      });
    });
    const created=await db.cycleFile.findMany({where:{id:{in:createdIds}},orderBy:{createdAt:"asc"}});
    await notifyAdmin("MONTHLY_DATA_RECEIVED","Monthly Analytics data received","Customer data was uploaded for a Monthly Analytics cycle.",cycle.subscription.orderItem?.orderId).catch(()=>undefined);
    return NextResponse.json({ok:true,files:created});
  }catch(error){
    if(createdIds.length)await db.cycleFile.deleteMany({where:{id:{in:createdIds}}}).catch(()=>undefined);
    await Promise.all(writtenPaths.map(filePath=>unlink(filePath).catch(()=>undefined)));
    return NextResponse.json({error:error instanceof Error?error.message:"Unable to store monthly cycle data."},{status:500});
  }
}
