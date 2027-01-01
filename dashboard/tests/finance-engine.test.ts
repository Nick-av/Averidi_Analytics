import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prepareDashboardFile} from '../src/engines/ingestion/ingest';
import {analysisConfirmationSchema} from '../src/engines/analysis/query-contracts';
import {analyzeDashboardData} from '../src/engines/analysis/pipeline';
import {identifyFinanceFields,correctFinanceField} from '../src/engines/finance/interpret';
import {calculateFinanceMetrics,calculateFinanceAnalysis} from '../src/engines/finance/metrics';
import {mergeFinanceConfiguration,readFinanceConfiguration} from '../src/engines/finance/configuration';
import {generateDashboardConfig,addDashboardWidget} from '../src/engines/generation/dashboard-templates';
import {buildDashboardWidgets} from '../src/engines/visualization/widgets';
test('Finance interpreter identifies exact financial aliases and leaves unsupported fields unresolved',()=>{
 const fields=identifyFinanceFields(['net revenue','cost of goods sold','invoice number','amount']);
 assert.equal(fields.find(x=>x.sourceField==='net revenue')?.role,'REVENUE');
 assert.equal(fields.find(x=>x.sourceField==='net revenue')?.confirmed,true);
 assert.equal(fields.find(x=>x.sourceField==='cost of goods sold')?.role,'COST');
 assert.equal(identifyFinanceFields(['gross revenue'])[0]?.role,'GROSS');
 assert.equal(fields.find(x=>x.sourceField==='invoice number')?.role,'INVOICE');
 assert.equal(identifyFinanceFields(['currency code'])[0]?.role,'CURRENCY');
 const ambiguous=identifyFinanceFields(['order amount'])[0];
 assert.equal(ambiguous.role,null);
 assert.equal(ambiguous.confirmed,false);
 assert.ok(ambiguous.alternatives.includes('ORDER'));
 assert.ok(ambiguous.confidence<0.9);
 for(const name of ['cost','discount','refund','tax','shipping','order','invoice','id']){const field=identifyFinanceFields([name])[0];assert.equal(field.role,null,name+' must not be silently confirmed');assert.ok(field.confidence<0.9,name+' must remain below the Finance auto-confirm threshold');}
 assert.equal(fields.find(x=>x.sourceField==='amount')?.role,null);
});
test('Finance engine independently calculates revenue, cost, gross profit and gross margin',async()=>{
 const prepared=await prepareDashboardFile({bytes:Buffer.from('order_id,net_revenue,cogs\nA,100,60\nB,200,100\n'),fileName:'finance.csv'});
 const confirmation=analysisConfirmationSchema.parse({confirmedMappings:[{sourceField:'order_id',canonicalConcept:'ORDER'},{sourceField:'net_revenue',canonicalConcept:'REVENUE'},{sourceField:'cogs',canonicalConcept:'COST'}],metricRules:{versionId:'finance-v1',grain:'ORDER',currency:'USD',currencyMode:'SINGLE',revenueBasis:'NET',costBasis:'COGS',refundsIncluded:true,discountsIncluded:true,taxIncluded:false,shippingIncluded:false,cancellationTreatment:'ALREADY_EXCLUDED',returnTreatment:'ALREADY_NETTED',rowAmountsConfirmed:true}});
 const outcomes=calculateFinanceMetrics(prepared,'finance-v1',confirmation);
 assert.deepEqual(outcomes.map(x=>[x.key,x.status,x.value]),[['REVENUE','READY',300],['COST','READY',160],['PROFIT','READY',140],['GROSS_MARGIN','READY',140/300]]);
});
test('Finance engine blocks repeated document totals without a line-amount confirmation',async()=>{
 const prepared=await prepareDashboardFile({bytes:Buffer.from('invoice_id,line_id,net_revenue,cogs\nI1,1,100,60\nI1,2,100,60\n'),fileName:'finance.csv'});
 const confirmation=analysisConfirmationSchema.parse({confirmedMappings:[{sourceField:'invoice_id',canonicalConcept:'INVOICE'},{sourceField:'line_id',canonicalConcept:'LINE_ITEM'},{sourceField:'net_revenue',canonicalConcept:'REVENUE'},{sourceField:'cogs',canonicalConcept:'COST'}],metricRules:{versionId:'finance-v1',grain:'INVOICE_ITEM',currency:'USD',currencyMode:'SINGLE',revenueBasis:'NET',costBasis:'COGS',refundsIncluded:true,discountsIncluded:true,taxIncluded:false,shippingIncluded:false,cancellationTreatment:'ALREADY_EXCLUDED',returnTreatment:'ALREADY_NETTED',rowAmountsConfirmed:false}});
 const outcomes=calculateFinanceMetrics(prepared,'finance-v1',confirmation);
 assert.equal(outcomes.find(x=>x.key==='REVENUE')?.status,'NEEDS_CONFIRMATION');
 assert.match(outcomes.find(x=>x.key==='REVENUE')?.reason??'',/line-level/);
});

test('Finance field corrections are explicit, retained and carry correction evidence',()=>{
 const fields=identifyFinanceFields(['amount']);
 const corrected=correctFinanceField(fields,'amount','REVENUE');
 assert.equal(corrected[0].role,'REVENUE');
 assert.equal(corrected[0].confirmed,true);
 assert.deepEqual(corrected[0].evidence,['Explicit Finance field correction.']);
});
test('Finance applies confirmed refunds, discounts, tax and shipping adjustments exactly once',async()=>{
 const prepared=await prepareDashboardFile({bytes:Buffer.from('order_id,gross_revenue,refund_amount,discount_amount,tax_amount,shipping_charge,cogs\nA,200,10,20,10,5,80\n'),fileName:'finance-adjustments.csv'});
 const confirmation=analysisConfirmationSchema.parse({confirmedMappings:[
  {sourceField:'order_id',canonicalConcept:'ORDER'},{sourceField:'gross_revenue',canonicalConcept:'REVENUE'},
  {sourceField:'refund_amount',canonicalConcept:'REFUND'},{sourceField:'discount_amount',canonicalConcept:'DISCOUNT'},
  {sourceField:'tax_amount',canonicalConcept:'TAX'},{sourceField:'shipping_charge',canonicalConcept:'SHIPPING'},
  {sourceField:'cogs',canonicalConcept:'COST'}],metricRules:{versionId:'finance-v1',grain:'ORDER',currency:'USD',currencyMode:'SINGLE',revenueBasis:'GROSS',costBasis:'COGS',refundsIncluded:false,discountsIncluded:false,taxIncluded:true,shippingIncluded:true,cancellationTreatment:'ALREADY_EXCLUDED',returnTreatment:'ALREADY_NETTED',rowAmountsConfirmed:true}});
 const outcomes=calculateFinanceMetrics(prepared,'finance-v1',confirmation);
 assert.equal(outcomes.find(x=>x.key==='REVENUE')?.value,155);
 assert.equal(outcomes.find(x=>x.key==='COST')?.value,80);
 assert.equal(outcomes.find(x=>x.key==='PROFIT')?.value,75);
 assert.ok(outcomes.find(x=>x.key==='REVENUE')?.evidence.some(x=>x.includes('Included shipping')));
});
test('Finance does not replace missing adjustment amounts with zero',async()=>{
 const prepared=await prepareDashboardFile({bytes:Buffer.from('order_id,revenue,refund_amount,cogs\nA,100,,40\n'),fileName:'finance-missing-refund.csv'});
 const confirmation=analysisConfirmationSchema.parse({confirmedMappings:[
  {sourceField:'order_id',canonicalConcept:'ORDER'},{sourceField:'revenue',canonicalConcept:'REVENUE'},
  {sourceField:'refund_amount',canonicalConcept:'REFUND'},{sourceField:'cogs',canonicalConcept:'COST'}],metricRules:{versionId:'finance-v1',grain:'ORDER',currency:'USD',currencyMode:'SINGLE',revenueBasis:'NET',costBasis:'COGS',refundsIncluded:false,discountsIncluded:true,taxIncluded:false,shippingIncluded:false,cancellationTreatment:'ALREADY_EXCLUDED',returnTreatment:'ALREADY_NETTED',rowAmountsConfirmed:true}});
 const revenue=calculateFinanceMetrics(prepared,'finance-v1',confirmation).find(x=>x.key==='REVENUE');
 assert.equal(revenue?.status,'NEEDS_CONFIRMATION');
 assert.match(revenue?.reason??'',/nonnegative/);
});

test('Finance blocks mixed source currencies against a single-currency confirmation',async()=>{
 const prepared=await prepareDashboardFile({bytes:Buffer.from('order_id,revenue,cogs,currency\nA,100,40,USD\nB,200,80,EUR\n'),fileName:'finance-currency.csv'});
 const confirmation=analysisConfirmationSchema.parse({confirmedMappings:[
  {sourceField:'order_id',canonicalConcept:'ORDER'},{sourceField:'revenue',canonicalConcept:'REVENUE'},
  {sourceField:'cogs',canonicalConcept:'COST'},{sourceField:'currency',canonicalConcept:'CURRENCY'}],metricRules:{versionId:'finance-v1',grain:'ORDER',currency:'USD',currencyMode:'SINGLE',revenueBasis:'NET',costBasis:'COGS',refundsIncluded:true,discountsIncluded:true,taxIncluded:false,shippingIncluded:false,cancellationTreatment:'ALREADY_EXCLUDED',returnTreatment:'ALREADY_NETTED',rowAmountsConfirmed:true}});
 const revenue=calculateFinanceMetrics(prepared,'finance-v1',confirmation).find(x=>x.key==='REVENUE');
 assert.equal(revenue?.status,'NEEDS_CONFIRMATION');
 assert.match(revenue?.reason??'',/currencies/);
});
test('Finance rejects incompatible confirmed sold and returned quantity units',async()=>{
 const prepared=await prepareDashboardFile({bytes:Buffer.from('order_id,revenue,cogs,quantity,returned\nA,100,40,5,1\n'),fileName:'finance-units.csv'});
 const confirmation=analysisConfirmationSchema.parse({confirmedMappings:[
  {sourceField:'order_id',canonicalConcept:'ORDER'},{sourceField:'revenue',canonicalConcept:'REVENUE'},
  {sourceField:'cogs',canonicalConcept:'COST'},{sourceField:'quantity',canonicalConcept:'QUANTITY'},
  {sourceField:'returned',canonicalConcept:'RETURN_QUANTITY'}],metricRules:{versionId:'finance-v1',grain:'ORDER',currency:'USD',currencyMode:'SINGLE',revenueBasis:'NET',costBasis:'COGS',refundsIncluded:true,discountsIncluded:true,taxIncluded:false,shippingIncluded:false,cancellationTreatment:'ALREADY_EXCLUDED',returnTreatment:'ALREADY_NETTED',rowAmountsConfirmed:true,units:{quantity:{unit:'KG'},returned:{unit:'LITRE'}}}});
 const revenue=calculateFinanceMetrics(prepared,'finance-v1',confirmation).find(x=>x.key==='REVENUE');
 assert.equal(revenue?.status,'NEEDS_CONFIRMATION');
 assert.match(revenue?.reason??'',/incompatible units/);
});

test('Financial dashboard generation and widget analysis consume Finance-owned metric results',async()=>{
 const prepared=await prepareDashboardFile({bytes:Buffer.from('order_id,net_revenue,cogs,category\nA,100,60,Hardware\nB,200,100,Software\n'),fileName:'finance-dashboard.csv'});
 const confirmation=analysisConfirmationSchema.parse({confirmedMappings:[
  {sourceField:'order_id',canonicalConcept:'ORDER'},{sourceField:'net_revenue',canonicalConcept:'REVENUE'},
  {sourceField:'cogs',canonicalConcept:'COST'},{sourceField:'category',canonicalConcept:'CATEGORY'}],metricRules:{versionId:'finance-v1',grain:'ORDER',currency:'USD',currencyMode:'SINGLE',revenueBasis:'NET',costBasis:'COGS',refundsIncluded:true,discountsIncluded:true,taxIncluded:false,shippingIncluded:false,cancellationTreatment:'ALREADY_EXCLUDED',returnTreatment:'ALREADY_NETTED',rowAmountsConfirmed:true}});
 const outcomes=calculateFinanceMetrics(prepared,'finance-v1',confirmation);
 const definition=generateDashboardConfig('FINANCIAL',outcomes);
 const chart=addDashboardWidget(definition,'REVENUE','BAR','category',outcomes,['category']);
 const result=buildDashboardWidgets(chart,prepared,'finance-v1',confirmation,{filters:[],compare:false});
 assert.equal(result.analysis.outcomes.find(x=>x.key==='REVENUE')?.value,300);
 assert.equal(result.analysis.outcomes.find(x=>x.key==='PROFIT')?.value,140);
 assert.equal(result.widgets.find(x=>x.metricKey==='REVENUE'&&x.kind==='KPI')?.outcome.value,300);
 const revenueChart=result.widgets.find(x=>x.metricKey==='REVENUE'&&x.kind!=='KPI');
 assert.deepEqual(revenueChart?.series.map(point=>[point.label,point.value]),[['Hardware',100],['Software',200]]);
});

test('Finance selects the confirmed NET or GROSS revenue source independently',async()=>{
 const prepared=await prepareDashboardFile({bytes:Buffer.from('order_id,net_revenue,gross_revenue,cogs\nA,90,100,40\n'),fileName:'finance-basis.csv'});
 const mappings=[{sourceField:'order_id',canonicalConcept:'ORDER'},{sourceField:'net_revenue',canonicalConcept:'REVENUE'},{sourceField:'gross_revenue',canonicalConcept:'GROSS'},{sourceField:'cogs',canonicalConcept:'COST'}];
 const common={versionId:'finance-v1',grain:'ORDER',currency:'USD',currencyMode:'SINGLE',costBasis:'COGS',refundsIncluded:true,discountsIncluded:true,taxIncluded:false,shippingIncluded:false,cancellationTreatment:'ALREADY_EXCLUDED',returnTreatment:'ALREADY_NETTED',rowAmountsConfirmed:true};
 const gross=analysisConfirmationSchema.parse({confirmedMappings:mappings,metricRules:{...common,revenueBasis:'GROSS'}});
 const net=analysisConfirmationSchema.parse({confirmedMappings:mappings,metricRules:{...common,revenueBasis:'NET'}});
 assert.equal(calculateFinanceMetrics(prepared,'finance-v1',gross).find(x=>x.key==='REVENUE')?.value,100);
 assert.equal(calculateFinanceMetrics(prepared,'finance-v1',net).find(x=>x.key==='REVENUE')?.value,90);
});

test('Finance validation scope does not invoke other dashboard metric engines',async()=>{
 const prepared=await prepareDashboardFile({bytes:Buffer.from('order_id,revenue,cogs,category\nA,100,40,Hardware\nB,200,80,Software\n'),fileName:'finance-isolation.csv'});
 const confirmation=analysisConfirmationSchema.parse({confirmedMappings:[
  {sourceField:'order_id',canonicalConcept:'ORDER'},{sourceField:'revenue',canonicalConcept:'REVENUE'},
  {sourceField:'cogs',canonicalConcept:'COST'},{sourceField:'category',canonicalConcept:'CATEGORY'}],metricRules:{versionId:'finance-v1',grain:'ORDER',currency:'USD',currencyMode:'SINGLE',revenueBasis:'NET',costBasis:'COGS',refundsIncluded:true,discountsIncluded:true,taxIncluded:false,shippingIncluded:false,cancellationTreatment:'ALREADY_EXCLUDED',returnTreatment:'ALREADY_NETTED',rowAmountsConfirmed:true}});
 const validation=analyzeDashboardData(prepared,'finance-v1',confirmation,undefined,undefined,'FINANCE');
 assert.equal(validation.quality.status,'PASS');
 assert.deepEqual(validation.outcomes,[]);
 assert.ok(validation.dimensions.some(dimension=>dimension.field==='category'));
});
test('Finance cancellation treatment excludes cancelled rows before calculating totals',async()=>{
 const prepared=await prepareDashboardFile({bytes:Buffer.from('order_id,revenue,cogs,status\nA,100,40,COMPLETED\nB,200,80,CANCELLED\n'),fileName:'finance-cancellations.csv'});
 const confirmation=analysisConfirmationSchema.parse({confirmedMappings:[
  {sourceField:'order_id',canonicalConcept:'ORDER'},{sourceField:'revenue',canonicalConcept:'REVENUE'},
  {sourceField:'cogs',canonicalConcept:'COST'},{sourceField:'status',canonicalConcept:'STATUS'}],metricRules:{versionId:'finance-v1',grain:'ORDER',currency:'USD',currencyMode:'SINGLE',revenueBasis:'NET',costBasis:'COGS',refundsIncluded:true,discountsIncluded:true,taxIncluded:false,shippingIncluded:false,cancellationTreatment:'EXCLUDE_ROWS',returnTreatment:'ALREADY_NETTED',rowAmountsConfirmed:true}});
 const outcomes=calculateFinanceMetrics(prepared,'finance-v1',confirmation);
 assert.equal(outcomes.find(x=>x.key==='REVENUE')?.value,100);
 assert.equal(outcomes.find(x=>x.key==='COST')?.value,40);
});
test('Finance does not silently apply returned-unit treatment without monetary return evidence',async()=>{
 const prepared=await prepareDashboardFile({bytes:Buffer.from('order_id,revenue,cogs,returned_qty\nA,100,40,1\n'),fileName:'finance-returns.csv'});
 const confirmation=analysisConfirmationSchema.parse({confirmedMappings:[
  {sourceField:'order_id',canonicalConcept:'ORDER'},{sourceField:'revenue',canonicalConcept:'REVENUE'},
  {sourceField:'cogs',canonicalConcept:'COST'},{sourceField:'returned_qty',canonicalConcept:'RETURN_QUANTITY'}],metricRules:{versionId:'finance-v1',grain:'ORDER',currency:'USD',currencyMode:'SINGLE',revenueBasis:'NET',costBasis:'COGS',refundsIncluded:true,discountsIncluded:true,taxIncluded:false,shippingIncluded:false,cancellationTreatment:'ALREADY_EXCLUDED',returnTreatment:'DEDUCT_RETURNED_UNITS',rowAmountsConfirmed:true}});
 const outcomes=calculateFinanceMetrics(prepared,'finance-v1',confirmation);
 assert.equal(outcomes.find(x=>x.key==='REVENUE')?.status,'NEEDS_CONFIRMATION');
 assert.equal(outcomes.find(x=>x.key==='COST')?.status,'NEEDS_CONFIRMATION');
});

test('Finance blocks multiple confirmed adjustment fields instead of silently choosing one',async()=>{
 const prepared=await prepareDashboardFile({bytes:Buffer.from('order_id,revenue,refund_amount,refund_total,cogs\nA,100,5,7,40\n'),fileName:'finance-ambiguous-adjustment.csv'});
 const confirmation=analysisConfirmationSchema.parse({confirmedMappings:[
  {sourceField:'order_id',canonicalConcept:'ORDER'},{sourceField:'revenue',canonicalConcept:'REVENUE'},
  {sourceField:'refund_amount',canonicalConcept:'REFUND'},{sourceField:'refund_total',canonicalConcept:'REFUND'},
  {sourceField:'cogs',canonicalConcept:'COST'}],metricRules:{versionId:'finance-v1',grain:'ORDER',currency:'USD',currencyMode:'SINGLE',revenueBasis:'NET',costBasis:'COGS',refundsIncluded:false,discountsIncluded:true,taxIncluded:false,shippingIncluded:false,cancellationTreatment:'ALREADY_EXCLUDED',returnTreatment:'ALREADY_NETTED',rowAmountsConfirmed:true}});
 const outcomes=calculateFinanceMetrics(prepared,'finance-v1',confirmation);
 assert.equal(outcomes.find(x=>x.key==='REVENUE')?.status,'NEEDS_CONFIRMATION');
 assert.match(outcomes.find(x=>x.key==='REVENUE')?.reason??'',/More than one Finance field/);
 assert.equal(outcomes.find(x=>x.key==='COST')?.value,40);
});
test('Finance configuration updates preserve other dashboard mappings and rules',()=>{
 const salesMappings=[{sourceField:'sales_total',canonicalConcept:'REVENUE'}];
 const salesRules={versionId:'v1',grain:'ORDER',currency:'USD',currencyMode:'SINGLE'};
 const semantics={confirmedMappings:salesMappings,metricRules:salesRules,marketing:{confirmedMappings:[{sourceField:'ad_cost',canonicalConcept:'MARKETING_SPEND'}]}};
 const updated=mergeFinanceConfiguration(semantics,{confirmedMappings:[{sourceField:'finance_revenue',canonicalConcept:'REVENUE'}],metricRules:{versionId:'v1',timezone:'UTC',units:{quantity:{unit:'KG'}}}});
 assert.deepEqual(updated.confirmedMappings,salesMappings);
 assert.deepEqual(updated.metricRules,salesRules);
 assert.deepEqual(updated.marketing,semantics.marketing);
 assert.deepEqual(readFinanceConfiguration(updated).confirmedMappings,[{sourceField:'finance_revenue',canonicalConcept:'REVENUE'}]);
 assert.deepEqual(readFinanceConfiguration(updated).metricRules,{versionId:'v1',timezone:'UTC',units:{quantity:{unit:'KG'}}});
 assert.equal('currency' in (readFinanceConfiguration(updated).metricRules??{}),false);
});

test('Finance GROSS basis never falls back to a NET revenue field',async()=>{
 const prepared=await prepareDashboardFile({bytes:Buffer.from('order_id,net_revenue,cogs\nA,90,40\n'),fileName:'finance-gross-missing.csv'});
 const confirmation=analysisConfirmationSchema.parse({confirmedMappings:[
  {sourceField:'order_id',canonicalConcept:'ORDER'},{sourceField:'net_revenue',canonicalConcept:'REVENUE'},
  {sourceField:'cogs',canonicalConcept:'COST'}],metricRules:{versionId:'finance-v1',grain:'ORDER',currency:'USD',currencyMode:'SINGLE',revenueBasis:'GROSS',costBasis:'COGS',refundsIncluded:true,discountsIncluded:true,taxIncluded:false,shippingIncluded:false,cancellationTreatment:'ALREADY_EXCLUDED',returnTreatment:'ALREADY_NETTED',rowAmountsConfirmed:true}});
 const revenue=calculateFinanceMetrics(prepared,'finance-v1',confirmation).find(x=>x.key==='REVENUE');
 assert.equal(revenue?.status,'NEEDS_CONFIRMATION');
 assert.match(revenue?.reason??'',/gross revenue field/);
});


test('Finance comparison recalculates all four metrics and preserves non-date filters',async()=>{
 const prepared=await prepareDashboardFile({bytes:Buffer.from('date,category,order_id,revenue,cogs\\n2026-01-01,Hardware,A,100,60\\n2026-01-02,Hardware,B,200,100\\n2026-01-03,Hardware,C,300,150\\n2026-01-04,Hardware,D,400,200\\n2026-01-03,Software,E,999,1\\n'),fileName:'finance-comparison.csv'});
 const confirmation=analysisConfirmationSchema.parse({confirmedMappings:[
  {sourceField:'date',canonicalConcept:'TIME'},{sourceField:'category',canonicalConcept:'CATEGORY'},
  {sourceField:'order_id',canonicalConcept:'ORDER'},{sourceField:'revenue',canonicalConcept:'REVENUE'},
  {sourceField:'cogs',canonicalConcept:'COST'}],metricRules:{versionId:'finance-v1',grain:'ORDER',currency:'USD',currencyMode:'SINGLE',timezone:'UTC',revenueBasis:'NET',costBasis:'COGS',refundsIncluded:true,discountsIncluded:true,taxIncluded:false,shippingIncluded:false,cancellationTreatment:'ALREADY_EXCLUDED',returnTreatment:'ALREADY_NETTED',rowAmountsConfirmed:true}});
 const result=calculateFinanceAnalysis(prepared,'finance-v1',confirmation,'PASS',{filters:[
  {type:'CATEGORY',field:'category',value:'Hardware'},
  {type:'DATE_RANGE',field:'date',value:'2026-01-03',end:'2026-01-04'}
 ],compare:true});
 assert.deepEqual(result.outcomes.map(metric=>[metric.key,metric.status,metric.value]),[
  ['REVENUE','READY',700],['COST','READY',350],['PROFIT','READY',350],['GROSS_MARGIN','READY',0.5]
 ]);
 assert.deepEqual(result.comparison?.REVENUE,{current:700,previous:300,absolute:400,percentage:400/300});
 assert.deepEqual(result.comparison?.COST,{current:350,previous:160,absolute:190,percentage:190/160});
 assert.deepEqual(result.comparison?.PROFIT,{current:350,previous:140,absolute:210,percentage:210/140});
 assert.equal(result.comparison?.GROSS_MARGIN?.current,0.5);
 assert.equal(result.comparison?.GROSS_MARGIN?.previous,140/300);
 assert.equal(result.comparisonPeriods?.previous.start,'2026-01-01');
 assert.equal(result.comparisonPeriods?.previous.end,'2026-01-02');
});

test('Finance grouped widgets calculate comparisons from each group raw rows',async()=>{
 const prepared=await prepareDashboardFile({bytes:Buffer.from('date,category,order_id,revenue,cogs\\n2026-01-01,Hardware,A,100,60\\n2026-01-02,Hardware,B,200,100\\n2026-01-03,Hardware,C,300,150\\n2026-01-04,Hardware,D,400,200\\n2026-01-03,Software,E,999,1\\n'),fileName:'finance-group-comparison.csv'});
 const confirmation=analysisConfirmationSchema.parse({confirmedMappings:[
  {sourceField:'date',canonicalConcept:'TIME'},{sourceField:'category',canonicalConcept:'CATEGORY'},
  {sourceField:'order_id',canonicalConcept:'ORDER'},{sourceField:'revenue',canonicalConcept:'REVENUE'},
  {sourceField:'cogs',canonicalConcept:'COST'}],metricRules:{versionId:'finance-v1',grain:'ORDER',currency:'USD',currencyMode:'SINGLE',timezone:'UTC',revenueBasis:'NET',costBasis:'COGS',refundsIncluded:true,discountsIncluded:true,taxIncluded:false,shippingIncluded:false,cancellationTreatment:'ALREADY_EXCLUDED',returnTreatment:'ALREADY_NETTED',rowAmountsConfirmed:true}});
 const all=calculateFinanceMetrics(prepared,'finance-v1',confirmation);
 const definition=addDashboardWidget(generateDashboardConfig('FINANCIAL',all),'REVENUE','BAR','category',all,['category']);
 const result=buildDashboardWidgets(definition,prepared,'finance-v1',confirmation,{filters:[{type:'DATE_RANGE',field:'date',value:'2026-01-03',end:'2026-01-04'}],compare:true});
 const chart=result.widgets.find(widget=>widget.metricKey==='REVENUE'&&widget.kind!=='KPI');
 const hardware=chart?.series.find(point=>point.label==='Hardware');
 const software=chart?.series.find(point=>point.label==='Software');
 assert.equal(hardware?.value,700);
 assert.deepEqual(hardware?.comparison,{current:700,previous:300,absolute:400,percentage:400/300});
 assert.equal(software?.value,999);
 assert.equal(software?.comparison?.current,999);
 assert.equal(software?.comparison?.previous,null);
 assert.equal(software?.comparison?.absolute,null);
});

test('Finance comparison leaves zero-baseline percentage and unavailable periods undefined',async()=>{
 const prepared=await prepareDashboardFile({bytes:Buffer.from('date,order_id,revenue,cogs\\n2026-01-01,A,0,0\\n2026-01-02,B,100,40\\n'),fileName:'finance-zero-baseline.csv'});
 const confirmation=analysisConfirmationSchema.parse({confirmedMappings:[
  {sourceField:'date',canonicalConcept:'TIME'},{sourceField:'order_id',canonicalConcept:'ORDER'},
  {sourceField:'revenue',canonicalConcept:'REVENUE'},{sourceField:'cogs',canonicalConcept:'COST'}],metricRules:{versionId:'finance-v1',grain:'ORDER',currency:'USD',currencyMode:'SINGLE',timezone:'UTC',revenueBasis:'NET',costBasis:'COGS',refundsIncluded:true,discountsIncluded:true,taxIncluded:false,shippingIncluded:false,cancellationTreatment:'ALREADY_EXCLUDED',returnTreatment:'ALREADY_NETTED',rowAmountsConfirmed:true}});
 const result=calculateFinanceAnalysis(prepared,'finance-v1',confirmation,'PASS',{filters:[{type:'DATE_RANGE',field:'date',value:'2026-01-02',end:'2026-01-02'}],compare:true});
 assert.equal(result.comparison?.REVENUE?.previous,0);
 assert.equal(result.comparison?.REVENUE?.absolute,100);
 assert.equal(result.comparison?.REVENUE?.percentage,null);
 assert.equal(result.comparison?.COST?.previous,0);
 assert.equal(result.comparison?.COST?.percentage,null);
});


test('Finance partial-period comparisons align the previous period to observed elapsed days',async()=>{
 const prepared=await prepareDashboardFile({bytes:Buffer.from('date,order_id,revenue,cogs\\n2026-01-01,A,100,40\\n2026-01-02,B,200,80\\n2026-01-03,C,300,120\\n2026-01-04,D,400,160\\n'),fileName:'finance-partial-comparison.csv'});
 const confirmation=analysisConfirmationSchema.parse({confirmedMappings:[
  {sourceField:'date',canonicalConcept:'TIME'},{sourceField:'order_id',canonicalConcept:'ORDER'},
  {sourceField:'revenue',canonicalConcept:'REVENUE'},{sourceField:'cogs',canonicalConcept:'COST'}],metricRules:{versionId:'finance-v1',grain:'ORDER',currency:'USD',currencyMode:'SINGLE',timezone:'UTC',revenueBasis:'NET',costBasis:'COGS',refundsIncluded:true,discountsIncluded:true,taxIncluded:false,shippingIncluded:false,cancellationTreatment:'ALREADY_EXCLUDED',returnTreatment:'ALREADY_NETTED',rowAmountsConfirmed:true}});
 const result=calculateFinanceAnalysis(prepared,'finance-v1',confirmation,'PASS',{filters:[{type:'DATE_RANGE',field:'date',value:'2026-01-03',end:'2026-01-04'}],compare:true,comparison:{mode:'PREVIOUS_PERIOD',through:'2026-01-03'}});
 assert.equal(result.outcomes.find(metric=>metric.key==='REVENUE')?.value,300);
 assert.equal(result.comparison?.REVENUE?.current,300);
 assert.equal(result.comparison?.REVENUE?.previous,100);
 assert.deepEqual(result.comparisonPeriods?.current,{start:'2026-01-03',end:'2026-01-03'});
 assert.deepEqual(result.comparisonPeriods?.previous,{start:'2026-01-01',end:'2026-01-01'});
});
