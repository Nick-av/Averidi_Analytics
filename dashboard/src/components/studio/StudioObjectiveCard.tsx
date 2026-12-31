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
  >
    <span aria-hidden="true" className="studio-objective-card__icon">
      <StudioIcon name={objectiveIcons[objective]}/>
    </span>
    <span className="studio-objective-card__content">
      <strong>{title}</strong>
      {selected?<span aria-hidden="true" className="studio-objective-card__selected">Selected</span>:null}
    </span>
  </button>;
}
