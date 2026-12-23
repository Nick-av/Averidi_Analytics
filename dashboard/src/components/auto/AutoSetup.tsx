'use client';
import {useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import {dashboardAuthenticatedFetch} from '../../lib/dashboard-authenticated-fetch';

import {useWorkspacePermission} from '../workspace/WorkspacePermissions';

import styles from './AutoDashboard.module.css';

export type AutoSetupCategory='MARKETING'|'FINANCE'|'OPERATIONS';
const COPY:Record<AutoSetupCategory,{title:string;template:'MARKETING'|'FINANCIAL'|'OPERATIONS';intro:string;columns:string}>={
 MARKETING:{title:'Marketing dashboard',template:'MARKETING',intro:'See spend, reach, clicks, conversions and return on ad spend by channel and campaign.',columns:'Date, Channel or Campaign, Spend, Impressions, Clicks, Conversions, Revenue'},
 FINANCE:{title:'Finance dashboard',template:'FINANCIAL',intro:'See revenue, costs, profit and margins over time and by segment, product or region.',columns:'Date, Segment or Category, Revenue (or Sales), Cost of sales, Expenses, Profit'},
 OPERATIONS:{title:'Operations dashboard',template:'OPERATIONS',intro:'See volumes, lead and delivery times, costs and defect rates by supplier, carrier or location.',columns:'Date, Supplier or Location, Quantity, Lead time, Shipping cost, Defect rate'},
};
type Dataset={id:string;name:string;status:string;latestVersionId:string|null;createdAt:string;fileName?:string|null;rowCount?:number|null};

async function json(url:string,init:RequestInit={}){const r=await dashboardAuthenticatedFetch(url,init);const b=await r.json().catch(()=>({}));if(!r.ok)throw Error(b.message??(r.status===402?'An active subscription is required.':r.status===403?'You do not have permission to do this.':`This action could not finish (${r.status}). Try again.`));return b;}

/** Upload or pick data, then create the dashboard in one step. Column recognition happens automatically. */
export default function AutoSetup({workspaceId,category,onExit}:{workspaceId:string;category:AutoSetupCategory;onExit:()=>void}){
 const copy=COPY[category];const router=useRouter();
 const api='/dashboard/app/api/workspaces/'+encodeURIComponent(workspaceId);
 const canUpload=useWorkspacePermission('datasets.write'),canCreate=useWorkspacePermission('views.manage'),canRead=useWorkspacePermission('datasets.read');
 const [datasets,setDatasets]=useState<Dataset[]>([]);const [existing,setExisting]=useState('');
 const [stage,setStage]=useState<'idle'|'creating'>('idle');const [error,setError]=useState('');
 useEffect(()=>{if(!canRead)return;json(api+'/datasets').then(b=>setDatasets((b.datasets as Dataset[]).filter(d=>d.status==='READY'))).catch(()=>{});},[api,canRead]);

 async function createView(datasetId:string,label:string){
  setStage('creating');
  const definition={schemaVersion:1,template:copy.template,templateVersion:1,name:`${label} ${copy.title.toLowerCase()}`.slice(0,120),widgets:[],auto:{engine:'AUTO',category}};
  const body=await json(api+'/views',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({datasetId,definition})});
  router.push(`/workspaces/${encodeURIComponent(workspaceId)}/views/${encodeURIComponent(body.view.id)}`);
 }
 async function useExisting(){
  const dataset=datasets.find(d=>d.id===existing);if(!dataset)return;setError('');
  try{await createView(dataset.id,dataset.name);}catch(e){setStage('idle');setError(e instanceof Error?e.message:'Unable to create the dashboard.');}
 }
 const busy=stage!=='idle';
 return <div className={styles.page}>
  <header className={styles.header}><div>
   <p className={styles.eyebrow}><button type="button" className={styles.backLink} onClick={onExit}>← Dashboard types</button></p>
   <h1>Create a {copy.title.toLowerCase()}</h1>
   <p className={styles.sub}>{copy.intro}</p>
  </div></header>
  {error?<p role="alert" className={styles.alert}>{error}</p>:null}
  <div className={styles.grid}>
   <section className={styles.panel}>
    <h2>Add data in Studio</h2>
    <p className={styles.muted}>Studio is the single place to select your file, preview the rows, choose import options and upload a prepared dataset version. Your {copy.title.toLowerCase()} workflow continues after the dataset is ready.</p>
    <div className={styles.actions}><a className={styles.primary} href={`/dashboard/app/workspaces/${encodeURIComponent(workspaceId)}/studio?section=create&auto=${copy.template}`}>Open Studio to add data</a></div>
    {!canUpload?<p className={styles.muted}>You need permission to add data. Ask a workspace owner.</p>:null}
   </section>
   <section className={styles.panel}>
    <h2>Use data you already added</h2>
    <p className={styles.muted}>Includes files you uploaded and Google Sheets or Shopify data you imported.</p>
    {datasets.length?<><div className={styles.setupFields}><label>Data<select value={existing} disabled={busy} onChange={e=>setExisting(e.target.value)}><option value="">Choose data</option>{datasets.map(d=><option key={d.id} value={d.id}>{d.name}{d.rowCount?` (${d.rowCount.toLocaleString()} rows)`:''}</option>)}</select></label></div>
     <div className={styles.actions}><button type="button" className={styles.primary} disabled={!existing||busy||!canCreate} onClick={()=>void useExisting()}>{stage==='creating'?'Building your dashboard…':'Create dashboard'}</button></div></>
    :<p>No data yet. Upload a file, or <a href={`/dashboard/app/workspaces/${encodeURIComponent(workspaceId)}/connectors`}>connect Google Sheets or Shopify</a>.</p>}
   </section>
  </div>
 </div>;
}
