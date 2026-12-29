import type {OperationsAnswers,OperationsAssumption} from './questions';

/** No saved-answer questionnaire is used for Operations interpretation or metric eligibility. */
export function suggestoperationsAnswers(_existing:Record<string,unknown>|null|undefined):{answers:OperationsAnswers;assumptions:OperationsAssumption[]}{
 return {answers:{},assumptions:[]};
}
