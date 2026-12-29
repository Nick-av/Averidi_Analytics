import type {FinanceMetricRules} from './contracts';
export type FinanceConfiguration={versionId?:string;confirmedMappings?:unknown;metricRules?:FinanceMetricRules|null;[key:string]:unknown};
function record(value:unknown):Record<string,unknown>{return value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};}

/** Read Finance-owned settings, falling back to legacy root settings for existing datasets. */
export function readFinanceConfiguration(semantics:unknown):FinanceConfiguration{
 const root=record(semantics);
 const scoped=record(root.finance);
 if(Object.keys(scoped).length)return {...scoped,confirmedMappings:scoped.confirmedMappings!==undefined?scoped.confirmedMappings:root.confirmedMappings,metricRules:scoped.metricRules!==undefined?scoped.metricRules:root.metricRules} as FinanceConfiguration;
 return {confirmedMappings:root.confirmedMappings,metricRules:root.metricRules as FinanceMetricRules|null|undefined};
}

/** Update Finance-owned settings without mutating or replacing any other dashboard's settings. */
export function mergeFinanceConfiguration(semantics:unknown,update:FinanceConfiguration):Record<string,unknown>{
 const root=record(semantics);
 const current=record(root.finance);
 return {...root,finance:{...current,...update}};
}


/** Invalidate only Finance-owned assumptions when Finance field meanings change. */
export function invalidateFinanceMetricRules(value:unknown,changedConcepts:ReadonlySet<string>){
 if(value===null||value===undefined)return value;
 const next={...record(value)};
 const has=(...concepts:string[])=>concepts.some(concept=>changedConcepts.has(concept));
 if(has('REVENUE','RECORDED_REVENUE','GROSS','GROSS_REVENUE','NET_REVENUE','PRE_DISCOUNT_SALES','REFUND_ELIGIBLE_SALES','REFUND','DISCOUNT','TAX','SHIPPING'))next.revenueBasis='UNKNOWN';
 if(has('COST','TOTAL_COST','COGS','OPERATING_EXPENSE','OTHER_COST','UNIT_COST','PROFIT'))next.costBasis='UNKNOWN';
 if(has('REFUND','REFUND_ELIGIBLE_SALES'))next.refundsIncluded=null;
 if(has('DISCOUNT','PRE_DISCOUNT_SALES'))next.discountsIncluded=null;
 if(has('TAX'))next.taxIncluded=null;
 if(has('SHIPPING'))next.shippingIncluded=null;
 if(has('REFUND','RETURN_QUANTITY','RETURN_AMOUNT'))next.returnTreatment='UNKNOWN';
 if(has('STATUS'))next.cancellationTreatment='UNKNOWN';
 if(has('CURRENCY')){next.currency=null;next.currencyMode='UNSPECIFIED';}
 return next;
}
