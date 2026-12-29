import {readFinanceConfiguration} from '../../engines/finance/configuration';
import {financeAnalysisConfirmationSchema,financeMetricRulesSchema,type FinanceAnalysisConfirmation} from '../../engines/finance/contracts';

/** Finance-owned preparation validates only Finance policy and the neutral fields it consumes. */
export function prepareFinanceAnalysisConfirmation(semantics:unknown,versionId:string):FinanceAnalysisConfirmation{
 const finance=readFinanceConfiguration(semantics);
 if(finance.versionId!==undefined&&finance.versionId!==versionId)throw Error('CONFIRMATION_REQUIRED');
 const rules=financeMetricRulesSchema.safeParse(finance.metricRules??{versionId});
 if(!rules.success||rules.data.versionId!==versionId)throw Error('CONFIRMATION_REQUIRED');
 const parsed=financeAnalysisConfirmationSchema.safeParse({
  confirmedMappings:finance.confirmedMappings??[],
  metricRules:rules.data,
 });
 if(!parsed.success)throw Error('CONFIRMATION_REQUIRED');
 return parsed.data;
}
