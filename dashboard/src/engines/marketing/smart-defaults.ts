import type {MarketingConcept} from './contracts';

/** @deprecated Marketing answer suggestions were retired. Kept as a no-op adapter for migration compatibility. */
export function suggestmarketingAnswers(_existing?:Record<string,unknown>|null,context:{fields?:readonly {name:string;concept:MarketingConcept;confidence:number;evidence:string}[]}={}){
 return {answers:{},assumptions:[],recognizedFields:(context.fields??[]).filter(field=>field.confidence>=0.9).map(field=>({field:field.name,concept:field.concept,evidence:field.evidence}))};
}
