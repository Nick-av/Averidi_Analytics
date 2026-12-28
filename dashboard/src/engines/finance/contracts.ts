import {z} from "zod";
import type {DashboardPreparedData} from "../ingestion/ingest";
import type {AnalysisQuery} from "../analysis/query-contracts";
import {fieldConfirmationSchema,metricRulesBaseSchema,addNeutralMetricRuleIssues} from "../../features/datasets/metric-rules";
import {rowGrains} from "../understanding/row-grain";
import {unitRulesSchema} from "../metrics/units";

/** Finance-owned calculation assumptions plus neutral dataset metadata Finance consumes. */
export const financeMetricRulesShape = {
  revenueBasis:z.enum(["NET","GROSS","UNKNOWN"]),
  costBasis:z.enum(["COGS","UNKNOWN"]),
  refundsIncluded:z.boolean().nullable(),
  discountsIncluded:z.boolean().nullable(),
  taxIncluded:z.boolean().nullable(),
  shippingIncluded:z.boolean().nullable(),
  cancellationTreatment:z.enum(["UNKNOWN","ALREADY_EXCLUDED","EXCLUDE_ROWS"]),
  returnTreatment:z.enum(["UNKNOWN","ALREADY_NETTED","DEDUCT_RETURNED_UNITS"]),
} as const;
export const financeMetricRulesSchema = metricRulesBaseSchema.extend(financeMetricRulesShape).strip().superRefine(addNeutralMetricRuleIssues);
export type FinanceMetricRules = z.infer<typeof financeMetricRulesSchema>;

const financeMappingSchema=fieldConfirmationSchema.shape.mappings.element.extend({
  status:z.literal("CONFIRMED").optional(),
  role:z.enum(["DIMENSION","MEASURE","IGNORE"]).optional(),
});
/** Finance confirmation is a standalone domain contract; it contains no Sales, Marketing or Operations policy. */
export const financeAnalysisConfirmationSchema=z.object({
  confirmedMappings:z.array(financeMappingSchema).min(1).max(100),
  metricRules:financeMetricRulesSchema,
}).strict();
export type FinanceAnalysisConfirmation=z.infer<typeof financeAnalysisConfirmationSchema>;

/** Complete Finance calculation boundary. Shared transport supplies only prepared rows and version identity. */
export type FinanceCalculationContract = {
  prepared: DashboardPreparedData;
  versionId: string;
  confirmation: FinanceAnalysisConfirmation;
  qualityStatus: "PASS" | "FAIL";
  query?: AnalysisQuery;
};
