/** Shared data-grain and accounting confirmations used across dashboard domains. */
export const SHARED_RULE_FIELDS = [
  {key:"grain",label:"What does one row represent?",choices:["ORDER","ORDER_ITEM","INVOICE","INVOICE_ITEM","TRANSACTION","CUSTOMER","PRODUCT","DAY","PERIOD","RECORD"]},
  {key:"rowAmountsConfirmed",label:"Are monetary amounts recorded separately for each product or invoice line?",choices:["true","false"]},
  {key:"currencyMode",label:"Currency structure",choices:["SINGLE","MULTI","UNSPECIFIED"]},
  {key:"revenueBasis",label:"Revenue basis",choices:["NET","GROSS","UNKNOWN"]},
  {key:"costBasis",label:"Cost basis",choices:["COGS","UNKNOWN"]},
  {key:"refundsIncluded",label:"Refunds already included in revenue?",choices:["true","false","unknown"]},
  {key:"discountsIncluded",label:"Discounts already included in revenue?",choices:["true","false","unknown"]},
  {key:"taxIncluded",label:"Tax already included in revenue?",choices:["true","false","unknown"]},
  {key:"shippingIncluded",label:"Shipping already included in revenue?",choices:["true","false","unknown"]},
  {key:"cancellationTreatment",label:"Cancelled orders",choices:["UNKNOWN","ALREADY_EXCLUDED","EXCLUDE_ROWS"]},
  {key:"returnTreatment",label:"Returned units",choices:["UNKNOWN","ALREADY_NETTED","DEDUCT_RETURNED_UNITS"]},
];

export const SHARED_ESSENTIAL_RULE_KEYS = [
  "grain",
  "currencyMode",
  "revenueBasis",
  "costBasis",
  "refundsIncluded",
  "discountsIncluded",
  "taxIncluded",
  "shippingIncluded",
  "cancellationTreatment",
  "returnTreatment",
] as const;
