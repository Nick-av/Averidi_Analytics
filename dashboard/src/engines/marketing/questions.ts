import type {MarketingConcept} from './contracts';

/** Marketing questions are resolved only by saved answers or explicit evidence. */
export type MarketingRuleKey='marketingAttribution'|'marketingAcquisitionsConfirmed'|'marketingSpendDeduplicated'|'currencyMode'|'revenueBasis';
export type MarketingRuleValue=string|boolean|null;
export type MarketingQuestion={key:MarketingRuleKey;label:string;detail:string;kind:'choice'|'boolean';options?:readonly {value:string;label:string}[]};
export type MarketingAnswers=Partial<Record<MarketingRuleKey,MarketingRuleValue>>;
export type MarketingAssumption={key:MarketingRuleKey;label:string;value:string;evidence:string;inferred:boolean};

export const marketingQuestions:readonly MarketingQuestion[]=[
 {key:'marketingAttribution',label:'Is marketing attribution reported by the source?',detail:'A campaign, channel, conversion, or revenue column by itself does not prove attribution.',kind:'choice',options:[{value:'UNCONFIRMED',label:'Unconfirmed — attribution not established'},{value:'SOURCE_REPORTED',label:'Yes — attribution is source-reported'}]},
 {key:'marketingAcquisitionsConfirmed',label:'Are acquisition counts source-attributed unique new customers without overlap across rows?',detail:'Conversion counts and repeat customers are not proof of unique new-customer acquisitions.',kind:'boolean'},
 {key:'marketingSpendDeduplicated',label:'Does each source row represent marketing spend only once, without campaign spend repeated per conversion?',detail:'Campaign and spend relationships do not establish that repeated spend has been removed.',kind:'boolean'},
 {key:'currencyMode',label:'What currency structure does the prepared dataset use?',detail:'Monetary metrics require a confirmed currency basis. Multiple currencies are not converted automatically.',kind:'choice',options:[{value:'UNSPECIFIED',label:'Unconfirmed'},{value:'SINGLE',label:'One currency throughout'},{value:'MULTI',label:'Multiple currencies'}]},
 {key:'revenueBasis',label:'What revenue basis does the source report?',detail:'Use net or gross only when the source definition or an explicit field name supports it.',kind:'choice',options:[{value:'UNKNOWN',label:'Unknown — not established'},{value:'NET',label:'Net revenue'},{value:'GROSS',label:'Gross revenue'}]}
];

const unresolved=(key:MarketingRuleKey,value:unknown)=>value===undefined||value===null||value===''||
 (key==='marketingAttribution'&&value==='UNCONFIRMED')||
 (key==='currencyMode'&&value==='UNSPECIFIED')||
 (key==='revenueBasis'&&value==='UNKNOWN');

export function suggestmarketingAnswers(existing:Record<string,unknown>|null|undefined,context:{fields?:readonly {name:string;concept:MarketingConcept;confidence:number;evidence:string}[]}={}):{answers:MarketingAnswers;assumptions:MarketingAssumption[]}{
 const previous=existing??{};
 const answers:MarketingAnswers={};
 const assumptions:MarketingAssumption[]=[];
 const add=(key:MarketingRuleKey,value:MarketingRuleValue,evidence:string,inferred:boolean)=>{
  answers[key]=value;
  const question=marketingQuestions.find(item=>item.key===key)!;
  const label=value===null?'Unresolved':typeof value==='boolean'?(value?'Yes':'No'):String(value);
  assumptions.push({key,label:question.label,value:label,evidence,inferred});
 };
 for(const question of marketingQuestions){
  const saved=previous[question.key];
  if(saved!==undefined&&saved!==null&&!unresolved(question.key,saved)){
   add(question.key,saved as MarketingRuleValue,'Preserved from the saved Marketing rules.',false);
   continue;
  }
  // A field label that explicitly states net/gross is limited evidence for the
  // revenue basis. Attribution, acquisition uniqueness, spend deduplication,
  // and currency structure remain unresolved without direct supporting evidence.
  if(question.key==='revenueBasis'){
   const field=context.fields?.find(item=>(item.concept==='REVENUE'||item.concept==='ATTRIBUTED_REVENUE')&&item.confidence>=0.9);
   const name=field?.name.toLowerCase()??'';
   if(field&&/(^|[_ -])net([_ -]|$)/.test(name)){add(question.key,'NET','Revenue field name explicitly indicates net; confirm the source definition.',true);continue;}
   if(field&&/(^|[_ -])gross([_ -]|$)/.test(name)){add(question.key,'GROSS','Revenue field name explicitly indicates gross; confirm the source definition.',true);continue;}
  }
  add(question.key,null,'No reliable evidence available; leave unresolved until the source or user establishes the answer.',false);
 }
 return {answers,assumptions};
}

/** Required answers are evaluated against the confirmed Marketing mappings and saved rules. */
export function requiredMarketingQuestions(mappedConcepts:ReadonlySet<string>,rules:Record<string,unknown>):MarketingRuleKey[]{
 const required:MarketingRuleKey[]=[];
 if((mappedConcepts.has('ATTRIBUTED_REVENUE')||mappedConcepts.has('MARKETING_CONVERSIONS'))&&rules.marketingAttribution!=='SOURCE_REPORTED')required.push('marketingAttribution');
 if(mappedConcepts.has('MARKETING_SPEND')&&rules.marketingSpendDeduplicated===undefined)required.push('marketingSpendDeduplicated');
 if(mappedConcepts.has('MARKETING_ACQUISITIONS')&&rules.marketingAcquisitionsConfirmed===undefined)required.push('marketingAcquisitionsConfirmed');
 if((mappedConcepts.has('MARKETING_SPEND')||mappedConcepts.has('REVENUE')||mappedConcepts.has('ATTRIBUTED_REVENUE'))&&rules.currencyMode==='UNSPECIFIED')required.push('currencyMode');
 if((mappedConcepts.has('REVENUE')||mappedConcepts.has('ATTRIBUTED_REVENUE'))&&rules.revenueBasis==='UNKNOWN')required.push('revenueBasis');
 return [...new Set(required)];
}
