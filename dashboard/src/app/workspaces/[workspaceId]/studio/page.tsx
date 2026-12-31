"use client";
import {dashboardAuthenticatedFetch} from '../../../../lib/dashboard-authenticated-fetch';
import {uploadDatasetVersion} from '../../../../lib/dataset-version-upload';
import {resolveDatasetVersionLifecycle} from '../../../../lib/dataset-version-status';
import {buildDatasetPreviewForm} from '../../../../lib/dataset-preview-form';
import {useWorkspacePresentation} from '../../../../components/workspace/WorkspacePresentation';
import {useWorkspacePermission} from '../../../../components/workspace/WorkspacePermissions';

import { useEffect, useState, useRef, useCallback } from "react";
import { useParams } from "next/navigation";
import type {OnboardingAnalysis} from '../../../../features/onboarding/progress';
import SalesSetup from '../../../../components/sales/SalesSetup';
import MarketingSetup from '../../../../components/marketing/MarketingSetup';
import FinancialSetup from '../../../../components/financial/FinancialSetup';
import OperationsSetup from '../../../../components/operation/OperationsSetup';
import DashboardPreparationProgress from '../../../../components/studio/DashboardPreparationProgress';
import DashboardCanvas from '../../../../components/studio/DashboardCanvas';
import {DASHBOARD_TEMPLATES,type DashboardTemplateKey,type DashboardConfig,type DashboardWidget} from '../../../../engines/generation/dashboard-templates';
import DashboardSetupFrame from '../../../../components/studio/DashboardSetupFrame';
import StudioNavigation from '../../../../components/studio/StudioNavigation';
import STUDIO_COPY from '../../../../components/studio/studio-copy';
import StudioObjectiveCard from '../../../../components/studio/StudioObjectiveCard';
import DashboardDataPreview from '../../../../components/studio/DashboardDataPreview';
import {datasetRequestId} from '../../../../engines/sales/upload-intent';
type StudioConnectorProvider='GOOGLE_SHEETS'|'SHOPIFY';
type StudioConnector={id:string;provider:StudioConnectorProvider;enabled:boolean;source:{name:string;status:string;lastErrorCode:string|null;datasets:Array<{id:string;name:string;activeVersionId:string|null}>}};
const OFFERED_TEMPLATES:{key:DashboardTemplateKey;name:string}[]=[
 {key:'SALES',name:'Sales'},
 {key:'MARKETING',name:'Marketing'},
 {key:'FINANCIAL',name:'Finance'},
 {key:'OPERATIONS',name:'Operations'},
];

type Widget=DashboardWidget;
type Definition=DashboardConfig;
type View = {id:string; name:string; datasetId:string; analysisId:string|null; canEdit?:boolean; definition:Definition; updatedAt:string};
type Dataset = {dashboardType?:string|null;id:string;name:string;status:string;latestVersionId:string|null;pendingVersionId?:string|null};
type DatasetPreview={columns:{name:string;dataType:string}[];preview:Record<string,unknown>[];rowCount:number;duplicateCount:number;profile?:{fields?:Record<string,{missingRate?:number;uniqueRate?:number}>;uncertainDateFields?:string[];duplicateResolution?:{detected:number;removed:number;retained:number;unresolved:number};emptyColumns?:string[];qualityIssues?:Array<{field?:string;kind?:string;count?:number}>}};
const uploadErrors:Record<string,string>={
 FILE_REQUIRED:"Select one CSV, JSON, or Excel file.",
 INVALID_FILE_SIZE:"The file is empty or exceeds the configured file-size limit.",
 BODY_TOO_LARGE:"The file is too large to upload. Use a smaller file.",
 UNSUPPORTED_FORMAT:"Use a .csv, .json, or .xlsx file.",
 INVALID_MULTIPART:"The upload was interrupted or malformed. Select the file and try again.",
 STORAGE_UNAVAILABLE:"Storage is temporarily unavailable. Your selected file has not been cleared.",
 UPLOAD_COMMIT_FAILED:"The file was received but your data could not be saved. Try again.",
 IMPORT_IN_PROGRESS:"This data already has an upload in progress. Check its status before trying again.",
 VERSION_CONFLICT:"This data changed during the upload. Refresh and try again.",
 SUBSCRIPTION_REQUIRED:"This workspace does not currently have upload access.",
 COMPLETE_SNAPSHOT_REQUIRED:"To sync your data, confirm that the file contains the complete set of records.",
 INVALID_WORKSHEET:"Choose an Excel worksheet listed in the file.",
 INVALID_CSV_DELIMITER:"Choose a supported CSV separator.",
 CSV_DELIMITER_NOT_APPLICABLE:"CSV separators apply only to CSV files.",
 WORKSHEET_NOT_APPLICABLE:"Excel worksheets apply only to XLSX files.",
 INVALID_TEXT_FIELDS:"Review the columns you chose to keep as text, then try again.",
 INVALID_DATASET:"The selected file could not be validated. Check its contents and try again.",
 ACTIVE_SOURCE_INTEGRITY_FAILURE:"The previous data could not be verified. Do not replace it; contact support.",
 IMPORT_REQUIRES_ACTIVE_VERSION:"Upload a complete file before adding or syncing records.",
 COMBINED_DATASET_TOO_LARGE:"The combined data is larger than the allowed file size.",
 INVALID_RECORD_IDENTITY:"Choose a valid column that uniquely identifies each record.",
 RECORD_IDENTITY_REQUIRED:"A column that uniquely identifies each record is required to add or sync records.",
 INVALID_RESPONSE:"We received an unexpected response. Refresh and check your data history before trying again.",
  DASHBOARD_SOURCE_SHARED:"This data is already used by another dashboard type. Choose different data or switch your objective.",
};
function previewCell(value:unknown,type:string){
  if(type==="DATE"&&typeof value==="string"&&/^\d{4}-\d{2}-\d{2}T00:00:00\.000Z$/.test(value)){
    const [year,month,day]=value.slice(0,10).split("-");
    return `${day} ${new Intl.DateTimeFormat("en-US",{month:"short",timeZone:"UTC"}).format(new Date(value))} ${year}`;
  }
  return String(value??"");
}
function uploadErrorMessage(body:{error?:string;message?:string},status:number){
 return (status===401?"Your session expired. It may have been refreshed; retry this action. If it fails again, sign in again.":status===403?"Your workspace role does not allow this action.":undefined)??body.message??(body.error&&uploadErrors[body.error])??("Upload failed (HTTP "+status+"). Please try again.");
}
const readWorkspaceResource=dashboardAuthenticatedFetch;

export default function DashboardStudioPage() {
  const presentation=useWorkspacePresentation();
  const canUpload=useWorkspacePermission('datasets.write'),canAnalyze=useWorkspacePermission('analysis.manage'),canManageDashboard=useWorkspacePermission('views.manage');
  const canReadConnectors=useWorkspacePermission('connectors.read'),canManageConnectors=useWorkspacePermission('connectors.manage');
  const [layoutResetKey,setLayoutResetKey]=useState(0);
  const [layoutDirty,setLayoutDirty]=useState(false);
  const updateLayoutDirty=useCallback((dirty:boolean)=>setLayoutDirty(dirty),[]);
  const registerLayoutSave=useCallback((save:(()=>Promise<boolean>)|null)=>{layoutSaveRef.current=save;},[]);
  const [onboardingAnalysis,setOnboardingAnalysis]=useState<OnboardingAnalysis>(null);
  const updateOnboarding=useCallback((value:OnboardingAnalysis)=>setOnboardingAnalysis(value),[]);
  const params=useParams<{workspaceId:string}>();
  const workspaceId=params.workspaceId;
  const [views,setViews]=useState<View[]>([]);
  const [datasets,setDatasets]=useState<Dataset[]>([]);
  const [dataEntryMethod,setDataEntryMethod]=useState<"upload"|"connect"|"existing">("upload");
  const [connections,setConnections]=useState<StudioConnector[]>([]);
  const [connectionsLoading,setConnectionsLoading]=useState(false);
  const [selectedConnectorId,setSelectedConnectorId]=useState("");
  const [connectorProvider,setConnectorProvider]=useState<StudioConnectorProvider>('GOOGLE_SHEETS');
  const [connectorName,setConnectorName]=useState('');
  const [spreadsheetInput,setSpreadsheetInput]=useState('');
  const [sheetRange,setSheetRange]=useState('');
  const [shopifyStore,setShopifyStore]=useState('');
  const [connectorBusy,setConnectorBusy]=useState(false);
  const [connectorPreviewBusy,setConnectorPreviewBusy]=useState(false);
  const [connectorPreview,setConnectorPreview]=useState<DatasetPreview|null>(null);
  const [connectorPreviewRevision,setConnectorPreviewRevision]=useState("");
  const [processingConnector,setProcessingConnector]=useState<{datasetId:string;jobId:string;connectorId:string}|null>(null);
  const [autoPreviewConnector,setAutoPreviewConnector]=useState("");
  const [uploadDatasetId,setUploadDatasetId]=useState("");
  const [uploadViewId,setUploadViewId]=useState("");
  const [uploadName,setUploadName]=useState("");
  const [uploadFile,setUploadFile]=useState<File|null>(null);
  const [uploadWorksheet,setUploadWorksheet]=useState("");
  const [csvDelimiter,setCsvDelimiter]=useState<"auto"|"comma"|"semicolon"|"tab">("auto");
  const [uploadWorksheets,setUploadWorksheets]=useState<string[]>([]);
  const [uploadBusy,setUploadBusy]=useState(false);
  const [uploadPercent,setUploadPercent]=useState<number|null>(null);
  const [processingUpload,setProcessingUpload]=useState<{datasetId:string;versionId:string}|null>(null);
  const [readyUpload,setReadyUpload]=useState<{datasetId:string;versionId:string}|null>(null);
  const [uploadStage,setUploadStage]=useState<"IDLE"|"REGISTERING"|"TRANSFERRING"|"QUEUED"|"FAILED">("IDLE");
  const [uploadMessage,setUploadMessage]=useState("");
  const uploadFormRef=useRef<HTMLFormElement|null>(null);
  const uploadAutoStartRef=useRef(false);
  const [uploadMode,setUploadMode]=useState<"REPLACE"|"APPEND"|"SYNCHRONIZE">("REPLACE");
  const [recordIdentityField,setRecordIdentityField]=useState("");
  const [previewBusy,setPreviewBusy]=useState(false);
  const [uploadPreview,setUploadPreview]=useState<DatasetPreview|null>(null);
  const [preserveTextFields,setPreserveTextFields]=useState<string[]>([]);
  const [datasetError,setDatasetError]=useState("");
  const [selectedDataset,setSelectedDataset]=useState("");
  const [selectedTemplate,setSelectedTemplate]=useState<DashboardTemplateKey|null>(null);
  const [studioSection,setStudioSection]=useState<'data'|'create'|'view'>('create');
  const [dashboardMode,setDashboardMode]=useState<'view'|'edit'>('view');
  const layoutSaveRef=useRef<null|(()=>Promise<boolean>)>(null);
  const showSetup=studioSection!=='view';
  function openSection(section:'data'|'create'|'view'){
    setStudioSection(section);
    const url=new URL(window.location.href);
    url.searchParams.delete('create');url.searchParams.delete('view');url.searchParams.delete('mode');
    url.searchParams.set('section',section);
    window.history.pushState(null,'',url);
  }
  useEffect(()=>{
    const sync=()=>{const query=new URLSearchParams(window.location.search);const section=query.get('section');setStudioSection(section==='view'||section==='create'||section==='data'?section:query.has('create')?'create':query.has('view')?'view':'create');setDashboardMode(query.get('mode')==='edit'?'edit':'view');};
    const query=new URLSearchParams(window.location.search);
    if(query.has('sales'))setSelectedTemplate('SALES');
    {const auto=query.get('auto');if(auto==='MARKETING'||auto==='FINANCIAL'||auto==='OPERATIONS')setSelectedTemplate(auto);}
    const connected=query.get('connector');if(connected){setDataEntryMethod('connect');setSelectedConnectorId(connected);setAutoPreviewConnector(connected);setStudioSection('data');try{const saved=sessionStorage.getItem('averidi-studio-connector-objective');if(saved==='SALES'||saved==='MARKETING'||saved==='FINANCIAL'||saved==='OPERATIONS'){setSelectedTemplate(saved);const url=new URL(window.location.href);url.searchParams.delete('sales');url.searchParams.delete('auto');if(saved==='SALES')url.searchParams.set('sales','1');else url.searchParams.set('auto',saved);window.history.replaceState(null,'',url);}sessionStorage.removeItem('averidi-studio-connector-objective');}catch{}}
    sync();window.addEventListener('popstate',sync);return()=>window.removeEventListener('popstate',sync);
  },[]);
  const [datasetPoll,setDatasetPoll]=useState(0);
  const [datasetsLoading,setDatasetsLoading]=useState(true);
  const [selected,setSelected]=useState<string|null>(null);
  const [newDashboardId,setNewDashboardId]=useState<string|null>(null);
  const [dashboardReadyMessage,setDashboardReadyMessage]=useState("");
  const [loading,setLoading]=useState(true);
  const [message,setMessage]=useState("");
  const [loadError,setLoadError]=useState(false);
  const [saving,setSaving]=useState(false);
  const saveInFlight=useRef(false),latestViews=useRef<View[]>([]),registrationRequestId=useRef("");latestViews.current=views;
  const [dirtyIds,setDirtyIds]=useState<string[]>([]);
  const dirtyRef=useRef(dirtyIds);dirtyRef.current=dirtyIds;
  useEffect(()=>{const hasUnsaved=!!selected&&dirtyIds.includes(selected)||layoutDirty;if(!hasUnsaved)return;const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[selected,dirtyIds,layoutDirty]);
  const [reloadKey,setReloadKey]=useState(0);
  const workspaceApi=`/dashboard/app/api/workspaces/${encodeURIComponent(workspaceId)}`;
  const base=`${workspaceApi}/views`;

  useEffect(()=>{
    let active=true;
    // Studio owns the shared file-selection and upload journey for every dashboard; dashboard-specific components must not introduce a second file-selection journey.
    // separately loads the domain-specific context needed for Sales preparation.
    (async()=>{
      try {
        if(active){setLoadError(false);setMessage("");}
        const response=await readWorkspaceResource(base);
        if(response.status===409)throw new Error("This dashboard changed elsewhere. Reload before saving to avoid overwriting another edit.");
      if(!response.ok) throw new Error(response.status===401?"Your session expired. Sign in again, then retry loading your dashboards.":response.status===403?"Workspace access denied.":response.status===402?"An active Dashboard subscription is required.":"Dashboard views could not be loaded.");
        const data: {views:View[]} = await response.json();
        if(active){setViews(existing=>data.views.map(item=>dirtyRef.current.includes(item.id)?existing.find(row=>row.id===item.id)??item:item));setSelected(previous=>data.views.some(item=>item.id===previous)?previous:data.views.find(item=>item.id===new URLSearchParams(window.location.search).get('view'))?.id??data.views[0]?.id??null);}
      } catch(error) {
        if(active){setLoadError(true);setMessage(error instanceof Error?error.message:"Unable to load dashboard views.");}
      } finally {if(active)setLoading(false);}
    })();
    return ()=>{active=false;};
  },[base,reloadKey,selectedTemplate]);

  useEffect(()=>{
    let active=true;
    setDatasetError("");setDatasetsLoading(true);
    readWorkspaceResource(`${workspaceApi}/datasets`)
      .then(async response=>{
        if(!response.ok)throw new Error(response.status===401?"Sign in to view your data.":response.status===402?"An active Dashboard subscription is required.":response.status===403?"You do not have permission to view this data.":"Unable to load your data.");
        return response.json() as Promise<{datasets:Dataset[]}>;
      })
      .then(data=>{if(active){const loaded=data.datasets;setDatasets(loaded);setSelectedDataset(previous=>loaded.some(item=>item.id===previous&&item.status==="READY"&&(!item.dashboardType||item.dashboardType===selectedTemplate))?previous:loaded.find(item=>item.status==="READY"&&(!item.dashboardType||item.dashboardType===selectedTemplate))?.id??"");}})
      .catch(error=>{if(active){setDatasetError(error instanceof Error?error.message:"Unable to load your data. Previously loaded data is still available; try again when your session is available.");}})
      .finally(()=>{if(active)setDatasetsLoading(false);});
    return ()=>{active=false;};
  },[workspaceApi,reloadKey,datasetPoll,selectedTemplate]);

  useEffect(()=>{
    if(dataEntryMethod!=='connect'||!canReadConnectors)return;
    let active=true;setConnectionsLoading(true);
    dashboardAuthenticatedFetch(`${workspaceApi}/connectors`,{credentials:'same-origin',cache:'no-store'})
      .then(async response=>{if(!response.ok)throw new Error(response.status===403?'You do not have permission to view data connections.':'Unable to load data connections.');return response.json() as Promise<{connectors:StudioConnector[]}>;})
      .then(data=>{if(active)setConnections(data.connectors.filter(connection=>connection.provider==='GOOGLE_SHEETS'||connection.provider==='SHOPIFY'));})
      .catch(error=>{if(active)setUploadMessage(error instanceof Error?error.message:'Unable to load data connections.');})
      .finally(()=>{if(active)setConnectionsLoading(false);});
    return ()=>{active=false;};
  },[dataEntryMethod,workspaceApi,canReadConnectors,reloadKey]);

  async function uploadData(formElement:HTMLFormElement){
    if(!canUpload||uploadBusy||processingUpload||!uploadFile)return;
    if(!selectedTemplate){setUploadMessage("Choose what you want your dashboard to show before adding data.");return;}
    const uploadTargetView=uploadViewId?views.find(item=>item.id===uploadViewId&&item.definition.template===selectedTemplate):null;
    if(uploadViewId&&(!uploadTargetView||uploadTargetView.datasetId!==uploadDatasetId)){setUploadMessage("The selected dashboard no longer matches this data. Select the dashboard again.");return;}
    if(!uploadPreview){setUploadMessage("Your data check has not finished yet. Please check the message below.");return;}
    if(!uploadDatasetId&&!uploadName.trim()){setUploadMessage("Enter a name for this data or choose existing data.");return;}
    if(selectedTemplate!=="SALES"&&uploadMode!=="REPLACE"&&(!uploadDatasetId||!recordIdentityField.trim())){setUploadMessage("Choose existing data and a column that uniquely identifies each record.");return;}
    if(uploadDatasetId){
      const datasetName=uploadTargetView?.name??datasets.find(item=>item.id===uploadDatasetId)?.name??'this data';
      const effect=uploadMode==='REPLACE'?'Replace all current records with the uploaded file after it passes the data checks. Your previous verified data remains in history.':uploadMode==='APPEND'?'Add records that are not already present. Identical records are skipped; an existing record with changed values is rejected rather than counted twice.':'Treat this file as the complete, authoritative record set. New and changed records are applied, and records missing from this file are removed from the active version.';
      const confirmation=`Update ${datasetName} using ${uploadFile.name} (${uploadPreview.rowCount.toLocaleString()} uploaded records)?\n\n${effect}\n\nYour current data stays active until preparation succeeds. Earlier verified data versions can be restored while they are kept.`;
      if(!window.confirm(confirmation))return;
    }
    setReadyUpload(null);setUploadBusy(true);setUploadPercent(null);setUploadStage("REGISTERING");setUploadMessage("");
    try{
      let datasetId=uploadDatasetId;
      if(!datasetId){
        const endpoint=`${workspaceApi}/datasets`;
        const created=await dashboardAuthenticatedFetch(endpoint,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:uploadName.trim(),dashboardType:selectedTemplate,requestId:registrationRequestId.current||(registrationRequestId.current=datasetRequestId())})});
        if(!created.ok)throw new Error("Your data could not be added. Check your workspace access and try again.");
        const body:{dataset:{id:string;name?:string;status?:string;latestVersionId?:string|null}}=await created.json();
        datasetId=body.dataset.id;
        setUploadDatasetId(datasetId);
        setDatasets(previous=>previous.some(item=>item.id===datasetId)?previous:[...previous,{...body.dataset,id:datasetId,name:uploadName.trim(),dashboardType:selectedTemplate,status:'PENDING',latestVersionId:null,pendingVersionId:null}]);
      }
      const form=buildDatasetPreviewForm({file:uploadFile,...(selectedTemplate==="SALES"?{}:{preserveTextFields}),csvDelimiter:uploadFile.name.toLowerCase().endsWith(".csv")?csvDelimiter:"auto",worksheet:uploadWorksheet});
      if(selectedTemplate!=="SALES"){
        form.set("mode",uploadMode);
        if(uploadMode!=="REPLACE")form.set("recordIdentityField",recordIdentityField.trim());
        if(uploadMode==="SYNCHRONIZE")form.set("completeSnapshot","true");
      }
      setUploadStage("TRANSFERRING");
      const uploaded=await uploadDatasetVersion({
        url:`${workspaceApi}/datasets/${encodeURIComponent(datasetId)}/versions`,
        form,
        headers:{"X-Averidi-Dashboard-Type":selectedTemplate??""},
        timeoutMs:180000,
        onProgress:percent=>setUploadPercent(percent),
        networkError:"Network interrupted. File selection was retained for retry.",
        timeoutError:"Upload timed out. Check processing status before retrying; file selection was retained.",
        abortError:"Upload was cancelled. File selection was retained for retry."
      });
      if(!uploaded.ok){
        if(!uploadDatasetId)setUploadDatasetId(datasetId);
        const data:{error?:string;message?:string;worksheets?:string[]}=await uploaded.json().catch(()=>({}));
        if(Array.isArray(data.worksheets))setUploadWorksheets(data.worksheets.filter(name=>typeof name==='string'));
        throw new Error(`${uploadErrorMessage(data,uploaded.status)} ${!uploadDatasetId?"Your data is still selected and ready for another attempt.":""}`);
      }
      const receipt=await uploaded.json() as {version?:{id?:string}};
      if(typeof receipt.version?.id!=="string"||!receipt.version.id.trim()){
        throw new Error("Upload succeeded but no version ID was returned. Check processing status before retrying; file selection was retained.");
      }
      setUploadPercent(100);
      setReadyUpload(null);
      setProcessingUpload({datasetId,versionId:receipt.version.id});
      setUploadStage("QUEUED");
      setPreserveTextFields([]);setUploadDatasetId("");setUploadViewId("");registrationRequestId.current="";setUploadMode("REPLACE");setRecordIdentityField("");
      setUploadName("");setUploadFile(null);setUploadWorksheet("");setUploadWorksheets([]);setUploadPreview(null);setUploadMessage("File received. We’re checking your data.");setReloadKey(key=>key+1);
      formElement.reset();
    }catch(error){setUploadPercent(null);setUploadStage("FAILED");setUploadMessage(error instanceof Error?error.message:"Unable to add your data.");setReloadKey(key=>key+1);}
    finally{setUploadBusy(false);}
  }

  useEffect(()=>{
    if(!processingUpload)return;
    let stopped=false;
    let timer:ReturnType<typeof setTimeout>;
    async function check(){
      try{
        const response=await dashboardAuthenticatedFetch(`${workspaceApi}/datasets/${encodeURIComponent(processingUpload!.datasetId)}/versions`,{credentials:"same-origin",cache:"no-store"});
        if(!response.ok)throw new Error("Unable to check your data preparation status.");
        const data=await response.json() as {versions:Array<{id:string;status:string}>};
        if(stopped)return;
        const lifecycle=resolveDatasetVersionLifecycle(data.versions,processingUpload!.versionId);
        if(lifecycle.kind==="missing"){setUploadMessage("The uploaded data could not be found. Refresh your data list.");setUploadStage("FAILED");setProcessingUpload(null);return;}
        if(lifecycle.kind==="ready"){setSelectedDataset(processingUpload!.datasetId);setHistoryDatasetId(processingUpload!.datasetId);setReadyUpload(processingUpload!);setUploadMessage("Your data is ready. Opening your dashboard…");setUploadStage("IDLE");setProcessingUpload(null);setReloadKey(key=>key+1);return;}
        if(lifecycle.kind==="failed"){setUploadMessage("Your data could not be prepared. Review its data versions before trying again.");setUploadStage("FAILED");setProcessingUpload(null);return;}
      }catch(error){if(!stopped)setUploadMessage(error instanceof Error?error.message:"Unable to check processing status.");}
      if(!stopped)timer=setTimeout(check,2500);
    }
    void check();
    return ()=>{stopped=true;clearTimeout(timer);};
  },[processingUpload,workspaceApi,selectedTemplate]);


  async function previewConnectorData(id=selectedConnectorId){
    if(!id||connectorPreviewBusy||connectorBusy)return;
    setConnectorPreviewBusy(true);setConnectorPreview(null);setConnectorPreviewRevision('');setUploadMessage('');
    try{
      const response=await dashboardAuthenticatedFetch(`${workspaceApi}/connectors/${encodeURIComponent(id)}/preview`,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}'});
      if(!response.ok){const body:{error?:string}=await response.json().catch(()=>({}));throw new Error(body.error==='CONNECTOR_DISCONNECTED'?'Reconnect this source before previewing.':body.error==='CONNECTOR_AUTH_REQUIRED'?'Access has expired. Reconnect this source.':body.error==='CONNECTOR_EMPTY_SNAPSHOT'?'No data was found. Check the source and try again.':body.error==='CONNECTOR_PERMISSION_REQUIRED'?'This account does not have permission to read the selected data.':'Unable to preview this source. Check the connection and try again.');}
      const data:DatasetPreview & {connectorRevision:string}=await response.json();setConnectorPreview(data);setConnectorPreviewRevision(data.connectorRevision);
    }catch(error){setUploadMessage(error instanceof Error?error.message:'Unable to preview this source.');}
    finally{setConnectorPreviewBusy(false);}
  }
  async function authorizeExistingConnector(id:string){
    if(!canManageConnectors||connectorBusy)return;
    setConnectorBusy(true);setUploadMessage('');
    try{
      const response=await dashboardAuthenticatedFetch(`${workspaceApi}/connectors/${encodeURIComponent(id)}/authorize`,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}'});
      if(!response.ok)throw new Error('Unable to start secure authorization. Check your connection settings and try again.');
      const result:{authorizationUrl:string}=await response.json();const authUrl=new URL(result.authorizationUrl);
      if(authUrl.protocol!=='https:')throw new Error('The provider returned an invalid sign-in address.');
      try{if(selectedTemplate)sessionStorage.setItem('averidi-studio-connector-objective',selectedTemplate);}catch{}
      window.location.assign(authUrl.href);
    }catch(error){setUploadMessage(error instanceof Error?error.message:'Unable to authorize this source.');setConnectorBusy(false);}
  }
  async function connectSource(){
    if(!canManageConnectors||connectorBusy||!selectedTemplate)return;
    setConnectorBusy(true);setUploadMessage('');
    try{
      let configuration:Record<string,string>={};
      if(connectorProvider==='GOOGLE_SHEETS'){
        const entered=spreadsheetInput.trim();let spreadsheetId=entered;
        if(entered.startsWith('https://')){
          const url=new URL(entered);
          if(url.hostname!=='docs.google.com')throw new Error('Paste a valid Google Sheets URL or spreadsheet ID.');
          const match=url.pathname.match(/^\/spreadsheets\/d\/([A-Za-z0-9_-]{10,200})(?:\/|$)/);
          if(!match)throw new Error('Paste a valid Google Sheets URL or spreadsheet ID.');
          spreadsheetId=match[1];
        }
        const tab=sheetRange.trim();
        const range=!tab?'A:ZZ':/!|:/.test(tab)?tab:`'${tab.replace(/'/g,"''")}'!A:ZZ`;
        configuration={spreadsheetId,range};
      }else{
        let shop=shopifyStore.trim().toLowerCase().replace(/^https?:\/\//,'').replace(/\/.*$/,'');
        const admin=/admin\.shopify\.com\/store\/([a-z0-9-]+)/.exec(shopifyStore.toLowerCase());if(admin)shop=admin[1];
        if(shop&&!shop.endsWith('.myshopify.com'))shop=`${shop}.myshopify.com`;
        configuration={shop};
      }
      const created=await dashboardAuthenticatedFetch(`${workspaceApi}/connectors`,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:connectorName.trim()||(connectorProvider==='GOOGLE_SHEETS'?'Google Sheets':'Shopify'),provider:connectorProvider,configuration})});
      if(!created.ok){const body:{error?:string}=await created.json().catch(()=>({}));throw new Error(body.error==='CONNECTOR_NOT_CONFIGURED'?'This connection is not configured yet. Contact your workspace administrator.':'Unable to create the connection. Check the details and your permissions.');}
      const body:{connectorId:string}=await created.json();setSelectedConnectorId(body.connectorId);setConnectorPreview(null);setConnectorPreviewRevision('');
      const authorization=await dashboardAuthenticatedFetch(`${workspaceApi}/connectors/${encodeURIComponent(body.connectorId)}/authorize`,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}'});
      if(!authorization.ok){const error:{error?:string}=await authorization.json().catch(()=>({}));throw new Error(error.error==='CONNECTOR_NOT_CONFIGURED'?'This connection is not configured yet. Contact your workspace administrator.':'Unable to start secure authorization. The connection was saved; select it below to retry.');}
      const result:{authorizationUrl:string}=await authorization.json();const authUrl=new URL(result.authorizationUrl);
      if(authUrl.protocol!=='https:')throw new Error('The provider returned an invalid sign-in address.');
      try{sessionStorage.setItem('averidi-studio-connector-objective',selectedTemplate);}catch{}
      window.location.assign(authUrl.href);
    }catch(error){setUploadMessage(error instanceof Error?error.message:'Unable to connect this source.');setConnectorBusy(false);setReloadKey(value=>value+1);}
  }
  useEffect(()=>{
    if(!autoPreviewConnector||connectionsLoading||!connections.length)return;
    const current=connections.find(item=>item.id===autoPreviewConnector);
    if(!current)return;
    setSelectedConnectorId(current.id);setAutoPreviewConnector('');
    if(current.enabled&&current.source.status!=='EXPIRED'&&current.source.status!=='DISCONNECTED')void previewConnectorData(current.id);
    else setUploadMessage('The source needs to be connected again. Select Connect or reconnect to authorize it.');
  },[autoPreviewConnector,connections,connectionsLoading]);
  async function confirmConnectorImport(){
    if(!selectedConnectorId||!connectorPreview||!selectedTemplate||connectorBusy||processingConnector)return;
    const selectedConnection=connections.find(item=>item.id===selectedConnectorId);
    const sourceDataset=selectedConnection?.source.datasets[0];
    if(!sourceDataset){setUploadMessage('The connected source has no data available. Reconnect it or contact support.');return;}
    if(sourceDataset.activeVersionId&&!window.confirm(`Import the latest data from ${selectedConnection?.source.name??'this source'}? The current verified version stays active until the new import is prepared successfully.`))return;
    setConnectorBusy(true);setUploadMessage('');
    try{
      const response=await dashboardAuthenticatedFetch(`${workspaceApi}/connectors/${encodeURIComponent(selectedConnectorId)}/import`,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()},body:JSON.stringify({connectorRevision:connectorPreviewRevision})});
      if(!response.ok){const body:{error?:string}=await response.json().catch(()=>({}));throw new Error(body.error==='CONNECTOR_DISCONNECTED'?'Reconnect this source before importing.':body.error==='CONNECTOR_CHANGED'?'This connection changed after the preview. Preview it again before importing.':body.error==='IMPORT_IN_PROGRESS'?'An import is already running for this source. Check its status before trying again.':'Unable to start the import. Your current data has not been replaced.');}
      const result:{datasetId:string;jobId:string}=await response.json();
      setProcessingConnector({datasetId:result.datasetId,jobId:result.jobId,connectorId:selectedConnectorId});setUploadMessage('Import confirmed. We’re preparing your data.');setConnectorPreview(null);setUploadStage('QUEUED');
    }catch(error){setUploadMessage(error instanceof Error?error.message:'Unable to import this source.');}
    finally{setConnectorBusy(false);}
  }
  useEffect(()=>{
    if(!processingConnector)return;
    let stopped=false;let timer:ReturnType<typeof setTimeout>;
    async function check(){
      try{
        const statusResponse=await dashboardAuthenticatedFetch(`${workspaceApi}/connectors/${encodeURIComponent(processingConnector!.connectorId)}/import/${encodeURIComponent(processingConnector!.jobId)}`,{credentials:'same-origin',cache:'no-store'});
        if(!statusResponse.ok)throw new Error('Unable to check source preparation status.');
        const job=await statusResponse.json() as {status:string;errorCode?:string|null;version?:{id:string;status:string}|null};
        if(stopped)return;
        if(job.version){setProcessingUpload({datasetId:processingConnector!.datasetId,versionId:job.version.id});setProcessingConnector(null);setUploadMessage('Data received. Checking and preparing it…');setUploadStage('QUEUED');setReloadKey(value=>value+1);return;}
        if(['FAILED','CANCELLED'].includes(job.status)){setUploadMessage('The source could not be imported. Your previous verified data remains unchanged.');setUploadStage('FAILED');setProcessingConnector(null);return;}
        if(['COMPLETED','SUCCEEDED'].includes(job.status)){setUploadMessage('The source import finished, but the ready-to-use data was not found. Refresh the connection and try again.');setUploadStage('FAILED');setProcessingConnector(null);return;}
      }catch(error){if(!stopped)setUploadMessage(error instanceof Error?error.message:'Unable to check source preparation status.');}
      if(!stopped)timer=setTimeout(check,2500);
    }
    void check();return ()=>{stopped=true;clearTimeout(timer);};
  },[processingConnector,workspaceApi]);
  async function previewUpload(){
    if(!canUpload||!uploadFile||previewBusy||uploadBusy)return;
    setPreviewBusy(true);setUploadMessage("");setUploadPreview(null);
    try{
      const form=buildDatasetPreviewForm({
        file:uploadFile,
        preserveTextFields,
        csvDelimiter:uploadFile.name.toLowerCase().endsWith(".csv")?csvDelimiter:"auto",
        worksheet:uploadWorksheet
      });
      const response=await dashboardAuthenticatedFetch(`${workspaceApi}/datasets/preview`,{method:"POST",credentials:"same-origin",body:form});
      if(!response.ok){const body:{error?:string;message?:string;worksheets?:string[]}=await response.json().catch(()=>({}));if(Array.isArray(body.worksheets))setUploadWorksheets(body.worksheets.filter(name=>typeof name==='string'));throw new Error(uploadErrorMessage(body,response.status));}
      const data:DatasetPreview=await response.json();setUploadPreview(data);
    }catch(error){setUploadMessage(error instanceof Error?error.message:"Preview unavailable.");}
    finally{setPreviewBusy(false);}
  }

  // Automatic, cancellable file inspection. Only changes to interpretation inputs
  // invalidate the preview; the upload endpoint receives these same options.
  useEffect(()=>{
    if(!canUpload||!uploadFile||uploadBusy){if(!uploadFile){setUploadPreview(null);setPreviewBusy(false);}return;}
    const controller=new AbortController();
    setUploadPreview(null);
    setPreviewBusy(true);
    setUploadMessage("");
    const timer=setTimeout(async()=>{
      try{
        const form=buildDatasetPreviewForm({
          file:uploadFile,
          preserveTextFields,
          csvDelimiter:uploadFile.name.toLowerCase().endsWith(".csv")?csvDelimiter:"auto",
          worksheet:uploadWorksheet
        });
        const response=await dashboardAuthenticatedFetch(`${workspaceApi}/datasets/preview`,{method:"POST",credentials:"same-origin",body:form,signal:controller.signal});
        if(!response.ok){
          const body:{error?:string;message?:string;worksheets?:string[]}=await response.json().catch(()=>({}));
          if(!controller.signal.aborted&&Array.isArray(body.worksheets))setUploadWorksheets(body.worksheets.filter(name=>typeof name==="string"));
          throw new Error(uploadErrorMessage(body,response.status));
        }
        const data:DatasetPreview=await response.json();
        if(!controller.signal.aborted)setUploadPreview(data);
      }catch(error){
        if(!controller.signal.aborted)setUploadMessage(error instanceof Error?error.message:"Unable to inspect this file.");
      }finally{if(!controller.signal.aborted)setPreviewBusy(false);}
    },300);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[uploadFile,uploadWorksheet,csvDelimiter,preserveTextFields,workspaceApi,canUpload]);

  // New datasets continue automatically after the existing preview checks succeed.
  // Existing-dataset updates stay behind their explicit, destructive-change confirmation.
  useEffect(()=>{
    if(!uploadPreview||uploadDatasetId||!uploadFile||!canUpload||uploadBusy||processingUpload||previewBusy||!uploadName.trim()||uploadAutoStartRef.current)return;
    const formElement=uploadFormRef.current;
    if(!formElement)return;
    uploadAutoStartRef.current=true;
    void uploadData(formElement);
  },[uploadPreview,uploadDatasetId,uploadFile,canUpload,uploadBusy,processingUpload,previewBusy,uploadName]);

  const datasetForReview=datasets.find(dataset=>dataset.id===selectedDataset);
  const view=views.find(x=>x.id===selected);
  function reloadDashboards(){
    if(saving)return;
    if((dirtyIds.length||layoutDirty)&&!window.confirm("Discard unsaved changes and reload dashboards?"))return;
    dirtyRef.current=[];setLayoutResetKey(n=>n+1);setDirtyIds([]);setLayoutDirty(false);setMessage("");setLoadError(false);setLoading(true);setReloadKey(key=>key+1);
  }
  // Only navigate after the newly generated dashboard has actually loaded.
  // Prevent scrolling to stale content or interrupting ordinary dashboard changes.
  useEffect(()=>{
    if(!newDashboardId||loading||loadError||view?.id!==newDashboardId)return;
    const target=document.getElementById("finished-dashboard");
    if(!target)return;
    target.scrollIntoView({behavior:"smooth",block:"start"});
    target.focus({preventScroll:true});
    setDashboardReadyMessage("Your dashboard is ready. You can explore its results below.");
    setNewDashboardId(null);
  },[newDashboardId,loading,loadError,view?.id]);
  function selectDashboard(next:string){
    if(saving)return;
    const hasUnsaved=!!selected&&(dirtyIds.includes(selected)||layoutDirty);
    if(hasUnsaved&&!window.confirm("Discard unsaved changes to this dashboard?"))return;
    if(hasUnsaved){
      dirtyRef.current=dirtyRef.current.filter(id=>id!==selected);setDirtyIds(dirtyRef.current);
      setLayoutResetKey(key=>key+1);setReloadKey(key=>key+1);
    }
    setMessage("");setLayoutDirty(false);setDashboardMode('view');const url=new URL(window.location.href);url.searchParams.delete('mode');window.history.replaceState(null,'',url);setSelected(next);
  }
  async function saveChanges() {
    if(!view||!canManageDashboard||view.canEdit===false||saveInFlight.current||saving||loading||loadError)return;
    const hasDefinitionChanges=dirtyIds.includes(view.id),hasLayoutChanges=layoutDirty;
    if(!hasDefinitionChanges&&!hasLayoutChanges)return;
    if(hasDefinitionChanges&&(!view.definition.name.trim()||view.definition.widgets.some(widget=>!widget.title.trim()))){
      setMessage("Dashboard and widget names cannot be empty.");return;
    }
    saveInFlight.current=true;setSaving(true);setMessage("");
    try{
      if(hasLayoutChanges){
        if(!layoutSaveRef.current)throw new Error("The layout editor is not ready. Reopen Edit mode and try again.");
        const layoutSaved=await layoutSaveRef.current();
        if(!layoutSaved)throw new Error("The layout could not be saved. Review the layout message and try again.");
      }
      if(hasDefinitionChanges){
        const current=latestViews.current.find(item=>item.id===view.id)??view;
        const snapshot=JSON.stringify(current.definition);
        const response=await dashboardAuthenticatedFetch(`${base}/${encodeURIComponent(view.id)}`,{
          method:"PATCH",credentials:"same-origin",
          headers:{"Content-Type":"application/json"},
          body:JSON.stringify({definition:current.definition,expectedUpdatedAt:current.updatedAt}),
        });
        if(!response.ok)throw new Error(response.status===401?"Please sign in before saving.":response.status===403?"You do not have edit permission.":response.status===402?"An active Dashboard subscription is required.":response.status===409?"This dashboard was changed in another session. Reload it before editing again.":response.status===400?"The dashboard contains an invalid name or widget configuration.":"Unable to save changes.");
        const saved:{updatedAt:string|null}=await response.json();
        if(!saved.updatedAt)throw new Error("Save confirmation did not include a revision. Reload before editing further.");
        const nextViews=latestViews.current.map(item=>item.id===view.id?{...item,updatedAt:saved.updatedAt!}:item);
        latestViews.current=nextViews;setViews(nextViews);
        if(JSON.stringify(latestViews.current.find(item=>item.id===view.id)?.definition)===snapshot){
          dirtyRef.current=dirtyRef.current.filter(id=>id!==view.id);setDirtyIds(dirtyRef.current);
        }
      }
      setMessage("Changes saved.");
    }catch(error){setMessage(error instanceof Error?error.message:"Unable to save changes.");}
    finally{saveInFlight.current=false;setSaving(false);}
  }
    function markDirty(){if(selected)setDirtyIds(ids=>ids.includes(selected)?ids:[...ids,selected]);}
  function updateName(name:string){
    markDirty();
    setViews(existing=>existing.map(x=>x.id===selected?{...x,name,definition:{...x.definition,name}}:x));
  }
  function toggleWidget(widgetId:string){
    markDirty();
    setViews(existing=>existing.map(x=>x.id===selected?{...x,definition:{...x.definition,widgets:x.definition.widgets.map(w=>w.id===widgetId?{...w,visible:!w.visible}:w)}}:x));
  }

  function renameWidget(widgetId:string,title:string){
    markDirty();
    setViews(existing=>existing.map(x=>x.id===selected?{...x,definition:{...x.definition,widgets:x.definition.widgets.map(w=>w.id===widgetId?{...w,title}:w)}}:x));
  }
  function moveWidget(widgetId:string,direction:-1|1){
    if(!view)return;
    const ordered=[...view.definition.widgets].sort((a,b)=>a.order-b.order);
    const index=ordered.findIndex(w=>w.id===widgetId);
    if(index<0||index+direction<0||index+direction>=ordered.length)return;
    markDirty();
    setViews(existing=>existing.map(x=>{
      if(x.id!==selected)return x;
      const widgets=[...x.definition.widgets].sort((a,b)=>a.order-b.order);
      const index=widgets.findIndex(w=>w.id===widgetId);
      const next=index+direction;
      if(index<0||next<0||next>=widgets.length)return x;
      [widgets[index],widgets[next]]=[widgets[next],widgets[index]];
      return {...x,definition:{...x.definition,widgets:widgets.map((w,order)=>({...w,order}))}};
    }));
  }
  function switchDashboardMode(next:'view'|'edit'){
    if(next==='edit'&&(!canManageDashboard||view?.canEdit===false))return;
    if(next==='view'&&view&&(dirtyIds.includes(view.id)||layoutDirty)){
      if(!window.confirm("Discard unsaved dashboard changes and return to View mode?"))return;
      dirtyRef.current=dirtyRef.current.filter(id=>id!==view.id);setDirtyIds(dirtyRef.current);
      setLayoutDirty(false);setLayoutResetKey(key=>key+1);setReloadKey(key=>key+1);setMessage("Unsaved changes discarded.");
    }
    setDashboardMode(next);
    const url=new URL(window.location.href);if(next==='edit')url.searchParams.set('mode','edit');else url.searchParams.delete('mode');window.history.replaceState(null,'',url);
  }
  function navigateStudioSection(section:'data'|'create'|'view'){
    if(dashboardMode==='edit'&&view&&(dirtyIds.includes(view.id)||layoutDirty)){
      if(!window.confirm("Discard unsaved dashboard changes and leave Edit mode?"))return;
      dirtyRef.current=dirtyRef.current.filter(id=>id!==view.id);setDirtyIds(dirtyRef.current);
      setLayoutDirty(false);setLayoutResetKey(key=>key+1);setReloadKey(key=>key+1);
    }
    setDashboardMode('view');openSection(section);
  }


  const uploadableDatasets=datasets.filter(dataset=>dataset.status!=="ARCHIVED"&&(!dataset.dashboardType||dataset.dashboardType===selectedTemplate)&&!views.some(item=>item.datasetId===dataset.id&&item.definition.template!==selectedTemplate));
  const uploadableViews=views.filter(item=>item.definition.template===selectedTemplate&&uploadableDatasets.some(dataset=>dataset.id===item.datasetId));
  if(readyUpload&&selectedTemplate&&(['SALES','MARKETING','FINANCIAL','OPERATIONS'] as DashboardTemplateKey[]).includes(selectedTemplate)){
    if(selectedTemplate==='SALES'){
      return <SalesSetup
        workspaceId={workspaceId}
        handoffDatasetId={readyUpload.datasetId}
        handoffVersionId={readyUpload.versionId}
        autoStart
        navigation={<StudioNavigation activeSection="data" onNavigate={section=>{if(section==='data')return;setReadyUpload(null);openSection(section);}} manageDataHref={'/dashboard/app/workspaces/'+encodeURIComponent(workspaceId)+'/data'}/>}
        onExit={()=>{setReadyUpload(null);setSelectedTemplate(null);const url=new URL(window.location.href);url.searchParams.delete('sales');window.history.replaceState(null,'',url);openSection('create');}}
        onCreated={viewId=>{setReadyUpload(null);setDashboardReadyMessage('Sales dashboard created.');setNewDashboardId(viewId);setSelected(viewId);openSection('view');setReloadKey(key=>key+1);}}
      />;
    }
    if(selectedTemplate==='MARKETING'){
      return <MarketingSetup
        workspaceId={workspaceId}
        handoffDatasetId={readyUpload.datasetId}
        handoffVersionId={readyUpload.versionId}
        autoStart
        navigation={<StudioNavigation activeSection="data" onNavigate={section=>{if(section==='data')return;setReadyUpload(null);openSection(section);}} manageDataHref={'/dashboard/app/workspaces/'+encodeURIComponent(workspaceId)+'/data'}/>}
        onExit={()=>{setReadyUpload(null);setSelectedTemplate(null);const url=new URL(window.location.href);url.searchParams.delete('auto');window.history.replaceState(null,'',url);openSection('create');}}
        onCreated={viewId=>{setReadyUpload(null);setDashboardReadyMessage('Marketing dashboard created.');setNewDashboardId(viewId);setSelected(viewId);openSection('view');setReloadKey(key=>key+1);}}
      />;
    }
    if(selectedTemplate==='FINANCIAL'){
      return <FinancialSetup
        workspaceId={workspaceId}
        handoffDatasetId={readyUpload.datasetId}
        handoffVersionId={readyUpload.versionId}
        autoStart
        navigation={<StudioNavigation activeSection="data" onNavigate={section=>{if(section==='data')return;setReadyUpload(null);openSection(section);}} manageDataHref={'/dashboard/app/workspaces/'+encodeURIComponent(workspaceId)+'/data'}/>}
        onExit={()=>{setReadyUpload(null);setSelectedTemplate(null);const url=new URL(window.location.href);url.searchParams.delete('auto');window.history.replaceState(null,'',url);openSection('create');}}
        onCreated={viewId=>{setReadyUpload(null);setDashboardReadyMessage('Finance dashboard created.');setNewDashboardId(viewId);setSelected(viewId);openSection('view');setReloadKey(key=>key+1);}}
      />;
    }
    if(selectedTemplate==='OPERATIONS'){
      return <OperationsSetup
        workspaceId={workspaceId}
        handoffDatasetId={readyUpload.datasetId}
        handoffVersionId={readyUpload.versionId}
        autoStart
        navigation={<StudioNavigation activeSection="data" onNavigate={section=>{if(section==='data')return;setReadyUpload(null);openSection(section);}} manageDataHref={'/dashboard/app/workspaces/'+encodeURIComponent(workspaceId)+'/data'}/>}
        onExit={()=>{setReadyUpload(null);setSelectedTemplate(null);const url=new URL(window.location.href);url.searchParams.delete('auto');window.history.replaceState(null,'',url);openSection('create');}}
        onCreated={viewId=>{setReadyUpload(null);setDashboardReadyMessage('Operations dashboard created.');setNewDashboardId(viewId);setSelected(viewId);openSection('view');setReloadKey(key=>key+1);}}
      />;
    }
  }

  return <DashboardSetupFrame title={!showSetup&&view?(dashboardMode==='edit'?'Edit dashboard':'View dashboard'):STUDIO_COPY.studioTitle} description={studioSection==='data'?'':processingUpload||processingConnector?'':!showSetup&&view?(dashboardMode==='edit'?'Customize the dashboard name, widgets and layout. Save your changes when finished.':'Explore your dashboard insights, filters and drilldowns. Switch to Edit mode to customize it.'):studioSection==='create'?'':STUDIO_COPY.dataDescription} navigation={<StudioNavigation activeSection={studioSection} onNavigate={navigateStudioSection} manageDataHref={'/dashboard/app/workspaces/'+encodeURIComponent(workspaceId)+'/data'}/>} actions={!showSetup&&view?<div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap',width:'100%'}}>
    <span role="status" aria-live="polite">{saving?'Saving changes…':message||((dirtyIds.includes(view.id)||layoutDirty)?'Unsaved changes':dashboardMode==='edit'?'Edit mode':'View mode')}</span>
    <button className="studio-button-secondary" type="button" aria-pressed={dashboardMode==='view'} onClick={()=>switchDashboardMode('view')}>View mode</button>
    <button className="studio-button-secondary" type="button" aria-pressed={dashboardMode==='edit'} disabled={!canManageDashboard||view.canEdit===false} onClick={()=>switchDashboardMode('edit')}>Edit dashboard</button>
    {dashboardMode==='edit'?<button className="studio-button-primary" type="button" disabled={!canManageDashboard||view.canEdit===false||saving||loading||loadError||(!dirtyIds.includes(view.id)&&!layoutDirty)} onClick={()=>void saveChanges()}>{saving?'Saving…':'Save changes'}</button>:null}
  </div>:null}>
    {uploadBusy||processingUpload||connectorBusy||processingConnector?<section aria-label="Data transfer and preparation status" aria-live="polite" style={{marginTop:16}}>
      <DashboardPreparationProgress activity={connectorBusy||processingConnector?'Importing':uploadBusy&&uploadStage==='TRANSFERRING'?'Uploading':uploadBusy?'Preparing':'Processing'}/>
    </section>:null}
    {showSetup?<section className="av-studio-setup" aria-label={studioSection==='data'?'Upload and review data':'Dashboard setup'} style={{padding:20,border:'1px solid #d6e1eb',borderRadius:14,background:'#fafcff',marginTop:12}}><h2>{studioSection==='data'?STUDIO_COPY.dataTitle:STUDIO_COPY.objectiveTitle}</h2>
    {studioSection==='data'?<p>{STUDIO_COPY.dataDescription}</p>:studioSection==='create'?<p>{STUDIO_COPY.objectiveDescription}</p>:null}
    {studioSection==='create'?<>
    <section aria-label="Choose dashboard type" style={{marginTop:24,padding:20,border:'1px solid #ccd4de',borderRadius:12}}>
      <h2>{STUDIO_COPY.dashboardTitle}</h2>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))',gap:12}}>
        {OFFERED_TEMPLATES.map(template=><StudioObjectiveCard key={template.key} objective={template.key} title={template.name} selected={selectedTemplate===template.key} disabled={uploadBusy||!!processingUpload||!!processingConnector||connectorBusy} onSelect={()=>{setReadyUpload(null);setUploadDatasetId("");setUploadViewId("");registrationRequestId.current="";setUploadMode("REPLACE");setRecordIdentityField("");setSelectedTemplate(template.key);const url=new URL(window.location.href);url.searchParams.delete('sales');url.searchParams.delete('auto');if(template.key==='SALES')url.searchParams.set('sales','1');else url.searchParams.set('auto',template.key);window.history.replaceState(null,'',url);}}/>)}
      </div>
      {selectedTemplate?<p role="status">Selected: {DASHBOARD_TEMPLATES.find(t=>t.key===selectedTemplate)?.name}. Add your data below to continue.</p>:null}
    </section>
    </>:null}
    {studioSection==='create'&&selectedTemplate?<p style={{marginTop:16}}><button type="button" className="studio-button-primary" onClick={()=>openSection('data')}>Continue to add data</button></p>:null}
    {studioSection==='data'&&selectedTemplate?<>
    <section id="workspace-data" tabIndex={-1} aria-label="Workspace data" style={{margin:"20px 0",padding:16,border:"1px solid #ccd4de",borderRadius:10}}>
      <div aria-label="Choose how to add data" style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:12,margin:'16px 0'}}>
        <button type="button" aria-pressed={dataEntryMethod==='upload'} onClick={()=>setDataEntryMethod('upload')} style={{padding:16,textAlign:'left',border:dataEntryMethod==='upload'?'2px solid #174f76':'1px solid #ccd4de',borderRadius:10,background:dataEntryMethod==='upload'?'#eef5fc':'#fff',color:'inherit'}}><strong>Upload data</strong><span style={{display:'block',marginTop:6}}>Choose a CSV, JSON or Excel file from your device.</span></button>
        <button type="button" aria-pressed={dataEntryMethod==='connect'} onClick={()=>setDataEntryMethod('connect')} style={{padding:16,textAlign:'left',border:dataEntryMethod==='connect'?'2px solid #174f76':'1px solid #ccd4de',borderRadius:10,background:dataEntryMethod==='connect'?'#eef5fc':'#fff',color:'inherit'}}><strong>Connect a data source</strong><span style={{display:'block',marginTop:6}}>Import data from a supported external account, such as Google Sheets or Shopify.</span></button>
        <button type="button" aria-pressed={dataEntryMethod==='existing'} onClick={()=>setDataEntryMethod('existing')} style={{padding:16,textAlign:'left',border:dataEntryMethod==='existing'?'2px solid #174f76':'1px solid #ccd4de',borderRadius:10,background:dataEntryMethod==='existing'?'#eef5fc':'#fff',color:'inherit'}}><strong>Use existing data</strong><span style={{display:'block',marginTop:6}}>Choose data already prepared in this workspace.</span></button>
      </div>
      {dataEntryMethod==='connect'?<section aria-label="Connect a data source" style={{padding:16,border:'1px solid #ccd4de',borderRadius:10,display:'grid',gap:14}}>
        <h3 style={{margin:0}}>Connect your data source</h3>
        <p style={{margin:0,color:'#526779'}}>Choose a saved connection or add a new one. Preview the source before importing its data.</p>
        {!canManageConnectors?<p role="status">Your workspace role does not allow you to add or authorize connections. Ask a workspace owner or editor with connection access.</p>:null}
        <section aria-label="Existing connections" style={{display:'grid',gap:8,padding:12,border:'1px solid #e1e7ee',borderRadius:8,background:'#fff'}}>
          <h4 style={{margin:0}}>Your connected sources</h4>
          <p style={{margin:0,color:'#526779'}}>Select a source that has already been connected to this workspace.</p>
        {canReadConnectors?<label>Saved connection
          <select value={selectedConnectorId} disabled={connectionsLoading||connectorBusy} onChange={event=>{setSelectedConnectorId(event.target.value);setConnectorPreview(null);setConnectorPreviewRevision('');setUploadMessage('');}} style={{display:'block',width:'100%',padding:9,marginTop:6}}>
            <option value="">Select a saved connection</option>
            {connections.map(connection=><option key={connection.id} value={connection.id}>{connection.source.name} · {connection.source.status==='EXPIRED'||connection.source.status==='DISCONNECTED'||!connection.enabled?'Reconnect required':'Connected'}</option>)}
          </select>
        </label>:null}
        {connectionsLoading?<p role="status">Loading connections…</p>:null}
        {selectedConnectorId?(()=>{
          const current=connections.find(item=>item.id===selectedConnectorId);
          return current?<div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}>
            <span>{current.source.name} · {current.source.status==='EXPIRED'?'Reconnect required':current.enabled?'Connected':'Not connected'}</span>
            {!current.enabled||current.source.status==='EXPIRED'||current.source.status==='DISCONNECTED'?<button className="studio-button-secondary" type="button" disabled={!canManageConnectors||connectorBusy} onClick={()=>void authorizeExistingConnector(current.id)}>Connect or reconnect</button>:<button className="studio-button-secondary" type="button" disabled={!canManageConnectors||connectorPreviewBusy||connectorBusy||!current.enabled} onClick={()=>void previewConnectorData(current.id)}>{connectorPreviewBusy?'Checking…':'Preview source data'}</button>}
          </div>:<p role="status">Loading the selected connection…</p>;
        })():null}
        </section>
        <details open={!selectedConnectorId&&!connections.length} style={{border:'1px solid #e1e7ee',borderRadius:8,padding:12,background:'#fff'}}>
          <summary>Add a new connection</summary>
          <p style={{margin:'8px 0 0',color:'#526779'}}>Use this when you have not connected this source to the workspace before.</p>
          <form onSubmit={event=>{event.preventDefault();void connectSource();}} style={{display:'grid',gap:10,marginTop:12}}>
            <label>Source
              <select value={connectorProvider} disabled={!canManageConnectors||connectorBusy} onChange={event=>{setConnectorProvider(event.target.value as StudioConnectorProvider);setConnectorName('');}} style={{display:'block',padding:9,width:'100%',marginTop:5}}>
                <option value="GOOGLE_SHEETS">Google Sheets</option><option value="SHOPIFY">Shopify</option>
              </select>
            </label>
            <label>Connection name
              <input value={connectorName} maxLength={120} disabled={!canManageConnectors||connectorBusy} onChange={event=>setConnectorName(event.target.value)} placeholder={connectorProvider==='GOOGLE_SHEETS'?'e.g. Monthly sales sheet':'e.g. Main Shopify store'} style={{display:'block',padding:9,width:'100%',marginTop:5}}/>
            </label>
            {connectorProvider==='GOOGLE_SHEETS'?<>
              <label>Google Sheets link or ID
                <input required value={spreadsheetInput} disabled={!canManageConnectors||connectorBusy} onChange={event=>setSpreadsheetInput(event.target.value)} placeholder="Paste your Google Sheets link" style={{display:'block',padding:9,width:'100%',marginTop:5}}/>
              </label>
              <label>Tab name or range (optional)
                <input value={sheetRange} disabled={!canManageConnectors||connectorBusy} onChange={event=>setSheetRange(event.target.value)} placeholder="Defaults to the first tab" style={{display:'block',padding:9,width:'100%',marginTop:5}}/>
              </label>
            </>:<label>Shopify store
              <input required value={shopifyStore} disabled={!canManageConnectors||connectorBusy} onChange={event=>setShopifyStore(event.target.value)} placeholder="your-store.myshopify.com" style={{display:'block',padding:9,width:'100%',marginTop:5}}/>
            </label>}
            <button type="submit" className="studio-button-secondary" disabled={!canManageConnectors||connectorBusy||!selectedTemplate||connectorProvider==='GOOGLE_SHEETS'&&!spreadsheetInput.trim()||connectorProvider==='SHOPIFY'&&!shopifyStore.trim()}>{connectorBusy?'Opening secure connection…':'Connect and authorize'}</button>
          </form>
        </details>
        {connectorPreview?<section aria-label="Connected source preview" style={{borderTop:'1px solid #e1e7ee',paddingTop:12,display:'grid',gap:10}}>
          <h4 style={{margin:0}}>Source preview</h4>
          <p>Showing {connectorPreview.rowCount.toLocaleString()} sample rows across {connectorPreview.columns.length} columns. Review the sample below before importing.</p>
          <DashboardDataPreview columns={connectorPreview.columns} rows={connectorPreview.preview} maxColumns={10} maxRows={5} ariaLabel="Connected source preview table" formatCell={(value,column)=>previewCell(value,column.dataType??'')}/>
          {connectorPreview.profile?.uncertainDateFields?.length||connectorPreview.profile?.qualityIssues?.length||connectorPreview.profile?.fields&&Object.entries(connectorPreview.profile.fields).some(([,field])=>(field.missingRate??0)>0)?<section aria-label="Data items to review" role="note" style={{marginTop:12,padding:12,border:"1px solid #e8d7ad",borderRadius:10,background:"#fffaf0",color:"#684d1d",display:"grid",gap:6}}>
            <strong>Items to review</strong>
            {connectorPreview.profile?.uncertainDateFields?.length?<p style={{margin:0}}>Date format needs checking in: {connectorPreview.profile.uncertainDateFields.join(", ")}. Original values have been kept as text.</p>:null}
            {connectorPreview.profile?.qualityIssues?.length?<p style={{margin:0}}>Some values may need attention across {connectorPreview.profile.qualityIssues.length} columns. Original values are preserved.</p>:null}
            {connectorPreview.profile?.fields&&Object.entries(connectorPreview.profile.fields).some(([,field])=>(field.missingRate??0)>0)?<p style={{margin:0}}>Some columns contain empty or missing values; dashboard setup will take these into account.</p>:null}
          </section>:null}
          <details><summary>More about these data checks</summary>
            {connectorPreview.profile?.duplicateResolution?<p role="status">Possible duplicates: {connectorPreview.profile.duplicateResolution.removed} removed, {connectorPreview.profile.duplicateResolution.retained} retained, {connectorPreview.profile.duplicateResolution.unresolved} need review.</p>:null}
            {connectorPreview.profile?.emptyColumns?.length?<p role="note">Empty columns: {connectorPreview.profile.emptyColumns.join(", ")}.</p>:null}
            {connectorPreview.profile?.qualityIssues?.length?<p role="note">We found {connectorPreview.profile.qualityIssues.reduce((total,issue)=>total+(issue.count??0),0)} values to check across {connectorPreview.profile.qualityIssues.length} columns. Original values are preserved.</p>:null}
            <p>Your columns contain: {connectorPreview.columns.filter(column=>column.dataType==="TEXT").length} text, {connectorPreview.columns.filter(column=>column.dataType==="DATE").length} date, {connectorPreview.columns.filter(column=>column.dataType==="NUMBER").length} number, and {connectorPreview.columns.filter(column=>column.dataType==="BOOLEAN").length} yes/no.</p>
          </details>
          <h4 style={{margin:0}}>Import from this source</h4>
          <p style={{margin:0}}>Nothing is imported until you confirm. Your existing verified data stays available until the new import is prepared successfully.</p>
          <button type="button" className="studio-button-primary" disabled={!canManageConnectors||connectorBusy||connectorPreviewBusy||!!processingConnector||!!processingUpload} onClick={()=>void confirmConnectorImport()}>{connectorBusy?'Starting import…':'Confirm and import'}</button>
        </section>:null}
        {connectorPreviewBusy?<p role="status" aria-live="polite">Retrieving and previewing source data…</p>:null}
        {!processingConnector&&uploadMessage?<p role="status" aria-live="polite">{uploadMessage}</p>:null}
        <p><a className="studio-button-tertiary" href={"/dashboard/app/workspaces/"+encodeURIComponent(workspaceId)+"/connectors"}>Manage connections and refresh settings</a></p>
      </section>:null}
      {dataEntryMethod==='upload'?<>
      {!canUpload?<p role="status">Your workspace role does not allow uploads. Ask a workspace owner or an editor with data access to upload this file.</p>:null}
      <form ref={uploadFormRef} onSubmit={event=>{event.preventDefault();void uploadData(event.currentTarget);}} style={{display:"grid",gap:14,margin:"16px 0",padding:18,border:"1px solid #d7e0e8",borderRadius:14,background:"#fff",boxShadow:"0 2px 10px rgba(25,55,80,0.04)"}}>
        <div><h3 style={{margin:0}}>Add data</h3><p style={{margin:"5px 0 0",color:"#526779",fontSize:14}}>Upload a file to preview your data before adding it to this dashboard.</p></div>
        <fieldset disabled={!canUpload||uploadBusy||!!processingUpload} style={{border:0,padding:0,margin:0,minWidth:0,display:"grid",gap:12}}><legend style={{fontWeight:600}}>File and update options</legend>
        <details><summary>Advanced: update an existing dataset</summary>
        <section aria-label="Choose an existing dataset to update" style={{display:"grid",gap:8,marginTop:12}}>
        <h4 style={{margin:0}}>Choose the dataset to update</h4>
        <p style={{margin:"0 0 8px"}}>Upload a file to replace, add to or sync records in an existing dataset. This updates data; it does not simply reuse it for a new dashboard.</p>
        <label>Dashboard whose data should be updated (optional)
          <select value={uploadViewId} onChange={event=>{const viewId=event.target.value;const target=uploadableViews.find(item=>item.id===viewId);setUploadViewId(viewId);if(target)setUploadDatasetId(target.datasetId);setUploadMode("REPLACE");setRecordIdentityField("");}} disabled={uploadBusy||loading||loadError} style={{display:"block",width:"100%",padding:8}}>
            <option value="">Choose existing data or create new data</option>
            {uploadableViews.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          <small>Select a dashboard to target its current dataset. To use ready-to-use data without changing it, choose “Use existing data” above.</small>
        </label>
        <label>Dataset to update (optional)
          <select value={uploadDatasetId} onChange={event=>{setUploadDatasetId(event.target.value);setUploadViewId("");setUploadMode("REPLACE");setRecordIdentityField("");}} disabled={uploadBusy||loading||loadError} style={{display:"block",width:"100%",padding:8}}>
            <option value="">Add new data</option>
            {uploadableDatasets.map(d=><option key={d.id} value={d.id}>Update {d.name}</option>)}
          </select>
          <small>Select a dataset to update using the uploaded file. Leave this empty to create a new dataset, or choose “Use existing data” above to reuse a ready dataset without uploading.</small>
        </label>
        </section>
        {uploadDatasetId?<section aria-label="Choose how the existing dataset is updated" style={{display:"grid",gap:8,marginTop:14}}>
        {selectedTemplate!=="SALES"?<fieldset aria-label="Update method and record matching" style={{border:"1px solid #ccd4de",borderRadius:8,padding:12,margin:0,minWidth:0,display:"grid",gap:8}}>
          <legend style={{fontWeight:600,padding:"0 4px"}}>Update method and record matching</legend>
          <label>Update method
            <select value={uploadMode} disabled={uploadBusy||!uploadDatasetId} onChange={event=>setUploadMode(event.target.value as "REPLACE"|"APPEND"|"SYNCHRONIZE")} style={{display:"block",padding:8,width:"100%"}}>
              <option value="REPLACE">Replace current data</option>
              {uploadDatasetId?<><option value="APPEND">Add new records (Append)</option><option value="SYNCHRONIZE">Sync using a complete file</option></>:null}
            </select>
          </label>
          <p style={{margin:0}}>{uploadMode==='REPLACE'?'The uploaded file becomes the new version after the data checks. Your previous verified data stays in history.':uploadMode==='APPEND'?'New records are added. Exact matches are skipped. Records with the same ID but different details are held for review.':'Use this only when the file contains every current record. New and changed records are applied, and records missing from the file are removed after the checks.'}</p>
          {uploadMode!=="REPLACE"&&uploadDatasetId?<label>Column that identifies each record
            <input required maxLength={120} placeholder="e.g. order_id" value={recordIdentityField} disabled={uploadBusy} onChange={event=>setRecordIdentityField(event.target.value)} style={{display:"block",padding:8,width:"100%"}}/>
            <small>Each value in this column must identify one record in both your current data and the uploaded file.</small>
          </label>:null}
        </fieldset>:<p>Sales files follow the existing Sales data checks. Sales-specific column meanings are handled separately.</p>}
        </section>:null}
        </details>
        {!uploadDatasetId?<label>Name for this data
          <input required maxLength={120} value={uploadName} onChange={event=>setUploadName(event.target.value)} disabled={uploadBusy} placeholder="e.g. Monthly sales" style={{display:"block",width:"100%",padding:8}}/>
        </label>:null}
        <section aria-label="Upload a file" style={{padding:16,border:"1px dashed #9aafc1",borderRadius:12,background:"#f7fafc",display:"grid",gap:10}}>
          <label style={{display:"grid",gap:5}}>
            <span style={{fontWeight:700,color:"#20394d"}}>Choose a file</span>
            <small style={{color:"#526779"}}>CSV, JSON or Excel (.xlsx). Studio will check and preview the file automatically.</small>
            <input required={!uploadFile} type="file" accept=".csv,.json,.xlsx" disabled={uploadBusy||previewBusy} onChange={event=>{const file=event.target.files?.[0]??null;uploadAutoStartRef.current=false;setUploadFile(file);if(file&&!uploadName.trim()&&!uploadDatasetId)setUploadName(file.name.replace(/\.[^.]+$/, "").slice(0,120));setUploadWorksheet("");setCsvDelimiter("auto");setUploadWorksheets([]);setUploadPreview(null);setPreserveTextFields([]);setUploadStage("IDLE");setUploadMessage("");}} style={{display:"block",width:"100%",maxWidth:"100%",marginTop:5,padding:10,border:"1px solid #d7e0e8",borderRadius:8,background:"#fff"}}/>
          </label>
          {uploadFile?<p role="status" style={{margin:0,padding:"9px 11px",borderRadius:8,background:"#eaf2f8",color:"#23445e",overflowWrap:"anywhere"}}>Selected file: <strong>{uploadFile.name}</strong>. Your file stays selected while you use Studio.</p>:<p style={{margin:0,fontSize:13,color:"#64798a"}}>Select a file to see its preview here. You can change it before uploading.</p>}
        </section>
        {uploadFile&&!uploadPreview&&previewBusy?<p role="status" aria-live="polite">2. Previewing your data…</p>:null}
        {uploadFile&&(uploadFile.name.toLowerCase().endsWith(".csv")||uploadFile.name.toLowerCase().endsWith(".xlsx"))?<details><summary>Advanced: file format options</summary>
        {uploadFile.name.toLowerCase().endsWith(".csv")?<label>CSV separator
          <select value={csvDelimiter} disabled={uploadBusy||previewBusy} onChange={event=>{setCsvDelimiter(event.target.value as "auto"|"comma"|"semicolon"|"tab");setUploadPreview(null);setPreserveTextFields([]);}} style={{display:"block",padding:8}}>
            <option value="auto">Detect automatically</option><option value="comma">Comma (,)</option><option value="semicolon">Semicolon (;)</option><option value="tab">Tab</option>
          </select>
        </label>:null}
        {uploadFile?.name.toLowerCase().endsWith(".xlsx")?<>
          {uploadWorksheets.length>0?<label style={{display:"grid",gap:5}}>
            <span>Worksheet</span>
            <select value={uploadWorksheet} disabled={uploadBusy||previewBusy} onChange={event=>{setUploadWorksheet(event.target.value);setUploadPreview(null);setPreserveTextFields([]);}} style={{display:"block",width:"100%",maxWidth:"100%",padding:10,border:"1px solid #d7e0e8",borderRadius:8,background:"#fff"}}>
              <option value="">Choose a worksheet</option>{uploadWorksheets.map(name=><option key={name} value={name}>{name}</option>)}
            </select>
          </label>:null}
          <details><summary>Enter a worksheet name manually</summary><label style={{display:"grid",gap:5}}>Worksheet name
            <input value={uploadWorksheet} maxLength={120} disabled={uploadBusy||previewBusy} onChange={event=>{setUploadWorksheet(event.target.value);setUploadPreview(null);setPreserveTextFields([]);}} placeholder="Enter worksheet name" style={{display:"block",width:"100%",maxWidth:"100%",padding:10,border:"1px solid #d7e0e8",borderRadius:8,background:"#fff"}}/>
          </label></details>
        </>:null}
        </details>:null}
        <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
          <button className="studio-button-secondary" type="button" onClick={previewUpload} disabled={!canUpload||!uploadFile||previewBusy||uploadBusy}>{previewBusy?"Checking…":"Refresh preview"}</button>
        </div>
        </fieldset>
        {uploadPreview?<section aria-label="File preview">
          <h3>Preview your data</h3>
          <p><strong>{uploadPreview.rowCount.toLocaleString()}</strong> rows and <strong>{uploadPreview.columns.length}</strong> columns found. Review the sample below; any items to look at are summarised underneath.</p>
          <DashboardDataPreview columns={uploadPreview.columns} rows={uploadPreview.preview} maxColumns={10} maxRows={5} ariaLabel="File preview table" formatCell={(value,column)=>previewCell(value,column.dataType??"")}/>
          {uploadPreview.profile?.uncertainDateFields?.length||uploadPreview.profile?.qualityIssues?.length||uploadPreview.profile?.fields&&Object.entries(uploadPreview.profile.fields).some(([,field])=>(field.missingRate??0)>0)?<section aria-label="Data items to review" role="note" style={{marginTop:12,padding:12,border:"1px solid #e8d7ad",borderRadius:10,background:"#fffaf0",color:"#684d1d",display:"grid",gap:6}}>
            <strong>Items to review</strong>
            {uploadPreview.profile?.uncertainDateFields?.length?<p style={{margin:0}}>Date format needs checking in: {uploadPreview.profile.uncertainDateFields.join(", ")}. Original values have been kept as text.</p>:null}
            {uploadPreview.profile?.qualityIssues?.length?<p style={{margin:0}}>Some values may need attention across {uploadPreview.profile.qualityIssues.length} columns. Original values are preserved.</p>:null}
            {uploadPreview.profile?.fields&&Object.entries(uploadPreview.profile.fields).some(([,field])=>(field.missingRate??0)>0)?<p style={{margin:0}}>Some columns contain empty or missing values; dashboard setup will take these into account.</p>:null}
          </section>:null}
          <details><summary>More about these data checks</summary>
          {uploadPreview.profile?.duplicateResolution?<p role="status">Possible duplicates: {uploadPreview.profile.duplicateResolution.removed} removed, {uploadPreview.profile.duplicateResolution.retained} retained, {uploadPreview.profile.duplicateResolution.unresolved} need review.</p>:null}
          {uploadPreview.profile?.emptyColumns?.length?<p role="note">Empty columns: {uploadPreview.profile.emptyColumns.join(", ")}.</p>:null}
          {uploadPreview.profile?.qualityIssues?.length?<p role="note">We found {uploadPreview.profile.qualityIssues.reduce((total,issue)=>total+(issue.count??0),0)} values to check across {uploadPreview.profile.qualityIssues.length} columns. Original values are preserved.</p>:null}
          <p>Your columns contain: {uploadPreview.columns.filter(column=>column.dataType==="TEXT").length} text, {uploadPreview.columns.filter(column=>column.dataType==="DATE").length} date, {uploadPreview.columns.filter(column=>column.dataType==="NUMBER").length} number, and {uploadPreview.columns.filter(column=>column.dataType==="BOOLEAN").length} yes/no.</p>
          </details>
          <details><summary>Advanced: change a column’s meaning</summary>
          {selectedTemplate!=="SALES"?<fieldset style={{display:"grid",gap:6,padding:10}}><legend>Keep selected columns as text</legend>
          {uploadPreview.columns.map(column=><label key={column.name} style={{display:"flex",alignItems:"center",gap:8}}>
            <input type="checkbox" checked={preserveTextFields.includes(column.name)} disabled={uploadBusy} onChange={event=>{setPreserveTextFields(previous=>event.target.checked?[...previous,column.name]:previous.filter(name=>name!==column.name));}}/>
            {column.name} — {column.dataType}
          </label>)}
          </fieldset>:null}</details>
          {uploadDatasetId?<div style={{marginTop:14,display:"grid",gap:8}}>
            <h3 style={{margin:0}}>3. Confirm existing-data update</h3>
            <p style={{margin:0}}>Review the update details above. Your existing data will remain active until the new version is prepared successfully.</p>
            <button type="submit" className="studio-button-primary" disabled={!canUpload||uploadBusy||previewBusy||!uploadFile||!uploadPreview}>{uploadBusy?"Uploading…":processingUpload?"Preparing data…":uploadStage==="FAILED"?"Retry update":"Confirm and upload update"}</button>
          </div>:uploadStage==="FAILED"?<div style={{marginTop:14,display:"grid",gap:8}}><p role="status">Your file is still selected. Retry when you are ready.</p><button type="submit" className="studio-button-secondary" disabled={!canUpload||uploadBusy||previewBusy||!uploadFile||!uploadPreview}>Retry upload</button></div>:<p role="status" aria-live="polite" style={{marginTop:14}}>Your new data will be added automatically when the preview and data checks are complete.</p>}
        </section>:null}
        {uploadStage!=="IDLE"&&!uploadBusy&&!processingUpload&&!processingConnector?<p role="status" aria-live="polite">Upload status: {uploadStage==="REGISTERING"?"Preparing data":uploadStage==="TRANSFERRING"?"Sending file":uploadStage==="QUEUED"?"Received; preparation is starting":"Upload didn’t finish; your file is still selected so you can try again"}</p>:null}
        {uploadMessage&&!processingUpload&&!processingConnector?<p role="status">{uploadMessage}</p>:null}
      </form>
      </>:null}
      <p style={{marginTop:16}}><a className="studio-button-tertiary" href={"/dashboard/app/workspaces/"+encodeURIComponent(workspaceId)+"/data"}>Manage your data, view versions or restore an earlier version</a></p>
      {dataEntryMethod==='existing'?<section aria-label="Use existing data" style={{marginTop:16,padding:16,border:"1px solid #ccd4de",borderRadius:10}}>
        <h3 style={{margin:0}}>Reuse ready-to-use data</h3>
        <p>Select an already prepared dataset to start this dashboard without uploading a file or changing the dataset.</p>
        {datasetsLoading?<p role="status">Loading ready-to-use data…</p>:null}
        {datasetError?<div role="alert"><p>{datasetError} Previously loaded data has not been deleted.</p><button className="studio-button-secondary" type="button" onClick={()=>setDatasetPoll(value=>value+1)} disabled={datasetsLoading}>Retry loading data</button></div>:null}
        {!datasetsLoading&&!datasetError&&datasets.some(dataset=>dataset.status==="READY"&&(!dataset.dashboardType||dataset.dashboardType===selectedTemplate))?<>
          <label>Ready-to-use data
            <select aria-label="Ready-to-use data for the selected dashboard" value={selectedDataset} onChange={event=>setSelectedDataset(event.target.value)} style={{display:"block",padding:10,margin:"8px 0 12px",maxWidth:"100%"}}>
              {datasets.filter(dataset=>dataset.status==="READY"&&(!dataset.dashboardType||dataset.dashboardType===selectedTemplate)).map(dataset=><option key={dataset.id} value={dataset.id}>{dataset.name}</option>)}
            </select>
          </label>
          <button type="button" className="studio-button-primary" disabled={!canAnalyze||!datasetForReview||datasetForReview.status!=="READY"||!!datasetForReview.dashboardType&&datasetForReview.dashboardType!==selectedTemplate||!datasetForReview.latestVersionId||!!processingUpload||uploadBusy} onClick={()=>{if(datasetForReview?.status==="READY"&&(!datasetForReview.dashboardType||datasetForReview.dashboardType===selectedTemplate)&&datasetForReview.latestVersionId){setReadyUpload({datasetId:datasetForReview.id,versionId:datasetForReview.latestVersionId});setUploadMessage("Opening your selected dashboard with ready-to-use data…");}}}>Continue with this data</button>
        </>:null}
        {!datasetsLoading&&!datasetError&&!datasets.some(dataset=>dataset.status==="READY"&&(!dataset.dashboardType||dataset.dashboardType===selectedTemplate))?<p>No ready-to-use data is available for this dashboard yet.</p>:null}
      </section>:null}

    </>:<div role="status" style={{display:'grid',gap:8}}><p>Choose a business objective in the Create section before adding data.</p><button className="studio-button-tertiary" type="button" onClick={()=>openSection('create')}>Choose objective</button></div>}
    </section>:null}
    {!showSetup&&loading?<section className="av-card" role="status" aria-live="polite"><h2>Opening your dashboard</h2><p>We’re loading its saved metrics and layout.</p></section>:null}
    {!showSetup&&dashboardReadyMessage&&!loading&&!loadError?<p role="status" aria-live="polite" style={{padding:12,background:"#eaf5f0",borderRadius:10}}>{dashboardReadyMessage}</p>:null}
    {message?<div role="status" aria-live="polite"><p>{message}</p>{message!=="Changes saved."&&message!=="Unsaved changes discarded."?<button className="studio-button-secondary" type="button" disabled={saving} onClick={reloadDashboards}>Reload dashboards</button>:null}</div>:null}
    {view&&dashboardMode==='edit'&&(dirtyIds.includes(view.id)||layoutDirty)?<p role="status" aria-live="polite">Unsaved changes to this dashboard. Save changes before leaving Edit mode.</p>:null}
    {!loading&&!loadError&&views.length===0&&!showSetup?<section className="av-card"><h2>No dashboards yet</h2><p>Create your first dashboard to see your business results here.</p><button className="studio-button-primary" type="button" onClick={()=>openSection('create')}>Create my first dashboard</button></section>:null}
    {!showSetup&&views.length>0?<label>Dashboard
      <select value={selected??""} disabled={saving||loading||loadError} onChange={e=>selectDashboard(e.target.value)} style={{display:"block",padding:10,margin:"8px 0 20px"}}>
        {views.map(x=><option value={x.id} key={x.id}>{x.name}</option>)}
      </select>
    </label>:null}
    {!showSetup&&view&&!loadError?<section id="finished-dashboard" tabIndex={-1} aria-label="Your finished dashboard"><div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}><h2>{view.definition.name}</h2><a className="studio-button-primary" href={'/dashboard/app/workspaces/'+encodeURIComponent(workspaceId)+'/views/'+encodeURIComponent(view.id)} style={{fontWeight:700,color:'#1675ef'}}>Open finished dashboard</a></div><DashboardCanvas readOnly={view.canEdit===false} editMode={dashboardMode==='edit'} layoutResetKey={layoutResetKey} onLayoutDirtyChange={updateLayoutDirty} onLayoutSaveReady={registerLayoutSave} key={view.id} workspaceId={workspaceId} viewId={view.id} updatedAt={view.updatedAt} reloadKey={reloadKey} sourceVersionId={datasets.find(d=>d.id===view.datasetId)?.latestVersionId??null} definition={view.definition} onRefreshed={updatedAt=>{if(updatedAt){const next=latestViews.current.map(row=>row.id===view.id?{...row,updatedAt}:row);latestViews.current=next;setViews(next);}setReloadKey(k=>k+1);}} onDefinitionChange={definition=>{markDirty();setViews(rows=>rows.map(row=>row.id===view.id?{...row,definition}:row));}}/></section>:null}
    {!showSetup&&view&&!loadError&&dashboardMode==='edit'?<section aria-label="Dashboard editor" style={{marginTop:22,padding:16,border:"1px solid var(--av-border,#ccd9e5)",borderRadius:12,background:"#fff"}}>
      <label>Dashboard name
        <input value={view.definition.name} maxLength={120} disabled={saving||!canManageDashboard||view.canEdit===false} onChange={e=>updateName(e.target.value)} style={{display:"block",padding:10,minWidth:280,margin:"8px 0 24px"}}/>
      </label>
      {view.definition.template==='SALES'?<p>Sales uses a dedicated performance dashboard. Its specialized visual arrangement is managed separately; this editor lets you rename the dashboard.</p>:<><h2>Widgets</h2>
      <p>Rename, show, hide and reorder widgets. Arrange pages and widget positions in the layout controls alongside the dashboard.</p>
      <ul style={{padding:0,listStyle:"none",display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(240px,1fr))",gap:12}}>
        {[...view.definition.widgets].sort((a,b)=>a.order-b.order).map(widget=><li key={widget.id} style={{border:"1px solid #ccd4de",borderRadius:10,padding:18}}>
          <label>Widget title <input style={{display:"block",width:"100%",margin:"8px 0"}} maxLength={80} disabled={saving||!canManageDashboard||view.canEdit===false} value={widget.title} onChange={e=>renameWidget(widget.id,e.target.value)}/></label><p>{widget.metricKey} · {widget.kind}</p>
          <label><input type="checkbox" checked={widget.visible} disabled={saving||!canManageDashboard||view.canEdit===false} onChange={()=>toggleWidget(widget.id)}/> Visible</label>
          <div style={{display:"flex",gap:8,marginTop:12}}><button className="studio-button-tertiary" type="button" aria-label={`Move ${widget.title} up`} disabled={saving||!canManageDashboard||view.canEdit===false||widget.order===0} onClick={()=>moveWidget(widget.id,-1)}>Up</button><button className="studio-button-tertiary" type="button" aria-label={`Move ${widget.title} down`} disabled={saving||!canManageDashboard||view.canEdit===false||widget.order===view.definition.widgets.length-1} onClick={()=>moveWidget(widget.id,1)}>Down</button></div>
        </li>)}
      </ul></>}
    </section>:null}
  </DashboardSetupFrame>;
}
