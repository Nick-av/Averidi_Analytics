import type {MetricDefinition} from "../metrics/metric-engine";

export const OPERATIONS_METRIC_DEFINITIONS:MetricDefinition[]=[
 {key:"OPERATIONS_COMPLETED_TOTAL",label:"Completed work",description:"Source-confirmed completed jobs or tasks in the observation period.",formula:"SUM(completed work)",requires:["OPERATIONS_COMPLETED"],format:"COUNT"},
 {key:"OPERATIONS_LABOR_HOURS",label:"Labor hours",description:"Source-confirmed productive labor hours in the observation period.",formula:"SUM(labor hours)",requires:["OPERATIONS_HOURS"],format:"HOURS"},
 {key:"OPERATIONS_PRODUCTIVITY",label:"Completed work per labor hour",description:"Completed jobs divided by productive labor hours for the same observation period.",formula:"SUM(completed work) / SUM(labor hours)",requires:["OPERATIONS_COMPLETED","OPERATIONS_HOURS"],format:"COMPLETED_PER_HOUR"},
 {key:"OPERATIONS_AVG_CYCLE_HOURS",label:"Average cycle hours",description:"Total recorded completed-work cycle hours divided by completed work count.",formula:"SUM(cycle hours) / SUM(completed work)",requires:["OPERATIONS_CYCLE_HOURS","OPERATIONS_COMPLETED"],format:"HOURS_PER_COMPLETION"},
 {key:"OPERATIONS_ERRORS_TOTAL",label:"Operational errors",description:"Source-confirmed error count in the observation period.",formula:"SUM(operational errors)",requires:["OPERATIONS_ERRORS"],format:"COUNT"},
 {key:"OPERATIONS_DEFECT_RATE",label:"Defect rate",description:"Source-confirmed defective units divided by inspected units during the same period.",formula:"SUM(defective units) / SUM(inspected units)",requires:["OPERATIONS_ERRORS","OPERATIONS_INSPECTED"],format:"PERCENT"},
];
