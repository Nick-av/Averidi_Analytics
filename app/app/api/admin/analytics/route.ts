import{NextResponse}from"next/server";import{db}from"@/lib/db/prisma";import{isAdmin}from"../auth";
export async function GET(req:Request){
 if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});
 const [orders,leads,events,subs,users,timeEntries,costs]=await Promise.all([
  db.order.findMany({include:{service:true},orderBy:{createdAt:"asc"}}),
  db.lead.findMany({orderBy:{createdAt:"asc"}}),db.analyticsEvent.findMany({orderBy:{createdAt:"asc"}}),
  db.subscription.findMany({include:{service:true}}),db.user.findMany({where:{role:"CUSTOMER"}}),
  db.timeEntry.findMany({include:{order:{include:{service:true}}}}),db.serviceCost.findMany({where:{active:true}})
 ]);
 const paid=orders.filter(o=>o.paymentStatus==="PAID"),revenue=paid.reduce((s,o)=>s+o.price,0);
 const ids=[...new Set(paid.map(o=>o.userId))],repeatCustomers=ids.filter(id=>paid.filter(o=>o.userId===id).length>1).length;
 const serviceRevenue:Record<string,number>={}; const serviceOrders:Record<string,number>={};
 paid.forEach(o=>{serviceRevenue[o.service.name]=(serviceRevenue[o.service.name]??0)+o.price;serviceOrders[o.service.name]=(serviceOrders[o.service.name]??0)+1});
 const delivered=orders.filter(o=>["DELIVERED","COMPLETED"].includes(o.workStatus));
 const deliveryTimes=delivered.map(o=>{const end=o.updatedAt.getTime();return Math.max(0,(end-o.createdAt.getTime())/3600000)}); 
 const avgDeliveryHours=deliveryTimes.length?Math.round(deliveryTimes.reduce((a,b)=>a+b,0)/deliveryTimes.length*10)/10:0;
 const totalMinutes=timeEntries.reduce((s,x)=>s+x.minutes,0),estimatedCosts=costs.reduce((s,c)=>s+c.amount,0);
 const monthly=new Map<string,number>();paid.forEach(o=>{const k=o.createdAt.toISOString().slice(0,7);monthly.set(k,(monthly.get(k)??0)+o.price)});
 const activeMRR=subs.filter(s=>s.status==="ACTIVE").reduce((s,x)=>s+x.amount,0);
 const customerLtv=ids.length?Math.round(revenue/ids.length):0;
 const cohortCustomers=new Map<string,Set<string>>();users.forEach(u=>{const k=u.createdAt.toISOString().slice(0,7);if(!cohortCustomers.has(k))cohortCustomers.set(k,new Set());cohortCustomers.get(k)!.add(u.id)});
 const retainedByCohort=[...cohortCustomers.entries()].map(([cohort,set])=>{const retained=[...set].filter(id=>orders.some(o=>o.userId===id&&o.createdAt.toISOString().slice(0,7)>cohort&&o.paymentStatus==="PAID")).length;return{cohort,customers:set.size,retained,retentionRate:set.size?retained/set.size:0}});
 const parse=(value:string|null)=>{try{return JSON.parse(value||"{}") as Record<string,any>}catch{return{} as Record<string,any>}};
 const pageViews=events.filter(e=>e.event==="PAGE_VIEW");
 const sourceGroups=pageViews.reduce((a,e)=>{const m=parse(e.metadata),k=String(m.sourceGroup||"unknown");a[k]=(a[k]??0)+1;return a},{} as Record<string,number>);
 const landingPages=pageViews.filter(e=>parse(e.metadata).entry===true).reduce((a,e)=>{const k=e.path||"/";a[k]=(a[k]??0)+1;return a},{} as Record<string,number>);
 const conversions=events.filter(e=>["LEAD_CREATED","ORDER_CREATED","ORDER_PAID","ANALYST_CHECKOUT_STARTED","ANALYST_SUBSCRIPTION_PAID"].includes(e.event));
 const orderAttribution=new Map<string,any>(),subscriptionAttribution=new Map<string,any>();conversions.forEach(e=>{const m=parse(e.metadata);if(e.event==="ORDER_CREATED"&&m.orderId&&m.attribution)orderAttribution.set(String(m.orderId),m.attribution);if(e.event==="ANALYST_CHECKOUT_STARTED"&&m.subscriptionId&&m.attribution)subscriptionAttribution.set(String(m.subscriptionId),m.attribution)});
 const conversionsBySource=conversions.reduce((a,e)=>{const m=parse(e.metadata),attribution=m.attribution||(m.orderId?orderAttribution.get(String(m.orderId)):null)||(m.subscriptionId?subscriptionAttribution.get(String(m.subscriptionId)):null),k=String(attribution?.sourceGroup||"unattributed");a[k]=(a[k]??0)+1;return a},{} as Record<string,number>);
 const conversionAttribution=(e:(typeof events)[number])=>{const m=parse(e.metadata);return m.attribution||(m.orderId?orderAttribution.get(String(m.orderId)):null)||(m.subscriptionId?subscriptionAttribution.get(String(m.subscriptionId)):null)};
 const conversionsByEvent=conversions.reduce((a,e)=>{a[e.event]=(a[e.event]??0)+1;return a},{} as Record<string,number>);
 const conversionsByLandingPage=conversions.reduce((a,e)=>{const attribution=conversionAttribution(e),k=String(attribution?.landingPath||"unattributed");a[k]=(a[k]??0)+1;return a},{} as Record<string,number>);
 const vitalById=new Map<string,Record<string,any>>();events.filter(e=>e.event==="WEB_VITAL").forEach(e=>{const m=parse(e.metadata),id=String(m.id||e.id);vitalById.set(id,m)});const vitals=[...vitalById.values()];
 const webVitals=Object.entries(vitals.reduce((a,m)=>{const name=String(m.name||"unknown");if(!a[name])a[name]={values:[] as number[],good:0,needsImprovement:0,poor:0};const x=a[name],value=Number(m.value);if(Number.isFinite(value))x.values.push(value);if(m.rating==="good")x.good++;else if(m.rating==="needs-improvement")x.needsImprovement++;else if(m.rating==="poor")x.poor++;return a},{} as Record<string,{values:number[];good:number;needsImprovement:number;poor:number}>)).map(([name,x])=>{const values=x.values.sort((a:number,b:number)=>a-b),index=Math.max(0,Math.ceil(values.length*.75)-1);return{name,count:values.length,p75:values[index]??0,good:x.good,needsImprovement:x.needsImprovement,poor:x.poor}});
 return NextResponse.json({orders:orders.length,revenue,paidOrders:paid.length,customers:ids.length,averageOrderValue:paid.length?Math.round(revenue/paid.length):0,repeatCustomers,repeatRate:ids.length?repeatCustomers/ids.length:0,byService:Object.entries(serviceRevenue).map(([service,revenue])=>({service,revenue,orders:serviceOrders[service]})),leads:leads.length,events:events.length,activeSubscriptions:subs.filter(s=>s.status==="ACTIVE").length,mrr:activeMRR,ltv:customerLtv,retentionByCohort:retainedByCohort,avgDeliveryHours,totalMinutes,estimatedCosts,estimatedProfit:revenue-estimatedCosts,monthlyRevenue:[...monthly.entries()].map(([month,value])=>({month,revenue:value})),funnelEvents:Object.entries(events.reduce((a,e)=>{a[e.event]=(a[e.event]??0)+1;return a},{} as Record<string,number>)),seo:{pageViews:pageViews.length,sourceGroups:Object.entries(sourceGroups).sort((a,b)=>b[1]-a[1]),landingPages:Object.entries(landingPages).sort((a,b)=>b[1]-a[1]).slice(0,25),conversions:conversions.length,conversionsBySource:Object.entries(conversionsBySource).sort((a,b)=>b[1]-a[1]),conversionsByEvent:Object.entries(conversionsByEvent).sort((a,b)=>b[1]-a[1]),conversionsByLandingPage:Object.entries(conversionsByLandingPage).sort((a,b)=>b[1]-a[1]).slice(0,25),webVitals}});

}