'use client';

import type {DashboardTemplateKey} from '../../engines/generation/dashboard-templates';
import StudioIcon,{type StudioIconName} from './StudioIcon';
type StudioObjectiveKey=Extract<DashboardTemplateKey,'SALES'|'MARKETING'|'FINANCIAL'|'OPERATIONS'>;

type Props={
  objective:StudioObjectiveKey;
  title:string;
  selected:boolean;
  disabled?:boolean;
  onSelect:()=>void;
};

const objectiveIcons:Record<StudioObjectiveKey,StudioIconName>={
  SALES:'sales',
  MARKETING:'marketing',
  FINANCIAL:'finance',
  OPERATIONS:'operations',
};

export default function StudioObjectiveCard({objective,title,selected,disabled=false,onSelect}:Props){
  return <button
    type="button"
    className="studio-objective-card"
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
      <StudioIcon name={objectiveIcons[objective]}/>
    </span>
    <span style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,flex:1,minWidth:0}}>
      <strong>{title}</strong>
      {selected?<span aria-hidden="true" style={{fontSize:12,color:'#174f76',fontWeight:700}}>Selected</span>:null}
    </span>
  </button>;
}
