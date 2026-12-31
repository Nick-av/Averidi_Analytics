import type {ReactNode} from 'react';

type Props={
 dashboardHref:string;
 onExit:()=>void;
 exitDisabled?:boolean;
};

export default function StudioHeaderActions({dashboardHref,onExit,exitDisabled=false}:Props){
 return <div className="av-setup-actions">
  <a href={dashboardHref}>My dashboards</a>
  <button type="button" onClick={onExit} disabled={exitDisabled}>Choose a different objective</button>
 </div>;
}
