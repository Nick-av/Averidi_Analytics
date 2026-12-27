type OperationsConfiguration={confirmedMappings?:unknown;metricRules?:unknown};
function record(value:unknown):Record<string,unknown>{return value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};}
export function readOperationsConfiguration(semantics:unknown):OperationsConfiguration{
 const root=record(semantics),nested=record(root.operations);
 return {
  confirmedMappings:nested.confirmedMappings??root.confirmedMappings,
  metricRules:nested.metricRules??root.metricRules,
 };
}
export function mergeOperationsConfiguration(semantics:unknown,update:OperationsConfiguration):Record<string,unknown>{
 const root=record(semantics),existing=record(root.operations);
 return {...root,operations:{...existing,...update}};
}
