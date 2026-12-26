import {financeQuestions,type FinanceAnswers,type FinanceAssumption,type FinanceRuleKey,type FinanceRuleValue} from './questions';

const validGrains=new Set(['RECORD','ORDER','ORDER_ITEM','INVOICE','INVOICE_ITEM','TRANSACTION','CUSTOMER','PRODUCT','DAY','PERIOD']);

export function suggestfinanceAnswers(existing:Record<string,unknown>|null|undefined,context:{grainSuggestion?:{kind:string;confidence:number;evidence:string[]}|null;revenueField?:string;costField?:string}={}):{answers:FinanceAnswers;assumptions:FinanceAssumption[]}{
 const previous=existing??{};const answers:FinanceAnswers={};const assumptions:FinanceAssumption[]=[];
 const add=(key:FinanceRuleKey,value:FinanceRuleValue,evidence:string)=>{answers[key]=value;const q=financeQuestions.find(item=>item.key===key)!;const label=value===null?'Unknown':typeof value==='boolean'?(value?'Yes':'No'):String(value);assumptions.push({key,label:q.label,value:label,evidence,inferred:true});};
 for(const q of financeQuestions){
  const old=previous[q.key];
  const unresolvedSentinel=(q.key==='revenueBasis'&&old==='UNKNOWN')||(q.key==='costBasis'&&old==='UNKNOWN')||((q.key==='cancellationTreatment'||q.key==='returnTreatment')&&old==='UNKNOWN')||(q.key==='grain'&&old==='RECORD');
  if(old!==undefined&&old!==null&&(typeof old!=='string'||old.length>0)&&!unresolvedSentinel){add(q.key,old as FinanceRuleValue,'Preserved from the saved Finance rules');continue;}
  if(q.key==='grain'&&context.grainSuggestion&&validGrains.has(context.grainSuggestion.kind)&&context.grainSuggestion.kind!=='RECORD'&&context.grainSuggestion.confidence>=0.8){add(q.key,context.grainSuggestion.kind,'Prepared-data grain suggestion; confidence '+context.grainSuggestion.confidence);continue;}
  if(q.key==='revenueBasis'&&context.revenueField){const name=context.revenueField.toLowerCase();if(/(^|[_ -])net([_ -]|$)/.test(name)){add(q.key,'NET','Revenue field name explicitly indicates net');continue;}if(/(^|[_ -])gross([_ -]|$)/.test(name)){add(q.key,'GROSS','Revenue field name explicitly indicates gross');continue;}}
  if(q.key==='costBasis'&&context.costField&&/cogs|cost_of_goods_sold|cost_of_sales/i.test(context.costField)){add(q.key,'COGS','Cost field name explicitly identifies cost of goods sold');continue;}
  add(q.key,null,'No reliable evidence available; customer review may be needed');
 }
 return {answers,assumptions};
}
