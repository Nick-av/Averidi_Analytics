import {z} from 'zod';

/**
 * Canonical field labels accepted by the analysis confirmation contract.
 * This is a validation vocabulary only: domain-specific recognition and
 * assignment remain owned by each dashboard's engine.
 */
export const confirmedConcepts = [
  'REVENUE','COST','QUANTITY','REFUND','DISCOUNT','RETURN_QUANTITY',
  'PRE_DISCOUNT_SALES','REFUND_ELIGIBLE_SALES','GROSS_SOLD_QUANTITY',
  'SALES_OPEN_PIPELINE_VALUE','MARKETING_SPEND','MARKETING_LEADS',
  'MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','ATTRIBUTED_REVENUE',
  'INVENTORY_ON_HAND','INVENTORY_DEMAND','INVENTORY_STOCKOUT',
  'INVENTORY_COGS','INVENTORY_VALUE','INVENTORY_AVG_VALUE',
  'OPERATIONS_COMPLETED','OPERATIONS_HOURS','OPERATIONS_CYCLE_HOURS',
  'OPERATIONS_ERRORS','OPERATIONS_INSPECTED',
  'PRODUCT','CUSTOMER','SALES_REPRESENTATIVE','SALES_OPPORTUNITY_OPENED',
  'SALES_OPPORTUNITY_CLOSED','SALES_OPPORTUNITY_ID','SALES_OPPORTUNITY_STAGE',
  'SALES_OPPORTUNITY_QUALIFIED','CUSTOMER_SEGMENT','CATEGORY','SUBCATEGORY',
  'CHANNEL','GEOGRAPHY','STATUS','CURRENCY','TIME','ORDER','INVOICE',
  'LINE_ITEM','TRANSACTION','IDENTIFIER','PRODUCT_NAME','CUSTOMER_NAME',
  'ROW_KIND','SHIP_DATE','SHIP_MODE','GROSS','TAX','SHIPPING','UNIT_COST',
  'PRICE','PROFIT','DISCOUNT_RATE','CUSTOM','CAMPAIGN','CLICKS','IMPRESSIONS',
  'CLICKS_RATE','RATE','COST','CURRENCY','IGNORE','PERIOD','DAY',
  'INVOICE_ITEM','ORDER_ITEM'
] as const;

const fieldMappingSchema = z.object({
  sourceField: z.string().trim().min(1).max(120),
  canonicalConcept: z.enum(confirmedConcepts),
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
