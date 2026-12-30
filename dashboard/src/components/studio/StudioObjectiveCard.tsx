'use client';

import type {ReactNode} from 'react';
import type {DashboardTemplateKey} from '../../engines/generation/dashboard-templates';
type StudioObjectiveKey=Extract<DashboardTemplateKey,'SALES'|'MARKETING'|'FINANCIAL'|'OPERATIONS'>;

type Props={
  objective:StudioObjectiveKey;
  title:string;
  selected:boolean;
  disabled?:boolean;
  onSelect:()=>void;
};

const iconPaths:Record<StudioObjectiveKey,ReactNode>={
  SALES:<><path d="M4 19V5"/><path d="M4 19h17"/><path d="m7 14 4-4 3 2 5-6"/><path d="M16 6h3v3"/></>,
  MARKETING:<><path d="m3 11 18-7-5 17-4-7-9-3Z"/><path d="m12 14 4-4"/><path d="M7 15 5 19"/></>,
  FINANCIAL:<><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 9h.01M17 15h.01"/><circle cx="12" cy="12" r="3"/><path d="M3 9h2M19 15h2"/></>,
  OPERATIONS:<><rect x="3" y="4" width="7" height="6" rx="1"/><rect x="14" y="14" width="7" height="6" rx="1"/><path d="M10 7h3a2 2 0 0 1 2 2v5M12 17h2"/><path d="m12 14 3 3-3 3"/></>,
};

export default function StudioObjectiveCard({objective,title,selected,disabled=false,onSelect}:Props){
  return <button
    type="button"
    aria-pressed={selected}
    disabled={disabled}
    onClick={onSelect}
    style={{
      display:'flex',
      alignItems:'center',
      gap:14,
      minHeight:88,
      padding:'16px',
      textAlign:'left',
      border:selected?'2px solid #174f76':'1px solid #ccd4de',
      borderRadius:10,
      background:selected?'#eef5fc':'#fff',
      color:'inherit',
      cursor:disabled?'not-allowed':'pointer',
      opacity:disabled?0.65:1,
      font: 'inherit',
    }}
  >
    <span aria-hidden="true" style={{display:'grid',placeItems:'center',flex:'0 0 42px',width:42,height:42,borderRadius:10,background:selected?'#dcebf8':'#f0f4f7',color:'#174f76'}}>
      <svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{iconPaths[objective]}</svg>
    </span>
    <span style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,flex:1,minWidth:0}}>
      <strong>{title}</strong>
      {selected?<span aria-hidden="true" style={{fontSize:12,color:'#174f76',fontWeight:700}}>Selected</span>:null}
    </span>
  </button>;
}
