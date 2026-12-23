import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { getSessionUser,sameOrigin } from "@/lib/auth";
import { analystEnabled,requireAnalystWorkspace } from "@/lib/analyst/access";

export async function POST(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
  if(!analystEnabled())return NextResponse.json({error:"Averidi Analyst is not enabled."},{status:503});
  const user=await getSessionUser();if(!user)return NextResponse.json({error:"Sign in required."},{status:401});
  const context=await requireAnalystWorkspace(user.id);if(!context)return NextResponse.json({error:"An active Averidi Analyst subscription is required."},{status:403});
  const conversation=await db.analystConversation.create({data:{workspaceId:context.workspace.id}});
  return NextResponse.json({ok:true,conversation});
}
