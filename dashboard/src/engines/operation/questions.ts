/** @deprecated Operations questionnaires were retired. These empty exports preserve migration compatibility only. */
export type OperationsQuestionKey='operationsPeriodConfirmed'|'operationsHoursBasisConfirmed'|'operationsCycleTimeBasisConfirmed'|'operationsErrorsAreDefectiveUnits'|'operationsLaborPopulationConfirmed'|'operationsCyclePopulationConfirmed'|'operationsInspectionPopulationConfirmed';
export type OperationsQuestion={key:OperationsQuestionKey;label:string;detail:string;requiredFor:string};
export type OperationsAnswers=Partial<Record<OperationsQuestionKey,boolean|string|null>>;
export type OperationsAssumption={key:OperationsQuestionKey;label:string;value:string;evidence:string;inferred:boolean};
export const operationsQuestions:readonly OperationsQuestion[]=[];
export const OPERATIONS_RULE_FIELDS:readonly {key:OperationsQuestionKey;label:string;choices:readonly ['true','false']}[]=[];
export function requiredOperationsQuestions(_rules?:Record<string,unknown>):OperationsQuestionKey[]{return [];}
export function optionalOperationsQuestions(_mappedConcepts?:ReadonlySet<string>,_rules?:Record<string,unknown>):OperationsQuestionKey[]{return [];}
export function operationsQuestionIsApplicable(_key:OperationsQuestionKey,_mappedConcepts?:ReadonlySet<string>):boolean{return false;}
export function operationsQuestionFieldContext(_key:OperationsQuestionKey,_mappings?:readonly {sourceField:string;canonicalConcept:string}[]):string{return 'Operations relationships are inferred from prepared records; no customer confirmation is required.';}
