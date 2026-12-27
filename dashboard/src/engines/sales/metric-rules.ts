import {z} from 'zod';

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
