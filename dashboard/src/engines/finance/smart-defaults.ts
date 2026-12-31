import type {FinanceInterpretation} from './interpret';
import type {FinanceMetricRules} from './contracts';

/** Build only the version-bound settings accepted by the Finance calculation contract. */
export function financeAutomaticDefaults(
 _interpretation:FinanceInterpretation,
 versionId:string,
 previous:Record<string,unknown>|null|undefined={}
):Partial<FinanceMetricRules>{
 const prior=previous??{};
 const sameVersion=prior.versionId===versionId;
 return {
  versionId,
  ...(sameVersion&&typeof prior.timezone==='string'?{timezone:prior.timezone}:{}),
  ...(sameVersion&&prior.units&&typeof prior.units==='object'?{units:prior.units as FinanceMetricRules['units']}:{}),
 };
}
