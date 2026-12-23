import Image from "next/image";
import Link from "next/link";
import {publishedPortfolioItems} from "@/lib/published-portfolio";
import {parsePortfolioCaseStudy,portfolioContent} from "@/lib/portfolio-content";
import {BRAND} from "@/lib/brand";
import {serializeJsonLd} from "@/lib/json-ld";
import styles from "./portfolio-card.module.css";

const portfolioDescription="Example projects in business analysis, dashboards, customer analysis, forecasting and predictive modeling.";

export const metadata={
  title:"Example Work — Business Data & Analytics",
  description:portfolioDescription,
  alternates:{canonical:BRAND.siteUrl+"/portfolio"},
  openGraph:{title:"Example Work — Business Data & Analytics",description:portfolioDescription,url:BRAND.siteUrl+"/portfolio",type:"website",siteName:BRAND.name,images:[{url:BRAND.socialImagePath}]},
  twitter:{card:"summary_large_image",title:"Example Work — Business Data & Analytics",description:"Business analytics example projects and reporting examples.",images:[BRAND.socialImagePath]}
};

type MiniChartData={
  type?:string;
  title?:string;
  data?:readonly number[];
  actual?:readonly (number|null)[];
  forecast?:readonly (number|null)[];
};

function chartValues(chart:MiniChartData){
  if(chart.type==="forecast"){
    return [...(chart.actual||[]),...(chart.forecast||[])].filter((v):v is number=>typeof v==="number");
  }
  return (chart.data||[]).filter((v):v is number=>typeof v==="number");
}

function MiniChart({chart}:{chart:MiniChartData}){
  const values=chartValues(chart);
  if(!values.length)return <div className="portfolio-mini-empty">ANALYSIS PREVIEW</div>;
  const max=Math.max(...values,1);
  const min=Math.min(...values);
  const range=Math.max(max-min,1);
  const points=values.map((v,i)=>{
    const x=4+(i/Math.max(values.length-1,1))*92;
    const y=88-((v-min)/range)*70;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  if(chart.type==="line"||chart.type==="forecast"){
    const actualCount=chart.type==="forecast"?(chart.actual||[]).filter((v):v is number=>typeof v==="number").length:values.length;
    const splitX=chart.type==="forecast"&&values.length>1?4+((actualCount-1)/Math.max(values.length-1,1))*92:null;
    return <div className={"portfolio-mini-chart portfolio-mini-"+chart.type}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <polyline points={points}/>
        {splitX!==null&&<line x1={splitX} x2={splitX} y1="12" y2="90" className="portfolio-forecast-divider"/>}
      </svg>
      {chart.type==="forecast"&&<span className="portfolio-chart-key"><i/> Historical <b/> Forecast</span>}
    </div>;
  }
  const bars=values.slice(0,6);
  return <div className="portfolio-mini-chart portfolio-mini-bars" aria-hidden="true">
    {bars.map((v,i)=><i key={i} style={{height:`${Math.max(12,(v/max)*82)}%`}}/>)}
  </div>;
}

function getScale(c:ReturnType<typeof parsePortfolioCaseStudy>){
  const profile=c.dataProfile;
  return [profile.records,"customers" in profile?profile.customers:undefined,c.meta.period].filter(Boolean).slice(0,3);
}

function getCapabilities(c:ReturnType<typeof parsePortfolioCaseStudy>){
  return c.deliverables.slice(0,3).join(" · ");
}

export default async function Portfolio(){
  const items=await publishedPortfolioItems();
  const url=BRAND.siteUrl+"/portfolio";
  const itemList=[
    ...items.map((item)=>({name:item.title,url:BRAND.siteUrl+"/portfolio/"+item.slug})),
    {name:"AI-Powered Customer Retention System for Company A",url:BRAND.siteUrl+"/portfolio/customer-churn-prediction"},
  ];
  const collectionSchema={
    "@context":"https://schema.org",
    "@type":"CollectionPage",
    "@id":url+"#page",
    url,
    name:"Example Work — Business Data & Analytics",
    description:portfolioDescription,
    isPartOf:{"@id":BRAND.siteUrl+"/#website"},
    about:{"@id":BRAND.siteUrl+"/#organization"},
    mainEntity:{
      "@type":"ItemList",
      itemListElement:itemList.map((item,index)=>({
        "@type":"ListItem",
        position:index+1,
        name:item.name,
        url:item.url,
      })),
    },
  };
  return <main className="page-shell portfolio-directory">
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:serializeJsonLd(collectionSchema)}}/>
    <section className="directory-hero">
      <div>
        <p className="eyebrow">EXAMPLE WORK · BUSINESS DATA & ANALYTICS</p>
        <h1>See how business questions become analytical outputs.</h1>
        <p className="directory-lead">Explore example projects covering business questions, analytical methods, validation, findings, and practical decisions.</p>
      </div>
      <div className="directory-facts">
        <span><b>Questions</b> first</span>
        <span><b>Data</b> connected to the question</span>
        <span><b>Findings</b> made explicit</span>
      </div>
    </section>

    <section className="portfolio-note">
      <b>About these examples</b>
      <p>Explore business analytics work covering ecommerce sales, customer analysis and sales forecasting. The customer-retention presentation is reproduced from a supplied project presentation; its reported results and projections are not independently verified. Explore the analytical approach, findings, checks, limitations and decision use.</p>
      <div className="about-trust-links"><Link className="text-link" href="/methodology">Review the analytical methodology ↗</Link><Link className="text-link" href="/privacy">How project data is handled ↗</Link><Link className="text-link" href="/terms">Service terms ↗</Link></div>
    </section>

    <section className="portfolio-grid">
      {items.map((x,i)=>{
        const fallback=portfolioContent.find((item)=>item.slug===x.slug)?.caseStudy;
        const c=parsePortfolioCaseStudy(x.caseStudy,fallback??portfolioContent[0].caseStudy);
        const chart=c.charts[0] as MiniChartData;
        const scale=getScale(c);
        return <Link className={"portfolio-card portfolio-card-v2 portfolio-card-"+x.slug} href={"/portfolio/"+x.slug} key={x.id}>
          <div className="portfolio-visual">
            {x.slug==="ecommerce-sales-dashboard" ? (
              <Image
                src="/portfolio/ecommerce-sales-dashboard-card.svg"
                alt="E-commerce sales dashboard with revenue, order, customer, category and channel performance views"
                width={1200}
                height={760}
                sizes="(max-width: 760px) 100vw, 50vw"
                style={{width:"100%",height:"auto",display:"block",borderRadius:"14px"}}
              />
            ) : (
              <>
                <div className="portfolio-visual-top"><span>0{i+1}</span><b>SAMPLE PROJECT</b></div>
                <div className="portfolio-mini-meta"><span>{c.meta.region}</span><span>{c.meta.currency}</span></div>
                <MiniChart chart={chart}/>
                {chart?.title&&<div className="portfolio-chart-title">{chart.title}</div>}
              </>
            )}
          </div>
          <div className="portfolio-card-body">
            <span className="service-category">{x.category}</span>
            <h2>{x.title}</h2>
            <p>{x.description}</p>
            <div className="portfolio-card-scale">{scale.map((value,index)=><span key={index}>{value}</span>)}</div>
            <div className="portfolio-card-kpis">{c.kpis.slice(0,3).map(k=><div key={k.label}><small>{k.label}</small><strong>{k.value}</strong></div>)}</div>
            <div className="portfolio-card-capabilities"><small>WHAT THIS DEMONSTRATES</small><p>{getCapabilities(c)}</p></div>
            {c.findings[0]&&<div className="portfolio-card-finding"><small>KEY FINDING</small><p>{c.findings[0].text}</p></div>}
            <div className="portfolio-card-deliverables"><small>DELIVERABLES</small><div>{c.deliverables.slice(0,3).map(item=><span key={item}>{item}</span>)}</div></div>
            <span className="work-link">View full analysis ↗</span>
          </div>
        </Link>;
      })}

      <Link className="portfolio-card portfolio-card-v2 portfolio-card-customer-churn-prediction" href="/portfolio/customer-churn-prediction">
        <div className="portfolio-visual">
          <div className="portfolio-visual-top"><span>04</span><b>PROJECT PRESENTATION</b></div>
          <div className="portfolio-mini-meta"><span>Customer retention</span><span>14 slides</span></div>
          <div className={styles.coverFrame}>
            <Image
              src="/portfolio/customer-retention/slide-01.png"
              alt="Cover of the AI-Powered Customer Retention System for Company A presentation"
              width={1467}
              height={825}
              sizes="(max-width: 760px) 100vw, 50vw"
              className={styles.coverImage}
            />
          </div>
          <div className="portfolio-chart-title">Churn risk and retention workflow</div>
        </div>
        <div className="portfolio-card-body">
          <span className="service-category">Advanced Analytics</span>
          <h2>AI-Powered Customer Retention System for Company A</h2>
          <p>A complete presentation covering churn analysis, XGBoost modeling, evaluation, explainability and a proposed customer-retention workflow.</p>
          <div className="portfolio-card-scale"><span>100,000 customers described</span><span>15,000-customer test set</span><span>XGBoost</span></div>
          <div className="portfolio-card-kpis">
            <div><small>Reported ROC-AUC</small><strong>0.695</strong></div>
            <div><small>Reported Recall</small><strong>91.4%</strong></div>
            <div><small>Reported Precision</small><strong>55.2%</strong></div>
          </div>
          <div className="portfolio-card-capabilities"><small>WHAT THIS DEMONSTRATES</small><p>Predictive modeling · Model evaluation · Explainability</p></div>
          <div className="portfolio-card-finding"><small>PRESENTATION CONTEXT</small><p>Reported figures and projected business impact are reproduced from the supplied presentation and are not independently verified.</p></div>
          <div className="portfolio-card-deliverables"><small>DELIVERABLE</small><div><span>14-slide presentation</span><span>Model evaluation</span><span>Retention proposal</span></div></div>
          <span className="work-link">View presentation ↗</span>
        </div>
      </Link>
    </section>

    <section className="directory-cta">
      <div><p className="eyebrow">WANT TO APPLY THIS?</p><h2>Bring the question and the data. Build the analysis around them.</h2></div>
      <div className="cta-row"><Link className="button" href="/services">Explore services</Link><Link className="button secondary" href="/contact">Start a conversation</Link></div>
    </section>
  </main>;
}
