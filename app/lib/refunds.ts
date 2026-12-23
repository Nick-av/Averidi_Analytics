export const FULL_REFUND_HOURS=24;
export const HALF_REFUND_HOURS=72;

export type RefundPolicyResult={
  percentage:100|50|0;
  amount:number;
  elapsedHours:number;
  band:"FULL"|"HALF"|"NONE";
};

export function refundPolicyAt(orderCreatedAt:Date,requestAt:Date,paidAmountCents:number):RefundPolicyResult{
  const elapsedMs=Math.max(0,requestAt.getTime()-orderCreatedAt.getTime());
  const elapsedHours=elapsedMs/(60*60*1000);
  const safePaid=Math.max(0,Math.floor(paidAmountCents));
  if(elapsedHours<=FULL_REFUND_HOURS)return{percentage:100,amount:safePaid,elapsedHours,band:"FULL"};
  if(elapsedHours<=HALF_REFUND_HOURS)return{percentage:50,amount:Math.floor(safePaid/2),elapsedHours,band:"HALF"};
  return{percentage:0,amount:0,elapsedHours,band:"NONE"};
}

export function refundPolicyLabel(percentage:number){
  if(percentage===100)return"100% refund under the 0–24 hour cancellation policy";
  if(percentage===50)return"50% refund under the >24–72 hour cancellation policy";
  return"Normally no refund after 72 hours";
}

export function isRefundablePaymentStatus(status:string){
  return status==="PAID"||status==="PARTIALLY_REFUNDED";
}

export function remainingRefundableAmount(paidAmountCents:number,alreadyRefundedCents:number){
  return Math.max(0,Math.floor(paidAmountCents)-Math.max(0,Math.floor(alreadyRefundedCents)));
}

export function formatRefundMoney(cents:number,currency:string){
  return currency+" "+(Math.max(0,Math.floor(cents))/100).toFixed(2);
}
