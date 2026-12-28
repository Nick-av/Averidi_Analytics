import {z} from 'zod';
import {UNKNOWN_METRIC_SEMANTICS} from '../metrics/metric-catalog';
import type {MetricSemantics} from '../metrics/metric-engine';
import type {UnitRules} from '../metrics/units';
import {metricRulesBaseSchema,addNeutralMetricRuleIssues} from '../../features/datasets/metric-rules';

/** Sales-owned field concepts and confirmation rules. */
export const salesConfirmedConcepts = [
 'REFUND','DISCOUNT','RETURN_QUANTITY','PRE_DISCOUNT_SALES',
 'REFUND_ELIGIBLE_SALES','GROSS_SOLD_QUANTITY','SALES_OPEN_PIPELINE_VALUE',
 'SALES_REPRESENTATIVE','SALES_OPPORTUNITY_OPENED','SALES_OPPORTUNITY_CLOSED',
 'SALES_OPPORTUNITY_ID','SALES_OPPORTUNITY_STAGE','SALES_OPPORTUNITY_QUALIFIED'
] as const;

export const salesMeasureConcepts = [
 'REFUND','DISCOUNT','RETURN_QUANTITY','PRE_DISCOUNT_SALES',
 'REFUND_ELIGIBLE_SALES','GROSS_SOLD_QUANTITY','SALES_OPEN_PIPELINE_VALUE'
] as const;
export const salesDimensionConcepts = ['SALES_REPRESENTATIVE','SALES_OPPORTUNITY_OPENED','SALES_OPPORTUNITY_CLOSED','SALES_OPPORTUNITY_ID','SALES_OPPORTUNITY_STAGE','SALES_OPPORTUNITY_QUALIFIED'] as const;

export const salesEngineConfirmationSchema=z.object({version:z.union([z.literal(2),z.literal(3)]),arithmetic:z.literal('DECIMAL')}).strict();

const confirmedCalendarDate=(value:string)=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const date=new Date(value+'T00:00:00.000Z');return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;};
export const salesMetricRulesShape={
 // Legacy commercial assumptions remain Sales-owned and are validated here.
 revenueBasis:z.enum(["NET","GROSS","UNKNOWN"]).optional(),
 costBasis:z.enum(["COGS","UNKNOWN"]).optional(),
 refundsIncluded:z.boolean().nullable().optional(),
 discountsIncluded:z.boolean().nullable().optional(),
 taxIncluded:z.boolean().nullable().optional(),
 shippingIncluded:z.boolean().nullable().optional(),
 cancellationTreatment:z.enum(["UNKNOWN","ALREADY_EXCLUDED","EXCLUDE_ROWS"]).optional(),
 returnTreatment:z.enum(["UNKNOWN","ALREADY_NETTED","DEDUCT_RETURNED_UNITS"]).optional(),
 customerHistoryConfirmed:z.boolean().optional(),
 inventorySnapshotConfirmed:z.boolean().optional(),
 inventorySnapshotUniqueProducts:z.boolean().optional(),
 inventoryDemandPeriodDays:z.number().int().min(1).max(366).optional(),
 inventoryLeadTimeDays:z.number().positive().max(365).optional(),
 inventorySafetyDays:z.number().min(0).max(365).optional(),
 inventoryTurnoverPeriodConfirmed:z.boolean().optional(),
 salesHistoryConfirmed:z.boolean().optional(),
 salesTargetAmount:z.number().finite().positive().optional(),
 salesBudgetAmount:z.number().finite().min(0).optional(),
 salesEligibleSellingDays:z.number().int().min(1).max(366).optional(),
 salesPlanningPeriodStart:z.string().refine(confirmedCalendarDate,'Invalid calendar start date').optional(),
 salesPlanningPeriodEnd:z.string().refine(confirmedCalendarDate,'Invalid calendar end date').optional(),
 salesPlanningBasisConfirmed:z.boolean().optional(),
 salesRepresentativeAttributionConfirmed:z.boolean().optional(),
 salesOpportunityCohortConfirmed:z.boolean().optional(),
 salesPipelineSnapshotConfirmed:z.boolean().optional(),
 salesCycleBasisConfirmed:z.boolean().optional(),
 salesPriceVolumeBasisConfirmed:z.boolean().optional(),
 salesForecastBasisConfirmed:z.boolean().optional(),
 salesForecastSeasonDays:z.number().int().min(1).max(366).optional(),
 salesForecastHorizonDays:z.number().int().min(1).max(366).optional(),
 salesCohortMonth:z.string().refine(value=>/^\d{4}-(0[1-9]|1[0-2])$/.test(value),'Use YYYY-MM').optional(),
 salesVolatilityPeriodConfirmed:z.boolean().optional(),
 salesGrowthContributionBasisConfirmed:z.boolean().optional(),
 salesTopN:z.number().int().min(1).max(100).optional(),
 salesConcentrationConcept:z.enum(['CUSTOMER','PRODUCT','CHANNEL','GEOGRAPHY','CATEGORY']).optional(),
 salesRefundBasisConfirmed:z.boolean().optional(),
 salesReturnBasisConfirmed:z.boolean().optional(),
 salesDiscountBasisConfirmed:z.boolean().optional(),
};
export function addSalesMetricRuleIssues(value:{salesPlanningPeriodStart?:string;salesPlanningPeriodEnd?:string},ctx:z.RefinementCtx){
 if(value.salesPlanningPeriodStart&&value.salesPlanningPeriodEnd&&value.salesPlanningPeriodStart>value.salesPlanningPeriodEnd)ctx.addIssue({code:'custom',message:'Sales planning end must not precede start.'});
}

/** Sales-owned validation layered over neutral dataset metadata. */
export const salesMetricRulesSchema=metricRulesBaseSchema.extend(salesMetricRulesShape).passthrough().superRefine((value,ctx)=>{
 addNeutralMetricRuleIssues(value,ctx);
 addSalesMetricRuleIssues(value,ctx);
});
export type SalesMetricRules=z.infer<typeof salesMetricRulesSchema>;


/** Sales-owned adapter for legacy commercial assumptions consumed by Sales/core metrics. */
export type SalesMetricSemanticsInput = {
 grain:string;
 units?:UnitRules;
 rowAmountsConfirmed?:boolean;
 revenueBasis?:"NET"|"GROSS"|"UNKNOWN";
 costBasis?:"COGS"|"UNKNOWN";
 refundsIncluded?:boolean|null;
 discountsIncluded?:boolean|null;
 taxIncluded?:boolean|null;
 shippingIncluded?:boolean|null;
 cancellationTreatment?:"UNKNOWN"|"ALREADY_EXCLUDED"|"EXCLUDE_ROWS";
 returnTreatment?:"UNKNOWN"|"ALREADY_NETTED"|"DEDUCT_RETURNED_UNITS";
};
export function salesMetricRulesToEngineSemantics(input:SalesMetricSemanticsInput):MetricSemantics{
 return {...UNKNOWN_METRIC_SEMANTICS,...(input.units&&Object.keys(input.units).length?{units:input.units}:{}),
  revenueBasis:input.revenueBasis??UNKNOWN_METRIC_SEMANTICS.revenueBasis,
  costBasis:input.costBasis??UNKNOWN_METRIC_SEMANTICS.costBasis,
  refundsIncluded:input.refundsIncluded??UNKNOWN_METRIC_SEMANTICS.refundsIncluded,
  discountsIncluded:input.discountsIncluded??UNKNOWN_METRIC_SEMANTICS.discountsIncluded,
  taxIncluded:input.taxIncluded??UNKNOWN_METRIC_SEMANTICS.taxIncluded,
  shippingIncluded:input.shippingIncluded??UNKNOWN_METRIC_SEMANTICS.shippingIncluded,
  cancellationTreatment:input.cancellationTreatment??UNKNOWN_METRIC_SEMANTICS.cancellationTreatment,
  returnTreatment:input.returnTreatment??UNKNOWN_METRIC_SEMANTICS.returnTreatment,
  ...(["ORDER_ITEM","INVOICE_ITEM","INVOICE","DAY"].includes(input.grain)?{rowGrain:input.grain,rowAmountsConfirmed:input.rowAmountsConfirmed===true}:{})};
}
