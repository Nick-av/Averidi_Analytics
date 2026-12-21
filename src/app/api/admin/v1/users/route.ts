import {NextResponse} from "next/server";
import type {Prisma} from "@prisma/client";
import {authorizeDashboardAdmin} from "../../../../../server/admin-access";
import {dashboardDb} from "../../../../../server/db";
import {readAdminPage,adminPageResult} from "../../../../../server/admin-pagination";
export async function GET(request:Request) {
 const actor=await authorizeDashboardAdmin(request,"dashboard:read");
 if(!actor)return NextResponse.json({error:"FORBIDDEN"},{status:403,headers:{"Cache-Control":"no-store"}});
 const page=readAdminPage(request);
 if(!page)return NextResponse.json({error:"INVALID_PAGINATION"},{status:400,headers:{"Cache-Control":"no-store"}});
 const url=new URL(request.url),q=(url.searchParams.get("q")??"").trim().slice(0,120),status=url.searchParams.get("status");
 const allowed=["ALL","ACTIVE","SUSPENDED","UNVERIFIED","ERASURE_REQUESTED"];
 if(status&&!allowed.includes(status))return NextResponse.json({error:"INVALID_USER_FILTER"},{status:400,headers:{"Cache-Control":"no-store"}});
 const filters:Prisma.DashboardUserWhereInput[]=[];
 if(q)filters.push({OR:[{email:{contains:q,mode:"insensitive" as const}},{displayName:{contains:q,mode:"insensitive" as const}},{id:{contains:q}}]});
 if(status==="ACTIVE")filters.push({accountSuspended:false,erasureRequestedAt:null,emailVerifiedAt:{not:null}});
 if(status==="SUSPENDED")filters.push({accountSuspended:true});
 if(status==="UNVERIFIED")filters.push({emailVerifiedAt:null,erasureRequestedAt:null});
 if(status==="ERASURE_REQUESTED")filters.push({erasureRequestedAt:{not:null}});
 const where=filters.length?{AND:filters}:{};
 const users=await dashboardDb.dashboardUser.findMany({
  where,select:{id:true,email:true,displayName:true,createdAt:true,emailVerifiedAt:true,accountSuspended:true,erasureRequestedAt:true,
   _count:{select:{memberships:true,sessions:true}}},
  orderBy:[{createdAt:"desc"},{id:"desc"}],take:page.take,cursor:page.cursor,skip:page.skip
 });
 return NextResponse.json(adminPageResult(users,page.limit),{headers:{"Cache-Control":"private, no-store"}});
}
