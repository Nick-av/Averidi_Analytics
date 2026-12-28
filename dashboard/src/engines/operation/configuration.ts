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


/** Invalidate only Operations-owned assumptions; a version change clears all of them. */
export function invalidateOperationsMetricRules(value:unknown,changedConcepts:ReadonlySet<string>,versionChanged=false){
 if(value===null||value===undefined)return value;
 const next={...record(value)};
 const has=(...concepts:string[])=>concepts.some(concept=>changedConcepts.has(concept));
 if(versionChanged||[...changedConcepts].some(concept=>concept.startsWith('OPERATIONS_'))||has('TIME','PERIOD','DAY'))delete next.operationsPeriodConfirmed;
 if(versionChanged||has('OPERATIONS_HOURS','OPERATIONS_COMPLETED'))delete next.operationsHoursBasisConfirmed;
 if(versionChanged||has('OPERATIONS_CYCLE_HOURS','OPERATIONS_COMPLETED'))delete next.operationsCycleTimeBasisConfirmed;
 if(versionChanged||has('OPERATIONS_ERRORS','OPERATIONS_INSPECTED')){delete next.operationsErrorsAreDefectiveUnits;delete next.operationsInspectionPopulationConfirmed;}
 if(versionChanged||has('OPERATIONS_COMPLETED','OPERATIONS_HOURS'))delete next.operationsLaborPopulationConfirmed;
 if(versionChanged||has('OPERATIONS_COMPLETED','OPERATIONS_CYCLE_HOURS'))delete next.operationsCyclePopulationConfirmed;
 return next;
}
