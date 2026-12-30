'use client';

type StudioSection='create'|'data'|'view';

type Props={
  activeSection:StudioSection;
  onNavigate:(section:StudioSection)=>void;
  manageDataHref:string;
};

const sections:{id:StudioSection;label:string}[]=[
  {id:'create',label:'Choose objective'},
  {id:'data',label:'Add data'},
  {id:'view',label:'View dashboard'},
];

export default function StudioNavigation({activeSection,onNavigate,manageDataHref}:Props){
  return <div style={{display:'flex',alignItems:'center',gap:12,flexWrap:'wrap',margin:'18px 0 22px'}}>
    <nav aria-label="Studio navigation" style={{display:'flex',gap:8,flexWrap:'wrap'}}>
      {sections.map(({id,label})=><button key={id} type="button" aria-pressed={activeSection===id} onClick={()=>onNavigate(id)} style={{padding:'11px 18px',borderRadius:9,border:'1px solid #174f76',background:activeSection===id?'#174f76':'#fff',color:activeSection===id?'#fff':'#174f76',fontWeight:700}}>{label}</button>)}
    </nav>
    <a href={manageDataHref} style={{marginLeft:'auto',padding:'9px 12px',color:'#174f76',fontWeight:600,textDecoration:'none'}}>Manage data</a>
  </div>;
}
