import {readFinanceConfiguration} from '../../engines/finance/configuration';
import {analysisConfirmationSchema,type AnalysisConfirmation} from '../../engines/analysis/query-contracts';
import {financeMetricRulesSchema,type FinanceAnalysisConfirmation} from '../../engines/finance/contracts';

/** Finance-owned preparation of the exact prepared version's confirmed analysis contract. */
export function prepareFinanceAnalysisConfirmation(semantics:unknown,versionId:string):FinanceAnalysisConfirmation{
 const root=semantics&&typeof semantics==='object'&&!Array.isArray(semantics)?semantics as Record<string,unknown>:{};
 const finance=readFinanceConfiguration(semantics);
 if(finance.versionId!==undefined&&finance.versionId!==versionId)throw Error('CONFIRMATION_REQUIRED');
 // The configuration reader already performs legacy fallback only when a scoped
 // property is absent. Preserve explicit nulls so stale settings stay invalidated.
 const source={...root,confirmedMappings:finance.confirmedMappings,metricRules:finance.metricRules};
 const domainRules=financeMetricRulesSchema.safeParse(finance.metricRules);
 const parsed=analysisConfirmationSchema.safeParse(source);
 if(!domainRules.success||domainRules.data.versionId!==versionId||!parsed.success||parsed.data.metricRules.versionId!==versionId)throw Error('CONFIRMATION_REQUIRED');
 return {...parsed.data,metricRules:domainRules.data as FinanceAnalysisConfirmation["metricRules"]};
}
