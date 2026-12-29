import {readOperationsConfiguration} from '../../engines/operation/configuration';
import {operationsAnalysisConfirmationSchema,operationsMetricRulesSchema,type OperationsAnalysisConfirmation} from '../../engines/operation/contracts';

/** Operations validates its own field mappings and creates version-bound neutral defaults automatically. */
export function prepareOperationsAnalysisConfirmation(semantics:unknown,versionId:string):OperationsAnalysisConfirmation{
 const operations=readOperationsConfiguration(semantics);
 if(operations.versionId!==undefined&&operations.versionId!==versionId)throw Error('CONFIRMATION_REQUIRED');
 const savedRules=operationsMetricRulesSchema.safeParse(operations.metricRules);
 const rules=savedRules.success&&savedRules.data.versionId===versionId
  ?savedRules
  :operationsMetricRulesSchema.safeParse({versionId,grain:'RECORD',currency:null,currencyMode:'UNSPECIFIED'});
 if(!rules.success)throw Error('CONFIRMATION_REQUIRED');
 const parsed=operationsAnalysisConfirmationSchema.safeParse({confirmedMappings:operations.confirmedMappings,metricRules:rules.data});
 if(!parsed.success)throw Error('CONFIRMATION_REQUIRED');
 return parsed.data;
}
