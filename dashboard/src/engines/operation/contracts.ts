import {z} from "zod";
import type {MetricContext,MetricOutcome} from "../metrics/metric-engine";
import {fieldConfirmationSchema,metricRulesBaseSchema,addNeutralMetricRuleIssues} from "../../features/datasets/metric-rules";

/** Canonical Operations field concepts owned by the Operations dashboard after Studio handoff. */
export const OPERATIONS_FIELD_CONCEPTS = [
  'OPERATIONS_COMPLETED', 'OPERATIONS_HOURS', 'OPERATIONS_CYCLE_HOURS', 'OPERATIONS_ERRORS', 'OPERATIONS_INSPECTED', 'OPERATIONS_DOWNTIME', 'OPERATIONS_DOWNTIME_HOURS', 'OPERATIONS_CAPACITY',
] as const;

/** General field concepts available during Operations-specific confirmation. */
export const OPERATIONS_BASE_FIELD_CONCEPTS=["REVENUE","COST","QUANTITY","ORDER","INVOICE","LINE_ITEM","CUSTOMER","PRODUCT","TIME","CATEGORY","CHANNEL","CUSTOMER_SEGMENT","GEOGRAPHY","STATUS","IDENTIFIER","IGNORE"] as const;

/** Metrics presented by Operations when their individual source requirements are supported. */
export const OPERATIONS_METRICS=[
 {key:'OPERATIONS_COMPLETED_TOTAL',label:'Completed work'},
 {key:'OPERATIONS_LABOR_HOURS',label:'Labor hours'},
 {key:'OPERATIONS_PRODUCTIVITY',label:'Completed work per labor hour'},
 {key:'OPERATIONS_AVG_CYCLE_HOURS',label:'Average cycle hours'},
 {key:'OPERATIONS_ERRORS_TOTAL',label:'Operational errors'},
 {key:'OPERATIONS_INSPECTED_TOTAL',label:'Inspected units'},
 {key:'OPERATIONS_DEFECT_RATE',label:'Defect rate'},
] as const;
/** Operations metric eligibility is inferred from prepared records, never saved business answers. */
export const operationsMetricRulesSchema = metricRulesBaseSchema.strip().superRefine(addNeutralMetricRuleIssues);
const operationsMappingSchema=fieldConfirmationSchema.shape.mappings.element.extend({status:z.literal("CONFIRMED").optional(),role:z.enum(["DIMENSION","MEASURE","IGNORE"]).optional()});
export const operationsAnalysisConfirmationSchema=z.object({confirmedMappings:z.array(operationsMappingSchema).min(1).max(100),metricRules:operationsMetricRulesSchema}).strict();
export type OperationsAnalysisConfirmation=z.infer<typeof operationsAnalysisConfirmationSchema>;
export type OperationsMetricRules = z.infer<typeof operationsMetricRulesSchema>;

export type OperationsMetricEligibilityEvidence={
  periodCoverage:{field:string;start:string|null;end:string|null;distinctPeriods:number;complete:boolean}[];
  repeatedTotals:{measureField:string;groupField:string;groupValue:string;value:number;rowCount:number;evidence:string}[];
  populationRelationships:{labor:{compatible:boolean;sameRecord:boolean;periodAligned:boolean;keyFields:string[];evidence:string};cycle:{compatible:boolean;sameRecord:boolean;periodAligned:boolean;keyFields:string[];evidence:string};inspection:{compatible:boolean;sameRecord:boolean;periodAligned:boolean;keyFields:string[];evidence:string}};
  cycleBasis:{field:string|null;basis:'TOTAL'|'PER_COMPLETION'|'UNKNOWN';evidence:string;alternatives?:{field:string;basis:'TOTAL'|'PER_COMPLETION'|'UNKNOWN';evidence:string}[]};
  defectSemantics:{field:string|null;basis:'DISTINCT_DEFECTIVE_UNITS'|'INCIDENTS_OR_ERRORS'|'UNKNOWN';evidence:string;unitIdentityField?:string|null;alternatives?:{field:string;basis:'DISTINCT_DEFECTIVE_UNITS'|'INCIDENTS_OR_ERRORS';unitIdentityField:string|null;evidence:string}[]};
};
export type OperationsCalculationContract = {
  versionId: string;
  context: MetricContext;
  policy: OperationsMetricRules;
  evidence?:OperationsMetricEligibilityEvidence;
};
export type OperationsCalculationResult = MetricOutcome[];
