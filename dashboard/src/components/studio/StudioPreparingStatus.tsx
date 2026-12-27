'use client';

import {useEffect,useState} from 'react';

export default function StudioPreparingStatus(){
  const [dots,setDots]=useState(1);

  useEffect(()=>{
    const interval=window.setInterval(()=>setDots(current=>current===3?1:current+1),450);
    return ()=>window.clearInterval(interval);
  },[]);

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
      style={{margin:0,fontSize:22,fontWeight:600,letterSpacing:'.01em'}}
    >
      Automatically cleaning, preparing and validating your data<span aria-hidden="true">{'.'.repeat(dots)}</span>
    </p>
  </main>;
}
