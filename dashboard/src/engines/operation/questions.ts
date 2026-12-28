/** Operations questions for the prepared dataset handoff. */
export type OperationsQuestionKey='operationsPeriodConfirmed'|'operationsHoursBasisConfirmed'|'operationsCycleTimeBasisConfirmed'|'operationsErrorsAreDefectiveUnits';
export type OperationsQuestion={key:OperationsQuestionKey;label:string;detail:string;requiredFor:string};
export type OperationsAnswers=Partial<Record<OperationsQuestionKey,boolean|string|null>>;
export type OperationsAssumption={key:OperationsQuestionKey;label:string;value:string;evidence:string;inferred:boolean};

export const operationsQuestions:readonly OperationsQuestion[]=[
 {key:'operationsPeriodConfirmed',label:'Do the operational measures cover the same reporting period and avoid duplicated totals?',detail:'Matching date labels alone do not prove that totals cover the same period or are not repeated.',requiredFor:'All Operations metrics'},
 {key:'operationsHoursBasisConfirmed',label:'Do labor hours refer to the same completed-work period?',detail:'Labor productivity is only valid when completed work and labor hours cover the same period and population.',requiredFor:'Labor hours and productivity'},
 {key:'operationsCycleTimeBasisConfirmed',label:'Do cycle hours represent total hours for the completed jobs being counted?',detail:'A duration field does not establish whether it is total elapsed time, per-stage time, or an average.',requiredFor:'Average cycle time'},
 {key:'operationsErrorsAreDefectiveUnits',label:'Do error counts represent distinct defective inspected units, not incidents or repeated errors?',detail:'Defect rate requires defective units and inspected units from a compatible population.',requiredFor:'Defect rate'}
];

export const OPERATIONS_RULE_FIELDS=operationsQuestions.map(question=>({key:question.key,label:question.label,choices:['true','false'] as const}));

/** Confirmations required to publish the Operations overview's primary metrics. */
export function requiredOperationsQuestions(rules:Record<string,unknown>):OperationsQuestionKey[]{
 const required:OperationsQuestionKey[]=['operationsPeriodConfirmed','operationsHoursBasisConfirmed'];
 return required.filter(key=>typeof rules[key]!=='boolean');
}

/** Supporting-metric confirmations are tracked separately and never gate dashboard generation. */
export function optionalOperationsQuestions(
 mappedConcepts:ReadonlySet<string>,
 rules:Record<string,unknown>,
):OperationsQuestionKey[]{
 const supporting:Partial<Record<OperationsQuestionKey,string[]>>={
  operationsCycleTimeBasisConfirmed:['OPERATIONS_CYCLE_HOURS','OPERATIONS_COMPLETED'],
  operationsErrorsAreDefectiveUnits:['OPERATIONS_ERRORS','OPERATIONS_INSPECTED'],
 };
 return operationsQuestions
  .filter(question=>question.key in supporting)
  .filter(question=>(supporting[question.key]??[]).every(concept=>mappedConcepts.has(concept)))
  .filter(question=>typeof rules[question.key]!=='boolean')
  .map(question=>question.key);
}
/** Show which independently interpreted Operations fields support each business confirmation. */
export function operationsQuestionFieldContext(
 key:OperationsQuestionKey,
 mappings:readonly {sourceField:string;canonicalConcept:string}[],
):string{
 const required:Record<OperationsQuestionKey,string[]>={
  operationsPeriodConfirmed:['TIME','OPERATIONS_COMPLETED','OPERATIONS_HOURS','OPERATIONS_CYCLE_HOURS','OPERATIONS_ERRORS','OPERATIONS_INSPECTED','OPERATIONS_DOWNTIME','OPERATIONS_DOWNTIME_HOURS','OPERATIONS_CAPACITY'],
  operationsHoursBasisConfirmed:['OPERATIONS_COMPLETED','OPERATIONS_HOURS'],
  operationsCycleTimeBasisConfirmed:['OPERATIONS_COMPLETED','OPERATIONS_CYCLE_HOURS'],
  operationsErrorsAreDefectiveUnits:['OPERATIONS_ERRORS','OPERATIONS_INSPECTED'],
 };
 const relevant=mappings.filter(mapping=>required[key].includes(mapping.canonicalConcept));
 return relevant.length
  ?'Interpreted supporting fields: '+relevant.map(mapping=>mapping.sourceField+' ('+mapping.canonicalConcept+')').join(', ')+'.'
  :'No supporting Operations fields are currently mapped for this confirmation.';
}
