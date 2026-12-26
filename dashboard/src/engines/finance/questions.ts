export type FinanceRuleKey='grain'|'revenueBasis'|'costBasis'|'refundsIncluded'|'discountsIncluded'|'taxIncluded'|'shippingIncluded'|'cancellationTreatment'|'returnTreatment'|'rowAmountsConfirmed';
export type FinanceRuleValue=string|boolean|null;
export type FinanceQuestion={key:FinanceRuleKey;label:string;detail:string;kind:'choice'|'boolean';options?:readonly {value:string;label:string}[]};
export type FinanceAnswers=Partial<Record<FinanceRuleKey,FinanceRuleValue>>;
export type FinanceAssumption={key:FinanceRuleKey;label:string;value:string;evidence:string;inferred:boolean};
export const financeQuestions:readonly FinanceQuestion[]=[
 {key:'grain',label:'What does each row represent?',detail:'Use the grain suggestion when supported; otherwise keep the row grain unresolved.',kind:'choice',options:[{value:'RECORD',label:'One record (not yet classified)'},{value:'ORDER',label:'One order'},{value:'ORDER_ITEM',label:'One order line'},{value:'INVOICE',label:'One invoice'},{value:'INVOICE_ITEM',label:'One invoice line'},{value:'TRANSACTION',label:'One transaction'},{value:'CUSTOMER',label:'One customer'},{value:'PRODUCT',label:'One product'},{value:'DAY',label:'One day'},{value:'PERIOD',label:'One reporting period'}]},
 {key:'revenueBasis',label:'Are recorded revenue amounts gross or net?',detail:'Column names alone cannot prove whether discounts, refunds, tax or shipping are included.',kind:'choice',options:[{value:'UNKNOWN',label:'Unknown — not established by the data'},{value:'GROSS',label:'Gross revenue'},{value:'NET',label:'Net revenue'}]},
 {key:'costBasis',label:'What does the cost field represent?',detail:'Treat a cost field as cost of goods sold only when its meaning is supported.',kind:'choice',options:[{value:'UNKNOWN',label:'Unknown — not established by the data'},{value:'COGS',label:'Cost of goods sold'}]},
 {key:'refundsIncluded',label:'Are refunds already included in the recorded amounts?',detail:'Leave unknown unless the source or a saved answer establishes the treatment.',kind:'boolean'},
 {key:'discountsIncluded',label:'Are discounts already included in the recorded amounts?',detail:'Leave unknown unless the source or a saved answer establishes the treatment.',kind:'boolean'},
 {key:'taxIncluded',label:'Are taxes included in the recorded amounts?',detail:'Leave unknown unless the source or a saved answer establishes the treatment.',kind:'boolean'},
 {key:'shippingIncluded',label:'Are shipping charges included in the recorded amounts?',detail:'Leave unknown unless the source or a saved answer establishes the treatment.',kind:'boolean'},
 {key:'cancellationTreatment',label:'How are cancelled orders treated?',detail:'Do not assume cancelled rows are excluded without evidence.',kind:'choice',options:[{value:'UNKNOWN',label:'Unknown — not established by the data'},{value:'ALREADY_EXCLUDED',label:'Already excluded from the prepared amounts'},{value:'EXCLUDE_ROWS',label:'Exclude cancelled rows'}]},
 {key:'returnTreatment',label:'How are returns treated?',detail:'Do not assume returned quantities or values are already netted.',kind:'choice',options:[{value:'UNKNOWN',label:'Unknown — not established by the data'},{value:'ALREADY_NETTED',label:'Already netted from recorded amounts'},{value:'DEDUCT_RETURNED_UNITS',label:'Deduct returned units'}]},
 {key:'rowAmountsConfirmed',label:'Are row amounts valid for aggregation at the inferred row grain?',detail:'Confirm only when repeated document totals will not be double-counted.',kind:'boolean'}
];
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

export function requiredFinanceQuestions(mappedConcepts:ReadonlySet<string>,rules:Record<string,unknown>):string[]{
 const required:string[]=[];
 if(mappedConcepts.has('REVENUE')&&rules.revenueBasis!=='NET'&&rules.revenueBasis!=='GROSS')required.push('revenueBasis');
 if(mappedConcepts.has('COST')&&rules.costBasis!=='COGS')required.push('costBasis');
 const grain=typeof rules.grain==='string'?rules.grain:'RECORD';
 if((grain==='RECORD'||grain==='ORDER'||grain==='INVOICE')&&rules.rowAmountsConfirmed!==true)required.push('rowAmountsConfirmed');
 return required;
}
