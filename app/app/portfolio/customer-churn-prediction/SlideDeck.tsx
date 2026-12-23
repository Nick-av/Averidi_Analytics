"use client";

import Image from "next/image";
import {useCallback,useEffect,useState} from "react";
import styles from "./customer-retention.module.css";

const SLIDE_COUNT=14;
const slideSrc=(index:number)=>`/portfolio/customer-retention/slide-${String(index+1).padStart(2,"0")}.png`;

export default function SlideDeck(){
  const [active,setActive]=useState(0);
  const goTo=useCallback((index:number)=>setActive(Math.min(SLIDE_COUNT-1,Math.max(0,index))),[]);
  const previous=useCallback(()=>setActive(index=>Math.max(0,index-1)),[]);
  const next=useCallback(()=>setActive(index=>Math.min(SLIDE_COUNT-1,index+1)),[]);

  useEffect(()=>{
    const onKeyDown=(event:KeyboardEvent)=>{
      if(event.key==="ArrowLeft")previous();
      if(event.key==="ArrowRight")next();
    };
    window.addEventListener("keydown",onKeyDown);
    return()=>window.removeEventListener("keydown",onKeyDown);
  },[next,previous]);

  return <section className={styles.viewer} aria-labelledby="presentation-heading">
    <div className={styles.viewerHead}>
      <div>
        <p className={styles.kicker}>ORIGINAL PROJECT PRESENTATION</p>
        <h2 id="presentation-heading">Complete 14-slide presentation</h2>
      </div>
      <p className={styles.counter} aria-live="polite">Slide {active+1} of {SLIDE_COUNT}</p>
    </div>

    <div className={styles.stage}>
      <Image
        src={slideSrc(active)}
        alt={`AI-Powered Customer Retention System presentation, slide ${active+1} of ${SLIDE_COUNT}`}
        width={1467}
        height={825}
        priority={active===0}
        className={styles.mainSlide}
      />
    </div>

    <div className={styles.controls} aria-label="Presentation controls">
      <button type="button" onClick={previous} disabled={active===0}>← Previous</button>
      <span>Use the arrow keys or slide thumbnails to navigate.</span>
      <button type="button" onClick={next} disabled={active===SLIDE_COUNT-1}>Next →</button>
    </div>

    <div className={styles.thumbnails} aria-label="Presentation slides">
      {Array.from({length:SLIDE_COUNT},(_,index)=><button
        type="button"
        key={index}
        onClick={()=>goTo(index)}
        className={index===active?styles.thumbnailActive:styles.thumbnail}
        aria-label={`Show slide ${index+1}`}
        aria-current={index===active?"true":undefined}
      >
        <Image src={slideSrc(index)} alt={`AI-Powered Customer Retention System presentation thumbnail, slide ${index+1} of ${SLIDE_COUNT}`} width={293} height={165} className={styles.thumbnailImage}/>
        <span>{String(index+1).padStart(2,"0")}</span>
      </button>)}
    </div>
  </section>;
}
