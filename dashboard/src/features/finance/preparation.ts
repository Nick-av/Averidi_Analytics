import {readFinanceConfiguration} from '../../engines/finance/configuration';
import {analysisConfirmationSchema,type AnalysisConfirmation} from '../../engines/analysis/query-contracts';

/** Finance-owned preparation of the exact prepared version's confirmed analysis contract. */
export function prepareFinanceAnalysisConfirmation(semantics:unknown,versionId:string):AnalysisConfirmation{
 const root=semantics&&typeof semantics==='object'&&!Array.isArray(semantics)?semantics as Record<string,unknown>:{};
 const finance=readFinanceConfiguration(semantics);
 const source={...root,confirmedMappings:finance.confirmedMappings??root.confirmedMappings,metricRules:finance.metricRules??root.metricRules};
 const parsed=analysisConfirmationSchema.safeParse(source);
 if(!parsed.success||parsed.data.metricRules.versionId!==versionId)throw Error('CONFIRMATION_REQUIRED');
 if(finance.versionId!==undefined&&finance.versionId!==versionId)throw Error('CONFIRMATION_REQUIRED');
 return parsed.data;
}
