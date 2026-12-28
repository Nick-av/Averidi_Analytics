import {readMarketingConfiguration} from '../../engines/marketing/configuration';
import {analysisConfirmationSchema,type AnalysisConfirmation} from '../../engines/analysis/query-contracts';
import {marketingMetricRulesSchema} from '../../engines/marketing/contracts';

/** Marketing-owned preparation of the exact prepared version's confirmed analysis contract. */
export function prepareMarketingAnalysisConfirmation(semantics:unknown,versionId:string):AnalysisConfirmation{
 const root=semantics&&typeof semantics==='object'&&!Array.isArray(semantics)?semantics as Record<string,unknown>:{};
 const marketing=readMarketingConfiguration(semantics);
 if(marketing.versionId!==undefined&&marketing.versionId!==versionId)throw Error('CONFIRMATION_REQUIRED');
 // The configuration reader already performs legacy fallback only when a scoped
 // property is absent. Preserve explicit nulls so stale settings stay invalidated.
 const source={...root,confirmedMappings:marketing.confirmedMappings,metricRules:marketing.metricRules};
 const domainRules=marketingMetricRulesSchema.safeParse(marketing.metricRules);
 const parsed=analysisConfirmationSchema.safeParse(source);
 if(!domainRules.success||domainRules.data.versionId!==versionId||!parsed.success||parsed.data.metricRules.versionId!==versionId)throw Error('CONFIRMATION_REQUIRED');
 return parsed.data;
}
