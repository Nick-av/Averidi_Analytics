import {readMarketingConfiguration} from '../../engines/marketing/configuration';
import {interpretMarketing} from '../../engines/marketing/interpret';
import type {DashboardPreparedData} from '../../engines/ingestion/ingest';
import type {MarketingConcept,MarketingInterpretation} from '../../engines/marketing/contracts';
import {marketingAnalysisConfirmationSchema,type MarketingAnalysisConfirmation,marketingMetricRulesSchema} from '../../engines/marketing/contracts';

/** Marketing validates only its own policy and neutral dataset metadata. */
export function prepareMarketingAnalysisConfirmation(semantics:unknown,versionId:string):MarketingAnalysisConfirmation{
 const marketing=readMarketingConfiguration(semantics);
 if(marketing.versionId!==undefined&&marketing.versionId!==versionId)throw Error('CONFIRMATION_REQUIRED');
 const rules=marketingMetricRulesSchema.safeParse(marketing.metricRules??{versionId});
 if(!rules.success||rules.data.versionId!==versionId)throw Error('CONFIRMATION_REQUIRED');
 const parsed=marketingAnalysisConfirmationSchema.safeParse({confirmedMappings:marketing.confirmedMappings??[],metricRules:rules.data});
 if(!parsed.success)throw Error('CONFIRMATION_REQUIRED');
 return parsed.data;
}

/** Run the Marketing-owned interpreter on the exact prepared version and its confirmed field corrections. */
export function prepareMarketingInterpretation(prepared:DashboardPreparedData,confirmation:MarketingAnalysisConfirmation):MarketingInterpretation{
 const overrides=Object.fromEntries(confirmation.confirmedMappings.map(mapping=>[mapping.sourceField,mapping.canonicalConcept==='IGNORE'?'UNKNOWN':mapping.canonicalConcept])) as Record<string,MarketingConcept>;
 return interpretMarketing(prepared,overrides);
}
