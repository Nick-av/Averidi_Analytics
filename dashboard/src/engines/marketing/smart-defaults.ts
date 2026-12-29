import type {MarketingConcept} from './contracts';
import type {MarketingAnswers,MarketingAssumption} from './questions';

/** No questionnaire answers are generated; source interpretation supplies Marketing defaults. */
export function suggestmarketingAnswers(_existing?:Record<string,unknown>|null,context:{fields?:readonly {name:string;concept:MarketingConcept;confidence:number;evidence:string}[]}={}){
 const answers:MarketingAnswers={};
 const assumptions:MarketingAssumption[]=[];
 return {answers,assumptions,recognizedFields:(context.fields??[]).filter(field=>field.confidence>=0.9).map(field=>({field:field.name,concept:field.concept,evidence:field.evidence}))};
}
