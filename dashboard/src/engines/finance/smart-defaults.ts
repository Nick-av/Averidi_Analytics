import {financeQuestions,type FinanceAnswers,type FinanceAssumption,type FinanceRuleKey,type FinanceRuleValue} from './questions';

const validGrains=new Set(['RECORD','ORDER','ORDER_ITEM','INVOICE','INVOICE_ITEM','TRANSACTION','CUSTOMER','PRODUCT','DAY','PERIOD']);

type TreatmentKey='refundsIncluded'|'discountsIncluded'|'taxIncluded'|'shippingIncluded';

const TREATMENT_NAME_PATTERNS:Record<TreatmentKey,{included:RegExp;excluded:RegExp;evidence:string}>={
 refundsIncluded:{included:/(?:after|net_of|including|includes|included|with)_refunds?|refunds?_(?:included|deducted|netted|applied)/,excluded:/(?:before|excluding|excludes|excluded|without|pre)_refunds?|refunds?_(?:excluded|not_included|not_deducted|not_netted|not_applied)/,evidence:'Revenue field name explicitly describes refund treatment'},
 discountsIncluded:{included:/(?:after|net_of|including|includes|included|with)_discounts?|discounts?_(?:included|deducted|netted|applied)/,excluded:/(?:before|excluding|excludes|excluded|without|pre)_discounts?|discounts?_(?:excluded|not_included|not_deducted|not_netted|not_applied)/,evidence:'Revenue field name explicitly describes discount treatment'},
 taxIncluded:{included:/(?:including|includes|included|with)_tax|tax_(?:included|inclusive)/,excluded:/(?:excluding|excludes|excluded|without|before)_tax|tax_(?:excluded|exclusive|not_included)/,evidence:'Revenue field name explicitly describes tax treatment'},
 shippingIncluded:{included:/(?:including|includes|included|with)_shipping|shipping_(?:included|charged|added)/,excluded:/(?:excluding|excludes|excluded|without|before)_shipping|shipping_(?:excluded|not_included)/,evidence:'Revenue field name explicitly describes shipping treatment'}
};

function inferExplicitTreatment(fieldName:string,key:TreatmentKey):{value:boolean;evidence:string}|null{
 const normalized=fieldName.toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'');
 const patterns=TREATMENT_NAME_PATTERNS[key];
 const included=patterns.included.test(normalized);
 const excluded=patterns.excluded.test(normalized);
 if(included===excluded)return null;
 return {value:included,evidence:patterns.evidence+' ('+fieldName+')'};
}

function isKnownAnswer(key:FinanceRuleKey,value:unknown):value is FinanceRuleValue {
 if(value===undefined||value===null||value==='')return false;
 if(key==='grain')return typeof value==='string'&&value!=='RECORD';
 if(key==='revenueBasis')return value==='NET'||value==='GROSS';
 if(key==='costBasis')return value==='COGS';
 if(key==='cancellationTreatment')return value==='ALREADY_EXCLUDED'||value==='EXCLUDE_ROWS';
 if(key==='returnTreatment')return value==='ALREADY_NETTED'||value==='DEDUCT_RETURNED_UNITS';
 return typeof value==='boolean';
}

export function suggestfinanceAnswers(existing:Record<string,unknown>|null|undefined,context:{grainSuggestion?:{kind:string;confidence:number;evidence:string[]}|null;revenueField?:string;costField?:string;interpretations?:{sourceField:string;role:string|null;evidence:string[]}[]}={}):{answers:FinanceAnswers;assumptions:FinanceAssumption[]}{
 const previous=existing??{};const answers:FinanceAnswers={};const assumptions:FinanceAssumption[]=[];const fieldEvidence=(name:string)=>context.interpretations?.find(item=>item.sourceField===name)?.evidence.join(' ')||'Finance interpreter evidence from the field name';
 const add=(key:FinanceRuleKey,value:FinanceRuleValue,evidence:string,inferred:boolean)=>{answers[key]=value;const q=financeQuestions.find(item=>item.key===key)!;const label=q.options?.find(option=>option.value===value)?.label??(value===null?'Unknown':typeof value==='boolean'?(value?'Yes':'No'):String(value));assumptions.push({key,label:q.label,value:label,evidence,inferred});};
 for(const q of financeQuestions){
  const old=previous[q.key];
  // Match Sales: any explicitly saved value, including an unresolved sentinel, is not overwritten.
  if(old!==undefined&&(old===null||typeof old==='string'||typeof old==='boolean')){add(q.key,old as FinanceRuleValue,'Preserved from the saved Finance rules',false);continue;}
  if(q.key==='grain'&&context.grainSuggestion&&validGrains.has(context.grainSuggestion.kind)&&context.grainSuggestion.kind!=='RECORD'&&context.grainSuggestion.confidence>=0.8){add(q.key,context.grainSuggestion.kind,'Prepared-data grain evidence: '+context.grainSuggestion.evidence.join('; ')+'; confidence '+context.grainSuggestion.confidence,true);continue;}
  if(q.key==='revenueBasis'&&context.revenueField){const name=context.revenueField.toLowerCase();if(/(^|[_ -])net([_ -]|$)/.test(name)){add(q.key,'NET',fieldEvidence(context.revenueField)+'; field name explicitly indicates net revenue',true);continue;}if(/(^|[_ -])gross([_ -]|$)/.test(name)){add(q.key,'GROSS',fieldEvidence(context.revenueField)+'; field name explicitly indicates gross revenue',true);continue;}}
  if((q.key==='refundsIncluded'||q.key==='discountsIncluded'||q.key==='taxIncluded'||q.key==='shippingIncluded')&&context.revenueField){const treatment=inferExplicitTreatment(context.revenueField,q.key);if(treatment){add(q.key,treatment.value,fieldEvidence(context.revenueField)+'; '+treatment.evidence,true);continue;}}
  if(q.key==='costBasis'&&context.costField&&/cogs|cost_of_goods_sold|cost_of_sales/i.test(context.costField)){add(q.key,'COGS',fieldEvidence(context.costField)+'; field name explicitly identifies cost of goods sold',true);continue;}
  // Unknowns are deliberately omitted: they are unresolved, not inferred answers.
 }
 return {answers,assumptions};
}
