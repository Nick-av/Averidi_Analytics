/** Operations questions for the prepared dataset handoff. */
export type OperationsQuestionKey='operationsPeriodConfirmed'|'operationsHoursBasisConfirmed'|'operationsCycleTimeBasisConfirmed'|'operationsErrorsAreDefectiveUnits'|'operationsLaborPopulationConfirmed'|'operationsCyclePopulationConfirmed'|'operationsInspectionPopulationConfirmed';
export type OperationsQuestion={key:OperationsQuestionKey;label:string;detail:string;requiredFor:string};
export type OperationsAnswers=Partial<Record<OperationsQuestionKey,boolean|string|null>>;
export type OperationsAssumption={key:OperationsQuestionKey;label:string;value:string;evidence:string;inferred:boolean};

export const operationsQuestions:readonly OperationsQuestion[]=[
 {key:'operationsPeriodConfirmed',label:'Do the operational measures cover the same reporting period and avoid duplicated totals?',detail:'Matching date labels alone do not prove that totals cover the same period or are not repeated.',requiredFor:'Productivity, cycle time and defect rate'},
 {key:'operationsHoursBasisConfirmed',label:'Do labor hours refer to the same completed-work period?',detail:'Labor productivity is only valid when completed work and labor hours cover the same period and population.',requiredFor:'Productivity'},
 {key:'operationsCycleTimeBasisConfirmed',label:'Do cycle hours represent total hours for the completed jobs being counted?',detail:'A duration field does not establish whether it is total elapsed time, per-stage time, or an average.',requiredFor:'Average cycle time'},
 {key:'operationsErrorsAreDefectiveUnits',label:'Do error counts represent distinct defective inspected units, not incidents or repeated errors?',detail:'Defect rate requires defective units and inspected units from a compatible population.',requiredFor:'Defect rate'},
 {key:'operationsLaborPopulationConfirmed',label:'Do completed work and labor hours cover the same workers, teams or operating population?',detail:'Matching dates do not prove that labor hours and completed work refer to the same workforce or operating scope.',requiredFor:'Productivity'},
 {key:'operationsCyclePopulationConfirmed',label:'Do cycle-time totals cover the same jobs or units counted as completed?',detail:'Cycle duration and completed-work totals must describe the same job population.',requiredFor:'Average cycle time'},
 {key:'operationsInspectionPopulationConfirmed',label:'Do defective units and inspected units refer to the same inspection population?',detail:'Defect rate requires numerator and denominator from the same inspection scope and population.',requiredFor:'Defect rate'}
];

export const OPERATIONS_RULE_FIELDS=operationsQuestions.map(question=>({key:question.key,label:question.label,choices:['true','false'] as const}));

/** Operations confirmations refine individual metrics; none is a dashboard-wide prerequisite. */
export function requiredOperationsQuestions(_rules:Record<string,unknown>):OperationsQuestionKey[]{
 return [];
}

/** Return unanswered confirmations only when the source contains the fields they govern. */
export function optionalOperationsQuestions(
 mappedConcepts:ReadonlySet<string>,
 rules:Record<string,unknown>,
):OperationsQuestionKey[]{
 return operationsQuestions
  .filter(question=>operationsQuestionIsApplicable(question.key,mappedConcepts))
  .filter(question=>typeof rules[question.key]!=='boolean')
  .map(question=>question.key);
}

/** A confirmation is relevant only when its dependent metric has the required mapped fields. */
export function operationsQuestionIsApplicable(key:OperationsQuestionKey,mappedConcepts:ReadonlySet<string>):boolean{
 const has=(...concepts:string[])=>concepts.every(concept=>mappedConcepts.has(concept));
 switch(key){
  case 'operationsPeriodConfirmed':
   return has('OPERATIONS_COMPLETED','OPERATIONS_HOURS')||
    has('OPERATIONS_COMPLETED','OPERATIONS_CYCLE_HOURS')||
    has('OPERATIONS_ERRORS','OPERATIONS_INSPECTED');
  case 'operationsHoursBasisConfirmed':return has('OPERATIONS_COMPLETED','OPERATIONS_HOURS');
  case 'operationsCycleTimeBasisConfirmed':return has('OPERATIONS_COMPLETED','OPERATIONS_CYCLE_HOURS');
  case 'operationsErrorsAreDefectiveUnits':return has('OPERATIONS_ERRORS','OPERATIONS_INSPECTED');
  case 'operationsLaborPopulationConfirmed':return has('OPERATIONS_COMPLETED','OPERATIONS_HOURS');
  case 'operationsCyclePopulationConfirmed':return has('OPERATIONS_COMPLETED','OPERATIONS_CYCLE_HOURS');
  case 'operationsInspectionPopulationConfirmed':return has('OPERATIONS_ERRORS','OPERATIONS_INSPECTED');
 }
 return false;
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
  operationsLaborPopulationConfirmed:['OPERATIONS_COMPLETED','OPERATIONS_HOURS'],
  operationsCyclePopulationConfirmed:['OPERATIONS_COMPLETED','OPERATIONS_CYCLE_HOURS'],
  operationsInspectionPopulationConfirmed:['OPERATIONS_ERRORS','OPERATIONS_INSPECTED'],
 };
 const relevant=mappings.filter(mapping=>required[key].includes(mapping.canonicalConcept));
 return relevant.length
  ?'Interpreted supporting fields: '+relevant.map(mapping=>mapping.sourceField+' ('+mapping.canonicalConcept+')').join(', ')+'.'
  :'No supporting Operations fields are currently mapped for this confirmation.';
}
