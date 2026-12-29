import type {FinanceInterpretation} from './interpret';
import type {FinanceMetricRules} from './contracts';

/** Build version-bound Finance defaults from prepared-data evidence, not questionnaire answers. */
export function financeAutomaticDefaults(
 interpretation:FinanceInterpretation,
 versionId:string,
 previous:Record<string,unknown>|null|undefined={}
):Partial<FinanceMetricRules>{
 const grain:FinanceMetricRules['grain']=interpretation.rowGrain.level==='UNKNOWN'?'UNKNOWN':interpretation.rowGrain.level==='LINE_ITEM'
  ?(interpretation.rowGrain.keyFields.some(field=>/invoice/i.test(field))?'INVOICE_ITEM':'ORDER_ITEM')
  :interpretation.rowGrain.level==='DOCUMENT'
   ?(interpretation.rowGrain.keyFields.some(field=>/invoice/i.test(field))?'INVOICE':'ORDER')
   :interpretation.rowGrain.level==='TRANSACTION'?'TRANSACTION':'RECORD';
 const prior=previous??{};
 const sameVersion=prior.versionId===versionId;
 const previousCurrency=sameVersion&&typeof prior.currency==='string'&&/^[A-Z]{3}$/.test(prior.currency)?prior.currency:null;
 const sourceCurrency=interpretation.currency.values.length===1&&/^[A-Z]{3}$/.test(interpretation.currency.values[0])?interpretation.currency.values[0]:null;
 const currency=interpretation.currency.field?(sourceCurrency):sameVersion&&prior.currencyMode==='SINGLE'?previousCurrency:null;
 const currencyMode=interpretation.currency.field?(interpretation.currency.values.length>1?'MULTI':sourceCurrency?'SINGLE':'UNSPECIFIED'):sameVersion&&prior.currencyMode==='SINGLE'&&previousCurrency?'SINGLE':sameVersion&&prior.currencyMode==='MULTI'?'MULTI':'UNSPECIFIED';
 return {
  versionId,grain,
  currency,currencyMode,
  ...(sameVersion&&typeof prior.timezone==='string'?{timezone:prior.timezone}:{}),
  ...(sameVersion&&prior.units&&typeof prior.units==='object'?{units:prior.units as FinanceMetricRules['units']}:{}),
 };
}
