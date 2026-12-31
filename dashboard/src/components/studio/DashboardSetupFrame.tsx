import type {ReactNode} from 'react';
import DashboardJourney from './DashboardJourney';
import type {DashboardJourneyStage} from './dashboard-journey-contracts';
type Props={title:string;description:string;objective?:string;journeyStage?:DashboardJourneyStage;actions?:ReactNode;status?:ReactNode;navigation?:ReactNode;className?:string;children:ReactNode};
export default function DashboardSetupFrame({title,description,objective,journeyStage,actions,status,navigation,className='av-page',children}:Props){
 return <main className={`studio-page ${className}`}>
  <header className="studio-header"><div><h1>{title}</h1>{description?<p>{description}</p>:null}</div>{actions}</header>
  {status?<section className="studio-activity" aria-label="Setup progress">{status}</section>:null}
  {navigation}
  {journeyStage?<DashboardJourney stage={journeyStage} objective={objective}/>:null}
  {children}

 </main>;
}
