import {operationsQuestions,type OperationsAnswers,type OperationsAssumption} from './questions';

/** Preserve saved answers; Operations period, unit, and defect semantics are never guessed. */
export function suggestoperationsAnswers(existing:Record<string,unknown>|null|undefined):{answers:OperationsAnswers;assumptions:OperationsAssumption[]}{
 const saved=existing??{};
 const answers:OperationsAnswers={};
 const assumptions:OperationsAssumption[]=[];
 for(const question of operationsQuestions){
  const value=saved[question.key];
  if(value!==undefined&&(value===null||typeof value==='string'||typeof value==='boolean')){
   answers[question.key]=value;
   assumptions.push({key:question.key,label:question.label,value:typeof value==='boolean'?(value?'Yes':'No'):value===null||value===''?'Unresolved':String(value),evidence:'Preserved from the saved Operations rules.',inferred:false});
  }else{
   assumptions.push({key:question.key,label:question.label,value:'Unresolved',evidence:'The prepared data does not establish this business rule. Confirm it explicitly; no answer has been guessed.',inferred:false});
  }
 }
 return {answers,assumptions};
}
