/** @deprecated Marketing questionnaires were retired. These empty exports preserve migration compatibility only. */
export type MarketingRuleKey='marketingAttribution'|'marketingSpendDeduplicated'|'currencyMode'|'revenueBasis';
export type MarketingRuleValue=string|boolean|null;
export type MarketingQuestion={key:MarketingRuleKey;label:string;detail:string;kind:'choice'|'boolean';options?:readonly {value:string;label:string}[]};
export type MarketingAnswers=Partial<Record<MarketingRuleKey,MarketingRuleValue>>;
export type MarketingAssumption={key:MarketingRuleKey;label:string;value:string;evidence:string;inferred:boolean};
export const marketingQuestions:readonly MarketingQuestion[]=[];
export function requiredMarketingQuestions(){return [] as const;}
export function optionalMarketingQuestions(){return [] as const;}
