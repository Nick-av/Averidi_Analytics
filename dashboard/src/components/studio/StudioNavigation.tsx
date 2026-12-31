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
  return <div className="studio-navigation">
    <nav aria-label="Studio sections" className="studio-navigation__links">
      {sections.map(({id,label},index)=><span key={id} className="studio-navigation__item">
        {index>0?<span aria-hidden="true" className="studio-navigation__separator">›</span>:null}
        <button
          type="button"
          aria-current={activeSection===id?'step':undefined}
          aria-pressed={activeSection===id}
          onClick={()=>onNavigate(id)}
          className="studio-navigation__button"
        >{label}</button>
      </span>)}
    </nav>
    <a className="studio-button-tertiary studio-navigation__manage" href={manageDataHref} aria-label="Manage workspace data and versions">
      <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <ellipse cx="12" cy="5" rx="8" ry="3"/>
        <path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3"/>
      </svg>
      Workspace data
    </a>
  </div>;
}
