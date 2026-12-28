import {createHash} from "node:crypto";
import {normalizeBusinessUnits} from '../../engines/metrics/units';
import {readFinanceConfiguration,mergeFinanceConfiguration,invalidateFinanceMetricRules} from '../../engines/finance/configuration';
import {readMarketingConfiguration,mergeMarketingConfiguration,invalidateMarketingMetricRules} from '../../engines/marketing/configuration';
import {readOperationsConfiguration,mergeOperationsConfiguration,invalidateOperationsMetricRules} from '../../engines/operation/configuration';
import {financeMetricRulesSchema,type FinanceMetricRules} from '../../engines/finance/contracts';
import {marketingMetricRulesSchema,type MarketingMetricRules} from '../../engines/marketing/contracts';
import {operationsMetricRulesSchema,type OperationsMetricRules} from '../../engines/operation/contracts';
import {grainSuggestionSchema} from "../../engines/understanding/row-grain";
import {setAuditActor} from '../audit/context';
import {ANALYSIS_ENGINE_VERSION,OPERATIONS_ANALYSIS_ENGINE_VERSION,FINANCE_ANALYSIS_ENGINE_VERSION,MARKETING_ANALYSIS_ENGINE_VERSION,analysisEngineVersionForDashboard} from "../../engines/analysis/pipeline";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { fieldConfirmationSchema, validateFieldConfirmations, metricRulesSchema } from "./metric-rules";
import { dashboardDb } from "../../server/db";
import { requireWorkspaceRole, type VerifiedDashboardActor } from "../../server/workspace-access";

export const datasetNameSchema = z.string().trim().min(1).max(120);
const datasetRegistrationSchema = z.object({name:datasetNameSchema,requestId:z.string().uuid().optional(),dashboardType:z.enum(["SALES","MARKETING","FINANCIAL","OPERATIONS","INVENTORY"]).optional()}).strict();

export async function listWorkspaceDatasets(actor: VerifiedDashboardActor, workspaceId: string) {
  const access = await requireWorkspaceRole(actor, workspaceId, "VIEWER");
  if (!access) return null;
  const datasets = await dashboardDb.dashboardDataset.findMany({
    where: { workspaceId },
    select: { id: true, name: true, status: true, dashboardType:true, activeVersionId: true, createdAt: true, updatedAt: true,
      source:{select:{kind:true,status:true,lastSyncedAt:true,lastErrorCode:true}},
      versions: { orderBy: { version: "desc" }, take: 1, select: { id: true, version: true, status: true, semantics: true, profiledAt: true, rowCount: true, createdAt: true, importSummary: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const activeVersions=await dashboardDb.dashboardDatasetVersion.findMany({
    where:{id:{in:datasets.flatMap(item=>item.activeVersionId?[item.activeVersionId]:[])}},
    select:{id:true,version:true,semantics:true,profiledAt:true,semanticRevision:true,rowCount:true,createdAt:true,importSummary:true},
  });
  const analyses=await dashboardDb.dashboardAnalysisRun.findMany({where:{workspaceId,versionId:{in:activeVersions.map(v=>v.id)},engineVersion:{in:[ANALYSIS_ENGINE_VERSION,OPERATIONS_ANALYSIS_ENGINE_VERSION,FINANCE_ANALYSIS_ENGINE_VERSION,MARKETING_ANALYSIS_ENGINE_VERSION]}},select:{versionId:true,semanticRevision:true,engineVersion:true,status:true}});
  const activeById=new Map(activeVersions.map(version=>[version.id,version]));
  return datasets.map(({versions,activeVersionId,...dataset})=>{
    const latest=activeById.get(activeVersionId??"");
    const newest=versions[0];
    const semantics=latest?.semantics;
    const financeConfig=dataset.dashboardType==="FINANCIAL"?readFinanceConfiguration(semantics):null;
    const marketingConfig=dataset.dashboardType==="MARKETING"?readMarketingConfiguration(semantics):null;
    const operationsConfig=dataset.dashboardType==="OPERATIONS"?readOperationsConfiguration(semantics):null;
    const operationsMappingsStale=Boolean(operationsConfig&&Array.isArray(operationsConfig.confirmedMappings)&&operationsConfig.confirmedMappings.length>0&&operationsConfig.versionId!==latest?.id);
    const financeMappingsStale=Boolean(financeConfig&&financeConfig.versionId&&financeConfig.versionId!==latest?.id);
    const financeRules=financeConfig?financeMetricRulesSchema.safeParse(financeConfig.metricRules):null;
    const financeRulesStale=Boolean(financeRules&&financeRules.success&&financeRules.data.versionId!==latest?.id);
    const marketingMappingsStale=Boolean(marketingConfig&&marketingConfig.versionId&&marketingConfig.versionId!==latest?.id);
    const marketingRules=marketingConfig?marketingMetricRulesSchema.safeParse(marketingConfig.metricRules):null;
    const marketingRulesStale=Boolean(marketingRules&&marketingRules.success&&marketingRules.data.versionId!==latest?.id);
    const operationsRules=operationsConfig?operationsMetricRulesSchema.safeParse(operationsConfig.metricRules):null;
    const operationsRulesStale=Boolean(operationsRules&&operationsRules.success&&operationsRules.data.versionId!==latest?.id);
    const domainConfig=financeConfig??marketingConfig??operationsConfig;
    const domainMappingsStale=operationsMappingsStale||financeMappingsStale||marketingMappingsStale;
    const confirmed=domainConfig
      ?!domainMappingsStale&&!operationsRulesStale&&!financeRulesStale&&!marketingRulesStale&&Array.isArray(domainConfig.confirmedMappings)&&domainConfig.confirmedMappings.length>0&&(financeConfig?financeMetricRulesSchema.safeParse(domainConfig.metricRules).success:marketingConfig?marketingMetricRulesSchema.safeParse(domainConfig.metricRules).success:operationsMetricRulesSchema.safeParse(domainConfig.metricRules).success)
      :Boolean(semantics&&typeof semantics==="object"&&!Array.isArray(semantics)&&"confirmationRequired" in semantics&&semantics.confirmationRequired===false);
    const rawFields=semantics&&typeof semantics==="object"&&!Array.isArray(semantics)&&"fields" in semantics&&Array.isArray(semantics.fields)?semantics.fields:[];
    // Return only proposed field names and business concepts, never row values or raw metadata.
    // Suggestions remain advisory regardless of their inference confidence.
    const suggestedMappings=rawFields.slice(0,100).flatMap((field:unknown)=>{
      if(!field||typeof field!=="object"||Array.isArray(field))return [];
      const entry=field as Record<string,unknown>;
      if(typeof entry.sourceName!=="string"||typeof entry.businessConcept!=="string")return [];
      return [{sourceField:entry.sourceName,proposedConcept:entry.businessConcept}];
    });
    const recorded=domainConfig
      ?domainMappingsStale?[]:Array.isArray(domainConfig.confirmedMappings)?domainConfig.confirmedMappings:[]
      :semantics&&typeof semantics==="object"&&!Array.isArray(semantics)&&"confirmedMappings" in semantics&&Array.isArray(semantics.confirmedMappings)?semantics.confirmedMappings:[];
    const confirmedMappings=recorded.flatMap((entry:unknown)=>{
      if(!entry||typeof entry!=="object"||Array.isArray(entry))return [];
      const row=entry as Record<string,unknown>;
      return typeof row.sourceField==="string"&&typeof row.canonicalConcept==="string"?[{sourceField:row.sourceField,canonicalConcept:row.canonicalConcept,...(row.confirmationSource==='AUTO'||row.confirmationSource==='USER'?{confirmationSource:row.confirmationSource}:{})}]:[];
    });
    const rulesValue=domainConfig?domainConfig.metricRules:semantics&&typeof semantics==="object"&&!Array.isArray(semantics)&&"metricRules" in semantics?semantics.metricRules:undefined;
    const metricRules=rulesValue!==undefined?metricRulesSchema.safeParse(rulesValue):null;
    const ontology=semantics&&typeof semantics==="object"&&!Array.isArray(semantics)&&"ontology" in semantics?semantics.ontology:null;
    const suggestion=grainSuggestionSchema.safeParse(ontology&&typeof ontology==="object"&&!Array.isArray(ontology)&&"datasetGrain" in ontology?ontology.datasetGrain:null);
    const expectedEngineVersion=analysisEngineVersionForDashboard(dataset.dashboardType);
    const analysis=analyses.find(a=>a.versionId===latest?.id&&a.semanticRevision===latest?.semanticRevision&&a.engineVersion===expectedEngineVersion);
    const version=latest??newest;
    const importSummary=version?.importSummary&&typeof version.importSummary==="object"&&!Array.isArray(version.importSummary)?version.importSummary as Record<string,unknown>:null;
    return {...dataset,analysisStatus:analysis?.status??null,latestVersionId:latest?.id??null,...(dataset.dashboardType==='OPERATIONS'?{operationsMappingsStale,operationsRulesStale}:{}),metricConfirmationRequired:!confirmed,grainSuggestion:suggestion.success?suggestion.data:null,pendingVersionId:newest?.status==="PENDING"?newest.id:null,suggestedMappings,confirmedMappings,metricRules:metricRules?.success?metricRules.data:null,fileName:typeof importSummary?.salesFileName==="string"?importSummary.salesFileName:null,rowCount:version?.rowCount??null,sourceVersion:version?.version??null,uploadedAt:version?.createdAt?.toISOString()??null,uploadStatus:newest?.status??null};
  });
}

export async function createWorkspaceDataset(actor: VerifiedDashboardActor, workspaceId: string, input: unknown) {
  const access = await requireWorkspaceRole(actor, workspaceId, "EDITOR");
  if (!access) return { ok: false as const, error: "FORBIDDEN" as const };
  const registrationInput = typeof input === "string" ? {name:input} : input;
  const parsedRegistration = datasetRegistrationSchema.safeParse(registrationInput);
  if (!parsedRegistration.success) return {ok:false as const,error:"INVALID_NAME" as const};
  const {name,requestId,dashboardType}=parsedRegistration.data;
  const stableId = typeof requestId === "string"
    ? createHash("sha256").update(JSON.stringify([workspaceId, actor.userId, requestId])).digest("hex")
    : null;
  const datasetIdPrefix=dashboardType&&dashboardType!=="SALES"?"dataset_":"sales_";
  const sourceIdPrefix=dashboardType&&dashboardType!=="SALES"?"dataset_source_":"sales_source_";
  const dataset = await dashboardDb.$transaction(async tx=>{
    await setAuditActor(tx,actor,'APPLICATION');
    const membership=await tx.dashboardMembership.findUnique({
      where:{userId_workspaceId:{userId:actor.userId,workspaceId}},select:{role:true},
    });
    if(!membership||!["OWNER","EDITOR"].includes(membership.role))return null;
    if(stableId){
      await tx.$queryRaw`SELECT id FROM "DashboardWorkspace" WHERE id=${workspaceId} FOR UPDATE`;
      const existing=await tx.dashboardDataset.findUnique({
        where:{id:datasetIdPrefix+stableId},select:{id:true,name:true,status:true,dashboardType:true},
      });
      if(existing){
        if(dashboardType&&existing.dashboardType&&existing.dashboardType!==dashboardType)throw new Error("DASHBOARD_SOURCE_SHARED");
        if(dashboardType&&!existing.dashboardType){
          const views=await tx.dashboardView.findMany({where:{workspaceId,datasetId:existing.id},select:{definition:true}});
          if(views.some(view=>(view.definition as {template?:string})?.template!==dashboardType))throw new Error("DASHBOARD_SOURCE_SHARED");
          return tx.dashboardDataset.update({where:{id:existing.id},data:{dashboardType},select:{id:true,name:true,status:true,dashboardType:true}});
        }
        return existing;
      }
    }
    const source=await tx.dashboardDataSource.create({
      data:{...(stableId?{id:sourceIdPrefix+stableId}:{}),workspaceId,name,kind:"FILE",status:"CONNECTED"},
      select:{id:true},
    });
    return tx.dashboardDataset.create({
      data:{...(stableId?{id:datasetIdPrefix+stableId}:{}),workspaceId,name,sourceId:source.id,dashboardType},
      select:{id:true,name:true,status:true,dashboardType:true},
    });
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
  if(!dataset)return {ok:false as const,error:"FORBIDDEN" as const};
  return {ok:true as const,dataset};
}

function invalidateDependentMetricRules(value:unknown,changedFields:Set<string>,changedConcepts:Set<string>){
  if(value===null||value===undefined)return value;
  const parsed=metricRulesSchema.safeParse(value);
  const source:Record<string,unknown>=parsed.success?parsed.data:
    value&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:{};
  const next:Record<string,unknown>={...source};
  const has=(...concepts:string[])=>concepts.some(concept=>changedConcepts.has(concept));
  const clear=(...keys:string[])=>keys.forEach(key=>{delete next[key];});
  const units={...(source.units&&typeof source.units==="object"&&!Array.isArray(source.units)?source.units as Record<string,unknown>:{})};
  for(const field of changedFields)delete units[field];
  if(Object.keys(units).length)next.units=units;else delete next.units;

  const identityChanged=has('ORDER','INVOICE','LINE_ITEM','TRANSACTION','IDENTIFIER','TIME','PERIOD','DAY','CUSTOMER','PRODUCT');
  const measureChanged=has('REVENUE','GROSS','COST','UNIT_COST','PRICE','PROFIT','QUANTITY','REFUND','DISCOUNT','RETURN_QUANTITY','PRE_DISCOUNT_SALES','REFUND_ELIGIBLE_SALES','GROSS_SOLD_QUANTITY','TAX','SHIPPING','MARKETING_SPEND','MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','ATTRIBUTED_REVENUE','INVENTORY_ON_HAND','INVENTORY_DEMAND','INVENTORY_COGS','INVENTORY_VALUE','INVENTORY_AVG_VALUE','OPERATIONS_COMPLETED','OPERATIONS_HOURS','OPERATIONS_CYCLE_HOURS','OPERATIONS_ERRORS','OPERATIONS_INSPECTED','OPERATIONS_DOWNTIME','OPERATIONS_DOWNTIME_HOURS','OPERATIONS_CAPACITY');
  if(identityChanged)next.grain='RECORD';
  if(measureChanged)next.rowAmountsConfirmed=false;

  const monetaryChanged=has('REVENUE','GROSS','COST','UNIT_COST','PRICE','PROFIT','QUANTITY','REFUND','DISCOUNT','RETURN_QUANTITY','PRE_DISCOUNT_SALES','REFUND_ELIGIBLE_SALES','GROSS_SOLD_QUANTITY','TAX','SHIPPING','MARKETING_SPEND','ATTRIBUTED_REVENUE');
  if(has('CURRENCY')||monetaryChanged){next.currency=null;next.currencyMode='UNSPECIFIED';}
  if(has('REVENUE','GROSS','PRE_DISCOUNT_SALES','REFUND_ELIGIBLE_SALES','REFUND','DISCOUNT','TAX','SHIPPING'))next.revenueBasis='UNKNOWN';
  if(has('COST','UNIT_COST','PROFIT'))next.costBasis='UNKNOWN';
  if(has('REFUND','REFUND_ELIGIBLE_SALES'))next.refundsIncluded=null;
  if(has('DISCOUNT','PRE_DISCOUNT_SALES'))next.discountsIncluded=null;
  if(has('TAX'))next.taxIncluded=null;
  if(has('SHIPPING'))next.shippingIncluded=null;
  if(has('REFUND','RETURN_QUANTITY'))next.returnTreatment='UNKNOWN';
  if(has('ORDER','INVOICE','LINE_ITEM','TRANSACTION','IDENTIFIER','TIME','PERIOD','DAY','CUSTOMER'))clear('customerHistoryConfirmed','salesHistoryConfirmed');
  if(has('SALES_REPRESENTATIVE'))clear('salesRepresentativeAttributionConfirmed');
  if(has('SALES_OPPORTUNITY_ID','SALES_OPPORTUNITY_OPENED','SALES_OPPORTUNITY_CLOSED','SALES_OPPORTUNITY_STAGE','SALES_OPPORTUNITY_QUALIFIED','SALES_OPEN_PIPELINE_VALUE'))clear('salesOpportunityCohortConfirmed','salesPipelineSnapshotConfirmed','salesCycleBasisConfirmed');
  if(has('REVENUE','GROSS','COST','UNIT_COST','PRICE','PROFIT','QUANTITY','TIME','PERIOD','DAY'))clear('salesPlanningBasisConfirmed','salesPriceVolumeBasisConfirmed','salesForecastBasisConfirmed','salesVolatilityPeriodConfirmed','salesGrowthContributionBasisConfirmed');
  if(has('REFUND','REFUND_ELIGIBLE_SALES'))clear('salesRefundBasisConfirmed');
  if(has('RETURN_QUANTITY','GROSS_SOLD_QUANTITY'))clear('salesReturnBasisConfirmed');
  if(has('DISCOUNT','PRE_DISCOUNT_SALES'))clear('salesDiscountBasisConfirmed');

  const marketingChanged=has('CAMPAIGN','CHANNEL','CUSTOMER','MARKETING_SPEND','MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','ATTRIBUTED_REVENUE');
  if(marketingChanged)next.marketingAttribution='UNCONFIRMED';
  if(has('MARKETING_SPEND'))clear('marketingSpendDeduplicated');
  if(has('MARKETING_ACQUISITIONS','CUSTOMER','MARKETING_CONVERSIONS'))clear('marketingAcquisitionsConfirmed');

  const inventoryChanged=[...changedConcepts].some(concept=>concept.startsWith('INVENTORY_'))||has('PRODUCT','TIME','PERIOD','DAY');
  if(inventoryChanged)clear('inventorySnapshotConfirmed','inventorySnapshotUniqueProducts','inventoryTurnoverPeriodConfirmed');
  const operationsChanged=[...changedConcepts].some(concept=>concept.startsWith('OPERATIONS_'))||has('TIME','PERIOD','DAY');
  if(operationsChanged)clear('operationsPeriodConfirmed');
  if(has('OPERATIONS_HOURS','OPERATIONS_COMPLETED'))clear('operationsHoursBasisConfirmed');
  if(has('OPERATIONS_CYCLE_HOURS','OPERATIONS_COMPLETED'))clear('operationsCycleTimeBasisConfirmed');
  if(has('OPERATIONS_ERRORS','OPERATIONS_INSPECTED'))clear('operationsErrorsAreDefectiveUnits');
  return next;
}
/** Shared invalidation for transport metadata only; domain policies are invalidated by their owners. */
function invalidateSharedMetricRules(value:unknown,changedFields:Set<string>,changedConcepts:Set<string>){
 if(value===null||value===undefined)return value;
 const parsed=metricRulesSchema.safeParse(value);
 const source:Record<string,unknown>=parsed.success?parsed.data:value&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:{};
 const next:Record<string,unknown>={...source};
 const has=(...concepts:string[])=>concepts.some(concept=>changedConcepts.has(concept));
 const units={...(source.units&&typeof source.units==="object"&&!Array.isArray(source.units)?source.units as Record<string,unknown>:{})};
 for(const field of changedFields)delete units[field];
 if(Object.keys(units).length)next.units=units;else delete next.units;
 const identityChanged=has('ORDER','INVOICE','LINE_ITEM','TRANSACTION','IDENTIFIER','TIME','PERIOD','DAY','CUSTOMER','PRODUCT');
 const measureChanged=has('REVENUE','GROSS','COST','UNIT_COST','PRICE','PROFIT','QUANTITY','REFUND','DISCOUNT','RETURN_QUANTITY','PRE_DISCOUNT_SALES','REFUND_ELIGIBLE_SALES','GROSS_SOLD_QUANTITY','TAX','SHIPPING','MARKETING_SPEND','MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','ATTRIBUTED_REVENUE','INVENTORY_ON_HAND','INVENTORY_DEMAND','INVENTORY_COGS','INVENTORY_VALUE','INVENTORY_AVG_VALUE','OPERATIONS_COMPLETED','OPERATIONS_HOURS','OPERATIONS_CYCLE_HOURS','OPERATIONS_ERRORS','OPERATIONS_INSPECTED','OPERATIONS_DOWNTIME','OPERATIONS_DOWNTIME_HOURS','OPERATIONS_CAPACITY');
 if(identityChanged)next.grain='RECORD';
 if(measureChanged)next.rowAmountsConfirmed=false;
 const monetaryChanged=has('REVENUE','GROSS','COST','UNIT_COST','PRICE','PROFIT','QUANTITY','REFUND','DISCOUNT','RETURN_QUANTITY','PRE_DISCOUNT_SALES','REFUND_ELIGIBLE_SALES','GROSS_SOLD_QUANTITY','TAX','SHIPPING','MARKETING_SPEND','ATTRIBUTED_REVENUE');
 if(has('CURRENCY')||monetaryChanged){next.currency=null;next.currencyMode='UNSPECIFIED';}
 return next;
}

/**
 * Persist explicit field choices on the immutable dataset version's metadata.
 * Confirmation of field meaning alone must not activate business metrics:
 * row grain, quality, currency and financial treatment remain unconfirmed.
 */
export async function confirmWorkspaceDatasetFields(
  actor: VerifiedDashboardActor, workspaceId: string, datasetId: string, input: unknown,
) {
  if (!await requireWorkspaceRole(actor,workspaceId,"EDITOR"))
    return {ok:false as const,error:"FORBIDDEN" as const};
  // Validate the input shape before any query; field membership is checked below.
  if (!input||typeof input!=="object"||Array.isArray(input))
    return {ok:false as const,error:"INVALID_CONFIRMATION" as const};
  const inputRecord=input as Record<string,unknown>;
  const financeScope=inputRecord.scope==="FINANCE";
  const marketingScope=inputRecord.scope==="MARKETING";
  const operationsScope=inputRecord.scope==="OPERATIONS";
  const scoped=financeScope||marketingScope||operationsScope;
  const confirmationInput=scoped?{versionId:inputRecord.versionId,mappings:inputRecord.mappings}:input;
  const parsed=fieldConfirmationSchema.safeParse(confirmationInput);
  if(!parsed.success)return {ok:false as const,error:"INVALID_CONFIRMATION" as const};
  return dashboardDb.$transaction(async tx=>{await setAuditActor(tx,actor,'APPLICATION');
    const dataset=await tx.dashboardDataset.findFirst({
      where:{id:datasetId,workspaceId,status:"READY"},
      select:{activeVersionId:true,versions:{where:{id:parsed.data.versionId},take:1,select:{id:true,semantics:true,profiledAt:true}}},
    });
    if(!dataset)return {ok:false as const,error:"DATASET_UNAVAILABLE" as const};
    const latest=dataset.versions[0];
    if(!latest||dataset.activeVersionId!==parsed.data.versionId||!latest.profiledAt)
      return {ok:false as const,error:"VERSION_CONFLICT" as const};
    const semantics=latest.semantics;
    if(!semantics||typeof semantics!=="object"||Array.isArray(semantics))
      return {ok:false as const,error:"PROFILE_UNAVAILABLE" as const};
    const original=semantics as Record<string,unknown>;
    const names=Array.isArray(original.fields)?original.fields.flatMap(field=>{
      if(!field||typeof field!=="object"||Array.isArray(field))return [];
      const name=(field as Record<string,unknown>).sourceName;
      return typeof name==="string"?[name]:[];
    }):[];
    const validated=validateFieldConfirmations(parsed.data,names);
    if(!validated)return {ok:false as const,error:"INVALID_CONFIRMATION" as const};
    const nextMappings=validated.mappings.map(mapping=>({
      sourceField:mapping.sourceField,canonicalConcept:mapping.canonicalConcept,
      status:"CONFIRMED",role:mapping.canonicalConcept==="IGNORE"?"IGNORE":"DIMENSION",
      ...(mapping.confirmationSource?{confirmationSource:mapping.confirmationSource}:{}),
    }));
    const financeConfig=readFinanceConfiguration(original);
    const financeVersionChanged=financeScope&&financeConfig.versionId!==parsed.data.versionId;
    const marketingConfig=readMarketingConfiguration(original);
    const operationsConfig=readOperationsConfiguration(original);
    const operationsVersionChanged=operationsScope&&operationsConfig.versionId!==parsed.data.versionId;
    const marketingVersionChanged=marketingScope&&marketingConfig.versionId!==parsed.data.versionId;
    const previousMappings=financeScope?(financeVersionChanged?[]:financeConfig.confirmedMappings):marketingScope?(marketingVersionChanged?[]:marketingConfig.confirmedMappings):operationsScope?(operationsVersionChanged?[]:operationsConfig.confirmedMappings):original.confirmedMappings;
    const oldMappings=Array.isArray(previousMappings)?previousMappings.flatMap((entry:unknown)=>{
      if(!entry||typeof entry!=="object"||Array.isArray(entry))return [];
      const mapping=entry as Record<string,unknown>;
      return typeof mapping.sourceField==="string"&&typeof mapping.canonicalConcept==="string"
        ?[{sourceField:mapping.sourceField,canonicalConcept:mapping.canonicalConcept,status:mapping.status,role:mapping.role,confirmationSource:mapping.confirmationSource}]:[];
    }):[];
    const oldByField=new Map(oldMappings.map(mapping=>[mapping.sourceField,mapping.canonicalConcept]));
    const nextByField=new Map(nextMappings.map(mapping=>[mapping.sourceField,mapping.canonicalConcept]));
    const changedFields=new Set([...oldByField.keys(),...nextByField.keys()].filter(field=>oldByField.get(field)!==nextByField.get(field)));
    const changedConcepts=new Set<string>();
    for(const field of changedFields){
      const previous=oldByField.get(field),next=nextByField.get(field);
      if(previous)changedConcepts.add(previous);
      if(next)changedConcepts.add(next);
    }
    const previouslyConfirmed=oldMappings.length===nextMappings.length&&oldMappings.every(mapping=>{
      const next=nextMappings.find(item=>item.sourceField===mapping.sourceField);
      return nextByField.get(mapping.sourceField)===mapping.canonicalConcept&&mapping.status==="CONFIRMED"&&mapping.role===(mapping.canonicalConcept==="IGNORE"?"IGNORE":"DIMENSION")&&mapping.confirmationSource===next?.confirmationSource;
    });
    const hasFinanceConfiguration=Boolean(original.finance&&typeof original.finance==="object"&&!Array.isArray(original.finance));
    const hasOperationsConfiguration=Boolean(original.operations&&typeof original.operations==="object"&&!Array.isArray(original.operations));
    const hasMarketingConfiguration=Boolean(original.marketing&&typeof original.marketing==="object"&&!Array.isArray(original.marketing));
    const shouldWrite=changedFields.size>0||financeVersionChanged||operationsVersionChanged||marketingVersionChanged||(financeScope?(!hasFinanceConfiguration||financeVersionChanged||!previouslyConfirmed):marketingScope?(!hasMarketingConfiguration||!previouslyConfirmed):operationsScope?(!hasOperationsConfiguration||!previouslyConfirmed):(original.confirmationRequired!==true||!previouslyConfirmed));
    if(shouldWrite){
      const priorRules=financeScope?(financeVersionChanged?undefined:financeConfig.metricRules):marketingScope?(marketingVersionChanged?undefined:marketingConfig.metricRules):operationsScope?operationsConfig.metricRules:original.metricRules;
      const invalidatedRules=changedFields.size
        ?scoped?invalidateSharedMetricRules(priorRules,changedFields,changedConcepts):invalidateDependentMetricRules(priorRules,changedFields,changedConcepts)
        :priorRules;
      const metricRules=financeScope?invalidateFinanceMetricRules(invalidatedRules,changedConcepts)
        :marketingScope?invalidateMarketingMetricRules(invalidatedRules,changedConcepts)
        :operationsScope?invalidateOperationsMetricRules(invalidatedRules,changedConcepts,operationsVersionChanged)
        :invalidatedRules;
      const retained=financeScope
        ?mergeFinanceConfiguration(original,{versionId:parsed.data.versionId,confirmedMappings:nextMappings,...(financeVersionChanged?{metricRules:null}:metricRules!==undefined?{metricRules:metricRules as FinanceMetricRules}:{})})
        :marketingScope
          ?mergeMarketingConfiguration(original,{versionId:parsed.data.versionId,confirmedMappings:nextMappings,...(marketingVersionChanged?{metricRules:null}:metricRules!==undefined?{metricRules:metricRules as MarketingMetricRules}:{})})
          :operationsScope
          ?mergeOperationsConfiguration(original,{versionId:parsed.data.versionId,confirmedMappings:nextMappings,...(metricRules!==undefined?{metricRules:metricRules as OperationsMetricRules}:{})})
          :{...original,...(metricRules!==undefined?{metricRules}:{}),confirmedMappings:nextMappings,confirmationRequired:true};
      await tx.dashboardDatasetVersion.update({
        where:{id:latest.id},data:{semantics:retained as Prisma.InputJsonValue,semanticRevision:{increment:1}},
      });
    }
    return {ok:true as const,versionId:latest.id,mappingCount:validated.mappings.length,metricConfirmationRequired:true as const};
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
}

/** Confirm explicit business rules without treating advisory mappings as calculated metrics. */
export async function confirmWorkspaceDatasetMetricRules(
  actor: VerifiedDashboardActor, workspaceId: string, datasetId: string, input: unknown,
) {
  if(!await requireWorkspaceRole(actor,workspaceId,"EDITOR"))
    return {ok:false as const,error:"FORBIDDEN" as const};
  const inputRecord=input&&typeof input==="object"&&!Array.isArray(input)?input as Record<string,unknown>:{};
  const financeScope=inputRecord.scope==="FINANCE";
  const marketingScope=inputRecord.scope==="MARKETING";
  const operationsScope=inputRecord.scope==="OPERATIONS";
  const scoped=financeScope||marketingScope||operationsScope;
  const rulesInput=scoped?inputRecord.rules:input;
  const domainRulesValid=financeScope?financeMetricRulesSchema.safeParse(rulesInput).success:
    marketingScope?marketingMetricRulesSchema.safeParse(rulesInput).success:
    operationsScope?operationsMetricRulesSchema.safeParse(rulesInput).success:true;
  const parsed=metricRulesSchema.safeParse(rulesInput);
  if(!parsed.success||!domainRulesValid)return {ok:false as const,error:"INVALID_RULES" as const};
  return dashboardDb.$transaction(async tx=>{await setAuditActor(tx,actor,'APPLICATION');
    const dataset=await tx.dashboardDataset.findFirst({
      where:{id:datasetId,workspaceId,status:"READY"},
      select:{activeVersionId:true,versions:{where:{id:parsed.data.versionId},take:1,select:{id:true,semantics:true,profiledAt:true}}},
    });
    if(!dataset)return {ok:false as const,error:"DATASET_UNAVAILABLE" as const};
    const latest=dataset.versions[0];
    if(!latest||dataset.activeVersionId!==parsed.data.versionId||!latest.profiledAt)
      return {ok:false as const,error:"VERSION_CONFLICT" as const};
    const semantics=latest.semantics;
    if(!semantics||typeof semantics!=="object"||Array.isArray(semantics))
      return {ok:false as const,error:"PROFILE_UNAVAILABLE" as const};
    const original=semantics as Record<string,unknown>;
    const financeConfig=readFinanceConfiguration(original);
    const marketingConfig=readMarketingConfiguration(original);
    const operationsConfig=readOperationsConfiguration(original);
    if((financeScope&&financeConfig.versionId!==parsed.data.versionId)||(operationsScope&&operationsConfig.versionId!==parsed.data.versionId)||(marketingScope&&marketingConfig.versionId!==parsed.data.versionId))return {ok:false as const,error:'INVALID_RULES' as const};
    const mappings=(financeScope?financeConfig.confirmedMappings:marketingScope?marketingConfig.confirmedMappings:operationsScope?operationsConfig.confirmedMappings:original.confirmedMappings) as {sourceField:string;canonicalConcept:string}[]|undefined??[];
    if(!operationsScope)try{normalizeBusinessUnits([],mappings,parsed.data.units);}catch{return {ok:false as const,error:'INVALID_RULES' as const};}
    const retained=financeScope
      ?mergeFinanceConfiguration(original,{...financeConfig,versionId:parsed.data.versionId,metricRules:parsed.data as FinanceMetricRules})
      :marketingScope
        ?mergeMarketingConfiguration(original,{...marketingConfig,versionId:parsed.data.versionId,metricRules:parsed.data as MarketingMetricRules})
        :operationsScope
        ?mergeOperationsConfiguration(original,{...operationsConfig,versionId:parsed.data.versionId,metricRules:parsed.data as OperationsMetricRules})
        :{...original,metricRules:parsed.data,confirmationRequired:true};
    await tx.dashboardDatasetVersion.update({
      where:{id:latest.id},data:{semantics:retained as Prisma.InputJsonValue,semanticRevision:{increment:1}},
    });
    // Independent quality verification and version-bound calculation are still necessary.
    return {ok:true as const,versionId:latest.id,metricConfirmationRequired:true as const};
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
}
