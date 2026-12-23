import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { serializeJsonLd } from "@/lib/json-ld";
import { presentedServices, serviceCategories } from "@/lib/service-presentation";

const description = "Practical data analytics services for small and mid-sized businesses, including data cleaning, analysis, dashboards, reporting, forecasting and predictive modeling.";

export const metadata = {
  title: "Data Analytics & Business Analytics Services",
  description,
  alternates: { canonical: BRAND.siteUrl + "/services" },
  openGraph: { title: "Data Analytics & Business Analytics Services", description, url: BRAND.siteUrl + "/services", type: "website", siteName: BRAND.name, images: [{ url: BRAND.socialImagePath }] },
  twitter: { card: "summary_large_image", title: "Data Analytics & Business Analytics Services", description, images: [BRAND.socialImagePath] },
};

export default function ServicesPage(){
 const url=BRAND.siteUrl+"/services";
 const collectionSchema={
  "@context":"https://schema.org",
  "@type":"CollectionPage",
  "@id":url+"#page",
  url,
  name:"Data Analytics & Business Analytics Services",
  description,
  isPartOf:{"@id":BRAND.siteUrl+"/#website"},
  about:{"@id":BRAND.siteUrl+"/#organization"},
  mainEntity:{
   "@type":"ItemList",
   itemListElement:presentedServices.map((service,index)=>({
    "@type":"ListItem",
    position:index+1,
    name:service.name,
    url:BRAND.siteUrl+"/services/"+service.slug,
   })),
  },
 };
 return <main className="page-shell services-directory services-page-v3">
  <script type="application/ld+json" dangerouslySetInnerHTML={{__html:serializeJsonLd(collectionSchema)}}/>
  <section className="services-page-hero"><div className="services-page-hero-copy"><p className="eyebrow">SERVICES</p><h1> <em>Understand what your business data can tell you.</em></h1><p className="services-page-lead">Averidi provides practical data analytics and business analytics services for small and mid-sized businesses, covering the path from messy data and exploratory analysis to business reporting, modeling, forecasting, predictive analysis and ongoing analytics.</p><div className="cta-row"><Link className="button" href="#service-catalogue">Explore services ↗</Link><Link className="button secondary" href="/start">Help me choose</Link></div><div className="services-page-meta"><span><b>8</b> core services</span><span><b>$99</b> fixed-price diagnostic</span><span><b>5</b> service areas</span></div></div><div className="services-page-hero-art" aria-label="From business data to analysis and useful output"><div className="hero-art-grid"><div className="hero-art-node"><small>YOUR DATA</small><strong>Files &amp; exports</strong><i>Excel · CSV · Sheets</i></div><div className="hero-art-arrow">→</div><div className="hero-art-node accent"><small>OUR WORK</small><strong>Analysis</strong><i>Clean · Explore · Model</i></div><div className="hero-art-arrow">→</div><div className="hero-art-node"><small>YOUR OUTPUT</small><strong>Useful information</strong><i>Report · Dashboard · Forecast</i></div></div><div className="hero-art-chart"><span>PERFORMANCE</span><div className="hero-chart-bars">{[28,42,36,58,51,72,65,86].map((h,i)=><i key={i} style={{height:h+"%"}}/>)}</div></div></div></section>

  <section className="analyst-services-callout"><div><p className="eyebrow">SELF-SERVICE · MONTHLY SUBSCRIPTION</p><h2>Prefer an autonomous analytics option?</h2><p>Averidi Analyst is the autonomous option: upload supported business data, ask questions in business language, and get evidence-backed analysis without ordering a human-delivered project.</p></div><div><Link className="button" href="/services/averidi-analyst">Explore Averidi Analyst ↗</Link><small>No other Averidi service required.</small></div></section>

  <section className="services-business-problems"><div className="services-section-intro"><p className="eyebrow">START WITH THE BUSINESS PROBLEM</p><h2>You do not need to know the technical service name.</h2><p>In many cases, our customers don&apos;t have data analysis technical knowledge to clearly define what they need technically. However, every business person knows their business needs or problems. Start by explaining what you need done, your business problem or what you are trying to understand. The service can then follow the data, question and output you need.</p></div><div className="problem-service-grid">{[
   ["01","My data needs work","Clean, prepare, consolidate, explore or visualize the data."],
   ["02","I need to understand performance","Analyze KPIs, sales, customers or marketing."],
   ["03","I need clearer reporting","Create a report, dashboard or repeatable reporting workflow."],
   ["04","I need a view of the future","Use forecasting or predictive modeling."],
   ["05","I need ongoing visibility","Review performance and agreed KPIs every month."]
  ].map(([n,t,d])=><a href="#service-catalogue" className="problem-service-card" key={n}><span>{n}</span><h3>{t}</h3><p>{d}</p><b>Explore below ↓</b></a>)}</div></section>

  <section className="services-architecture"><div className="services-section-intro compact"><p className="eyebrow">THE FULL ANALYTICAL PATH</p><h2>Five broad service areas.</h2></div><div className="architecture-flow">{serviceCategories.map((c,i)=><div className="architecture-step" key={c.name}><span>{c.number}</span><strong>{c.name}</strong><small>{["Prepare","Understand","Communicate","Look ahead","Continue"][i]}</small></div>)}</div></section>

  <section className="services-catalogue" id="service-catalogue"><div className="services-section-intro catalogue-intro"><p className="eyebrow">8 CORE SERVICES</p><h2>Select a service based on your needs.</h2><p>Our five broader service areas keep related capabilities and services together. Every standard service has a defined scope. Based on the available data and your business needs, you can select a service or combination of services suited to the business question you need to answer. Our main goal is to help you find solutions from your data.</p></div>
   {serviceCategories.map(category=>{const items=presentedServices.filter(s=>s.category===category.name);return <section className="service-category-block" key={category.name}><div className="service-category-intro"><div className="category-number">{category.number}</div><div><p className="eyebrow">{category.name}</p><h3>{category.title}</h3><p>{category.description}</p></div></div><div className={"service-value-list "+(items.length===1?"single":"")}>{items.map(service=>{const serviceNumber=presentedServices.findIndex(item=>item.slug===service.slug)+1;return <article className="service-value-card" key={service.slug}><div className="service-value-top"><div><span className="service-number">{String(serviceNumber).padStart(2,"0")}</span><h4>{service.name}</h4></div></div><div className="service-value-question"><span>THE BUSINESS QUESTION</span><strong>{service.question}</strong></div><div className="service-value-columns"><div><span className="value-label">WHY IT MATTERS</span><p>{service.why}</p></div><div><span className="value-label">CAPABILITIES</span><ul>{service.capabilities.slice(0,5).map(x=><li key={x}>{x}</li>)}</ul></div><div><span className="value-label">WHAT YOU RECEIVE</span><ul>{service.receive.map(x=><li key={x}>{x}</li>)}</ul></div></div>{service.options&&<section className="service-options" aria-label={service.name+" options"}><div className="service-options-heading"><span className="value-label">SERVICE OPTIONS</span><p>Choose the option that best matches the business need. Full scope and pricing are available on the service page.</p></div><div className="service-options-grid">{service.options.map((o,i)=><div className="service-option" key={o.name}><span>{String(i+1).padStart(2,"0")}</span><div><strong>{o.name}</strong><p>{o.note}</p></div></div>)}</div></section>}<div className="service-value-footer"><Link href={"/services/"+service.slug}>View full service ↗</Link></div></article>})}</div></section>})}
  </section>

  <section className="services-check-section"><div className="services-check-main"><p className="eyebrow">STARTING POINT · $99</p><h2>Not sure what your data can tell you?</h2><p>The Data &amp; Business Check reviews the available data, connects it to your business question and identifies useful analytical next steps.</p><div className="check-points"><span>01 · Data structure</span><span>02 · Quality observations</span><span>03 · Business questions</span><span>04 · Next steps</span></div><Link className="button" href="/order/data-business-check">Start the $99 Check ↗</Link></div><aside className="services-check-side"><small>WHAT YOU GET</small><strong>Understand what your data can support.</strong><ul><li>Data and structure observations</li><li>Important findings</li><li>Business-question assessment</li><li>Recommended next analytical steps</li></ul><span>One week from order placement · Data can be attached now or later</span></aside></section>

  <section className="services-decision-section"><div className="services-section-intro compact"><p className="eyebrow">QUICK DECISION GUIDE</p><h2>If your situation sounds like this, start here.</h2></div><div className="decision-table">{[
   ["I have messy data or want EDA","Data Cleaning & Exploration","$199","data-cleaning-exploration"],
   ["I want to understand business performance","Business Performance Analysis","$249","business-performance-analysis"],
   ["I need a management report","Dashboards & Reporting","$299","dashboards-reporting"],
   ["I need a business dashboard","Dashboards & Reporting","$499","dashboards-reporting"],
   ["I repeat the same report","Reporting Automation","$799","reporting-automation"],
   ["I need a forward-looking plan","Forecasting & Planning","$599","forecasting-planning"],
   ["I want to predict a defined outcome","Predictive Modeling","$899","predictive-modeling"],
   ["I want regular analytical support","Monthly Analytics","$399 / month","monthly-analytics"]
  ].map(([s,n,p,slug])=><div key={s}><span>{s}</span><strong>{n}</strong><b>{p}</b><Link href={"/services/"+slug}>View ↗</Link></div>)}</div></section>

  <section className="services-final-panel"><div><p className="eyebrow">READY WHEN YOU ARE</p><h2>Have a business problem? Start with the question. We will work from there.</h2><p>Explore a service, use the Service Finder, or begin with the $99 Data &amp; Business Check.</p></div><div className="cta-row"><Link className="button" href="/start">Help me choose ↗</Link><Link className="button secondary" href="/order/data-business-check">Start with $99</Link></div></section>
 </main>
}