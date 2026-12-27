import type {MetricDefinition} from "../metrics/metric-engine";

export const MARKETING_METRIC_DEFINITIONS:MetricDefinition[]=[
 {key:"MARKETING_SPEND",label:"Marketing spend",description:"Non-duplicated, confirmed marketing expenditure.",formula:"SUM(confirmed ad spend)",requires:["MARKETING_SPEND"],format:"CURRENCY"},
 {key:"ATTRIBUTED_CONVERSIONS",label:"Attributed conversions",description:"Conversions explicitly attributed by the source.",formula:"SUM(source-attributed conversions)",requires:["MARKETING_CONVERSIONS"],format:"COUNT"},
 {key:"ATTRIBUTED_REVENUE",label:"Attributed revenue",description:"Revenue explicitly attributed by the source; attribution is not inferred.",formula:"SUM(source-attributed revenue)",requires:["ATTRIBUTED_REVENUE"],format:"CURRENCY"},
 {key:"MARKETING_CONVERSION_RATE",label:"Lead-to-conversion rate",description:"Source-attributed conversions divided by confirmed source leads.",formula:"SUM(attributed conversions) / SUM(leads)",requires:["MARKETING_CONVERSIONS","MARKETING_LEADS"],format:"PERCENT"},
 {key:"MARKETING_ROAS",label:"Marketing ROAS",description:"Source-attributed revenue divided by non-duplicated marketing spend, expressed as a multiple.",formula:"SUM(attributed revenue) / SUM(marketing spend)",requires:["ATTRIBUTED_REVENUE","MARKETING_SPEND"],format:"MULTIPLE"},
 {key:"MARKETING_ROI",label:"Revenue-based marketing ROI",description:"(Source-attributed revenue minus marketing spend) divided by marketing spend. Does not deduct costs of goods, labor or overhead.",formula:"(SUM(attributed revenue) - SUM(marketing spend)) / SUM(marketing spend)",requires:["ATTRIBUTED_REVENUE","MARKETING_SPEND"],format:"PERCENT"},
 {key:"MARKETING_CAC",label:"Marketing customer acquisition cost",description:"Confirmed marketing spend divided by source-attributed unique new customers, with non-overlapping acquisition counts across rows. This is marketing acquisition cost, not fully loaded sales-and-marketing cost.",formula:"SUM(marketing spend) / SUM(source-attributed unique new customers)",requires:["MARKETING_SPEND","MARKETING_ACQUISITIONS"],format:"CURRENCY"},
];
