import {readMarketingConfiguration} from '../../engines/marketing/configuration';
import {analysisConfirmationSchema,type AnalysisConfirmation} from '../../engines/analysis/query-contracts';

/** Marketing-owned preparation of the exact prepared version's confirmed analysis contract. */
export function prepareMarketingAnalysisConfirmation(semantics:unknown,versionId:string):AnalysisConfirmation{
 const root=semantics&&typeof semantics==='object'&&!Array.isArray(semantics)?semantics as Record<string,unknown>:{};
 const marketing=readMarketingConfiguration(semantics);
 if(marketing.versionId!==undefined&&marketing.versionId!==versionId)throw Error('CONFIRMATION_REQUIRED');
 const source={...root,confirmedMappings:marketing.confirmedMappings??root.confirmedMappings,metricRules:marketing.metricRules??root.metricRules};
 const parsed=analysisConfirmationSchema.safeParse(source);
 if(!parsed.success||parsed.data.metricRules.versionId!==versionId)throw Error('CONFIRMATION_REQUIRED');
 return parsed.data;
}
