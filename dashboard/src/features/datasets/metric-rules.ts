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

// Shared version-bound transport envelope: dataset identity, row grain, timezone,
// units and currency metadata. Domain-owned rules pass through this envelope and
// are validated by Finance, Marketing or Operations at their own boundaries.
// Sales/core metric compatibility rules remain here to preserve existing behaviour.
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
  inventorySnapshotConfirmed:z.boolean().optional(),
  inventorySnapshotUniqueProducts:z.boolean().optional(),
  inventoryDemandPeriodDays:z.number().int().min(1).max(366).optional(),
  inventoryLeadTimeDays:z.number().positive().max(365).optional(),
  inventorySafetyDays:z.number().min(0).max(365).optional(),
  inventoryTurnoverPeriodConfirmed:z.boolean().optional(),
}).passthrough().superRefine((value,ctx)=>{
  addSalesMetricRuleIssues(value,ctx);
  if(value.currencyMode==="SINGLE"&&!value.currency)ctx.addIssue({code:"custom",message:"A single-currency dataset requires a currency."});
  if(value.currencyMode!=="SINGLE"&&value.currency)ctx.addIssue({code:"custom",message:"Currency may only be set for confirmed single-currency data."});
});

export type DashboardMetricRules=z.infer<typeof metricRulesSchema>;
export function metricRulesToEngineSemantics(input:DashboardMetricRules) {
  // Compatibility adapter for the existing Sales/core metric engine. Domain
  // engines validate and consume their own contracts before reaching this path.
  const legacy=input as DashboardMetricRules&{
    revenueBasis?:"NET"|"GROSS"|"UNKNOWN";costBasis?:"COGS"|"UNKNOWN";
    refundsIncluded?:boolean|null;discountsIncluded?:boolean|null;taxIncluded?:boolean|null;shippingIncluded?:boolean|null;
    cancellationTreatment?:"UNKNOWN"|"ALREADY_EXCLUDED"|"EXCLUDE_ROWS";
    returnTreatment?:"UNKNOWN"|"ALREADY_NETTED"|"DEDUCT_RETURNED_UNITS";
  };
  return {...UNKNOWN_METRIC_SEMANTICS,...(input.units&&Object.keys(input.units).length?{units:input.units}:{}),
    revenueBasis:legacy.revenueBasis??UNKNOWN_METRIC_SEMANTICS.revenueBasis,
    costBasis:legacy.costBasis??UNKNOWN_METRIC_SEMANTICS.costBasis,
    refundsIncluded:legacy.refundsIncluded??UNKNOWN_METRIC_SEMANTICS.refundsIncluded,
    discountsIncluded:legacy.discountsIncluded??UNKNOWN_METRIC_SEMANTICS.discountsIncluded,
    taxIncluded:legacy.taxIncluded??UNKNOWN_METRIC_SEMANTICS.taxIncluded,
    shippingIncluded:legacy.shippingIncluded??UNKNOWN_METRIC_SEMANTICS.shippingIncluded,
    cancellationTreatment:legacy.cancellationTreatment??UNKNOWN_METRIC_SEMANTICS.cancellationTreatment,
    returnTreatment:legacy.returnTreatment??UNKNOWN_METRIC_SEMANTICS.returnTreatment,
    ...(["ORDER_ITEM","INVOICE_ITEM","INVOICE","DAY"].includes(input.grain)?{rowGrain:input.grain,rowAmountsConfirmed:input.rowAmountsConfirmed===true}:{})};
}
