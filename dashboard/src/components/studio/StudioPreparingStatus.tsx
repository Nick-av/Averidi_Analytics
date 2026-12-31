'use client';

type Props={activity?:string};

export default function StudioPreparingStatus({activity='Processing'}:Props){
  return <main
    aria-busy="true"
    style={{
      position:'fixed',
      inset:0,
      zIndex:2000,
      minHeight:'100vh',
      display:'grid',
      placeItems:'center',
      padding:24,
      background:'#fff',
      color:'#174f76',
    }}
  >
    <p
      role="status"
      aria-live="polite"
      aria-atomic="true"
      style={{margin:0,fontSize:22,fontWeight:600,letterSpacing:'.01em',display:'flex',alignItems:'center',gap:3}}
    >
      {activity}
      <span aria-hidden="true" className="studio-preparing-dots"><span>.</span><span>.</span><span>.</span></span>
    </p>
    <style jsx>{`
      .studio-preparing-dots{display:inline-flex;gap:2px}
      .studio-preparing-dots span{animation:studio-preparing-dot-pulse 1.1s ease-in-out infinite;opacity:.25}
      .studio-preparing-dots span:nth-child(2){animation-delay:.18s}
      .studio-preparing-dots span:nth-child(3){animation-delay:.36s}
      @keyframes studio-preparing-dot-pulse{0%,60%,100%{opacity:.25}30%{opacity:1}}
      @media(prefers-reduced-motion:reduce){.studio-preparing-dots span{animation:none;opacity:1}}
    `}</style>
  </main>;
}
