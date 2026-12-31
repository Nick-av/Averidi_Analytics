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
  <style jsx global>{`
   .av-setup-actions{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap}
   .av-setup-panel{box-sizing:border-box;padding:20px;border:1px solid var(--av-border,#d6e1eb);border-radius:12px;margin:16px 0 0;background:var(--av-card,#fff)}
   .av-setup-panel h2{margin:0 0 12px;font-size:1.25rem;line-height:1.35}
   .av-setup-panel h3{margin:18px 0 8px;font-size:1.05rem;line-height:1.4}
   .av-setup-panel p{margin:8px 0;line-height:1.55}
   .av-setup-panel li{margin:8px 0;line-height:1.5}
   .av-setup-panel select{box-sizing:border-box;max-width:100%;min-height:40px;padding:8px 10px;border:1px solid var(--av-border,#d6e1eb);border-radius:8px;background:var(--av-card,#fff);color:inherit;font:inherit}
   .av-setup-panel details{margin-top:16px;padding-top:12px;border-top:1px solid var(--av-border,#d6e1eb)}
   .av-setup-panel__section{margin-top:18px;padding-top:16px;border-top:1px solid var(--av-border,#d6e1eb)}
  `}</style>
 </main>;
}
