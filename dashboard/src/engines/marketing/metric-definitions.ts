import type {MetricDefinition} from "../metrics/metric-engine";

export const MARKETING_METRIC_DEFINITIONS:MetricDefinition[]=[
 {key:"MARKETING_SPEND",label:"Marketing spend",description:"Non-duplicated, confirmed marketing expenditure.",formula:"SUM(confirmed ad spend)",requires:["MARKETING_SPEND"],format:"CURRENCY"},
 {key:"MARKETING_CONVERSIONS",label:"Conversions",description:"Source-reported conversion events or counts; not labelled as attributed unless the source explicitly reports attribution.",formula:"SUM(source conversion count)",requires:["MARKETING_CONVERSIONS"],format:"COUNT"},
 {key:"ATTRIBUTED_CONVERSIONS",label:"Source-attributed conversions",description:"Conversions explicitly identified as source-attributed by the source field semantics.",formula:"SUM(source-attributed conversions)",requires:["MARKETING_CONVERSIONS"],format:"COUNT"},
 {key:"MARKETING_REPORTED_REVENUE",label:"Reported revenue (not attributed)",description:"Revenue reported in the source without an established attribution relationship. It is not credited to Marketing campaigns or channels.",formula:"SUM(source-reported revenue)",requires:["REVENUE"],format:"CURRENCY"},
 {key:"ATTRIBUTED_REVENUE",label:"Attributed revenue",description:"Revenue explicitly attributed by the source; attribution is not inferred.",formula:"SUM(source-attributed revenue)",requires:["ATTRIBUTED_REVENUE"],format:"CURRENCY"},
 {key:"MARKETING_CONVERSION_RATE",label:"Lead-to-conversion rate",description:"Source-attributed conversions divided by confirmed source leads.",formula:"SUM(source conversions) / SUM(source leads)",requires:["MARKETING_CONVERSIONS","MARKETING_LEADS"],format:"PERCENT"},
 {key:"MARKETING_ROAS",label:"Marketing ROAS",description:"Source-attributed revenue divided by non-duplicated marketing spend, expressed as a multiple.",formula:"SUM(attributed revenue) / SUM(marketing spend)",requires:["ATTRIBUTED_REVENUE","MARKETING_SPEND"],format:"MULTIPLE"},
 {key:"MARKETING_ROI",label:"Revenue-based marketing ROI",description:"(Source-attributed revenue minus marketing spend) divided by marketing spend. Does not deduct costs of goods, labor or overhead.",formula:"(SUM(attributed revenue) - SUM(marketing spend)) / SUM(marketing spend)",requires:["ATTRIBUTED_REVENUE","MARKETING_SPEND"],format:"PERCENT"},
];
