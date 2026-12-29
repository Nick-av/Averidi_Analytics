/** @deprecated Marketing questionnaires were retired. Empty compatibility API only. */
export type MarketingRuleKey=string;
export type MarketingRuleValue=string|boolean|null;
export type MarketingQuestion={key:MarketingRuleKey;label:string;detail:string;kind:'choice'|'boolean';options?:readonly {value:string;label:string}[]};
export type MarketingAnswers=Record<string,never>;
export type MarketingAssumption={key:MarketingRuleKey;label:string;value:string;evidence:string;inferred:boolean};
export const marketingQuestions:readonly never[]=[];
export function requiredMarketingQuestions(_mappedConcepts?:ReadonlySet<string>,_rules?:Record<string,unknown>){return [] as const;}
export function optionalMarketingQuestions(_mappedConcepts?:ReadonlySet<string>,_rules?:Record<string,unknown>){return [] as const;}
