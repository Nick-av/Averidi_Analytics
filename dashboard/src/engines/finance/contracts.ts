import {z} from "zod";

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

/** Finance calculation inputs are explicit and do not depend on Marketing or Operations policy. */
export type FinanceCalculationContract<TPreparedRows = unknown, TMapping = unknown> = {
  versionId: string;
  rows: readonly TPreparedRows[];
  mappings: readonly TMapping[];
  rules: FinanceMetricRules;
};
