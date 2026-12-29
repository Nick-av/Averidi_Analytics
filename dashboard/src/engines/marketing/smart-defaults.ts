import type {MarketingConcept} from './contracts';

/** Marketing no longer generates questionnaire answers. Defaults are derived from source interpretation. */
export function suggestmarketingAnswers(_existing?:Record<string,unknown>|null,context:{fields?:readonly {name:string;concept:MarketingConcept;confidence:number;evidence:string}[]}={}){
 return {answers:{},assumptions:[],recognizedFields:(context.fields??[]).filter(field=>field.confidence>=0.9).map(field=>({field:field.name,concept:field.concept,evidence:field.evidence}))};
}
