import { db } from "@/lib/db/prisma";

export async function recordAnalyticsEvent(input:{
  event:string;
  path?:string|null;
  userId?:string|null;
  metadata?:Record<string,unknown>;
}){
  const event=input.event.trim().slice(0,100);
  if(!event)return;
  const metadata=JSON.stringify(input.metadata??{});
  await db.analyticsEvent.create({
    data:{
      event,
      path:input.path?.slice(0,500)||null,
      userId:input.userId||null,
      metadata:metadata.length<=10000?metadata:JSON.stringify({truncated:true}),
    },
  });
}
