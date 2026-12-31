'use client';

type StudioSection='create'|'data'|'view';

type Props={
  activeSection:StudioSection;
  onNavigate:(section:StudioSection)=>void;
  manageDataHref:string;
};

const sections:{id:StudioSection;label:string}[]=[
  {id:'create',label:'Objective'},
  {id:'data',label:'Data'},
  {id:'view',label:'Dashboard'},
];

export default function StudioNavigation({activeSection,onNavigate,manageDataHref}:Props){
  return <div style={{display:'flex',alignItems:'center',gap:16,flexWrap:'wrap',margin:'12px 0 18px'}}>
    <nav aria-label="Studio sections" style={{display:'flex',alignItems:'center',gap:0,flexWrap:'wrap',minWidth:0}}>
      {sections.map(({id,label},index)=><span key={id} style={{display:'inline-flex',alignItems:'center'}}>
        {index>0?<span aria-hidden="true" style={{padding:'0 9px',color:'#9aa9b7',fontSize:12}}>›</span>:null}
        <button
          type="button"
          aria-current={activeSection===id?'step':undefined}
          aria-pressed={activeSection===id}
          onClick={()=>onNavigate(id)}
          style={{
            appearance:'none',
            border:0,
            borderBottom:activeSection===id?'2px solid #174f76':'2px solid transparent',
            borderRadius:0,
            background:'transparent',
            color:activeSection===id?'#174f76':'#526779',
            padding:'8px 2px 7px',
            fontSize:13,
            fontWeight:activeSection===id?700:550,
            lineHeight:1.3,
            whiteSpace:'nowrap',
            cursor:'pointer',
          }}
        >{label}</button>
      </span>)}
    </nav>
    <a className="studio-button-tertiary" href={manageDataHref} style={{marginLeft:'auto',padding:'7px 0',color:'#526779',fontSize:13,fontWeight:600,textDecoration:'none'}}>Manage data</a>
  </div>;
}
