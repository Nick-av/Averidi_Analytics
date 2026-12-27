// Client-safe metric descriptions. Calculation implementations stay in server engines.
import type {MetricDefinition,MetricSemantics} from "./metric-engine";
export const METRIC_DEFINITIONS:MetricDefinition[]=[
 {key:"REVENUE",label:"Revenue",description:"Sum of customer-confirmed net revenue amounts.",formula:"SUM(net revenue)",requires:["REVENUE"],format:"CURRENCY"},
 {key:"COST",label:"Cost",description:"Sum of confirmed cost values.",formula:"SUM(cost)",requires:["COST"],format:"CURRENCY"},
 {key:"PROFIT",label:"Gross profit",description:"Revenue less confirmed cost of goods sold.",formula:"revenue - cost",requires:["REVENUE","COST"],format:"CURRENCY"},
 {key:"GROSS_MARGIN",label:"Gross margin",description:"Gross profit divided by revenue.",formula:"(revenue - cost) / revenue",requires:["REVENUE","COST"],format:"PERCENT"},
 {key:"ORDERS",label:"Orders",description:"Distinct confirmed order IDs.",formula:"COUNT(DISTINCT order ID)",requires:["ORDER"],format:"COUNT"},
 {key:"CUSTOMERS",label:"Customers",description:"Distinct confirmed customer IDs.",formula:"COUNT(DISTINCT customer ID)",requires:["CUSTOMER"],format:"COUNT"},
 {key:"UNITS",label:"Units sold",description:"Sum of confirmed quantity.",formula:"SUM(quantity)",requires:["QUANTITY"],format:"COUNT"},
 {key:"AVERAGE_ORDER_VALUE",label:"Average order value",description:"Confirmed revenue divided by distinct orders.",formula:"revenue / orders",requires:["REVENUE","ORDER"],format:"CURRENCY"},
 {key:"AVERAGE_UNIT_PRICE",label:"Average realized unit price",description:"Confirmed revenue divided by units sold.",formula:"revenue / units",requires:["REVENUE","QUANTITY"],format:"CURRENCY"},
];
export const UNKNOWN_METRIC_SEMANTICS:MetricSemantics={revenueBasis:"UNKNOWN",costBasis:"UNKNOWN",refundsIncluded:null,discountsIncluded:null,taxIncluded:null,shippingIncluded:null,cancellationTreatment:"UNKNOWN",returnTreatment:"UNKNOWN"};
export const CUSTOMER_PRODUCT_METRICS:MetricDefinition[]=[
 {key:'NEW_CUSTOMERS',label:'New customers',description:'Customers whose first purchase in confirmed complete loaded history falls in the selected period.',formula:'COUNT(customers with first purchase in period)',requires:['CUSTOMER','ORDER','TIME'],format:'COUNT'},
 {key:'REPEAT_CUSTOMERS',label:'Repeat customers',description:'Customers with at least two distinct orders in the selected records.',formula:'COUNT(customers with distinct orders >= 2)',requires:['CUSTOMER','ORDER'],format:'COUNT'},
 {key:'REPEAT_PURCHASE_RATE',label:'Repeat purchase rate',description:'Repeat customers divided by active customers in the selected records.',formula:'repeat customers / active customers',requires:['CUSTOMER','ORDER'],format:'PERCENT'},
 {key:'RETAINED_CUSTOMERS',label:'Retained customers',description:'Customers active in both this period and the immediately preceding equal-length period.',formula:'COUNT(current customers INTERSECT previous-period customers)',requires:['CUSTOMER','ORDER','TIME'],format:'COUNT'},
 {key:'CUSTOMER_RETENTION_RATE',label:'Customer retention rate',description:'Previous-period active customers who also purchased in the selected period; not a churn prediction.',formula:'retained customers / previous-period active customers',requires:['CUSTOMER','ORDER','TIME'],format:'PERCENT'},
 {key:'OBSERVED_CUSTOMER_VALUE',label:'Observed customer value',description:'Net revenue over confirmed complete loaded purchase history for selected active customers divided by those customers. Historical value, not predicted future lifetime value.',formula:'loaded-history net revenue of selected customers / selected active customers',requires:['CUSTOMER','ORDER','REVENUE'],format:'CURRENCY'},
 {key:'PRODUCT_REVENUE_SHARE',label:'Product revenue contribution',description:'Selected product revenue divided by revenue across represented products in the same period and other filters.',formula:'selected product revenue / all represented product revenue',requires:['PRODUCT','REVENUE'],format:'PERCENT'},
 {key:'PRODUCT_PROFIT_SHARE',label:'Product gross-profit contribution',description:'Selected product gross profit divided by gross profit across represented products. Negative contributions are retained; zero totals are unavailable.',formula:'selected product gross profit / all represented product gross profit',requires:['PRODUCT','REVENUE','COST'],format:'PERCENT'},
];

export const INVENTORY_METRIC_DEFINITIONS:MetricDefinition[]=[
 {key:"INVENTORY_STOCK_ON_HAND",label:"Stock on hand",description:"Units currently held across one unique row per product.",formula:"SUM(current on-hand units)",requires:["PRODUCT","INVENTORY_ON_HAND"],format:"COUNT"},
 {key:"INVENTORY_STOCKOUT_PRODUCTS",label:"Stockout products",description:"Products with zero current stock or a confirmed source stockout indicator.",formula:"COUNT(products with stockout)",requires:["PRODUCT","INVENTORY_ON_HAND"],format:"COUNT"},
 {key:"INVENTORY_STOCKOUT_RATE",label:"Stockout exposure",description:"Share of represented products currently out of stock.",formula:"stockout products / confirmed products",requires:["PRODUCT","INVENTORY_ON_HAND"],format:"PERCENT"},
 {key:"INVENTORY_VALUE_TOTAL",label:"Inventory value",description:"Total source-confirmed valuation of the current snapshot.",formula:"SUM(current inventory value)",requires:["PRODUCT","INVENTORY_VALUE"],format:"CURRENCY"},
 {key:"INVENTORY_TURNOVER",label:"Inventory turnover",description:"Confirmed period COGS divided by average inventory value for that same period.",formula:"SUM(period inventory COGS) / SUM(average inventory value)",requires:["PRODUCT","INVENTORY_COGS","INVENTORY_AVG_VALUE"],format:"COUNT"},
 {key:"INVENTORY_DEMAND_UNITS",label:"Period demand",description:"Units demanded during the explicitly confirmed observation period.",formula:"SUM(period demand units)",requires:["PRODUCT","INVENTORY_DEMAND"],format:"COUNT"},
 {key:"INVENTORY_REORDER_PRODUCTS",label:"Products needing replenishment",description:"Number of products below their confirmed lead-time plus safety coverage.",formula:"COUNT(products where current stock < CEIL(daily demand * coverage days))",requires:["PRODUCT","INVENTORY_ON_HAND","INVENTORY_DEMAND"],format:"COUNT"},
 {key:"INVENTORY_REORDER_GAP",label:"Units to replenish",description:"Additional units required for confirmed demand during lead and safety time.",formula:"SUM(MAX(0, CEIL(period demand / period days * (lead days + safety days) - current on-hand)))",requires:["PRODUCT","INVENTORY_ON_HAND","INVENTORY_DEMAND"],format:"COUNT"},
];

