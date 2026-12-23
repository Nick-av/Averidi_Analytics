import {NextResponse} from "next/server";
import {db} from "@/lib/db/prisma";
import {isAdmin} from "../../auth";
export async function GET(req:Request){
 if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});
 const now=new Date(), customers=await db.user.findMany({where:{role:"CUSTOMER",nextFollowUpAt:{not:null}},orderBy:{nextFollowUpAt:"asc"}});
 return NextResponse.json(customers.map(c=>({id:c.id,name:c.name,email:c.email,companyName:c.companyName,nextFollowUpAt:c.nextFollowUpAt,overdue:!!c.nextFollowUpAt&&c.nextFollowUpAt<now})));
}