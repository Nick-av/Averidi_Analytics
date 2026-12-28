import {z} from "zod";
import type {DashboardPreparedData} from "../ingestion/ingest";
import type {AnalysisQuery} from "../analysis/query-contracts";
import {fieldConfirmationSchema} from "../../features/datasets/metric-rules";
import {rowGrains} from "../understanding/row-grain";
import {unitRulesSchema} from "../metrics/units";

/** Finance-owned calculation assumptions plus neutral dataset metadata Finance consumes. */
export const financeMetricRulesSchema = z.object({
  versionId:z.string().min(1).max(128),
  grain:z.enum(rowGrains),
  timezone:z.string().min(1).max(80).refine(value=>{try{new Intl.DateTimeFormat("en-US",{timeZone:value});return true;}catch{return false;}},"Invalid business timezone").nullable().optional(),
  units:unitRulesSchema.optional(),
  rowAmountsConfirmed:z.boolean().optional(),
  currency:z.string().regex(/^[A-Z]{3}$/).nullable(),
  currencyMode:z.enum(["SINGLE","MULTI","UNSPECIFIED"]),
  revenueBasis:z.enum(["NET","GROSS","UNKNOWN"]),
  costBasis:z.enum(["COGS","UNKNOWN"]),
  refundsIncluded:z.boolean().nullable(),
  discountsIncluded:z.boolean().nullable(),
  taxIncluded:z.boolean().nullable(),
  shippingIncluded:z.boolean().nullable(),
  cancellationTreatment:z.enum(["UNKNOWN","ALREADY_EXCLUDED","EXCLUDE_ROWS"]),
  returnTreatment:z.enum(["UNKNOWN","ALREADY_NETTED","DEDUCT_RETURNED_UNITS"]),
}).superRefine((value,ctx)=>{
  if(value.currencyMode==="SINGLE"&&!value.currency)ctx.addIssue({code:"custom",message:"A single-currency dataset requires a currency."});
  if(value.currencyMode!=="SINGLE"&&value.currency)ctx.addIssue({code:"custom",message:"Currency may only be set for confirmed single-currency data."});
});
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
