import {setAuditActor} from '../audit/context';
import {createHash} from 'node:crypto';
import {Prisma} from '@prisma/client';
import {dashboardDb as db} from '../../server/db';
import {billingConfig,bindingSchema,currencies,holdSchema,planSchema,type AdminActor} from './contracts';
import {invoiceSchema,subscriptionSchema,chargeSchema,stripeTransport,verifyStripeEvent,type BillingTransport} from './stripe';
import {enqueueDashboardAffiliateDeliveryForWorkspace,deliverPendingDashboardAffiliateDeliveries} from '../affiliate/attribution';
import {enqueueDashboardEmailNotification,enqueueDashboardAdminEmailNotification} from './email-notifications';
import {selfServiceStripeTransport,providerPrice} from './self-service-provider';
export async function billingLock(tx:Prisma.TransactionClient,workspaceId:string){
 await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`dashboard-billing:${workspaceId}`},0))`;
}
async function audit(tx:Prisma.TransactionClient,actor:AdminActor,action:string,workspaceId:string|null,details:unknown){
 await tx.dashboardAdminAudit.create({data:{actorIssuer:actor.issuer,actorSubject:actor.subject,action,workspaceId,details:JSON.stringify(details)}});
}
export async function savePlan(input:unknown,actor:AdminActor){
 const parsed=planSchema.safeParse(input);if(!parsed.success)throw Error('INVALID_BILLING_PLAN');
 const value=parsed.data;
 const fixedBasicPrice=value.code==='BASIC_MONTHLY'?{currency:'USD',amountMinor:1172,billingInterval:'month'}:value.code==='BASIC_ANNUAL'?{currency:'USD',amountMinor:14064,billingInterval:'year'}:null;
 if(fixedBasicPrice&&(value.currency!==fixedBasicPrice.currency||value.amountMinor!==fixedBasicPrice.amountMinor||value.billingInterval!==fixedBasicPrice.billingInterval))throw Error('BILLING_PLAN_IMMUTABLE');
 return db.$transaction(async tx=>{await setAuditActor(tx,actor,'APPLICATION');
  await billingLock(tx,"plan:"+value.code);
  const previous=await tx.dashboardBillingPlan.findUnique({where:{code:value.code}});
  // Allow an unmapped catalog entry to receive its first complete provider price.
  // Once mapped, financial terms are immutable: retire the plan code to change them.
  const previousHasProviderPrice=!!previous?.externalPriceId||!!previous?.externalPaypalPlanId;
  if(previousHasProviderPrice&&(
   previous!.currency!==value.currency||previous!.amountMinor!==value.amountMinor||previous!.billingInterval!==value.billingInterval||
   (previous!.externalPriceId!==null&&previous!.externalPriceId!==value.externalPriceId)||
   (previous!.externalPaypalPlanId!==null&&previous!.externalPaypalPlanId!==(value.externalPaypalPlanId??null))
  ))throw Error('BILLING_PLAN_IMMUTABLE');
  const plan=await tx.dashboardBillingPlan.upsert({where:{code:value.code},create:value,update:value});
  await audit(tx,actor,'ADMIN_BILLING_PLAN',null,{previous,next:plan});return plan;
 });
}
export async function bindBilling(workspaceId:string,input:unknown,actor:AdminActor){
 billingConfig();const parsed=bindingSchema.safeParse(input);if(!parsed.success)throw Error('INVALID_BILLING_BINDING');
 const value=parsed.data;
 return db.$transaction(async tx=>{await setAuditActor(tx,actor,'APPLICATION');
  await billingLock(tx,workspaceId);
  if(!await tx.dashboardWorkspace.findUnique({where:{id:workspaceId}}))throw Error('NOT_FOUND');
  const existing=await tx.dashboardBillingBinding.findUnique({where:{workspaceId},include:{customer:true}});
  if(existing){if(existing.externalSubscriptionId!==value.externalSubscriptionId||existing.customer.externalCustomerId!==value.externalCustomerId)throw Error('BILLING_BINDING_CONFLICT');return existing;}
  if(await tx.dashboardCheckoutAttempt.findUnique({where:{workspaceId_activeKey:{workspaceId,activeKey:'ACTIVE'}}}))throw Error('BILLING_CHECKOUT_IN_PROGRESS');
  if(await tx.dashboardBillingCustomer.findFirst({where:{provider:'STRIPE',externalCustomerId:value.externalCustomerId,workspaceId:{not:workspaceId}}}))throw Error('BILLING_BINDING_CONFLICT');
  const customer=await tx.dashboardBillingCustomer.upsert({where:{workspaceId_provider:{workspaceId,provider:'STRIPE'}},create:{workspaceId,provider:'STRIPE',externalCustomerId:value.externalCustomerId},update:{}});
  if(customer.externalCustomerId!==value.externalCustomerId)throw Error('BILLING_BINDING_CONFLICT');
  const binding=await tx.dashboardBillingBinding.create({data:{workspaceId,customerId:customer.id,externalSubscriptionId:value.externalSubscriptionId}});
  // Linking an ID alone never grants access; only a validated provider reconciliation can do so.
  await tx.dashboardSubscription.upsert({where:{workspaceId},create:{workspaceId,planCode:'UNMAPPED',status:'INACTIVE'},update:{status:'INACTIVE',currentPeriodEnd:null,billingPlanId:null}});
  await audit(tx,actor,'ADMIN_BILLING_BINDING',workspaceId,{externalSubscriptionId:value.externalSubscriptionId,reason:value.reason});return binding;
 });
}
export async function setBillingHold(workspaceId:string,input:unknown,actor:AdminActor){
 const parsed=holdSchema.safeParse(input);if(!parsed.success)throw Error('INVALID_BILLING_HOLD');
 return db.$transaction(async tx=>{await setAuditActor(tx,actor,'APPLICATION');
  await billingLock(tx,workspaceId);
  const previous=await tx.dashboardSubscription.findUnique({where:{workspaceId}});if(!previous)throw Error('NOT_FOUND');
  await tx.dashboardSubscription.update({where:{workspaceId},data:{accessSuspended:parsed.data.accessSuspended}});
  await audit(tx,actor,'ADMIN_SUBSCRIPTION_HOLD',workspaceId,{previous:previous.accessSuspended,...parsed.data});return {accessSuspended:parsed.data.accessSuspended};
 });
}
const systemActor={issuer:'dashboard:billing:stripe',subject:'verified-provider'};
/** Lock first, then retrieve authoritative current state. Never order by event timestamps. */
export async function reconcileLocked(tx:Prisma.TransactionClient,workspaceId:string,actor:AdminActor,transport:BillingTransport,invoiceId?:string){
 const config=billingConfig();
 const binding=await tx.dashboardBillingBinding.findUnique({where:{workspaceId},include:{customer:true}});if(!binding)throw Error('BILLING_BINDING_NOT_FOUND');
 const parsed=subscriptionSchema.safeParse(await transport('/subscriptions/'+binding.externalSubscriptionId));if(!parsed.success)throw Error('INVALID_BILLING_SNAPSHOT');
 const remote=parsed.data,item=remote.items.data[0];
 if(remote.id!==binding.externalSubscriptionId||remote.customer!==binding.customer.externalCustomerId||remote.livemode!==config.live)throw Error('BILLING_ACCOUNT_MISMATCH');
 const plan=await tx.dashboardBillingPlan.findUnique({where:{externalPriceId:item.price.id}});
 const matches=!!plan&&plan.currency===item.price.currency.toUpperCase()&&plan.amountMinor===item.price.unit_amount&&plan.billingInterval===item.price.recurring.interval;
 const enabled=matches&&plan.active&&(plan.entitlements as {dashboardAccess?:boolean}|null)?.dashboardAccess===true;
 const status=!enabled?'INACTIVE':remote.status==='active'&&!remote.pause_collection?'ACTIVE':['past_due','unpaid'].includes(remote.status)?'PAST_DUE':remote.status==='canceled'?'CANCELED':'INACTIVE';
 const data={planCode:matches?plan.code:'UNMAPPED',billingPlanId:matches?plan.id:null,status,currentPeriodEnd:new Date(item.current_period_end*1000)};
 const previous=await tx.dashboardSubscription.findUnique({where:{workspaceId}});
 const pendingChange=await tx.dashboardAdminSubscriptionChange.findFirst({where:{workspaceId,provider:'STRIPE',externalSubscriptionId:binding.externalSubscriptionId,status:'PENDING'},orderBy:{createdAt:'desc'}});
 let completePendingChange=false;
 if(pendingChange&&remote.cancel_at_period_end){
  await tx.dashboardAdminSubscriptionChange.update({where:{id:pendingChange.id},data:{status:'CANCELLED'}});
 }else if(pendingChange&&pendingChange.effectiveAt&&pendingChange.effectiveAt<=new Date()&&invoiceId&&matches&&plan?.code===pendingChange.targetPlanCode){
  const paid=invoiceSchema.safeParse(await transport('/invoices/'+invoiceId));
  completePendingChange=!!paid.success&&paid.data.id===invoiceId&&paid.data.customer===remote.customer&&paid.data.parent.subscription_details.subscription===remote.id&&paid.data.status==='paid'&&paid.data.livemode===config.live;
  if(completePendingChange)await tx.dashboardAdminSubscriptionChange.update({where:{id:pendingChange.id},data:{status:'COMPLETED',completedAt:new Date()}});
 }
 const effectiveData=pendingChange&&!completePendingChange?{...data,planCode:previous?.planCode??data.planCode,billingPlanId:previous?.billingPlanId??data.billingPlanId}:data;
 const record=await tx.dashboardSubscription.upsert({where:{workspaceId},create:{workspaceId,...effectiveData},update:effectiveData});
 const invoices=[...new Set([invoiceId,remote.latest_invoice].filter((x):x is string=>!!x))];
 for(const id of invoices){
  const parsedInvoice=invoiceSchema.safeParse(await transport('/invoices/'+id));if(!parsedInvoice.success)throw Error('INVALID_BILLING_SNAPSHOT');
  const inv=parsedInvoice.data,currency=inv.currency.toUpperCase() as keyof typeof currencies;
  if(inv.id!==id||inv.customer!==remote.customer||inv.parent.subscription_details.subscription!==remote.id||inv.livemode!==config.live||!(currency in currencies))throw Error('BILLING_ACCOUNT_MISMATCH');
  const old=await tx.dashboardInvoice.findUnique({where:{provider_externalInvoiceId:{provider:'STRIPE',externalInvoiceId:id}}});
  if(old&&(old.workspaceId!==workspaceId||old.customerId!==binding.customerId||old.subscriptionId!==record.id))throw Error('BILLING_ACCOUNT_MISMATCH');
  const fields={currency,amount:new Prisma.Decimal(inv.total).div(new Prisma.Decimal(10).pow(currencies[currency])),status:inv.status.toUpperCase(),periodStart:new Date(inv.period_start*1000),periodEnd:new Date(inv.period_end*1000),paidAt:inv.status_transitions.paid_at===null?null:new Date(inv.status_transitions.paid_at*1000)};
  await tx.dashboardInvoice.upsert({where:{provider_externalInvoiceId:{provider:'STRIPE',externalInvoiceId:id}},create:{...fields,workspaceId,provider:'STRIPE',externalInvoiceId:id,subscriptionId:record.id,customerId:binding.customerId},update:fields});
 }
 if(remote.cancel_at_period_end&&!binding.cancelAtPeriodEnd){
  await enqueueDashboardEmailNotification(tx,workspaceId,'subscription-cancellation:stripe:'+binding.externalSubscriptionId,'SUBSCRIPTION_CANCELLATION',{
   planCode:effectiveData.planCode,planName:plan?.name??effectiveData.planCode,subscriptionEndDate:data.currentPeriodEnd.toISOString(),paymentMethod:'Stripe'
  });
  await enqueueDashboardAdminEmailNotification(tx,workspaceId,'admin-subscription-cancellation:stripe:'+binding.externalSubscriptionId,'Subscription cancellation scheduled',{
   provider:'Stripe',subscriptionEndDate:data.currentPeriodEnd.toISOString(),eventDate:new Date().toISOString()
  });
 }
 if(remote.cancel_at_period_end&&!binding.cancelAtPeriodEnd&&data.currentPeriodEnd.getTime()-Date.now()>3*86400000){
  await enqueueDashboardEmailNotification(tx,workspaceId,'subscription-expiry-3d:stripe:'+binding.externalSubscriptionId,'SUBSCRIPTION_EXPIRY_REMINDER',{
   planCode:data.planCode,planName:plan?.name??data.planCode,subscriptionEndDate:data.currentPeriodEnd.toISOString(),subscriptionStatus:'Scheduled cancellation'
  },new Date(data.currentPeriodEnd.getTime()-3*86400000));
 }
 await tx.dashboardBillingBinding.update({where:{workspaceId},data:{cancelAtPeriodEnd:remote.cancel_at_period_end,providerStatus:remote.status,reconciledAt:new Date()}});
 await audit(tx,actor,'BILLING_RECONCILED',workspaceId,{previous:previous?{status:previous.status,planCode:previous.planCode,currentPeriodEnd:previous.currentPeriodEnd}:null,next:effectiveData,cancelAtPeriodEnd:remote.cancel_at_period_end,pendingPlanChange:pendingChange?{id:pendingChange.id,status:completePendingChange?'COMPLETED':remote.cancel_at_period_end?'CANCELLED':'PENDING'}:null,reason:enabled?'PROVIDER_STATE':'PLAN_UNAVAILABLE'});
 return {subscription:record,cancelAtPeriodEnd:remote.cancel_at_period_end};
}
export async function reconcileBilling(workspaceId:string,actor:AdminActor,transport:BillingTransport=stripeTransport){
 billingConfig();return db.$transaction(async tx=>{await setAuditActor(tx,actor,'APPLICATION');await billingLock(tx,workspaceId);return reconcileLocked(tx,workspaceId,actor,transport);},{timeout:25000,maxWait:10000});
}
export async function processBillingWebhook(raw:Buffer,signature:string,transport:BillingTransport=stripeTransport,checkoutTransport?:import('./self-service-provider').SelfServiceTransport){
 const config=billingConfig(),event=verifyStripeEvent(raw,signature,config.secret);
 if(event.livemode!==config.live||event.account)throw Error('BILLING_ACCOUNT_MISMATCH');
 const digest=createHash('sha256').update(raw).digest('hex');
 if(['checkout.session.completed','checkout.session.expired','checkout.session.async_payment_succeeded','checkout.session.async_payment_failed'].includes(event.type)){
  const {processCustomerCheckoutEvent}=await import('./self-service');
  const {selfServiceStripeTransport}=await import('./self-service-provider');
  return processCustomerCheckoutEvent(event,digest,checkoutTransport??selfServiceStripeTransport,transport);
 }
 const result=await db.$transaction(async tx=>{
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`dashboard-billing-event:${event.id}`},0))`;
  const previous=await tx.dashboardBillingEvent.findUnique({where:{id:event.id}});
  if(previous){if(previous.payloadDigest!==digest)throw Error('BILLING_EVENT_CONFLICT');return {outcome:previous.outcome,duplicate:true};}
  const obj=event.data.object;
  const refundOrDispute=['charge.refunded','charge.dispute.created','charge.dispute.closed'].includes(event.type);
  if(refundOrDispute){
   const chargeId=event.type==='charge.refunded'?(typeof obj.id==='string'?obj.id:null):(typeof obj.charge==='string'?obj.charge:null);
   let invoiceId=typeof obj.invoice==='string'?obj.invoice:null;
   if(!invoiceId&&chargeId){const charge=chargeSchema.safeParse(await transport('/charges/'+chargeId));if(charge.success&&charge.data.livemode===config.live)invoiceId=charge.data.invoice??null;}
   const invoice=invoiceId?await tx.dashboardInvoice.findUnique({where:{provider_externalInvoiceId:{provider:'STRIPE',externalInvoiceId:invoiceId}}}):null;
   let outcome='IGNORED';
   if(invoice&&invoiceId){
    if(event.type==='charge.refunded'){
     const amount=Number(obj.amount_refunded),currency=typeof obj.currency==='string'?obj.currency.toUpperCase():invoice.currency;
     if(!Number.isSafeInteger(amount)||amount<=0||currency!==invoice.currency)throw Error('INVALID_BILLING_EVENT');
     await enqueueDashboardAffiliateDeliveryForWorkspace(tx,invoice.workspaceId,'dashboard-stripe:'+event.id,{eventType:'PAYMENT_REFUNDED',provider:'stripe',providerPaymentIds:[invoiceId],cumulativeRefundedMinor:String(amount),currency,sourceReference:chargeId??event.id});
     await enqueueDashboardAdminEmailNotification(tx,invoice.workspaceId,'admin-refund:stripe:'+event.id,'Stripe payment refunded',{
      provider:'Stripe',refundAmountMinor:String(amount),currency,sourceReference:chargeId??event.id,eventDate:new Date().toISOString()
     });
     const exponent=currencies[currency as keyof typeof currencies],invoiceMinor=exponent===undefined?0:Math.round(Number(invoice.amount)*10**exponent);
     await tx.dashboardInvoice.update({where:{id:invoice.id},data:{status:amount>=invoiceMinor?'REFUNDED':'PARTIALLY_REFUNDED'}});
    }else{
     const amount=Number(obj.amount),currency=typeof obj.currency==='string'?obj.currency.toUpperCase():'';
     if(!Number.isSafeInteger(amount)||amount<=0||!currency)throw Error('INVALID_BILLING_EVENT');
     if(event.type==='charge.dispute.created'){
      await enqueueDashboardAffiliateDeliveryForWorkspace(tx,invoice.workspaceId,'dashboard-stripe:'+event.id,{eventType:'DISPUTE_OPENED',provider:'stripe',providerPaymentIds:[invoiceId],providerDisputeId:String(obj.id),amountMinor:String(amount),currency,reason:typeof obj.reason==='string'?obj.reason:null});
     }else{
      const status=obj.status==='won'?'WON':obj.status==='lost'?'LOST':'OTHER';
      await enqueueDashboardAffiliateDeliveryForWorkspace(tx,invoice.workspaceId,'dashboard-stripe:'+event.id,{eventType:'DISPUTE_CLOSED',provider:'stripe',providerPaymentIds:[invoiceId],providerDisputeId:String(obj.id),status,amountMinor:String(amount),currency,sourceReference:String(obj.id)});
     }
    }
    outcome='APPLIED';
   }
   await tx.dashboardBillingEvent.create({data:{id:event.id,type:event.type,payloadDigest:digest,workspaceId:invoice?.workspaceId,outcome}});
   return {outcome,duplicate:false};
  }
  const subscriptionEvent=['customer.subscription.created','customer.subscription.updated','customer.subscription.deleted','customer.subscription.paused','customer.subscription.resumed'].includes(event.type);
  const invoiceEvent=['invoice.paid','invoice.payment_failed','invoice.updated','invoice.voided','invoice.marked_uncollectible','invoice.finalized'].includes(event.type);
  let externalSubscriptionId:unknown=subscriptionEvent?obj.id:null;
  if(invoiceEvent){const parent=obj.parent as {type?:unknown;subscription_details?:{subscription?:unknown}}|undefined;externalSubscriptionId=parent?.type==='subscription_details'?parent.subscription_details?.subscription:null;}
  const binding=typeof externalSubscriptionId==='string'?await tx.dashboardBillingBinding.findUnique({where:{externalSubscriptionId}}):null;
  let outcome='IGNORED';
  if(binding){
   await billingLock(tx,binding.workspaceId);
   if(invoiceEvent&&(typeof obj.id!=='string'||!/^in_[A-Za-z0-9]{1,100}$/.test(obj.id)))throw Error('INVALID_BILLING_EVENT');
   await reconcileLocked(tx,binding.workspaceId,systemActor,transport,invoiceEvent?obj.id as string:undefined);
   if(event.type==='invoice.paid'&&typeof obj.id==='string'&&Number.isSafeInteger(obj.amount_paid)&&Number(obj.amount_paid)>0&&typeof obj.currency==='string'){
    const transitions=obj.status_transitions as {paid_at?:unknown}|undefined,paidAt=typeof transitions?.paid_at==='number'?new Date(transitions.paid_at*1000):new Date();
    const invoice=await tx.dashboardInvoice.findUnique({where:{provider_externalInvoiceId:{provider:'STRIPE',externalInvoiceId:obj.id}}});
    const subscription=await tx.dashboardSubscription.findUnique({where:{workspaceId:binding.workspaceId},include:{billingPlan:true}});
    if(invoice&&subscription){
     const paidBefore=await tx.dashboardInvoice.count({where:{workspaceId:binding.workspaceId,status:'PAID',id:{not:invoice.id}}});
     const currency=invoice.currency;
     const exponent=currencies[currency as keyof typeof currencies]??2;
     const formatMinor=(minor:number)=>(minor/10**exponent).toFixed(exponent)+' '+currency;
     const sumAmounts=(value:unknown)=>Array.isArray(value)?value.reduce((sum,item)=>{
      if(item&&typeof item==='object'&&typeof (item as {amount?:unknown}).amount==='number'&&Number.isSafeInteger((item as {amount:number}).amount))return sum+(item as {amount:number}).amount;
      return sum;
     },0):0;
     const paidMinor=Number(obj.amount_paid);
     const subtotalMinor=typeof obj.subtotal==='number'&&Number.isSafeInteger(obj.subtotal)?obj.subtotal:paidMinor;
     const discountMinor=sumAmounts(obj.total_discount_amounts);
     const taxMinor=sumAmounts(obj.total_taxes);
     const amount=formatMinor(paidMinor);
     const common={planCode:subscription.planCode,planName:subscription.billingPlan?.name??subscription.planCode,amount,billingFrequency:subscription.billingPlan?.billingInterval==='year'?'Annual':'Monthly',paymentDate:paidAt.toISOString(),periodStart:invoice.periodStart.toISOString(),periodEnd:invoice.periodEnd.toISOString(),nextBillingDate:invoice.periodEnd.toISOString(),paymentMethod:'Stripe',receiptNumber:invoice.externalInvoiceId,transactionReference:invoice.externalInvoiceId,subtotal:formatMinor(subtotalMinor),discount:formatMinor(discountMinor),tax:formatMinor(taxMinor),totalPaid:amount,description:'Averidi Dashboard subscription payment'};
     await enqueueDashboardEmailNotification(tx,binding.workspaceId,'payment-receipt:stripe:'+invoice.externalInvoiceId,'PAYMENT_RECEIPT',common);
     await enqueueDashboardEmailNotification(tx,binding.workspaceId,'subscription-payment:stripe:'+invoice.externalInvoiceId,paidBefore===0?'SUBSCRIPTION_WELCOME':'SUBSCRIPTION_RENEWAL',common);
     await enqueueDashboardAdminEmailNotification(tx,binding.workspaceId,'admin-payment:stripe:'+invoice.externalInvoiceId,paidBefore===0?'New paid subscription':'Subscription payment received',{
      provider:'Stripe',amount,totalPaid:amount,currency,paymentDate:paidAt.toISOString(),receiptNumber:invoice.externalInvoiceId,billingFrequency:common.billingFrequency,subscriptionPeriodStart:invoice.periodStart.toISOString(),subscriptionPeriodEnd:invoice.periodEnd.toISOString()
     });
    }
    await enqueueDashboardAffiliateDeliveryForWorkspace(tx,binding.workspaceId,'dashboard-stripe:'+event.id,{eventType:'PAYMENT_SUCCEEDED',provider:'stripe',providerPaymentId:obj.id,amountMinor:String(obj.amount_paid),currency:obj.currency.toUpperCase(),paidAt:paidAt.toISOString(),dashboardSubscriptionId:binding.externalSubscriptionId,dashboardWorkspaceId:binding.workspaceId});
   }
   outcome='APPLIED';
  }
  await tx.dashboardBillingEvent.create({data:{id:event.id,type:event.type,payloadDigest:digest,workspaceId:binding?.workspaceId,outcome}});
  return {outcome,duplicate:false};
 },{timeout:25000,maxWait:10000});
 await deliverPendingDashboardAffiliateDeliveries().catch(()=>undefined);
 return result;
}


/** Admin cancellation is performed at Stripe first; access remains active until currentPeriodEnd. */
export async function adminCancelStripeSubscription(workspaceId:string,actor:AdminActor,reason:string){
 if(process.env.DASHBOARD_BILLING_ENABLED!=='true')throw Error('BILLING_DISABLED');
 const config=billingConfig();
 return db.$transaction(async tx=>{
  await setAuditActor(tx,actor,'APPLICATION');
  await billingLock(tx,workspaceId);
  const binding=await tx.dashboardBillingBinding.findUnique({where:{workspaceId},include:{customer:true}});
  if(!binding||binding.customer.provider!=='STRIPE')throw Error('BILLING_BINDING_NOT_FOUND');
  const current=await tx.dashboardSubscription.findUnique({where:{workspaceId}});
  if(!current?.currentPeriodEnd||current.currentPeriodEnd<=new Date()||!['ACTIVE','PAST_DUE'].includes(current.status))throw Error('BILLING_SUBSCRIPTION_NOT_CANCELLABLE');
  const path='/subscriptions/'+binding.externalSubscriptionId;
  const before=subscriptionSchema.safeParse(await stripeTransport(path));
  if(!before.success||before.data.id!==binding.externalSubscriptionId||before.data.customer!==binding.customer.externalCustomerId||before.data.livemode!==config.live)throw Error('BILLING_ACCOUNT_MISMATCH');
  if(before.data.cancel_at_period_end){const synced=await reconcileLocked(tx,workspaceId,actor,stripeTransport);const latest=await tx.dashboardSubscription.findUniqueOrThrow({where:{workspaceId}});if(!synced.cancelAtPeriodEnd||!['ACTIVE','PAST_DUE'].includes(latest.status)||!latest.currentPeriodEnd||latest.currentPeriodEnd<=new Date())throw Error('BILLING_CANCELLATION_STATE_INVALID');return {status:'SCHEDULED',effectiveAt:latest.currentPeriodEnd.toISOString()};}
  if(!['active','past_due','unpaid'].includes(before.data.status))throw Error('BILLING_SUBSCRIPTION_NOT_CANCELLABLE');
  const providerEnd=new Date(before.data.items.data[0].current_period_end*1000);
  if(providerEnd<=new Date())throw Error('BILLING_SUBSCRIPTION_PERIOD_ENDED');
  const key=createHash('sha256').update('dashboard-admin-cancel:'+binding.externalSubscriptionId).digest('hex');
  await selfServiceStripeTransport('POST',path,{cancel_at_period_end:'true'},'dashboard-admin-cancel:'+key);
  const after=subscriptionSchema.safeParse(await stripeTransport(path));
  if(!after.success||after.data.id!==binding.externalSubscriptionId||after.data.customer!==binding.customer.externalCustomerId||after.data.livemode!==config.live||!after.data.cancel_at_period_end||after.data.items.data[0].current_period_end!==before.data.items.data[0].current_period_end)throw Error('BILLING_CANCELLATION_STATE_INVALID');
  const result=await reconcileLocked(tx,workspaceId,actor,stripeTransport);
  const refreshed=await tx.dashboardSubscription.findUniqueOrThrow({where:{workspaceId}});
  if(!result.cancelAtPeriodEnd||!['ACTIVE','PAST_DUE'].includes(refreshed.status)||!refreshed.currentPeriodEnd||refreshed.currentPeriodEnd<=new Date())throw Error('BILLING_CANCELLATION_STATE_INVALID');
  await audit(tx,actor,'ADMIN_BILLING_CANCELLATION_SCHEDULED',workspaceId,{provider:'STRIPE',externalSubscriptionId:binding.externalSubscriptionId,effectiveAt:refreshed.currentPeriodEnd.toISOString(),reason});
  return {status:'SCHEDULED',effectiveAt:refreshed.currentPeriodEnd.toISOString()};
 },{timeout:25000,maxWait:10000});
}


/** Provider-backed Stripe plan change. It takes effect on the next invoice without proration. */
export async function adminChangeStripeSubscriptionPlan(workspaceId:string,planCode:string,actor:AdminActor,reason:string){
 if(process.env.DASHBOARD_BILLING_ENABLED!=='true')throw Error('BILLING_DISABLED');
 const config=billingConfig();
 return db.$transaction(async tx=>{
  await setAuditActor(tx,actor,'APPLICATION');
  await billingLock(tx,workspaceId);
  const binding=await tx.dashboardBillingBinding.findUnique({where:{workspaceId},include:{customer:true}});
  if(!binding||binding.customer.provider!=='STRIPE')throw Error('BILLING_BINDING_NOT_FOUND');
  if(binding.cancelAtPeriodEnd)throw Error('BILLING_CANCELLATION_PENDING');
  const current=await tx.dashboardSubscription.findUnique({where:{workspaceId}});
  if(!current?.currentPeriodEnd||current.currentPeriodEnd<=new Date()||current.status!=='ACTIVE')throw Error('BILLING_SUBSCRIPTION_NOT_CANCELLABLE');
  const target=await tx.dashboardBillingPlan.findUnique({where:{code:planCode}});
  if(!target||!target.active||!target.externalPriceId||!target.currency||target.amountMinor===null||!target.billingInterval||(target.entitlements as {dashboardAccess?:boolean}|null)?.dashboardAccess!==true)throw Error('BILLING_PLAN_UNAVAILABLE');
  const path='/subscriptions/'+binding.externalSubscriptionId;
  const before=subscriptionSchema.safeParse(await stripeTransport(path));
  if(!before.success||before.data.id!==binding.externalSubscriptionId||before.data.customer!==binding.customer.externalCustomerId||before.data.livemode!==config.live||before.data.status!=='active'||before.data.cancel_at_period_end)throw Error('BILLING_ACCOUNT_MISMATCH');
  const item=before.data.items.data[0];
  if(!item.id)throw Error('BILLING_SUBSCRIPTION_ITEM_UNAVAILABLE');
  const price=providerPrice.safeParse(await selfServiceStripeTransport('GET','/prices/'+target.externalPriceId));
  if(!price.success||!price.data.active||price.data.livemode!==config.live||price.data.id!==target.externalPriceId||price.data.currency.toUpperCase()!==target.currency||price.data.unit_amount!==target.amountMinor||price.data.recurring.interval!==target.billingInterval||target.billingInterval!==item.price.recurring.interval||price.data.currency.toUpperCase()!==item.price.currency.toUpperCase())throw Error('BILLING_PLAN_UNAVAILABLE');
  if(current.planCode===target.code)return {status:'UNCHANGED',planCode:target.code};
  const existing=await tx.dashboardAdminSubscriptionChange.findFirst({where:{workspaceId,provider:'STRIPE',externalSubscriptionId:binding.externalSubscriptionId,status:'PENDING'},orderBy:{createdAt:'desc'}});
  if(existing){if(existing.targetPlanCode!==target.code)throw Error('BILLING_PLAN_CHANGE_PENDING');return {status:'SCHEDULED',planCode:target.code,effectiveAt:existing.effectiveAt?.toISOString()??current.currentPeriodEnd.toISOString()};}
  if(item.price.id!==target.externalPriceId){
   const idempotency=createHash('sha256').update('dashboard-admin-plan-change:'+binding.externalSubscriptionId+':'+target.code).digest('hex');
   await selfServiceStripeTransport('POST',path,{'items[0][id]':item.id,'items[0][price]':target.externalPriceId,proration_behavior:'none',billing_cycle_anchor:'unchanged'},'dashboard-admin-plan-change:'+idempotency);
  }
  const after=subscriptionSchema.safeParse(await stripeTransport(path));
  if(!after.success||after.data.id!==binding.externalSubscriptionId||after.data.customer!==binding.customer.externalCustomerId||after.data.livemode!==config.live||after.data.items.data[0].price.id!==target.externalPriceId||after.data.items.data[0].current_period_end!==item.current_period_end)throw Error('BILLING_PLAN_CHANGE_STATE_INVALID');
  await tx.dashboardAdminSubscriptionChange.create({data:{workspaceId,provider:'STRIPE',externalSubscriptionId:binding.externalSubscriptionId,fromPlanCode:current.planCode,targetPlanCode:target.code,status:'PENDING',effectiveAt:current.currentPeriodEnd,reason,actorIssuer:actor.issuer,actorSubject:actor.subject}});
  await tx.dashboardBillingBinding.update({where:{workspaceId},data:{providerStatus:after.data.status,reconciledAt:new Date()}});
  await audit(tx,actor,'ADMIN_BILLING_PLAN_CHANGE_SCHEDULED',workspaceId,{provider:'STRIPE',externalSubscriptionId:binding.externalSubscriptionId,previousPlanCode:current.planCode,targetPlanCode:target.code,effectiveAt:current.currentPeriodEnd.toISOString(),reason});
  return {status:'SCHEDULED',planCode:target.code,effectiveAt:current.currentPeriodEnd.toISOString()};
 },{timeout:25000,maxWait:10000});
}
