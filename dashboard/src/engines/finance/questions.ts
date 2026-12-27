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
export function financeAnswerIsResolved(key:FinanceRuleKey,value:unknown):boolean{
 if(value===undefined||value===null||value==='')return false;
 if(key==='grain')return typeof value==='string'&&value!=='RECORD';
 if(key==='revenueBasis')return value==='NET'||value==='GROSS';
 if(key==='costBasis')return value==='COGS';
 if(key==='cancellationTreatment')return value==='ALREADY_EXCLUDED'||value==='EXCLUDE_ROWS';
 if(key==='returnTreatment')return value==='ALREADY_NETTED'||value==='DEDUCT_RETURNED_UNITS';
 return typeof value==='boolean';
}
export function requiredFinanceQuestions(mappedConcepts:ReadonlySet<string>,rules:Record<string,unknown>):string[]{
 const required:string[]=[];
 if((mappedConcepts.has('REVENUE')||mappedConcepts.has('GROSS'))&&!financeAnswerIsResolved('revenueBasis',rules.revenueBasis))required.push('revenueBasis');
 if(mappedConcepts.has('COST')&&!financeAnswerIsResolved('costBasis',rules.costBasis))required.push('costBasis');
 if(mappedConcepts.has('REFUND')&&!financeAnswerIsResolved('refundsIncluded',rules.refundsIncluded))required.push('refundsIncluded');
 if(mappedConcepts.has('DISCOUNT')&&!financeAnswerIsResolved('discountsIncluded',rules.discountsIncluded))required.push('discountsIncluded');
 if(mappedConcepts.has('TAX')&&!financeAnswerIsResolved('taxIncluded',rules.taxIncluded))required.push('taxIncluded');
 if(mappedConcepts.has('SHIPPING')&&!financeAnswerIsResolved('shippingIncluded',rules.shippingIncluded))required.push('shippingIncluded');
 if(mappedConcepts.has('RETURN_QUANTITY')&&!financeAnswerIsResolved('returnTreatment',rules.returnTreatment))required.push('returnTreatment');
 if(mappedConcepts.has('STATUS')&&!financeAnswerIsResolved('cancellationTreatment',rules.cancellationTreatment))required.push('cancellationTreatment');
 if((mappedConcepts.has('REVENUE')||mappedConcepts.has('GROSS')||mappedConcepts.has('COST'))&&rules.rowAmountsConfirmed!==true)required.push('rowAmountsConfirmed');
 return required;
}
