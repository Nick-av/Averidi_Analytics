import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { getSessionUser } from "@/lib/auth";

export async function GET(){
  const user=await getSessionUser();
  if(!user)return NextResponse.json({error:"Unauthorized."},{status:401});
  return NextResponse.json(await db.subscription.findMany({
    where:{userId:user.id},
    select:{
      id:true,status:true,amount:true,amountCents:true,currency:true,currentPeriodStart:true,currentPeriodEnd:true,
      cancelAtPeriodEnd:true,cancelRequestedAt:true,cancelEffectiveAt:true,cancelledAt:true,createdAt:true,
      service:{select:{name:true,slug:true}},
      orderItem:{select:{orderId:true,serviceNameSnapshot:true,optionName:true}},
      cycles:{
        orderBy:{periodStart:"desc"},
        select:{
          id:true,periodStart:true,periodEnd:true,status:true,dataReceivedAt:true,waitingForCustomerAt:true,
          deliveredAt:true,serviceIssueAt:true,serviceIssueReason:true,resolutionType:true,resolutionNote:true,resolutionRecordedAt:true,resolutionCompletedAt:true,notes:true,files:{where:{role:"DELIVERABLE"},orderBy:{version:"desc"},select:{id:true,name:true,size:true,mimeType:true,version:true,createdAt:true}},
        },
      },
    },
    orderBy:{createdAt:"desc"},
  }));
}
