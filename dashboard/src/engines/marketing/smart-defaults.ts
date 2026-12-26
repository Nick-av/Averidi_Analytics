import {MARKETING_AUTO_MAPPING_CONFIDENCE,type MarketingConcept} from './contracts';
import {marketingQuestions,type MarketingAnswers,type MarketingAssumption,type MarketingRuleKey,type MarketingRuleValue} from './questions';

/** Preserve every explicitly saved answer, including unresolved sentinels, before considering evidence. */
export function suggestmarketingAnswers(existing:Record<string,unknown>|null|undefined,context:{fields?:readonly {name:string;concept:MarketingConcept;confidence:number;evidence:string}[]}={}):{answers:MarketingAnswers;assumptions:MarketingAssumption[]}{
 const previous=existing??{};
 const answers:MarketingAnswers={};
 const assumptions:MarketingAssumption[]=[];
 const add=(key:MarketingRuleKey,value:MarketingRuleValue,evidence:string,inferred:boolean)=>{
  answers[key]=value;
  const question=marketingQuestions.find(item=>item.key===key)!;
  const label=question.options?.find(option=>option.value===value)?.label??(value===null?'Unresolved':typeof value==='boolean'?(value?'Yes':'No'):String(value));
  assumptions.push({key,label:question.label,value:label,evidence,inferred});
 };
 for(const question of marketingQuestions){
  const saved=previous[question.key];
  if(saved!==undefined&&(saved===null||typeof saved==='string'||typeof saved==='boolean')){
   add(question.key,saved as MarketingRuleValue,'Preserved from the saved Marketing rules.',false);
   continue;
  }
  // Only infer revenue basis when a high-confidence revenue field explicitly names net or gross.
  if(question.key==='revenueBasis'){
   const field=context.fields?.find(item=>(item.concept==='REVENUE'||item.concept==='ATTRIBUTED_REVENUE')&&item.confidence>=MARKETING_AUTO_MAPPING_CONFIDENCE);
   const name=field?.name.toLowerCase()??'';
   if(field&&/(^|[_ -])net([_ -]|$)/.test(name)){add(question.key,'NET','Revenue field name explicitly indicates net; confirm the source definition.',true);continue;}
   if(field&&/(^|[_ -])gross([_ -]|$)/.test(name)){add(question.key,'GROSS','Revenue field name explicitly indicates gross; confirm the source definition.',true);continue;}
  }
  add(question.key,null,'No reliable evidence available; leave unresolved until the source or user establishes the answer.',false);
 }
 return {answers,assumptions};
}
