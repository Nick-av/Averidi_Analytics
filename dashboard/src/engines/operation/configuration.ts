import type {OperationsMetricRules} from './contracts';
export type OperationsConfiguration={versionId?:string;confirmedMappings?:unknown;metricRules?:OperationsMetricRules|null};
function record(value:unknown):Record<string,unknown>{return value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};}
export function readOperationsConfiguration(semantics:unknown):OperationsConfiguration{
 const root=record(semantics),nested=record(root.operations);
 return {
  versionId:typeof nested.versionId==='string'?nested.versionId:undefined,
  // Legacy root mappings were populated by the old generic auto-confirm path.
  // Do not promote them to Operations-confirmed mappings during migration.
  confirmedMappings:nested.confirmedMappings??[],
  metricRules:(nested.metricRules??root.metricRules) as OperationsMetricRules|null|undefined,
 };
}
export function mergeOperationsConfiguration(semantics:unknown,update:OperationsConfiguration):Record<string,unknown>{
 const root=record(semantics),existing=record(root.operations);
 return {...root,operations:{...existing,...update}};
}
