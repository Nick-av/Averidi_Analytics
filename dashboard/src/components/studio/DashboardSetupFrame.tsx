import type {ReactNode} from 'react';
import DashboardJourney from './DashboardJourney';
import type {DashboardJourneyStage} from './dashboard-journey-contracts';
type Props={title:string;description:string;objective?:string;journeyStage?:DashboardJourneyStage;actions?:ReactNode;status?:ReactNode;navigation?:ReactNode;className?:string;children:ReactNode};
export default function DashboardSetupFrame({title,description,objective,journeyStage,actions,status,navigation,className='av-page',children}:Props){
 return <main className={className} style={{maxWidth:1080,margin:'0 auto',padding:'32px 20px',fontFamily:'system-ui,sans-serif',overflowWrap:'anywhere'}}>
  <header className="av-studio-header" style={{gap:16}}><div><h1>{title}</h1>{description?<p>{description}</p>:null}</div>{actions}</header>
  {status?<section className="av-setup-status" aria-label="Setup progress" style={{margin:'16px 0 20px',padding:'16px 18px',border:'1px solid var(--av-border,#d6e1eb)',borderRadius:12,background:'var(--av-card,#fff)'}}>{status}</section>:null}
  {navigation}
  {journeyStage?<DashboardJourney stage={journeyStage} objective={objective}/>:null}
  {children}
 </main>;
}
