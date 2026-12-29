import type {MetricDefinition} from "../metrics/metric-engine";

export const OPERATIONS_METRIC_DEFINITIONS:MetricDefinition[]=[
 {key:"OPERATIONS_COMPLETED_TOTAL",label:"Completed work",description:"Completed jobs or tasks supported by the prepared records.",formula:"SUM(completed work)",requires:["OPERATIONS_COMPLETED"],format:"COUNT"},
 {key:"OPERATIONS_LABOR_HOURS",label:"Labor hours",description:"Productive labor hours supported by the prepared records.",formula:"SUM(labor hours)",requires:["OPERATIONS_HOURS"],format:"HOURS"},
 {key:"OPERATIONS_PRODUCTIVITY",label:"Completed work per labor hour",description:"Completed jobs divided by productive labor hours over the same selected prepared records.",formula:"SUM(completed work) / SUM(labor hours)",requires:["OPERATIONS_COMPLETED","OPERATIONS_HOURS"],format:"COMPLETED_PER_HOUR"},
 {key:"OPERATIONS_AVG_CYCLE_HOURS",label:"Average cycle hours",description:"Average cycle duration using an inferred total-duration or per-completion basis on the same selected records.",formula:"TOTAL: SUM(cycle hours) / SUM(completed work); PER-COMPLETION: SUM(cycle hours × completed work) / SUM(completed work)",requires:["OPERATIONS_CYCLE_HOURS","OPERATIONS_COMPLETED"],format:"HOURS_PER_COMPLETION"},
 {key:"OPERATIONS_ERRORS_TOTAL",label:"Operational errors",description:"Operational error count supported by the prepared records.",formula:"SUM(operational errors)",requires:["OPERATIONS_ERRORS"],format:"COUNT"},
 {key:"OPERATIONS_INSPECTED_TOTAL",label:"Inspected units",description:"Inspected-unit count supported by valid inspection records.",formula:"SUM(inspected units)",requires:["OPERATIONS_INSPECTED"],format:"COUNT"},
 {key:"OPERATIONS_DEFECT_RATE",label:"Defect rate",description:"Explicitly identified defective units divided by inspected units on the same selected records.",formula:"SUM(defective units) / SUM(inspected units)",requires:["OPERATIONS_ERRORS","OPERATIONS_INSPECTED"],format:"PERCENT"},
];
