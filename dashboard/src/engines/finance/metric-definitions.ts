import type {MetricDefinition} from '../metrics/metric-engine';
export const FINANCE_METRIC_DEFINITIONS:MetricDefinition[]=[
 {key:'REVENUE',label:'Revenue',description:'Finance-owned revenue using confirmed source meaning and financial treatment.',formula:'Finance revenue after confirmed adjustments',requires:['REVENUE'],format:'CURRENCY'},
 {key:'COST',label:'Cost',description:'Finance-owned cost of goods sold.',formula:'SUM(confirmed cost of goods sold)',requires:['COST'],format:'CURRENCY'},
 {key:'PROFIT',label:'Gross profit',description:'Finance-owned revenue less confirmed cost of goods sold.',formula:'Finance revenue - cost of goods sold',requires:['REVENUE','COST'],format:'CURRENCY'},
 {key:'GROSS_MARGIN',label:'Gross margin',description:'Finance-owned gross profit divided by Finance-owned revenue.',formula:'gross profit / revenue',requires:['REVENUE','COST'],format:'PERCENT'}
];
