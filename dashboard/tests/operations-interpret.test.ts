import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prepareDashboardFile} from '../src/engines/ingestion/ingest';
import {interpretOperations,operationsMappingConfirmationSource,inferOperationsStructure} from '../src/engines/operation/interpret';
import {mergeOperationsConfiguration,readOperationsConfiguration} from '../src/engines/operation/configuration';
import {analysisConfirmationSchema} from '../src/engines/analysis/query-contracts';
import {fieldConfirmationSchema} from '../src/features/datasets/metric-rules';
import {analyzeDashboardData,OPERATIONS_ANALYSIS_ENGINE_VERSION} from '../src/engines/analysis/pipeline';

test('Operations interpreter identifies high-confidence operational measures from prepared values',async()=>{
 const prepared=await prepareDashboardFile({bytes:Buffer.from('completed_units,labor_hours,total_cycle_hours,defective_units,inspected_units,production_date,work_order_id,work_center,downtime_hours,downtime,production_capacity\n10,4,20,1,10,2026-12-01,WO-1,Assembly,2,2,100\n15,5,30,2,15,2026-12-02,WO-2,Assembly,3,3,120\n'),fileName:'operations.csv'});
 const result=interpretOperations(prepared);
 assert.equal(result.autoConfirmedMappings.find(mapping=>mapping.sourceField==='completed_units')?.canonicalConcept,'OPERATIONS_COMPLETED');
 assert.equal(result.fields.find(field=>field.name==='completed_units')?.confirmationStatus,'AUTO_CONFIRMED');
 assert.equal(result.autoConfirmedMappings.find(mapping=>mapping.sourceField==='labor_hours')?.canonicalConcept,'OPERATIONS_HOURS');
 assert.equal(result.autoConfirmedMappings.find(mapping=>mapping.sourceField==='total_cycle_hours')?.canonicalConcept,'OPERATIONS_CYCLE_HOURS');
 assert.equal(result.autoConfirmedMappings.find(mapping=>mapping.sourceField==='defective_units')?.canonicalConcept,'OPERATIONS_ERRORS');
 assert.equal(result.autoConfirmedMappings.find(mapping=>mapping.sourceField==='inspected_units')?.canonicalConcept,'OPERATIONS_INSPECTED');
 assert.equal(result.autoConfirmedMappings.find(mapping=>mapping.sourceField==='production_date')?.canonicalConcept,'TIME');
 assert.ok(result.fields.find(field=>field.name==='work_order_id')?.candidates.some(candidate=>candidate.concept==='ORDER'));
 assert.ok(result.fields.find(field=>field.name==='work_center')?.candidates.some(candidate=>candidate.concept==='CATEGORY'));
 assert.ok(result.fields.find(field=>field.name==='downtime_hours')?.candidates.some(candidate=>candidate.concept==='OPERATIONS_DOWNTIME_HOURS'));
 assert.equal(result.fields.find(field=>field.name==='downtime_hours')?.concept,'OPERATIONS_DOWNTIME_HOURS');
 assert.equal(result.fields.find(field=>field.name==='downtime_hours')?.ambiguous,false);
 assert.ok(result.fields.find(field=>field.name==='downtime')?.candidates.some(candidate=>candidate.concept==='OPERATIONS_DOWNTIME'));
 assert.ok(result.fields.find(field=>field.name==='production_capacity')?.candidates.some(candidate=>candidate.concept==='OPERATIONS_CAPACITY'));
 assert.equal(result.autoConfirmedMappings.some(mapping=>['OPERATIONS_DOWNTIME','OPERATIONS_DOWNTIME_HOURS','OPERATIONS_CAPACITY'].includes(mapping.canonicalConcept)),false);
});

test('Operations recognizes generic category, process identifiers and tentative status fields',async()=>{
 const prepared=await prepareDashboardFile({bytes:Buffer.from('category,process_id,status\nAssembly,P-1,Complete\nPackaging,P-2,Running\n'),fileName:'operations-dimensions.csv'});
 const result=interpretOperations(prepared);
 assert.equal(result.autoConfirmedMappings.find(mapping=>mapping.sourceField==='category')?.canonicalConcept,'CATEGORY');
 assert.equal(result.autoConfirmedMappings.find(mapping=>mapping.sourceField==='process_id')?.canonicalConcept,'IDENTIFIER');
 assert.ok(result.fields.find(field=>field.name==='status')?.candidates.some(candidate=>candidate.concept==='STATUS'));
 assert.equal(result.autoConfirmedMappings.some(mapping=>mapping.sourceField==='status'),false);
});

test('Ambiguous duplicate candidates are not silently confirmed',async()=>{
 const prepared=await prepareDashboardFile({bytes:Buffer.from('completed_units,units_completed,labor_hours\n10,10,4\n15,15,5\n'),fileName:'operations-ambiguous.csv'});
 const result=interpretOperations(prepared);
 assert.ok(result.ambiguousFields.includes('completed_units'));
 assert.ok(result.ambiguousFields.includes('units_completed'));
 assert.equal(result.autoConfirmedMappings.some(mapping=>mapping.canonicalConcept==='OPERATIONS_COMPLETED'),false);
});


test('An explicit Operations correction takes priority over competing automatic candidates',async()=>{
 const prepared=await prepareDashboardFile({bytes:Buffer.from('completed_units,units_completed,labor_hours\n10,10,4\n15,15,5\n'),fileName:'operations-user-priority.csv'});
 const result=interpretOperations(prepared,{completed_units:'OPERATIONS_COMPLETED'});
 assert.equal(result.fields.find(field=>field.name==='completed_units')?.confirmationStatus,'USER_CONFIRMED');
 assert.equal(result.fields.find(field=>field.name==='units_completed')?.confirmationStatus,'NEEDS_CONFIRMATION');
 assert.equal(result.confirmedMappings.find(mapping=>mapping.sourceField==='completed_units')?.canonicalConcept,'OPERATIONS_COMPLETED');
 assert.equal(result.autoConfirmedMappings.some(mapping=>mapping.canonicalConcept==='OPERATIONS_COMPLETED'),false);
});

test('Generic hours and average cycle-time wording remain below auto-confirm threshold',async()=>{
 const prepared=await prepareDashboardFile({bytes:Buffer.from('hours,cycle_hours,completed_units\n8,2,10\n9,3,12\n'),fileName:'operations-generic.csv'});
 const result=interpretOperations(prepared);
 assert.equal(result.autoConfirmedMappings.some(mapping=>mapping.sourceField==='hours'),false);
 assert.equal(result.autoConfirmedMappings.some(mapping=>mapping.sourceField==='cycle_hours'),false);
 assert.ok((result.fields.find(field=>field.name==='hours')?.confidence??1)<0.9);
 assert.equal(result.fields.find(field=>field.name==='hours')?.confirmationStatus,'NEEDS_CONFIRMATION');
 assert.ok((result.fields.find(field=>field.name==='cycle_hours')?.confidence??1)<0.9);
});

test('Explicit Operations field corrections are retained with correction evidence',async()=>{
 const prepared=await prepareDashboardFile({bytes:Buffer.from('output,worker_time\n10,4\n15,5\n'),fileName:'operations-correction.csv'});
 const result=interpretOperations(prepared,{output:'OPERATIONS_COMPLETED',worker_time:'OPERATIONS_HOURS'});
 assert.deepEqual(result.confirmedMappings.map(mapping=>[mapping.sourceField,mapping.canonicalConcept]),[['output','OPERATIONS_COMPLETED'],['worker_time','OPERATIONS_HOURS']]);
 assert.equal(result.autoConfirmedMappings.length,0);
 assert.ok(result.fields.find(field=>field.name==='output')?.evidence.includes('Explicit Operations field correction'));
 assert.equal(result.fields.find(field=>field.name==='output')?.confirmationStatus,'USER_CONFIRMED');
});


test('Persisted automatic Operations mappings retain automatic confirmation status without re-saving',async()=>{
 const prepared=await prepareDashboardFile({bytes:Buffer.from('completed_units,labor_hours\n10,4\n15,5\n'),fileName:'operations-auto-persisted.csv'});
 const result=interpretOperations(prepared,{completed_units:'OPERATIONS_COMPLETED'},{completed_units:'AUTO'});
 assert.equal(result.fields.find(field=>field.name==='completed_units')?.confirmationStatus,'AUTO_CONFIRMED');
 assert.equal(result.confirmedMappings.find(mapping=>mapping.sourceField==='completed_units')?.canonicalConcept,'OPERATIONS_COMPLETED');
 assert.equal(result.autoConfirmedMappings.some(mapping=>mapping.sourceField==='completed_units'),false);
});

test('Field confirmation schema preserves AUTO and USER confirmation origins',()=>{
 const automatic=fieldConfirmationSchema.parse({versionId:'ops-v1',mappings:[{sourceField:'completed_units',canonicalConcept:'OPERATIONS_COMPLETED',confirmationSource:'AUTO'}]});
 const manual=fieldConfirmationSchema.parse({versionId:'ops-v1',mappings:[{sourceField:'labor_hours',canonicalConcept:'OPERATIONS_HOURS',confirmationSource:'USER'}]});
 assert.equal(automatic.mappings[0].confirmationSource,'AUTO');
 assert.equal(manual.mappings[0].confirmationSource,'USER');
});

test('Operations configuration is namespaced and preserves other dashboard configuration',()=>{
 const original={
  confirmedMappings:[{sourceField:'sales_amount',canonicalConcept:'REVENUE'}],
  metricRules:{versionId:'sales-v1',revenueBasis:'NET'},
  marketing:{metricRules:{marketingAttribution:'CONFIRMED'}},
 };
 assert.deepEqual(readOperationsConfiguration(original).confirmedMappings,[],'legacy generic root mappings must not be trusted as Operations confirmations');
 assert.deepEqual(readOperationsConfiguration(original).metricRules,original.metricRules,'legacy Operations business answers remain readable');
 const updated=mergeOperationsConfiguration(original,{
  versionId:'operations-v2',confirmedMappings:[{sourceField:'completed_units',canonicalConcept:'OPERATIONS_COMPLETED',confirmationSource:'AUTO'}],
  metricRules:{versionId:'operations-v1',operationsPeriodConfirmed:true},
 });
 assert.deepEqual(updated.confirmedMappings,original.confirmedMappings);
 assert.deepEqual(updated.metricRules,original.metricRules);
 assert.deepEqual(updated.marketing,original.marketing);
 assert.equal(readOperationsConfiguration(updated).versionId,'operations-v2');
 assert.deepEqual(readOperationsConfiguration(updated).confirmedMappings,[{sourceField:'completed_units',canonicalConcept:'OPERATIONS_COMPLETED',confirmationSource:'AUTO'}]);
 assert.deepEqual(readOperationsConfiguration(updated).metricRules,{versionId:'operations-v1',operationsPeriodConfirmed:true});
});

test('Operations analysis scope returns Operations-owned metrics without other dashboard calculations',async()=>{
 const prepared=await prepareDashboardFile({bytes:Buffer.from('completed_units,labor_hours,revenue,category\n10,4,100,Assembly\n15,5,150,Packaging\n'),fileName:'operations-scope.csv'});
 const confirmation=analysisConfirmationSchema.parse({
  confirmedMappings:[
   {sourceField:'completed_units',canonicalConcept:'OPERATIONS_COMPLETED'},
   {sourceField:'labor_hours',canonicalConcept:'OPERATIONS_HOURS'},
   {sourceField:'revenue',canonicalConcept:'REVENUE'},
   {sourceField:'category',canonicalConcept:'CATEGORY'},
  ],
  metricRules:{
   versionId:'operations-v1',grain:'RECORD',currency:null,currencyMode:'UNSPECIFIED',
   revenueBasis:'UNKNOWN',costBasis:'UNKNOWN',refundsIncluded:null,discountsIncluded:null,
   taxIncluded:null,shippingIncluded:null,cancellationTreatment:'UNKNOWN',returnTreatment:'UNKNOWN',
   rowAmountsConfirmed:false,operationsPeriodConfirmed:true,operationsHoursBasisConfirmed:true,
  },
 });
 const result=analyzeDashboardData(prepared,'operations-v1',confirmation,undefined,undefined,'OPERATIONS');
 assert.equal(result.quality.status,'PASS');
 assert.equal(result.engineVersion,OPERATIONS_ANALYSIS_ENGINE_VERSION);
 assert.deepEqual(result.outcomes.map(outcome=>outcome.key),[
  'OPERATIONS_COMPLETED_TOTAL','OPERATIONS_LABOR_HOURS','OPERATIONS_PRODUCTIVITY',
  'OPERATIONS_AVG_CYCLE_HOURS','OPERATIONS_ERRORS_TOTAL','OPERATIONS_DEFECT_RATE',
 ]);
 assert.equal(result.outcomes.find(outcome=>outcome.key==='OPERATIONS_COMPLETED_TOTAL')?.value,25);
 assert.equal(result.outcomes.find(outcome=>outcome.key==='OPERATIONS_LABOR_HOURS')?.value,9);
 assert.equal(result.outcomes.find(outcome=>outcome.key==='OPERATIONS_PRODUCTIVITY')?.value,25/9);
 assert.equal(result.outcomes.some(outcome=>outcome.key==='REVENUE'),false);
 assert.ok(result.dimensions.some(dimension=>dimension.field==='category'));
});


import {requiredOperationsQuestions,optionalOperationsQuestions,operationsQuestionIsApplicable} from '../src/engines/operation/questions';
import {recommendDashboardTemplates,generateDashboardConfig} from '../src/engines/generation/dashboard-templates';

test('Operations confirmations refine only metrics supported by mapped fields and never gate dashboard generation',()=>{
 const mapped=new Set(['OPERATIONS_COMPLETED','OPERATIONS_HOURS','OPERATIONS_CYCLE_HOURS','OPERATIONS_ERRORS','OPERATIONS_INSPECTED']);
 assert.deepEqual(requiredOperationsQuestions({}),[]);
 assert.deepEqual(optionalOperationsQuestions(mapped,{}),['operationsPeriodConfirmed','operationsHoursBasisConfirmed','operationsCycleTimeBasisConfirmed','operationsErrorsAreDefectiveUnits','operationsLaborPopulationConfirmed','operationsCyclePopulationConfirmed','operationsInspectionPopulationConfirmed']);
 assert.equal(operationsQuestionIsApplicable('operationsPeriodConfirmed',mapped),true);
 assert.equal(operationsQuestionIsApplicable('operationsHoursBasisConfirmed',mapped),true);
 assert.deepEqual(requiredOperationsQuestions({operationsPeriodConfirmed:true,operationsHoursBasisConfirmed:true}),[]);
});

test('Operations asks only confirmations whose dependent measures are present',()=>{
 const mapped=new Set(['OPERATIONS_COMPLETED','OPERATIONS_HOURS','OPERATIONS_CYCLE_HOURS']);
 assert.deepEqual(optionalOperationsQuestions(mapped,{}),['operationsPeriodConfirmed','operationsHoursBasisConfirmed','operationsCycleTimeBasisConfirmed','operationsLaborPopulationConfirmed','operationsCyclePopulationConfirmed']);
 assert.deepEqual(optionalOperationsQuestions(mapped,{operationsCycleTimeBasisConfirmed:false}),['operationsPeriodConfirmed','operationsHoursBasisConfirmed','operationsLaborPopulationConfirmed']);
 assert.deepEqual(optionalOperationsQuestions(new Set(['OPERATIONS_COMPLETED']),{}),[]);
 assert.equal(operationsQuestionIsApplicable('operationsErrorsAreDefectiveUnits',mapped),false);
});

test('Unconfirmed supporting Operations metrics remain unavailable without blocking primary metric readiness',async()=>{
 const prepared=await prepareDashboardFile({bytes:Buffer.from('completed_units,labor_hours,total_cycle_hours,defective_units,inspected_units\n10,4,20,1,10\n15,5,30,2,15\n'),fileName:'operations-optional-support.csv'});
 const confirmation=analysisConfirmationSchema.parse({
  confirmedMappings:[
   {sourceField:'completed_units',canonicalConcept:'OPERATIONS_COMPLETED'},
   {sourceField:'labor_hours',canonicalConcept:'OPERATIONS_HOURS'},
   {sourceField:'total_cycle_hours',canonicalConcept:'OPERATIONS_CYCLE_HOURS'},
   {sourceField:'defective_units',canonicalConcept:'OPERATIONS_ERRORS'},
   {sourceField:'inspected_units',canonicalConcept:'OPERATIONS_INSPECTED'},
  ],
  metricRules:{versionId:'operations-optional-v1',grain:'RECORD',currency:null,currencyMode:'UNSPECIFIED',revenueBasis:'UNKNOWN',costBasis:'UNKNOWN',refundsIncluded:null,discountsIncluded:null,taxIncluded:null,shippingIncluded:null,cancellationTreatment:'UNKNOWN',returnTreatment:'UNKNOWN',rowAmountsConfirmed:false,operationsPeriodConfirmed:true,operationsHoursBasisConfirmed:true,operationsLaborPopulationConfirmed:true},
 });
 const result=analyzeDashboardData(prepared,'operations-optional-v1',confirmation,undefined,undefined,'OPERATIONS');
 const byKey=new Map(result.outcomes.map(outcome=>[outcome.key,outcome]));
 assert.equal(byKey.get('OPERATIONS_COMPLETED_TOTAL')?.status,'READY');
 assert.equal(byKey.get('OPERATIONS_PRODUCTIVITY')?.status,'READY');
 assert.equal(byKey.get('OPERATIONS_AVG_CYCLE_HOURS')?.status,'NEEDS_CONFIRMATION');
 assert.equal(byKey.get('OPERATIONS_DEFECT_RATE')?.status,'NEEDS_CONFIRMATION');
 assert.equal(recommendDashboardTemplates(result.outcomes).find(template=>template.key==='OPERATIONS')?.available,true);
});


test('A partial Operations result is enough to make the Operations dashboard available',async()=>{
 const prepared=await prepareDashboardFile({bytes:Buffer.from('completed_units,labor_hours\n10,4\n15,5\n'),fileName:'operations-partial-dashboard.csv'});
 const confirmation=analysisConfirmationSchema.parse({
  confirmedMappings:[{sourceField:'completed_units',canonicalConcept:'OPERATIONS_COMPLETED'},{sourceField:'labor_hours',canonicalConcept:'OPERATIONS_HOURS'}],
  metricRules:{versionId:'operations-partial-v1',grain:'RECORD',currency:null,currencyMode:'UNSPECIFIED',revenueBasis:'UNKNOWN',costBasis:'UNKNOWN',refundsIncluded:null,discountsIncluded:null,taxIncluded:null,shippingIncluded:null,cancellationTreatment:'UNKNOWN',returnTreatment:'UNKNOWN'}
 });
 const result=analyzeDashboardData(prepared,'operations-partial-v1',confirmation,undefined,undefined,'OPERATIONS');
 const partial=result.outcomes.map(outcome=>outcome.key==='OPERATIONS_COMPLETED_TOTAL'?outcome:{...outcome,status:'NEEDS_CONFIRMATION' as const,value:null});
 assert.equal(recommendDashboardTemplates(partial).find(template=>template.key==='OPERATIONS')?.available,true);
 const dashboard=generateDashboardConfig('OPERATIONS',partial);
 assert.deepEqual(dashboard.widgets.map(widget=>widget.metricKey),['OPERATIONS_COMPLETED_TOTAL']);
});

test('Operations confirmation source is preserved for unchanged mappings and corrections are user-confirmed',()=>{
 const saved=[
  {sourceField:'completed_units',canonicalConcept:'OPERATIONS_COMPLETED',confirmationSource:'AUTO' as const},
  {sourceField:'labor_hours',canonicalConcept:'OPERATIONS_HOURS',confirmationSource:'USER' as const},
 ];
 const suggestions=[
  {sourceField:'completed_units',proposedConcept:'OPERATIONS_COMPLETED',confirmationStatus:'AUTO_CONFIRMED'},
  {sourceField:'labor_hours',proposedConcept:'OPERATIONS_HOURS',confirmationStatus:'USER_CONFIRMED'},
  {sourceField:'total_cycle_hours',proposedConcept:'OPERATIONS_CYCLE_HOURS',confirmationStatus:'AUTO_CONFIRMED'},
 ];
 assert.equal(operationsMappingConfirmationSource('completed_units','OPERATIONS_COMPLETED',saved,suggestions),'AUTO');
 assert.equal(operationsMappingConfirmationSource('labor_hours','OPERATIONS_HOURS',saved,suggestions),'USER');
 assert.equal(operationsMappingConfirmationSource('completed_units','OPERATIONS_HOURS',saved,suggestions),'USER');
 assert.equal(operationsMappingConfirmationSource('total_cycle_hours','OPERATIONS_CYCLE_HOURS',saved,suggestions),'AUTO');
 assert.equal(operationsMappingConfirmationSource('ambiguous_field','OPERATIONS_HOURS',saved,suggestions),'USER');
});

test('Operations infers row grain only from complete unique operational keys and reports population fields',async()=>{
 const keyed=await prepareDashboardFile({bytes:Buffer.from('work_order_id,work_order_line_id,operator_id,inspection_lot\nA,1,W1,L1\nA,2,W2,L2\n'),fileName:'operations-grain.csv'});
 const structure=inferOperationsStructure(keyed);
 assert.equal(structure.rowGrain.level,'LINE_ITEM');
 assert.equal(structure.rowGrain.keyField,'work_order_line_id');
 assert.deepEqual(structure.populationEvidence.workforceFields,['operator_id']);
 assert.deepEqual(structure.populationEvidence.workScopeFields,['work_order_id']);
 assert.deepEqual(structure.populationEvidence.inspectionFields,['inspection_lot']);
 const ambiguous=await prepareDashboardFile({bytes:Buffer.from('work_order_id,operator_id\nA,W1\nA,W2\n'),fileName:'operations-grain-unknown.csv'});
 assert.equal(inferOperationsStructure(ambiguous).rowGrain.level,'UNKNOWN');
});
