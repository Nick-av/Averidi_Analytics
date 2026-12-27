import {unitRulesSchema} from '../../engines/metrics/units';
import {rowGrains} from "../../engines/understanding/row-grain";
import { z } from "zod";
import { UNKNOWN_METRIC_SEMANTICS } from "../../engines/metrics/metric-catalog";
import {salesConfirmedConcepts,salesMetricRulesShape,addSalesMetricRuleIssues} from '../../engines/sales/metric-rules';

/**
 * Accepted canonical concepts for explicit field confirmation.
 * This is validation vocabulary only; domain-specific inference stays in each engine.
 */
export const confirmedConcepts = [
  'REVENUE','COST','QUANTITY',
  ...salesConfirmedConcepts,'MARKETING_SPEND','MARKETING_LEADS',
  'MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','ATTRIBUTED_REVENUE',
  'INVENTORY_ON_HAND','INVENTORY_DEMAND','INVENTORY_STOCKOUT',
  'INVENTORY_COGS','INVENTORY_VALUE','INVENTORY_AVG_VALUE',
  'OPERATIONS_COMPLETED','OPERATIONS_HOURS','OPERATIONS_CYCLE_HOURS',
  'OPERATIONS_ERRORS','OPERATIONS_INSPECTED','OPERATIONS_DOWNTIME','OPERATIONS_DOWNTIME_HOURS','OPERATIONS_CAPACITY',
  'PRODUCT','CUSTOMER','CUSTOMER_SEGMENT','CATEGORY','SUBCATEGORY',
  'CHANNEL','GEOGRAPHY','STATUS','TIME','ORDER','INVOICE',
  'LINE_ITEM','TRANSACTION','IDENTIFIER','PRODUCT_NAME','CUSTOMER_NAME',
  'ROW_KIND','SHIP_DATE','SHIP_MODE','GROSS','TAX','SHIPPING','UNIT_COST',
  'PRICE','PROFIT','DISCOUNT_RATE','CUSTOM','CAMPAIGN','CLICKS','IMPRESSIONS',
  'CLICKS_RATE','RATE','IGNORE','PERIOD','DAY','INVOICE_ITEM','ORDER_ITEM'
] as const;

const fieldMappingSchema = z.object({
  sourceField: z.string().trim().min(1).max(120),
  canonicalConcept: z.enum([...confirmedConcepts,'CURRENCY']),
  confirmationSource:z.enum(['AUTO','USER']).optional(),
}).strict();

export const fieldConfirmationSchema = z.object({
  versionId: z.string().trim().min(1).max(128),
  mappings: z.array(fieldMappingSchema).min(1).max(100),
}).strict().superRefine((value,ctx)=>{
  const seen = new Set<string>();
  value.mappings.forEach((mapping,index)=>{
    if(seen.has(mapping.sourceField)){
      ctx.addIssue({code:'custom',path:['mappings',index,'sourceField'],message:'A source field may only be confirmed once.'});
    }
    seen.add(mapping.sourceField);
  });
});

export type FieldConfirmationInput = z.infer<typeof fieldConfirmationSchema>;

/** Validate that every submitted source field belongs to the exact prepared version. */
export function validateFieldConfirmations(input: unknown, availableFields: readonly string[]) {
  const parsed = fieldConfirmationSchema.safeParse(input);
  if(!parsed.success)return null;
  const names = new Set(availableFields);
  if(parsed.data.mappings.some(mapping=>!names.has(mapping.sourceField)))return null;
  return {mappings:parsed.data.mappings};
}

// Independent, version-bound confirmation of business calculation assumptions.
// Never infer consent from profile confidence or a field-name suggestion.
export const metricRulesSchema = z.object({
  versionId: z.string().min(1).max(128),
  timezone: z.string().min(1).max(80).refine(value=>{try{new Intl.DateTimeFormat("en-US",{timeZone:value});return true;}catch{return false;}},"Invalid business timezone").nullable().optional(),
  grain: z.enum(rowGrains),
  ...salesMetricRulesShape,
  rowAmountsConfirmed:z.boolean().optional(),
  units:unitRulesSchema.optional(),
  customerHistoryConfirmed:z.boolean().optional(),
  currency: z.string().regex(/^[A-Z]{3}$/).nullable(),
  currencyMode: z.enum(["SINGLE","MULTI","UNSPECIFIED"]),
  revenueBasis: z.enum(["NET","GROSS","UNKNOWN"]),
  costBasis: z.enum(["COGS","UNKNOWN"]),
  refundsIncluded: z.boolean().nullable(),
  discountsIncluded: z.boolean().nullable(),
  taxIncluded: z.boolean().nullable(),
  shippingIncluded: z.boolean().nullable(),
  cancellationTreatment: z.enum(["UNKNOWN","ALREADY_EXCLUDED","EXCLUDE_ROWS"]),
  returnTreatment: z.enum(["UNKNOWN","ALREADY_NETTED","DEDUCT_RETURNED_UNITS"]),
  marketingAttribution:z.enum(["UNCONFIRMED","SOURCE_REPORTED"]).optional(),
  marketingSpendDeduplicated:z.boolean().optional(),
  marketingAcquisitionsConfirmed:z.boolean().optional(),
  inventorySnapshotConfirmed:z.boolean().optional(),
  inventorySnapshotUniqueProducts:z.boolean().optional(),
  inventoryDemandPeriodDays:z.number().int().min(1).max(366).optional(),
  inventoryLeadTimeDays:z.number().positive().max(365).optional(),
  inventorySafetyDays:z.number().min(0).max(365).optional(),
  inventoryTurnoverPeriodConfirmed:z.boolean().optional(),
  operationsPeriodConfirmed:z.boolean().optional(),
  operationsHoursBasisConfirmed:z.boolean().optional(),
  operationsCycleTimeBasisConfirmed:z.boolean().optional(),
  operationsErrorsAreDefectiveUnits:z.boolean().optional(),
}).strict().superRefine((value,ctx)=>{
  addSalesMetricRuleIssues(value,ctx);
  if(value.currencyMode==="SINGLE"&&!value.currency)ctx.addIssue({code:"custom",message:"A single-currency dataset requires a currency."});
  if(value.currencyMode!=="SINGLE"&&value.currency)ctx.addIssue({code:"custom",message:"Currency may only be set for confirmed single-currency data."});
});

export type DashboardMetricRules=z.infer<typeof metricRulesSchema>;
export function metricRulesToEngineSemantics(input:DashboardMetricRules) {
  return {...UNKNOWN_METRIC_SEMANTICS,...(input.units&&Object.keys(input.units).length?{units:input.units}:{}),revenueBasis:input.revenueBasis,
    costBasis:input.costBasis,refundsIncluded:input.refundsIncluded,
    discountsIncluded:input.discountsIncluded,taxIncluded:input.taxIncluded,
    shippingIncluded:input.shippingIncluded,
    cancellationTreatment:input.cancellationTreatment,
    returnTreatment:input.returnTreatment,
    ...(["ORDER_ITEM","INVOICE_ITEM","INVOICE","DAY"].includes(input.grain)?{rowGrain:input.grain,rowAmountsConfirmed:input.rowAmountsConfirmed===true}:{})};
}
