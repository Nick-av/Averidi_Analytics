import Image from "next/image";
import Link from "next/link";
import HomepageServiceFinder from "@/components/HomepageServiceFinder";
import {BRAND, BRAND_TITLE} from "@/lib/brand";
import {serializeJsonLd} from "@/lib/json-ld";
import type {Metadata} from "next";
import {presentedServices} from "@/lib/service-presentation";
import {servicePriceLabel} from "@/lib/service-pricing";

export const metadata: Metadata = {
  title: BRAND_TITLE,
  description: BRAND.description,
  alternates: { canonical: BRAND.siteUrl },
};

const categories=[
  ["Data Services","Check, clean, prepare explore and visualize the business data you already have.","/services/data-cleaning-exploration","DATA","01"],
  ["Business Analysis","Understand KPIs, sales, marketing and customer performance.","/services/business-performance-analysis","ANALYZE","02"],
  ["Reporting & Dashboards","Turn analysis into clear reports, dashboards and recurring reporting.","/services/dashboards-reporting","REPORT","03"],
  ["Advanced Analytics","Use forecasting, business modeling, scenario analysis and predictive methods when the data supports them.","/services/forecasting-planning","FORECAST","04"],
  ["Ongoing Analytics","Keep performance reporting useful with recurring monthly analysis.","/services/monthly-analytics","ONGOING","05"]
];

const categoryImages: Record<string,{src:string;alt:string;width:number;height:number}> = {
  DATA:{src:"/homepage/service-visuals/data-services.webp",alt:"Data sources flowing into a clean structured dataset",width:379,height:391},
  ANALYZE:{src:"/homepage/service-visuals/business-analysis.webp",alt:"Business performance trend with rising bars and line",width:383,height:391},
  REPORT:{src:"/homepage/service-visuals/reporting-dashboards.webp",alt:"Dashboard with charts and performance breakdowns",width:383,height:391},
  FORECAST:{src:"/homepage/service-visuals/advanced-analytics.webp",alt:"Historical trend transitioning into a forecast range",width:383,height:391},
  ONGOING:{src:"/homepage/service-visuals/ongoing-analytics.webp",alt:"Recurring monthly analytics reports",width:384,height:391},
};

const problems=[
  ["Reporting takes too long","01"],["Data is spread across spreadsheets or systems","02"],["KPIs are unclear or difficult to track","03"],["Sales performance is hard to explain","04"],
  ["Customer behavior is difficult to understand","05"],["Marketing results are hard to compare","06"],["Future sales or demand are difficult to estimate","07"],["The same reports have to be rebuilt repeatedly","08"]
];

const dataTypes=["Excel","CSV","Google Sheets","Shopify","CRM exports","Sales data","Customer data","Marketing data","Operational data","Multiple datasets"];

const faqs=[
  ["Who is Averidi for?","Averidi is designed for small and mid-sized businesses that already have business data and want clearer analysis, modeling, reporting, dashboards, forecasting and predictive modeling or reporting automation."],
  ["What data can I provide?","Common inputs include Excel and CSV files, Google Sheets exports, Shopify exports, CRM exports, sales data, customer data, marketing data, operational data and multiple datasets."],
  ["Do I need to know which service I need?","No. You can describe what you are trying to understand and what data you have. The Data & Business Check is also available when the right analysis is not yet clear."],
  ["How much does it cost?","Averidi publishes fixed prices for defined standard scopes. The Data & Business Check is $99. If your requirement does not fit a standard scope, we discuss it before work begins and provide a separate custom quote."],
  ["How does ordering work?","Select a service, add a description of what you want to understand, and place the order. You can attach data during ordering if it is ready or upload it later from the order workspace. Payment options such as cards and PayPal are available."],
  ["What happens after I pay?","Averidi reviews the order, its scope and available data first. If clarification is needed, we contact you before work begins. When the project is ready to start, you receive a commencement notification and the confirmed deadline is shown in your workspace."],
  ["How long does a service take?","Standard one-time services use a one-week delivery deadline from order placement."],
  ["Can I send more data after ordering?","Yes. Additional files can be added through the order workspace and order chat when needed for the project."],
  ["Can you work with data from more than one source?","Yes. Multiple compatible datasets can be reviewed, prepared or consolidated based on the analysis required."],
  ["Do you provide dashboards and forecasts?","Yes. Our services include business dashboards, business modeling and scenario analysis, sales and demand forecasting, predictive modeling and reporting automation."],
  ["Is there an ongoing service?","Yes. Monthly Analytics is available as a recurring service for businesses that want continuing performance analysis and reporting."]
];

function TrendChart({forecast=false}:{forecast?:boolean}) {
  return <svg className="trend-svg" viewBox="0 0 560 220" role="img" aria-label={forecast?"Illustrative historical and forecast trend":"Illustrative business performance trend"}>
    <g className="chart-grid"><path d="M0 40H560M0 90H560M0 140H560M0 190H560"/><path d="M70 0V220M180 0V220M290 0V220M400 0V220M510 0V220"/></g>
    <path className="trend-area" d="M0 170 L70 154 L140 161 L210 126 L280 137 L350 93 L420 103 L490 58 L560 72 L560 220 L0 220 Z"/>
    <path className="trend-line" d="M0 170 L70 154 L140 161 L210 126 L280 137 L350 93 L420 103 L490 58 L560 72"/>
    {forecast&&<path className="forecast-line" d="M350 93 L420 103 L490 58 L560 72"/>}
    <circle cx="490" cy="58" r="5" className="trend-point"/><circle cx="560" cy="72" r="5" className="trend-point"/>
  </svg>
}

export default async function Home(){
  const homepageSchema={"@context":"https://schema.org","@type":"WebSite","name":BRAND.name,"description":BRAND.description,"url":BRAND.siteUrl};
  const faqSchema={"@context":"https://schema.org","@type":"FAQPage","mainEntity":faqs.map(([q,a])=>({"@type":"Question","name":q,"acceptedAnswer":{"@type":"Answer","text":a}}))};
  return <main>
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:serializeJsonLd(homepageSchema)}} />
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:serializeJsonLd(faqSchema)}} />
    <section className="hero hero-v3">
      <div className="hero-grid">
        <div className="hero-copy-column">
          <p className="eyebrow">AVERIDI · BUSINESS DATA & ANALYTICS</p>
          <h1>Turn your business data into <em>clearer business decisions.</em></h1>
          <p className="hero-copy">Averidi helps small and mid-sized businesses understand performance and make clearer decisions using the data they already have. We turn business data into useful information through analysis, modeling, reports, dashboards and forecasts.</p>
          <div className="cta-row">
            <Link className="button" href="/services">Explore Services <span>↗</span></Link>
            <Link className="button secondary" href="/order/data-business-check">Start the $99 Data Check <span>↗</span></Link>
          </div>
          <div className="hero-facts"><span><b>$99</b> fixed-price diagnostic</span><span>Worldwide remote delivery</span><span>Use data you already have</span></div>
        </div>
        <div className="hero-dashboard" aria-label="Illustrative business analytics dashboard">
          <div className="dashboard-top"><div><span className="tiny-label">BUSINESS PERFORMANCE</span><strong>Overview</strong></div><span className="live-dot">ILLUSTRATIVE</span></div>
          <div className="kpi-strip">
            <div><span>Revenue</span><strong>$184.6K</strong><small>↗ 18.4%</small></div>
            <div><span>Orders</span><strong>2,481</strong><small>↗ 11.2%</small></div>
            <div><span>Customers</span><strong>1,842</strong><small>↗ 8.7%</small></div>
          </div>
          <div className="dashboard-chart"><div className="chart-title"><span>Revenue trend</span><small>Last 8 periods</small></div><TrendChart/></div>
          <div className="dashboard-bottom"><span><i className="legend-dot"/>Revenue</span><span>↑ Growing trend</span><strong>+18.4%</strong></div>
        </div>
      </div>
    </section>

    <section className="section problem-section visual-section" aria-labelledby="problems-heading">
      <div className="section-heading split-heading"><div><p className="eyebrow">WHEN THE DATA IS THERE, BUT THE ANSWER ISN&apos;T</p><h2 id="problems-heading">The data isn&apos;t usually the problem. <em>Knowing what it means is.</em></h2></div><p>We start with the business question, then work backwards to the data and analysis needed to answer it.</p></div>
      <div className="problem-grid">{problems.map(([item,num])=><div className="problem" key={item}><span>{num}</span><div><strong>{item}</strong><i className="problem-mark">+</i></div></div>)}</div>
    </section>

    <section className="section flow-section" aria-labelledby="flow-heading">
      <div className="section-heading"><p className="eyebrow">FROM DATA TO DECISION</p><h2 id="flow-heading">We turn business data into information you can use.</h2></div>
      <div className="data-flow">
        <div className="flow-node"><span className="flow-index">01</span><div className="flow-icon source-icon"><i/><i/><i/></div><strong>Your data</strong><small>Excel · CSV · CRM · Shopify</small></div>
        <div className="flow-connector"><i/><i/><i/></div>
        <div className="flow-node"><span className="flow-index">02</span><div className="flow-icon analysis-icon"><i/><i/><i/><i/></div><strong>Analysis &amp; modeling</strong><small>KPIs · trends · models</small></div>
        <div className="flow-connector"><i/><i/><i/></div>
        <div className="flow-node"><span className="flow-index">03</span><div className="flow-icon output-icon"><b/><b/><b/></div><strong>Business output</strong><small>Reports · dashboards · forecasts</small></div>
      </div>
    </section>

    <section className="section services-section" aria-labelledby="services-categories-heading">
      <div className="section-heading split-heading"><div><p className="eyebrow">WHAT WE DO</p><h2 id="services-categories-heading">Five ways to turn data into useful business information.</h2></div><Link className="text-link" href="/services">View all services ↗</Link></div>
      <div className="category-grid category-grid-v3">{categories.map(([name,text,href,label,num])=>{const visual=categoryImages[label];return <Link className="category-card-v3" href={href} key={name}><div className="category-visual" style={{height:"auto",background:"transparent"}}><Image src={visual.src} alt={visual.alt} width={visual.width} height={visual.height} sizes="(max-width: 650px) 100vw, (max-width: 1000px) 50vw, 20vw" unoptimized style={{width:"100%",height:"auto",display:"block",borderRadius:"12px"}}/></div><p className="category-number">{num}</p><h3>{name}</h3><p>{text}</p><span className="category-start">Fixed-price services</span><span className="card-arrow">Explore services <b>↗</b></span></Link>})}</div>
    </section>

    <section className="section finder-section tinted" aria-labelledby="finder-heading">
      <div className="finder-v3"><div className="finder-copy"><p className="eyebrow">NOT SURE WHAT YOU NEED?</p><h2 id="finder-heading">Start with the <em>problem</em>, not the service name.</h2><p>Tell us what you are trying to understand and what data you have. Our service finder recommends specific services for your project.</p><Link className="button" href="/start">Find my services <span>↗</span></Link></div><HomepageServiceFinder/></div>
    </section>

    <section className="section diagnostic-section" aria-labelledby="diagnostic-heading">
      <div className="diagnostic-card-v3"><div className="diagnostic-main"><div className="diagnostic-top"><span className="eyebrow">A SIMPLE STARTING POINT</span><span className="diagnostic-badge">ONE-TIME</span></div><h2 id="diagnostic-heading">Data & Business Check</h2><p>Find out what your data can actually tell you. We will review your data structure, quality, available information, business questions and analytical opportunities.</p><div className="diagnostic-pipeline"><span>YOUR DATA</span><i>→</i><span>REVIEW</span><i>→</i><span>OPPORTUNITIES</span><i>→</i><span>NEXT STEPS</span></div></div><div className="diagnostic-price"><small>Fixed price</small><strong>$99</strong><span>One-time diagnostic</span><Link className="button" href="/order/data-business-check">Get started <b>↗</b></Link></div></div>
    </section>

    <section className="section data-section" aria-labelledby="data-heading">
      <div className="section-heading"><p className="eyebrow">DATA WE WORK WITH</p><h2 id="data-heading">Bring the data you already have.</h2><p>Common inputs include files exported from the tools and systems your business already uses.</p></div>
      <div className="data-ecosystem"><div className="data-source-column">{dataTypes.slice(0,5).map((x,i)=><span key={x}><i>{String(i+1).padStart(2,"0")}</i>{x}</span>)}</div><div className="ecosystem-core"><div className="core-ring"><span>DATA</span></div><small>CONNECT</small></div><div className="data-source-column">{dataTypes.slice(5).map((x,i)=><span key={x}><i>{String(i+6).padStart(2,"0")}</i>{x}</span>)}</div></div><p className="data-note">You don&apos;t need to know which analysis you need before contacting us.</p>
    </section>

    <section className="section work-section" id="work" aria-labelledby="work-heading">
      <div className="section-heading split-heading"><div><p className="eyebrow">EXAMPLE WORK</p><h2 id="work-heading">See what useful business analysis can look like.</h2></div><p>Sample work shows the relationship between a business question, analytical finding and practical output. It demonstrates format and approach rather than real customer results.</p></div>
      <div className="work-grid work-grid-v3">
        <Link className="work-card-v3" href="/portfolio/ecommerce-sales-dashboard"><div className="mock-report"><div className="mock-head"><span>SALES DASHBOARD</span><b>QTR</b></div><div className="mock-kpis"><div><small>Revenue</small><strong>$184K</strong></div><div><small>Orders</small><strong>2,481</strong></div><div><small>AOV</small><strong>$74</strong></div></div><TrendChart/><div className="mock-finding"><b>Finding</b><span>Example revenue is up 18.4% while orders are up 11.2%, making volume the main growth driver.</span></div><span className="mock-note">Sample work</span></div><p className="eyebrow">REPORTING & DASHBOARDS</p><h3>Sales Dashboard</h3><p>Sales performance, trends and KPIs in one clear view.</p><div className="work-meta-v3"><span>Question</span><b>Where is growth coming from?</b></div><span className="work-link">View example ↗</span></Link>
        <Link className="work-card-v3" href="/portfolio/customer-analysis-example"><div className="mock-report customer-mock"><div className="mock-head"><span>CUSTOMER ANALYSIS</span><b>SEGMENTS</b></div><div className="segment-visual"><div className="segment-donut"><i>34%</i></div><div className="segment-bars"><span><b style={{width:"72%"}}/><small>High value</small></span><span><b style={{width:"52%"}}/><small>Repeat</small></span><span><b style={{width:"38%"}}/><small>New</small></span></div></div><div className="mock-stats"><span>Purchasing patterns</span><span>Customer segments</span></div><div className="mock-finding"><b>Finding</b><span>High-value customers represent 34% of the example base and account for a larger share of purchasing activity.</span></div><span className="mock-note">Sample work</span></div><p className="eyebrow">BUSINESS ANALYSIS</p><h3>Customer Analysis</h3><p>Segments, purchasing patterns and opportunities.</p><div className="work-meta-v3"><span>Question</span><b>Which customers drive value?</b></div><span className="work-link">View example ↗</span></Link>
        <Link className="work-card-v3" href="/portfolio/sales-forecast-example"><div className="mock-report forecast-mock"><div className="mock-head"><span>SALES FORECAST</span><b>NEXT 6</b></div><TrendChart forecast/><div className="forecast-labels"><span>HISTORICAL</span><span>FORECAST</span></div><div className="mock-finding"><b>Finding</b><span>Recent periods show sustained growth, which is carried into the example six-period forecast.</span></div><span className="mock-note">Sample work</span></div><p className="eyebrow">ADVANCED ANALYTICS</p><h3>Sales Forecast</h3><p>Historical trends translated into a forward-looking view.</p><div className="work-meta-v3"><span>Question</span><b>What could sales look like next?</b></div><span className="work-link">View example ↗</span></Link>
      </div>
      <div className="section-link"><Link className="text-link" href="/portfolio">Explore all example work ↗</Link></div>
    </section>

    <section className="section process-section tinted" id="how-it-works" aria-labelledby="process-heading">
      <div className="section-heading split-heading"><div><p className="eyebrow">HOW IT WORKS</p><h2 id="process-heading">A simple path from data to results.</h2></div><p>Everything stays connected to your order, from the first upload to the final deliverable.</p></div>
      <div className="process-track">{["Choose & order","Add data & pay","Project review","Clarify if needed","Commencement & deadline","Analyze, check & deliver"].map((step,i)=><div className="process-step" key={step}><div className="process-dot">{String(i+1).padStart(2,"0")}</div><h3>{step}</h3><p>{["Choose a service and tell us what you want to understand.","Attach data now or later; payment is completed after the order is created.","Averidi reviews the scope, project information and available data before work begins.","If something needs clarification, we contact you and can arrange a discussion before commencement.","You receive a commencement notification and the confirmed project deadline appears in your workspace.","We complete the analysis, quality checks and agreed deliverable, with project updates kept in the workspace."][i]}</p></div>)}</div>
    </section>

    <section className="section service-preview service-preview-v3" aria-labelledby="pricing-heading">
      <div className="section-heading split-heading"><div><p className="eyebrow">SERVICES & FIXED PRICES</p><h2 id="pricing-heading">Defined services with competitive prices.</h2></div><p>Each published price applies to its defined standard scope. If your project needs something different, discuss it with us before ordering and we will provide a custom quote.</p></div>
      <div className="pricing-list-v3">{presentedServices.map((service,i)=><Link className={"pricing-row-v3 "+(i===0?"featured-price":"")} href={"/services/"+service.slug} key={service.slug}><span className="pricing-index">{String(i+1).padStart(2,"0")}</span><span className="pricing-name"><small>{service.category}</small><strong>{service.name}</strong></span><span className="pricing-price"><b>{servicePriceLabel(service)}</b><i>↗</i></span></Link>)}</div><div className="section-link"><Link className="text-link" href="/services">See all services and pricing ↗</Link></div>
    </section>

    <section className="section trust-section trust-section-v3" aria-labelledby="why-heading">
      <div className="section-heading"><p className="eyebrow">WHY AVERIDI</p><h2 id="why-heading">Business analytics built around the questions you need to answer.</h2></div>
      <div className="trust-grid-v3">{["Question-first analytical approach","Transparent fixed prices and defined scope","Analytical checks","Confidential project-data handling","Private project workspace for files and messages","Customer-specific deliverable ownership","Free revisions within the scope","Expert analysts who understand data and business"].map((item,i)=><div className="trust-item-v3" key={item}><span>{String(i+1).padStart(2,"0")}</span><strong>{item}</strong><i aria-hidden="true">✓</i></div>)}</div><div className="section-link"><Link className="text-link" href="/about">How Averidi works and checks analysis ↗</Link></div>
    </section>

    <section className="section faq-section faq-v3" aria-labelledby="faq-heading">
      <div className="section-heading"><p className="eyebrow">FAQ</p><h2 id="faq-heading">Common questions about Averidi business data and analytics services.</h2></div>
      <div className="faq-list">{faqs.map(([q,a])=><details key={q}><summary>{q}<span>+</span></summary><p>{a}</p></details>)}</div>
    </section>

    <section className="final-cta final-cta-v3">
      <div className="cta-orbit"><span/><span/><span/><span/></div><p className="eyebrow">GET STARTED</p><h2>Have data but aren&apos;t sure what to do with it?</h2><p>Start with a Data & Business Check, explore the services, or tell us what you are trying to understand.</p><div className="cta-row centered"><Link className="button" href="/order/data-business-check">Get the $99 Data & Business Check <span>↗</span></Link><Link className="button secondary" href="/start">Find my services <span>↗</span></Link></div>
    </section>
  </main>
}
