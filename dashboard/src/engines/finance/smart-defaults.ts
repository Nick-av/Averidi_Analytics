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
 const previousCurrency=typeof previous.currency==='string'&&/^[A-Z]{3}$/.test(previous.currency)?previous.currency:null;
 const sourceCurrency=interpretation.currency.values.length===1&&/^[A-Z]{3}$/.test(interpretation.currency.values[0])?interpretation.currency.values[0]:null;
 const currency=interpretation.currency.field?(sourceCurrency):previous.currencyMode==='SINGLE'?previousCurrency:null;
 const currencyMode=interpretation.currency.field?(interpretation.currency.values.length>1?'MULTI':sourceCurrency?'SINGLE':'UNSPECIFIED'):previous.currencyMode==='SINGLE'&&previousCurrency?'SINGLE':previous.currencyMode==='MULTI'?'MULTI':'UNSPECIFIED';
 return {
  versionId,grain:grain as FinanceMetricRules['grain'],
  currency,currencyMode,
  ...(previous&&typeof previous.timezone==='string'?{timezone:previous.timezone}:{}),
  ...(previous&&previous.units&&typeof previous.units==='object'?{units:previous.units as FinanceMetricRules['units']}:{}),
 };
}
