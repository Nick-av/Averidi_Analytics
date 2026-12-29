import type {FinanceInterpretation} from './interpret';
import type {FinanceMetricRules} from './contracts';

/** Build version-bound Finance defaults from prepared-data evidence, not questionnaire answers. */
export function financeAutomaticDefaults(
 interpretation:FinanceInterpretation,
 versionId:string,
 previous:Record<string,unknown>|null|undefined={}
):Partial<FinanceMetricRules>{
 const grain=interpretation.rowGrain.level==='LINE_ITEM'
  ?(interpretation.rowGrain.keyFields.some(field=>/invoice/i.test(field))?'INVOICE_ITEM':'ORDER_ITEM')
  :interpretation.rowGrain.level==='DOCUMENT'
   ?(interpretation.rowGrain.keyFields.some(field=>/invoice/i.test(field))?'INVOICE':'ORDER')
   :interpretation.rowGrain.level==='TRANSACTION'?'TRANSACTION':'RECORD';
 const currency=interpretation.currency.values.length===1?interpretation.currency.values[0]:null;
 const currencyMode=interpretation.currency.mode==='MULTI'?'MULTI':currency?'SINGLE':'UNSPECIFIED';
 return {
  versionId,grain:grain as FinanceMetricRules['grain'],
  currency,currencyMode,
  ...(previous&&typeof previous.timezone==='string'?{timezone:previous.timezone}:{}),
  ...(previous&&previous.units&&typeof previous.units==='object'?{units:previous.units as FinanceMetricRules['units']}:{}),
 };
}
