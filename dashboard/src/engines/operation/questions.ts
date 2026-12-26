/** Operations questions and answer suggestions for the prepared dataset handoff. */
export type OperationsQuestionKey='operationsPeriodConfirmed'|'operationsHoursBasisConfirmed'|'operationsCycleTimeBasisConfirmed'|'operationsErrorsAreDefectiveUnits';
export type OperationsQuestion={key:OperationsQuestionKey;label:string;detail:string;requiredFor:string};
export type OperationsAnswers=Partial<Record<OperationsQuestionKey,boolean>>;
export type OperationsAssumption={key:OperationsQuestionKey;label:string;value:string;evidence:string;inferred:boolean};

export const operationsQuestions:readonly OperationsQuestion[]=[
 {key:'operationsPeriodConfirmed',label:'Do the operational measures cover the same reporting period and avoid duplicated totals?',detail:'Matching date labels alone do not prove that totals cover the same period or are not repeated.',requiredFor:'All Operations metrics'},
 {key:'operationsHoursBasisConfirmed',label:'Do labor hours refer to the same completed-work period?',detail:'Labor productivity is only valid when completed work and labor hours cover the same period and population.',requiredFor:'Labor hours and productivity'},
 {key:'operationsCycleTimeBasisConfirmed',label:'Do cycle hours represent total hours for the completed jobs being counted?',detail:'A duration field does not establish whether it is total elapsed time, per-stage time, or an average.',requiredFor:'Average cycle time'},
 {key:'operationsErrorsAreDefectiveUnits',label:'Do error counts represent distinct defective inspected units, not incidents or repeated errors?',detail:'Defect rate requires defective units and inspected units from a compatible population.',requiredFor:'Defect rate'}
];

export const OPERATIONS_RULE_FIELDS=operationsQuestions.map(question=>({key:question.key,label:question.label,choices:['true','false'] as const}));

/** Preserve explicit answers. Business-period and unit semantics are never guessed from column names. */
export function suggestoperationsAnswers(existing:Record<string,unknown>|null|undefined):{answers:OperationsAnswers;assumptions:OperationsAssumption[]}{
 const saved=existing??{};
 const answers:OperationsAnswers={};
 const assumptions:OperationsAssumption[]=[];
 for(const question of operationsQuestions){
  const value=saved[question.key];
  if(typeof value==='boolean'){
   answers[question.key]=value;
   assumptions.push({key:question.key,label:question.label,value:value?'Yes':'No',evidence:'Preserved from the saved Operations rules.',inferred:false});
  }else{
   assumptions.push({key:question.key,label:question.label,value:'Unresolved',evidence:'The prepared data does not establish this business rule. Confirm it explicitly; no answer has been guessed.',inferred:false});
  }
 }
 return {answers,assumptions};
}

/** Return only unanswered confirmations. Explicit negative answers remain answers, not missing data. */
export function requiredOperationsQuestions(rules:Record<string,unknown>):OperationsQuestionKey[]{
 return operationsQuestions.filter(question=>typeof rules[question.key]!=='boolean').map(question=>question.key);
}
