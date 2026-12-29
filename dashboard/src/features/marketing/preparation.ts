import {readMarketingConfiguration} from '../../engines/marketing/configuration';
import {interpretMarketing} from '../../engines/marketing/interpret';
import type {DashboardPreparedData} from '../../engines/ingestion/ingest';
import type {MarketingConcept,MarketingInterpretation} from '../../engines/marketing/contracts';
import {marketingAnalysisConfirmationSchema,type MarketingAnalysisConfirmation,marketingMetricRulesSchema} from '../../engines/marketing/contracts';

/** Marketing validates only its own policy and neutral dataset metadata. */
export function prepareMarketingAnalysisConfirmation(semantics:unknown,versionId:string):MarketingAnalysisConfirmation{
 const marketing=readMarketingConfiguration(semantics);
 const confirmedMappings=marketing.confirmedMappings??[];
 const hasSavedMappings=Array.isArray(confirmedMappings)&&confirmedMappings.length>0;
 if(hasSavedMappings&&marketing.versionId!==undefined&&marketing.versionId!==versionId)throw Error('CONFIRMATION_REQUIRED');
 const savedRules=marketing.metricRules;
 const savedRulesVersion=savedRules&&typeof savedRules==='object'&&!Array.isArray(savedRules)?(savedRules as Record<string,unknown>).versionId:undefined;
 const rulesInput=!hasSavedMappings&&savedRulesVersion!==versionId?{versionId}:savedRules??{versionId};
 const rules=marketingMetricRulesSchema.safeParse(rulesInput);
 if(!rules.success||rules.data.versionId!==versionId)throw Error('CONFIRMATION_REQUIRED');
 const parsed=marketingAnalysisConfirmationSchema.safeParse({confirmedMappings,metricRules:rules.data});
 if(!parsed.success)throw Error('CONFIRMATION_REQUIRED');
 return parsed.data;
}

/** Run the Marketing-owned interpreter on the exact prepared version and its confirmed field corrections. */
export function prepareMarketingInterpretation(prepared:DashboardPreparedData,confirmation:MarketingAnalysisConfirmation):MarketingInterpretation{
 const overrides=Object.fromEntries(confirmation.confirmedMappings.map(mapping=>[mapping.sourceField,mapping.canonicalConcept==='IGNORE'?'UNKNOWN':mapping.canonicalConcept])) as Record<string,MarketingConcept>;
 return interpretMarketing(prepared,overrides);
}
