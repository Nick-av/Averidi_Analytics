import type {MarketingMetricRules} from './contracts';
export type MarketingConfiguration={versionId?:string;confirmedMappings?:unknown;metricRules?:MarketingMetricRules|null;attribution?:unknown;[key:string]:unknown};
function record(value:unknown):Record<string,unknown>{return value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};}
/** Read Marketing-owned settings, falling back to legacy root settings for existing Marketing datasets. */
export function readMarketingConfiguration(semantics:unknown):MarketingConfiguration{
 const root=record(semantics),scoped=record(root.marketing);
 if(Object.keys(scoped).length)return {...scoped,confirmedMappings:scoped.confirmedMappings!==undefined?scoped.confirmedMappings:root.confirmedMappings,metricRules:scoped.metricRules!==undefined?scoped.metricRules:root.metricRules} as MarketingConfiguration;
 return {versionId:typeof root.versionId==='string'?root.versionId:undefined,confirmedMappings:root.confirmedMappings,metricRules:root.metricRules as MarketingMetricRules|null|undefined};
}
/** Update Marketing-owned settings without mutating Finance, Sales or shared settings. */
export function mergeMarketingConfiguration(semantics:unknown,update:MarketingConfiguration):Record<string,unknown>{
 const root=record(semantics),current=record(root.marketing);
 return {...root,marketing:{...current,...update}};
}


/** Remove migrated Marketing answer/evidence flags; source interpretation owns attribution and spend policy. */
export function invalidateMarketingMetricRules(value:unknown,changedConcepts:ReadonlySet<string>){
 if(value===null||value===undefined)return value;
 const next={...record(value)};
 for(const key of ['marketingAttribution','marketingSpendDeduplicated','marketingSpendAggregationStatus','marketingDeduplicatedSpendGroups','marketingSourceAttributedRevenueField','marketingSourceAttributedConversionField','marketingCurrencyField','marketingFractionalConversions','marketingAcquisitionsConfirmed'])delete next[key];
 if(changedConcepts.has('CURRENCY')){next.currency=null;next.currencyMode='UNSPECIFIED';}
 return next;
}
