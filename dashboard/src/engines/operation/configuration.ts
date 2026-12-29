import type {OperationsMetricRules} from './contracts';
export type OperationsConfiguration={versionId?:string;confirmedMappings?:unknown;metricRules?:OperationsMetricRules|null};
function record(value:unknown):Record<string,unknown>{return value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};}
export function readOperationsConfiguration(semantics:unknown):OperationsConfiguration{
 const root=record(semantics),nested=record(root.operations);
 return {
  versionId:typeof nested.versionId==='string'?nested.versionId:typeof root.versionId==='string'?root.versionId:undefined,
  // Legacy root mappings were populated by the old generic auto-confirm path.
  // Do not promote them to Operations-confirmed mappings during migration.
  confirmedMappings:nested.confirmedMappings??[],
  metricRules:(nested.metricRules!==undefined?nested.metricRules:root.metricRules) as OperationsMetricRules|null|undefined,
 };
}
export function mergeOperationsConfiguration(semantics:unknown,update:OperationsConfiguration):Record<string,unknown>{
 const root=record(semantics),existing=record(root.operations);
 return {...root,operations:{...existing,...update}};
}


/** Remove obsolete saved Operations answers; a version change resets only version-bound currency metadata. */
export function invalidateOperationsMetricRules(value:unknown,_changedConcepts:ReadonlySet<string>,versionChanged=false){
 if(value===null||value===undefined)return value;
 const next={...record(value)};
 for(const key of ['operationsPeriodConfirmed','operationsHoursBasisConfirmed','operationsCycleTimeBasisConfirmed','operationsErrorsAreDefectiveUnits','operationsLaborPopulationConfirmed','operationsCyclePopulationConfirmed','operationsInspectionPopulationConfirmed'])delete next[key];
 if(versionChanged){next.currency=null;next.currencyMode='UNSPECIFIED';}
 return next;
}
