import {z} from "zod";
import type {DashboardPreparedData} from "../ingestion/ingest";
import type {AnalysisConfirmation,AnalysisQuery} from "../analysis/query-contracts";

/** Finance-owned calculation assumptions. Shared dataset identity and transport fields live outside this contract. */
export const financeMetricRulesShape = {
  revenueBasis: z.enum(["NET","GROSS","UNKNOWN"]),
  costBasis: z.enum(["COGS","UNKNOWN"]),
  refundsIncluded: z.boolean().nullable(),
  discountsIncluded: z.boolean().nullable(),
  taxIncluded: z.boolean().nullable(),
  shippingIncluded: z.boolean().nullable(),
  cancellationTreatment: z.enum(["UNKNOWN","ALREADY_EXCLUDED","EXCLUDE_ROWS"]),
  returnTreatment: z.enum(["UNKNOWN","ALREADY_NETTED","DEDUCT_RETURNED_UNITS"]),
} as const;

export const financeMetricRulesSchema = z.object({versionId:z.string().min(1).max(128),...financeMetricRulesShape}).passthrough();
export type FinanceMetricRules = z.infer<typeof financeMetricRulesSchema>;
/** Finance confirmation retains shared dataset transport metadata but narrows business rules to Finance's schema. */
export type FinanceAnalysisConfirmation = Omit<AnalysisConfirmation,"metricRules"|"salesEngine"> & {
  metricRules: AnalysisConfirmation["metricRules"] & FinanceMetricRules;
};

/** Finance calculation inputs are explicit and do not depend on Marketing or Operations policy. */
export type FinanceCalculationContract = {
  prepared: DashboardPreparedData;
  versionId: string;
  confirmation: FinanceAnalysisConfirmation;
  qualityStatus: "PASS" | "FAIL";
  query?: AnalysisQuery;
};
