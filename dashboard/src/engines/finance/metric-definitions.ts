import type {MetricDefinition,MetricKey} from '../metrics/metric-engine';
const key=(value:string)=>value as MetricKey;
export const FINANCE_METRIC_DEFINITIONS:MetricDefinition[]=[
 {key:key('RECORDED_REVENUE'),label:'Recorded revenue',description:'The source-reported revenue amount, without assuming gross or net treatment.',formula:'SUM(recorded revenue)',requires:['RECORDED_REVENUE'],format:'CURRENCY'},
 {key:key('GROSS_REVENUE'),label:'Gross revenue',description:'Gross revenue directly supplied by the source or safely derived from net revenue plus available separately recorded discounts/refunds.',formula:'gross revenue, or net revenue + available discounts/refunds',requires:['GROSS_REVENUE'],format:'CURRENCY'},
 {key:key('NET_REVENUE'),label:'Net revenue',description:'Net revenue supplied directly or safely derived from gross revenue less available separately recorded discounts/refunds.',formula:'net revenue, or gross revenue - available discounts/refunds',requires:['NET_REVENUE'],format:'CURRENCY'},
 {key:key('DISCOUNTS'),label:'Discounts',description:'Separately recorded discount amounts.',formula:'SUM(discounts)',requires:['DISCOUNT'],format:'CURRENCY'},
 {key:key('REFUNDS'),label:'Refunds',description:'Separately recorded refund amounts.',formula:'SUM(refunds)',requires:['REFUND'],format:'CURRENCY'},
 {key:key('RETURNS'),label:'Returns',description:'Recorded return amounts, or returned quantities when no return amount is supplied.',formula:'SUM(return amounts or returned quantities)',requires:['RETURN_AMOUNT'],format:'CURRENCY'},
 {key:key('TAX'),label:'Tax',description:'Separately recorded tax amounts.',formula:'SUM(tax)',requires:['TAX'],format:'CURRENCY'},
 {key:key('SHIPPING'),label:'Shipping',description:'Separately recorded shipping and freight amounts.',formula:'SUM(shipping)',requires:['SHIPPING'],format:'CURRENCY'},
 {key:key('COGS'),label:'Cost of goods sold',description:'Identifiable cost-of-goods-sold amounts only.',formula:'SUM(COGS)',requires:['COGS'],format:'CURRENCY'},
 {key:key('TOTAL_COST'),label:'Total cost',description:'Direct total cost, non-overlapping recorded cost categories, or unit cost multiplied by quantity when row grain is established.',formula:'SUM(total cost or applicable cost categories; unit cost × quantity when supported)',requires:['TOTAL_COST'],format:'CURRENCY'},
 {key:key('OPERATING_EXPENSES'),label:'Operating expenses',description:'Identifiable operating-expense amounts.',formula:'SUM(operating expenses)',requires:['OPERATING_EXPENSE'],format:'CURRENCY'},
 {key:key('OTHER_COST'),label:'Other costs',description:'Other separately identifiable cost categories not classified as COGS or operating expenses.',formula:'SUM(other identifiable cost categories)',requires:['OTHER_COST'],format:'CURRENCY'},
 {key:key('GROSS_PROFIT'),label:'Gross profit',description:'The matching revenue basis less separately identified COGS.',formula:'(net revenue or gross revenue) - COGS',requires:['GROSS_REVENUE','COGS'],format:'CURRENCY'},
 {key:key('GROSS_MARGIN'),label:'Gross margin',description:'Gross profit divided by the same revenue basis used for gross profit.',formula:'gross profit / matching revenue basis',requires:['GROSS_REVENUE','COGS'],format:'PERCENT'},
 {key:key('OPERATING_PROFIT'),label:'Operating profit',description:'Supported gross profit less separately identified operating expenses.',formula:'gross profit - operating expenses',requires:['GROSS_REVENUE','COGS','OPERATING_EXPENSE'],format:'CURRENCY'},
 {key:key('PROFIT'),label:'Profit using recorded costs',description:'A supported source revenue measure less recorded total cost. This is not labelled gross profit unless COGS is established.',formula:'supported source revenue measure - total cost',requires:['REVENUE','COST'],format:'CURRENCY'},
 {key:key('COST'),label:'Recorded cost',description:'A recorded cost amount where its more specific classification is not established.',formula:'SUM(recorded cost)',requires:['COST'],format:'CURRENCY'},
 {key:key('REVENUE'),label:'Revenue',description:'Compatibility measure: source-recorded revenue, without conflating gross and net measures.',formula:'SUM(recorded revenue)',requires:['RECORDED_REVENUE'],format:'CURRENCY'}
];
