export type PreparationStepStatus='waiting'|'active'|'complete'|'attention';
type Step={status:PreparationStepStatus;detail:string};
type Props={upload?:Step;uploadProgress?:number|null;validation:Step;preparation?:Step;calculation?:Step;generation:Step;activity?:string};
const ACTIVITY_LABELS:Record<string,string>={
 Uploading:'Uploading',
 'Checking your data':'Checking',
 'Preparing data':'Preparing',
 'Calculating metrics':'Calculating',
 'Generating dashboard':'Generating',
};
export default function DashboardPreparationProgress({upload,validation,preparation,calculation,generation,activity}:Props){
 const steps=[['Uploading',upload??{status:'complete' as const,detail:'Your file is ready.'}],['Checking your data',validation],['Preparing data',preparation??{status:'waiting' as const,detail:'Starts after the data checks.'}],['Calculating metrics',calculation??{status:'waiting' as const,detail:'Starts after data preparation.'}],['Generating dashboard',generation]] as const;
 const activeStep=[...steps].reverse().find(([,step])=>step.status==='active');
 const currentActivity=activity?.trim()||(activeStep?ACTIVITY_LABELS[activeStep[0]]:'');
 if(!currentActivity)return null;
 return <>
  <p role="status" aria-live="polite" aria-atomic="true" aria-busy="true" style={{display:'flex',alignItems:'center',gap:3,margin:'12px 0',fontSize:18,fontWeight:600,color:'#174f76'}}>
   {currentActivity}
   <span aria-hidden="true" className="studio-processing-dots"><span>.</span><span>.</span><span>.</span></span>
  </p>
  <style jsx>{`
   .studio-processing-dots{display:inline-flex;gap:2px}
   .studio-processing-dots span{animation:studio-dot-pulse 1.1s ease-in-out infinite;opacity:.25}
   .studio-processing-dots span:nth-child(2){animation-delay:.18s}
   .studio-processing-dots span:nth-child(3){animation-delay:.36s}
   @keyframes studio-dot-pulse{0%,60%,100%{opacity:.25}30%{opacity:1}}
   @media(prefers-reduced-motion:reduce){.studio-processing-dots span{animation:none;opacity:1}}
  `}</style>
 </>;
}
