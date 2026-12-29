import {z} from "zod";
import type {DashboardPreparedData} from "../ingestion/ingest";
import type {AnalysisQuery} from "../analysis/query-contracts";
import {fieldConfirmationSchema,metricRulesBaseSchema} from "../../features/datasets/metric-rules";
import type {FinanceInterpretation} from "./interpret";

/** Finance consumes only version identity, source-calendar settings and unit conversions. Currency and business assumptions are inferred from Finance source data. Legacy keys remain tolerated for migration but are never required or consumed. */
export const financeMetricRulesSchema = metricRulesBaseSchema.pick({versionId:true,timezone:true,units:true}).passthrough();
export type FinanceMetricRules = z.infer<typeof financeMetricRulesSchema>;

const financeMappingSchema=fieldConfirmationSchema.shape.mappings.element.extend({
  status:z.literal("CONFIRMED").optional(),
  role:z.enum(["DIMENSION","MEASURE","IGNORE"]).optional(),
});
export const financeAnalysisConfirmationSchema=z.object({
  confirmedMappings:z.array(financeMappingSchema).max(100),
  metricRules:financeMetricRulesSchema,
}).strict();
export type FinanceAnalysisConfirmation=z.infer<typeof financeAnalysisConfirmationSchema>;

export const financeInterpretationSchema=z.object({
 version:z.literal(1),
 fields:z.array(z.object({sourceField:z.string(),role:z.string().nullable(),confidence:z.number().min(0).max(1),evidence:z.array(z.string()),alternatives:z.array(z.string()),ambiguous:z.boolean(),confirmed:z.boolean(),confirmationSource:z.enum(['AUTO','USER']).optional(),dataType:z.string().optional(),complete:z.boolean().optional(),distinctCount:z.number().optional(),unique:z.boolean().optional(),numeric:z.boolean().optional()})),
 autoConfirmedMappings:z.array(z.object({sourceField:z.string(),canonicalConcept:z.string(),confidence:z.number(),evidence:z.array(z.string()),confirmationSource:z.enum(['AUTO','USER']).optional()})),
 confirmedMappings:z.array(z.object({sourceField:z.string(),canonicalConcept:z.string(),confidence:z.number(),evidence:z.array(z.string()),confirmationSource:z.enum(['AUTO','USER']).optional()})),
 rowGrain:z.object({level:z.enum(["LINE_ITEM","DOCUMENT","TRANSACTION","RECORD","UNKNOWN"]),keyFields:z.array(z.string()),evidence:z.string()}),
 transactionRelationships:z.array(z.object({parentField:z.string(),childField:z.string(),relationship:z.enum(['ONE_TO_ONE','ONE_TO_MANY','MANY_TO_ONE','MANY_TO_MANY','UNKNOWN']),parentCount:z.number().int().nonnegative(),childCount:z.number().int().nonnegative(),evidence:z.string()})),
 reportingPeriod:z.object({dateFields:z.array(z.string()),primaryDateField:z.string().nullable(),start:z.string().nullable(),end:z.string().nullable(),coverageDays:z.number().nullable(),evidence:z.string()}),
 currency:z.object({field:z.string().nullable(),values:z.array(z.string()),mode:z.enum(["SINGLE","MULTI","UNSPECIFIED"]),conflict:z.boolean().optional(),evidence:z.string()}),
 repeatedDocumentTotals:z.object({fields:z.array(z.string()),documentField:z.string().nullable(),repeatedFields:z.array(z.string()),evidence:z.array(z.string())}),
 cancellation:z.object({statusField:z.string().nullable(),statusFields:z.array(z.string()).optional(),ambiguous:z.boolean().optional(),excludedStatuses:z.array(z.string()),excludedRows:z.number().int().nonnegative(),evidence:z.string()}).optional(),
 revenueBasis:z.object({recordedField:z.string().nullable(),recordedMatches:z.enum(['GROSS','NET','UNKNOWN']),discountIncluded:z.boolean().nullable().optional(),refundIncluded:z.boolean().nullable().optional(),discountsAligned:z.boolean().nullable().optional(),refundsAligned:z.boolean().nullable().optional(),refundRelationshipEvidence:z.string().optional(),returnsAligned:z.boolean().nullable().optional(),returnAmountAligned:z.boolean().nullable().optional(),returnQuantityAligned:z.boolean().nullable().optional(),taxAligned:z.boolean().nullable().optional(),shippingAligned:z.boolean().nullable().optional(),taxIncluded:z.boolean().nullable(),shippingIncluded:z.boolean().nullable(),taxShippingIncluded:z.boolean().nullable(),evidence:z.string()}).optional(),
 warnings:z.array(z.string()),notes:z.array(z.string()),
});
export type FinanceInterpretationContract=z.infer<typeof financeInterpretationSchema>;

/** Finance calculation boundary: prepared rows, Finance policy and exact version identity. */
export type FinanceCalculationContract = {
  prepared: DashboardPreparedData;
  versionId: string;
  confirmation: FinanceAnalysisConfirmation;
  qualityStatus: "PASS" | "FAIL";
  query?: AnalysisQuery;
  interpretation?:FinanceInterpretation;
};
