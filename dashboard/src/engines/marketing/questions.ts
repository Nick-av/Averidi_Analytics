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

/** Required answers are evaluated against the confirmed Marketing mappings and saved rules. */
export function requiredMarketingQuestions(mappedConcepts:ReadonlySet<string>,rules:Record<string,unknown>):MarketingRuleKey[]{
 const required:MarketingRuleKey[]=[];
 if((mappedConcepts.has('ATTRIBUTED_REVENUE')||mappedConcepts.has('MARKETING_CONVERSIONS'))&&rules.marketingAttribution!=='SOURCE_REPORTED')required.push('marketingAttribution');
 if(mappedConcepts.has('MARKETING_SPEND')&&typeof rules.marketingSpendDeduplicated!=='boolean')required.push('marketingSpendDeduplicated');
 if((mappedConcepts.has('MARKETING_SPEND')||mappedConcepts.has('REVENUE')||mappedConcepts.has('ATTRIBUTED_REVENUE'))&&rules.currencyMode!=='SINGLE'&&rules.currencyMode!=='MULTI')required.push('currencyMode');
 if((mappedConcepts.has('REVENUE')||mappedConcepts.has('ATTRIBUTED_REVENUE'))&&rules.revenueBasis!=='NET'&&rules.revenueBasis!=='GROSS')required.push('revenueBasis');
 return [...new Set(required)];
}
/** CAC confirmation remains available, but it is optional for Marketing dashboard eligibility. */
export function optionalMarketingQuestions(mappedConcepts:ReadonlySet<string>,rules:Record<string,unknown>):MarketingRuleKey[]{
 const optional:MarketingRuleKey[]=[];
 if(mappedConcepts.has('MARKETING_ACQUISITIONS')&&typeof rules.marketingAcquisitionsConfirmed!=='boolean')optional.push('marketingAcquisitionsConfirmed');
 return optional;
}
