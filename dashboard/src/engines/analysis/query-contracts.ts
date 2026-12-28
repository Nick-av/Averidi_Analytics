import {z} from "zod";
import {comparisonOptionsSchema} from "../metrics/comparison-periods";
import {metricRulesSchema} from "../../features/datasets/metric-rules";
export const analysisQuerySchema=z.object({
 filters:z.array(z.object({type:z.enum(['CATEGORY','DATE_RANGE','MISSING']),field:z.string().min(1).max(120),value:z.string().max(512),end:z.string().max(512).optional()}).strict().refine(filter=>filter.type!=='MISSING'||filter.value===''&&filter.end===undefined,'Missing-value filters cannot specify a category or end date.')).max(12).default([]),
 compare:z.boolean().default(false),
 comparison:comparisonOptionsSchema.optional(),
}).strict().superRefine((value,ctx)=>{if(value.comparison&&!value.compare)ctx.addIssue({code:'custom',message:'Enable comparison before choosing comparison options.'});});
export type AnalysisQuery=z.infer<typeof analysisQuerySchema>;

import {fieldConfirmationSchema} from "../../features/datasets/metric-rules";

import {resolveComparisonPeriods} from "../metrics/comparison-periods";
export const ANALYSIS_ENGINE_VERSION=8;
/** Domain identities are independently bumpable; shared and existing domain identities remain stable. */
export const OPERATIONS_ANALYSIS_ENGINE_VERSION=ANALYSIS_ENGINE_VERSION*100+2;
export const FINANCE_ANALYSIS_ENGINE_VERSION=ANALYSIS_ENGINE_VERSION*100+3;
export const MARKETING_ANALYSIS_ENGINE_VERSION=ANALYSIS_ENGINE_VERSION*100+4;
export function analysisEngineVersionForDashboard(dashboardType?:string|null,template?:string){
 const selected=dashboardType??template;
 if(selected==='OPERATIONS')return OPERATIONS_ANALYSIS_ENGINE_VERSION;
 if(selected==='FINANCIAL')return FINANCE_ANALYSIS_ENGINE_VERSION;
 if(selected==='MARKETING')return MARKETING_ANALYSIS_ENGINE_VERSION;
 return ANALYSIS_ENGINE_VERSION;
}
/**
 * Domain-neutral confirmation envelope. It transports confirmed field mappings
 * and shared dataset metadata only; domain policy is validated by its owner.
 */
export const analysisConfirmationSchema=z.object({
 confirmedMappings:z.array(fieldConfirmationSchema.shape.mappings.element.extend({status:z.literal("CONFIRMED").optional(),role:z.enum(["DIMENSION","MEASURE","IGNORE"]).optional()})).min(1).max(100),
 metricRules:metricRulesSchema,
}).passthrough();
export type AnalysisConfirmation=z.infer<typeof analysisConfirmationSchema>;
export function analysisComparisonPeriods(query:AnalysisQuery){
 if(!query.compare)return null;
 const dates=query.filters.filter(filter=>filter.type==='DATE_RANGE');if(dates.length!==1||!dates[0].end)throw Error('COMPARISON_REQUIRES_ONE_DATE_RANGE');
 return resolveComparisonPeriods(dates[0].value,dates[0].end,query.comparison);
}
export function effectiveAnalysisFilters(query:AnalysisQuery,periods=analysisComparisonPeriods(query)){
 return periods?query.filters.map(filter=>filter.type==='DATE_RANGE'?{...filter,value:periods.current.start,end:periods.current.end}:filter):query.filters;
}
