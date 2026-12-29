import type {FinanceMetricRules} from './contracts';
export type FinanceConfiguration={versionId?:string;confirmedMappings?:unknown;metricRules?:FinanceMetricRules|null;[key:string]:unknown};
function record(value:unknown):Record<string,unknown>{return value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};}
function sourceDrivenFinanceRules(value:unknown):FinanceMetricRules|null|undefined{
 if(value===null||value===undefined)return value;
 const next={...record(value)};
 for(const key of ['revenueBasis','costBasis','refundsIncluded','discountsIncluded','taxIncluded','shippingIncluded','cancellationTreatment','returnTreatment','currency','currencyMode','grain','rowAmountsConfirmed'])delete next[key];
 return next as FinanceMetricRules;
}

/** Read Finance-owned settings, falling back to legacy root settings for existing datasets. */
export function readFinanceConfiguration(semantics:unknown):FinanceConfiguration{
 const root=record(semantics);
 const scoped=record(root.finance);
 if(Object.keys(scoped).length)return {...scoped,confirmedMappings:scoped.confirmedMappings!==undefined?scoped.confirmedMappings:root.confirmedMappings,metricRules:sourceDrivenFinanceRules(scoped.metricRules!==undefined?scoped.metricRules:root.metricRules)} as FinanceConfiguration;
 return {confirmedMappings:root.confirmedMappings,metricRules:sourceDrivenFinanceRules(root.metricRules)};
}

/** Update Finance-owned settings without mutating or replacing any other dashboard's settings. */
export function mergeFinanceConfiguration(semantics:unknown,update:FinanceConfiguration):Record<string,unknown>{
 const root=record(semantics);
 const current=record(root.finance);
 return {...root,finance:{...current,...update}};
}


/** Remove migrated questionnaire values; currency is always inferred from Finance source evidence. */
export function invalidateFinanceMetricRules(value:unknown,_changedConcepts:ReadonlySet<string>){
 if(value===null||value===undefined)return value;
 const next={...record(value)};
 for(const key of ['revenueBasis','costBasis','refundsIncluded','discountsIncluded','taxIncluded','shippingIncluded','cancellationTreatment','returnTreatment','currency','currencyMode','grain','rowAmountsConfirmed'])delete next[key];
 return next;
}
