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


/** Remove migrated questionnaire values; only currency metadata is reset by a currency-field correction. */
export function invalidateFinanceMetricRules(value:unknown,changedConcepts:ReadonlySet<string>){
 if(value===null||value===undefined)return value;
 const next={...record(value)};
 for(const key of ['revenueBasis','costBasis','refundsIncluded','discountsIncluded','taxIncluded','shippingIncluded','cancellationTreatment','returnTreatment','currency','currencyMode'])delete next[key];
 if(changedConcepts.has('CURRENCY')){next.currency=null;next.currencyMode='UNSPECIFIED';}
 return next;
}
