import {NextResponse} from "next/server";
import {db} from "@/lib/db/prisma";
import {isAdmin} from "../auth";
export async function GET(req:Request){
 if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});
 const rows=await db.analyticsEvent.groupBy({by:["event"],_count:{_all:true},orderBy:{_count:{event:"desc"}}});
 return NextResponse.json({events:rows.map(x=>({event:x.event,count:x._count._all}))});
}