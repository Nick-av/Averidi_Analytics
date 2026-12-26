export const MARKETING_AUTO_MAPPING_CONFIDENCE=0.9;
export const MARKETING_FIELD_CONCEPTS=['MARKETING_SPEND','MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','ATTRIBUTED_REVENUE'] as const;
export type MarketingConcept=typeof MARKETING_FIELD_CONCEPTS[number]|'REVENUE'|'COST'|'QUANTITY'|'ORDER'|'INVOICE'|'LINE_ITEM'|'PRODUCT'|'CATEGORY'|'CUSTOMER_SEGMENT'|'GEOGRAPHY'|'STATUS'|'CURRENCY'|'CAMPAIGN'|'CHANNEL'|'TIME'|'CUSTOMER'|'IDENTIFIER'|'IMPRESSIONS'|'CLICKS'|'CLICKS_RATE'|'RATE'|'UNKNOWN';
export type MarketingCandidate={concept:MarketingConcept;score:number;evidence:string};
export type MarketingField={name:string;concept:MarketingConcept;dataType:string;confidence:number;evidence:string;complete:boolean;distinct:number;unique:boolean;examples:string[];candidates:MarketingCandidate[]};
export type MarketingFieldProfile={field:string;complete:boolean;distinct:number;unique:boolean;numeric:boolean;date:boolean;nonAdditive:boolean};
export type MarketingRelationship={from:string;relation:string;to:string;evidence:string;confidence:number};
export type MarketingGrainKey={fields:string[];unique:boolean;confidence:number;evidence:string};
export type MarketingDateCandidate={field:string;score:number;evidence:string};
export type MarketingInterpretation={
 version:1;fields:MarketingField[];profiles:MarketingFieldProfile[];
 confirmedMappings:{sourceField:string;canonicalConcept:MarketingConcept;confidence:number;evidence:string}[];
 ambiguousFields:string[];dateCandidates:MarketingDateCandidate[];warnings:string[];relationships:MarketingRelationship[];grainKeys:MarketingGrainKey[];
};

/** Field concepts selectable during Marketing's domain-specific confirmation. */
export const MARKETING_BASE_FIELD_CONCEPTS=["REVENUE","COST","QUANTITY","ORDER","INVOICE","LINE_ITEM","CUSTOMER","PRODUCT","TIME","CATEGORY","CHANNEL","CUSTOMER_SEGMENT","GEOGRAPHY","STATUS","IDENTIFIER","IGNORE"] as const;

/** Metrics presented by the Marketing dashboard after domain confirmation. */
export const MARKETING_METRICS=[
 {key:'MARKETING_SPEND',label:'Marketing spend'},
 {key:'ATTRIBUTED_CONVERSIONS',label:'Source-attributed conversions'},
 {key:'ATTRIBUTED_REVENUE',label:'Source-attributed revenue'},
 {key:'MARKETING_CONVERSION_RATE',label:'Conversion rate'},
 {key:'MARKETING_ROAS',label:'Return on ad spend (ROAS)'},
 {key:'MARKETING_ROI',label:'Revenue-based return on investment'},
 {key:'MARKETING_CAC',label:'Customer acquisition cost (CAC)'},
] as const;