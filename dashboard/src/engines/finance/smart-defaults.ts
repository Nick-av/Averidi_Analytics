import {financeQuestions,type FinanceAnswers,type FinanceAssumption,type FinanceRuleKey,type FinanceRuleValue} from './questions';

const validGrains=new Set(['RECORD','ORDER','ORDER_ITEM','INVOICE','INVOICE_ITEM','TRANSACTION','CUSTOMER','PRODUCT','DAY','PERIOD']);

function isKnownAnswer(key:FinanceRuleKey,value:unknown):value is FinanceRuleValue {
 if(value===undefined||value===null||value==='')return false;
 if(key==='grain')return typeof value==='string'&&value!=='RECORD';
 if(key==='revenueBasis')return value==='NET'||value==='GROSS';
 if(key==='costBasis')return value==='COGS';
 if(key==='cancellationTreatment')return value==='ALREADY_EXCLUDED'||value==='EXCLUDE_ROWS';
 if(key==='returnTreatment')return value==='ALREADY_NETTED'||value==='DEDUCT_RETURNED_UNITS';
 return typeof value==='boolean';
}

export function suggestfinanceAnswers(existing:Record<string,unknown>|null|undefined,context:{grainSuggestion?:{kind:string;confidence:number;evidence:string[]}|null;revenueField?:string;costField?:string}={}):{answers:FinanceAnswers;assumptions:FinanceAssumption[]}{
 const previous=existing??{};const answers:FinanceAnswers={};const assumptions:FinanceAssumption[]=[];
 const add=(key:FinanceRuleKey,value:FinanceRuleValue,evidence:string,inferred:boolean)=>{answers[key]=value;const q=financeQuestions.find(item=>item.key===key)!;const label=q.options?.find(option=>option.value===value)?.label??(value===null?'Unknown':typeof value==='boolean'?(value?'Yes':'No'):String(value));assumptions.push({key,label:q.label,value:label,evidence,inferred});};
 for(const q of financeQuestions){
  const old=previous[q.key];
  // Match Sales: any explicitly saved value, including an unresolved sentinel, is not overwritten.
  if(old!==undefined&&(old===null||typeof old==='string'||typeof old==='boolean')){add(q.key,old as FinanceRuleValue,'Preserved from the saved Finance rules',false);continue;}
  if(q.key==='grain'&&context.grainSuggestion&&validGrains.has(context.grainSuggestion.kind)&&context.grainSuggestion.kind!=='RECORD'&&context.grainSuggestion.confidence>=0.8){add(q.key,context.grainSuggestion.kind,'Prepared-data grain suggestion; confidence '+context.grainSuggestion.confidence,true);continue;}
  if(q.key==='revenueBasis'&&context.revenueField){const name=context.revenueField.toLowerCase();if(/(^|[_ -])net([_ -]|$)/.test(name)){add(q.key,'NET','Revenue field name explicitly indicates net',true);continue;}if(/(^|[_ -])gross([_ -]|$)/.test(name)){add(q.key,'GROSS','Revenue field name explicitly indicates gross',true);continue;}}
  if(q.key==='costBasis'&&context.costField&&/cogs|cost_of_goods_sold|cost_of_sales/i.test(context.costField)){add(q.key,'COGS','Cost field name explicitly identifies cost of goods sold',true);continue;}
  // Unknowns are deliberately omitted: they are unresolved, not inferred answers.
 }
 return {answers,assumptions};
}
