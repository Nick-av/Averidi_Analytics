'use client';

import StudioIcon from './StudioIcon';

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
          onClick={()=>onNavigate(id)}
          className="studio-navigation__button"
        >{label}</button>
      </span>)}
    </nav>
    <a className="studio-button-tertiary studio-navigation__manage" href={manageDataHref} aria-label="Manage workspace data and versions">
      <StudioIcon name="database" size={16}/>
      Workspace data
    </a>
  </div>;
}
