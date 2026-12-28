import {readOperationsConfiguration} from '../../engines/operation/configuration';
import {operationsAnalysisConfirmationSchema,operationsMetricRulesSchema,type OperationsAnalysisConfirmation} from '../../engines/operation/contracts';

/** Operations validates only its own policy and neutral dataset metadata. */
export function prepareOperationsAnalysisConfirmation(semantics:unknown,versionId:string):OperationsAnalysisConfirmation{
 const operations=readOperationsConfiguration(semantics);
 if(operations.versionId!==undefined&&operations.versionId!==versionId)throw Error('CONFIRMATION_REQUIRED');
 const rules=operationsMetricRulesSchema.safeParse(operations.metricRules);
 if(!rules.success||rules.data.versionId!==versionId)throw Error('CONFIRMATION_REQUIRED');
 const parsed=operationsAnalysisConfirmationSchema.safeParse({confirmedMappings:operations.confirmedMappings,metricRules:rules.data});
 if(!parsed.success)throw Error('CONFIRMATION_REQUIRED');
 return parsed.data;
}
