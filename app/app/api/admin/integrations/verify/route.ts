import { NextResponse } from "next/server";
import { isAdmin } from "../../auth";
import { sameOrigin } from "@/lib/auth";
import { verifyExternalIntegrations } from "@/lib/integration-verification";
export async function POST(req:Request){if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});const result=await verifyExternalIntegrations();return NextResponse.json(result,{status:result.ok?200:503,headers:{"Cache-Control":"private, no-store"}})}
