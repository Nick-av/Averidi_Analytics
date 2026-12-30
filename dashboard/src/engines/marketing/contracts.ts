import {z} from "zod";
import type {MetricContext,MetricOutcome} from "../metrics/metric-engine";
import {fieldConfirmationSchema,metricRulesBaseSchema} from "../../features/datasets/metric-rules";

export const MARKETING_AUTO_MAPPING_CONFIDENCE=0.9;
export const MARKETING_FIELD_CONCEPTS=['MARKETING_SPEND','MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','ATTRIBUTED_REVENUE'] as const;
export type MarketingConcept=typeof MARKETING_FIELD_CONCEPTS[number]|'REVENUE'|'COST'|'QUANTITY'|'ORDER'|'INVOICE'|'LINE_ITEM'|'PRODUCT'|'CATEGORY'|'SUBCATEGORY'|'CUSTOMER_SEGMENT'|'GEOGRAPHY'|'STATUS'|'CURRENCY'|'CAMPAIGN'|'CHANNEL'|'TIME'|'CUSTOMER'|'IDENTIFIER'|'IMPRESSIONS'|'CLICKS'|'CLICKS_RATE'|'RATE'|'PRE_DISCOUNT_SALES'|'REFUND_ELIGIBLE_SALES'|'GROSS_SOLD_QUANTITY'|'REFUND'|'RETURN_QUANTITY'|'DISCOUNT'|'SALES_REPRESENTATIVE'|'SALES_OPPORTUNITY_ID'|'SALES_OPPORTUNITY_OPENED'|'SALES_OPPORTUNITY_CLOSED'|'SALES_OPPORTUNITY_STAGE'|'SALES_OPPORTUNITY_QUALIFIED'|'SALES_OPEN_PIPELINE_VALUE'|'UNKNOWN';
export type MarketingCandidate={concept:MarketingConcept;score:number;evidence:string};
export type MarketingField={name:string;concept:MarketingConcept;dataType:string;confidence:number;evidence:string;complete:boolean;distinct:number;unique:boolean;examples:string[];candidates:MarketingCandidate[]};
export type MarketingFieldProfile={field:string;complete:boolean;distinct:number;unique:boolean;numeric:boolean;date:boolean;nonAdditive:boolean};
export type MarketingRelationship={from:string;relation:string;to:string;evidence:string;confidence:number};
export type MarketingGrainKey={fields:string[];unique:boolean;confidence:number;evidence:string};
export type MarketingDateCandidate={field:string;score:number;evidence:string};
export type MarketingInterpretation={
 version:1;fields:MarketingField[];profiles:MarketingFieldProfile[];
 sourceMetadata:{provider:'GOOGLE_ADS'|'GOOGLE_ANALYTICS'|'UNKNOWN';apiVersions:string[];timezone:string|null;evidence:string[]};
 attribution:{sourceReported:boolean;revenueField:string|null;conversionField:string|null;evidence:string[]};
 revenueBasis:{reportedField:string|null;basis:'GROSS'|'NET'|'UNKNOWN';grossField:string|null;netField:string|null;adjustmentFields:string[];evidence:string};\n attributedRevenueBasis:{field:string|null;basis:'GROSS'|'NET'|'UNKNOWN';evidence:string};
 acquisitionPopulation:{entityField:string|null;acquisitionField:string|null;sourceAttributed:boolean;status:'SAFE'|'AMBIGUOUS'|'NO_ENTITY_ID'|'NO_ACQUISITION_FIELD';overlapRows:number;evidence:string};
 spendAggregation:{status:'SAFE'|'DEDUPLICATED'|'AMBIGUOUS'|'NOT_PRESENT';field:string|null;campaignField:string|null;dateField:string|null;channelField:string|null;conversionField:string|null;deduplicatedGroups:number;evidence:string[]};
 currency:{field:string|null;values:string[];mode:'SINGLE'|'MULTI'|'UNSPECIFIED';conflict:boolean;evidence:string};
 rowGrain:{level:'CONVERSION'|'CAMPAIGN_DAY'|'CAMPAIGN'|'RECORD'|'UNKNOWN';keyFields:string[];evidence:string};
 confirmedMappings:{sourceField:string;canonicalConcept:MarketingConcept;confidence:number;evidence:string}[];
 ambiguousFields:string[];dateCandidates:MarketingDateCandidate[];warnings:string[];relationships:MarketingRelationship[];grainKeys:MarketingGrainKey[];
};

/** Field concepts selectable during Marketing's domain-specific confirmation. */
export const MARKETING_BASE_FIELD_CONCEPTS=["REVENUE","COST","QUANTITY","ORDER","INVOICE","LINE_ITEM","CUSTOMER","PRODUCT","TIME","CAMPAIGN","CATEGORY","SUBCATEGORY","CHANNEL","CUSTOMER_SEGMENT","GEOGRAPHY","STATUS","IDENTIFIER","CURRENCY","PRE_DISCOUNT_SALES","REFUND_ELIGIBLE_SALES","GROSS_SOLD_QUANTITY","REFUND","RETURN_QUANTITY","DISCOUNT","SALES_REPRESENTATIVE","SALES_OPPORTUNITY_ID","SALES_OPPORTUNITY_OPENED","SALES_OPPORTUNITY_CLOSED","SALES_OPPORTUNITY_STAGE","SALES_OPPORTUNITY_QUALIFIED","SALES_OPEN_PIPELINE_VALUE","IGNORE"] as const;

/** Independently supported measures presented by the governed Marketing dashboard. */
export const MARKETING_METRICS=[
 {key:'MARKETING_SPEND',label:'Marketing spend'},
 {key:'MARKETING_CONVERSIONS',label:'Conversions'},
 {key:'ATTRIBUTED_CONVERSIONS',label:'Source-attributed conversions'},
 {key:'MARKETING_REPORTED_REVENUE',label:'Reported revenue (not attributed)'},
 {key:'ATTRIBUTED_REVENUE',label:'Source-attributed revenue'},
 {key:'MARKETING_CONVERSION_RATE',label:'Conversion rate'},
 {key:'MARKETING_ROAS',label:'Return on ad spend (ROAS)'},
 {key:'MARKETING_ROI',label:'Revenue-based return on investment'},
 {key:'MARKETING_CAC',label:'Customer acquisition cost (CAC)'},
] as const;
/** Marketing metric policy contains only version-bound neutral settings; attribution is inferred from source evidence. */
export const marketingMetricRulesSchema = metricRulesBaseSchema.pick({versionId:true,timezone:true,units:true}).strip();
const marketingMappingSchema=fieldConfirmationSchema.shape.mappings.element.extend({status:z.literal("CONFIRMED").optional(),role:z.enum(["DIMENSION","MEASURE","IGNORE"]).optional()});
export const marketingAnalysisConfirmationSchema=z.object({confirmedMappings:z.array(marketingMappingSchema).max(100),metricRules:marketingMetricRulesSchema}).strict();
export type MarketingAnalysisConfirmation=z.infer<typeof marketingAnalysisConfirmationSchema>;
export type MarketingMetricRules = z.infer<typeof marketingMetricRulesSchema>;

export type MarketingCalculationContract = {
  versionId: string;
  context: MetricContext;
  policy: MarketingMetricRules;
  /** Evidence inferred by Marketing for this exact prepared dataset version. */
  interpretation: MarketingInterpretation;
};
export type MarketingCalculationResult = MetricOutcome[];
