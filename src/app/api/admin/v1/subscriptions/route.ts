import {NextResponse} from "next/server";
import type {Prisma} from "@prisma/client";
import {authorizeDashboardAdmin} from "../../../../../server/admin-access";
import {dashboardDb} from "../../../../../server/db";
import {readAdminPage,adminPageResult} from "../../../../../server/admin-pagination";
export async function GET(request:Request){
 const actor=await authorizeDashboardAdmin(request,"dashboard:read");
 if(!actor)return NextResponse.json({error:"FORBIDDEN"},{status:403,headers:{"Cache-Control":"no-store"}});
 const page=readAdminPage(request);
 if(!page)return NextResponse.json({error:"INVALID_PAGINATION"},{status:400,headers:{"Cache-Control":"no-store"}});
 const url=new URL(request.url);
 const status=url.searchParams.get("status");
 const provider=url.searchParams.get("provider");
 const q=(url.searchParams.get("q")??"").trim().slice(0,120);
 const allowedStatuses=["ACTIVE","PAST_DUE","CANCELED","INACTIVE"];
 const allowedProviders=["STRIPE","PAYPAL","MANUAL"];
 if(status&&!allowedStatuses.includes(status))return NextResponse.json({error:"INVALID_SUBSCRIPTION_FILTER"},{status:400,headers:{"Cache-Control":"no-store"}});
 if(provider&&!allowedProviders.includes(provider))return NextResponse.json({error:"INVALID_PROVIDER_FILTER"},{status:400,headers:{"Cache-Control":"no-store"}});
 const workspaceFilters:Prisma.DashboardWorkspaceWhereInput[]=[];
 if(provider==="MANUAL")workspaceFilters.push({billingBinding:null});
 else if(provider)workspaceFilters.push({billingBinding:{customer:{provider}}});
 if(q)workspaceFilters.push({OR:[
  {id:{contains:q}},
  {name:{contains:q,mode:"insensitive"}},
  {memberships:{some:{user:{OR:[{email:{contains:q,mode:"insensitive"}},{displayName:{contains:q,mode:"insensitive"}}]}}}}
 ]});
 const where:Prisma.DashboardSubscriptionWhereInput={
  ...(status?{status}:{}),
  ...(workspaceFilters.length?{workspace:{is:{AND:workspaceFilters}}}:{})
 };
 const rows=await dashboardDb.dashboardSubscription.findMany({
  where,
  select:{
   id:true,workspaceId:true,planCode:true,status:true,currentPeriodEnd:true,accessSuspended:true,updatedAt:true,
   billingPlan:{select:{name:true,amountMinor:true,currency:true,billingInterval:true}},
   workspace:{
    select:{
     id:true,name:true,
     memberships:{where:{role:"OWNER"},select:{user:{select:{id:true,email:true,displayName:true}}},take:1},
     billingBinding:{select:{cancelAtPeriodEnd:true,providerStatus:true,customer:{select:{provider:true,externalCustomerId:true}}}},
     adminSubscriptionChanges:{orderBy:{createdAt:"desc"},take:5,select:{id:true,provider:true,fromPlanCode:true,targetPlanCode:true,status:true,approvalUrl:true,effectiveAt:true,reason:true,createdAt:true,completedAt:true}},
     _count:{select:{memberships:true}}
    }
   }
  },
  orderBy:[{updatedAt:"desc"},{id:"desc"}],
  take:page.take,cursor:page.cursor,skip:page.skip
 });
 return NextResponse.json(adminPageResult(rows,page.limit),{headers:{"Cache-Control":"private, no-store"}});
}
