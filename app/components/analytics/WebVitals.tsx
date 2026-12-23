"use client";

import { useReportWebVitals } from "next/web-vitals";

type Metric=Parameters<typeof useReportWebVitals>[0] extends (metric:infer M)=>unknown?M:never;

function reportMetric(metric:Metric){
  fetch("/api/analytics",{
    method:"POST",
    headers:{"content-type":"application/json"},
    body:JSON.stringify({
      event:"WEB_VITAL",
      path:location.pathname,
      metadata:{
        name:metric.name,
        value:metric.value,
        rating:metric.rating,
        id:metric.id,
      },
    }),
    keepalive:true,
  }).catch(()=>{});
}

export default function WebVitals(){
  useReportWebVitals(reportMetric);
  return null;
}
