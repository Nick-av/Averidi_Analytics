import Link from "next/link";
import {notFound} from "next/navigation";
import {db} from "@/lib/db/prisma";
import {publishedPortfolioItem} from "@/lib/published-portfolio";
import {parsePortfolioCaseStudy,portfolioContent} from "@/lib/portfolio-content";
import type {Metadata} from "next";
import {BRAND} from "@/lib/brand";
import {serializeJsonLd} from "@/lib/json-ld";
import EcommerceDashboardShowcase from "@/components/portfolio/EcommerceDashboardShowcase";
import ecommerceStyles from "./ecommerce-case-study.module.css";

function linePoints(values:number[],width=760,height=240,pad=24,totalLength=values.length,startIndex=0,scaleValues=values){if(!values.length)return "";const min=Math.min(...scaleValues),max=Math.max(...scaleValues),range=max-min||1;return values.map((v,i)=>{const x=pad+(startIndex+i)*(width-pad*2)/Math.max(1,totalLength-1);const y=height-pad-(v-min)/range*(height-pad*2);return x.toFixed(1)+","+y.toFixed(1)}).join(" ")}

function Chart({chart}:{chart:any}){
  if(chart.type==="bar"){const max=Math.max(...chart.data,1);return <div className="analysis-chart"><div className="analysis-chart-head"><div><b>{chart.title}</b><span>{chart.subtitle}</span></div><small>{chart.unit}</small></div><div className="bar-chart">{chart.data.map((value:number,i:number)=><div className="bar-row" key={chart.labels[i]}><div className="bar-label"><span>{chart.labels[i]}</span><b>{chart.unit==="$000s"?"$"+value.toLocaleString()+"K":value.toLocaleString()}</b></div><div className="bar-track"><i style={{width:Math.max(4,value/max*100)+"%"}}/></div></div>)}</div></div>}
  if(chart.type==="forecast"){const actual=chart.actual as number[],forecast=(chart.forecast as (number|null)[]).filter((v):v is number=>typeof v==="number"),all=[...actual,...forecast],actualPoints=linePoints(actual,760,240,24,all.length,0,all),combinedPoints=linePoints(all);return <div className="analysis-chart"><div className="analysis-chart-head"><div><b>{chart.title}</b><span>{chart.subtitle}</span></div><small>{chart.unit}</small></div><div className="line-chart-wrap forecast-chart"><svg viewBox="0 0 760 240" role="img" aria-label={chart.title}><line x1="24" y1="216" x2="736" y2="216" className="chart-axis"/><polyline points={combinedPoints} className="chart-line forecast-line"/><polyline points={actualPoints} className="chart-line actual-line"/><line x1="380" y1="24" x2="380" y2="216" className="forecast-divider"/></svg><div className="forecast-legend"><span>Historical</span><span>Forecast</span></div></div><div className="chart-labels">{chart.labels.map((label:string)=><span key={label}>{label}</span>)}</div></div>}
  const values=chart.data as number[];return <div className="analysis-chart"><div className="analysis-chart-head"><div><b>{chart.title}</b><span>{chart.subtitle}</span></div><small>{chart.unit}</small></div><div className="line-chart-wrap"><svg viewBox="0 0 760 240" role="img" aria-label={chart.title}><line x1="24" y1="216" x2="736" y2="216" className="chart-axis"/><polyline points={linePoints(values)} className="chart-line"/></svg></div><div className="chart-labels"><span>{chart.labels[0]}</span><span>{chart.labels[Math.floor(chart.labels.length/2)]}</span><span>{chart.labels[chart.labels.length-1]}</span></div></div>
}

function DataTable({table}:{table:any}){return <div className="analysis-table-wrap"><div className="analysis-table-title">{table.title}</div><div className="analysis-table-scroll"><table><thead><tr>{table.columns.map((c:string)=><th key={c}>{c}</th>)}</tr></thead><tbody>{table.rows.map((row:string[],i:number)=><tr key={i}>{row.map((cell,j)=><td key={j}>{cell}</td>)}</tr>)}</tbody></table></div></div>}

const ecommerceDescription="Explore an e-commerce sales dashboard covering revenue, orders, customers, product performance, sales channels, gross margin, trends and management reporting.";

export async function generateMetadata({params}:{params:Promise<{slug:string}>}):Promise<Metadata>{
  const{slug}=await params;
  const x=await publishedPortfolioItem(slug);
  if(!x)return {};
  if(slug==="ecommerce-sales-dashboard")return {
    title:"E-commerce Sales Dashboard & Reporting",
    description:ecommerceDescription,
    alternates:{canonical:BRAND.siteUrl+"/portfolio/"+x.slug},
    openGraph:{title:"E-commerce Sales Dashboard & Reporting",description:ecommerceDescription,url:BRAND.siteUrl+"/portfolio/"+x.slug,type:"article",siteName:BRAND.name,images:[{url:BRAND.socialImagePath}]},
    twitter:{card:"summary_large_image",title:"E-commerce Sales Dashboard & Reporting",description:ecommerceDescription,images:[BRAND.socialImagePath]},
  };
  return {title:x.title+" — Example Work",description:x.description,alternates:{canonical:BRAND.siteUrl+"/portfolio/"+x.slug},openGraph:{title:x.title+" — Example Work",description:x.description,url:BRAND.siteUrl+"/portfolio/"+x.slug,type:"article",siteName:BRAND.name,images:[{url:BRAND.socialImagePath}]},twitter:{card:"summary_large_image",title:x.title+" — Example Work",description:x.description,images:[BRAND.socialImagePath]}};
}

function parsePercent(value:unknown){const parsed=Number.parseFloat(String(value??"").replace("%",""));return Number.isFinite(parsed)?parsed:0}
function kpiValue(c:any,label:string,fallback="—"){return c.kpis.find((item:any)=>item.label===label)?.value??fallback}

function EcommerceCaseStudy({x,c,insights,url}:{x:any;c:any;insights:any[];url:string}){
  const monthly=c.charts.find((chart:any)=>chart.id==="monthly-revenue")??{labels:[],data:[]};
  const categoryChart=c.charts.find((chart:any)=>chart.id==="category-revenue")??{labels:[],data:[]};
  const channelChart=c.charts.find((chart:any)=>chart.id==="channel-revenue")??{labels:[],data:[]};
  const categoryTable=c.tables.find((table:any)=>table.title==="Category Performance");
  const channelTable=c.tables.find((table:any)=>table.title==="Channel Performance");
  const categories=(categoryChart.labels??[]).map((label:string,index:number)=>{const row=categoryTable?.rows.find((candidate:string[])=>candidate[0]===label);return {label,revenue:Number(categoryChart.data?.[index]??0),share:parsePercent(row?.[2]),margin:parsePercent(row?.[3])}});
  const channels=(channelChart.labels??[]).map((label:string,index:number)=>{const row=channelTable?.rows.find((candidate:string[])=>candidate[0]===label);return {label,revenue:Number(channelChart.data?.[index]??0),share:parsePercent(row?.[2])}});
  const customerCount="customers" in c.dataProfile?String(c.dataProfile.customers):"—";
  const breadcrumbSchema={"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Home","item":BRAND.siteUrl},{"@type":"ListItem","position":2,"name":"Our Work","item":BRAND.siteUrl+"/portfolio"},{"@type":"ListItem","position":3,"name":x.title,"item":url}]};
  const caseSchema={"@context":"https://schema.org","@type":"Article","@id":url+"#project","headline":x.title,"description":ecommerceDescription,"url":url,"author":{"@id":BRAND.siteUrl+"/#organization"},"publisher":{"@id":BRAND.siteUrl+"/#organization"},"about":[{"@type":"Thing","name":"E-commerce analytics"},{"@type":"Thing","name":"Sales dashboard"},{"@type":"Thing","name":"Business reporting"},{"@type":"Thing","name":"Revenue analysis"},{"@type":"Thing","name":"Gross margin analysis"}]};
  const limitations=c.limitations.filter((text:string)=>!text.toLowerCase().includes("sample project")).map((text:string)=>text.replace(/^The example/i,"The project"));
  return <main className={ecommerceStyles.page}>
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:serializeJsonLd(caseSchema)}}/>
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:serializeJsonLd(breadcrumbSchema)}}/>
    <div className={ecommerceStyles.breadcrumbs}><Link href="/portfolio">Our Work</Link><span>/</span><span>{x.title}</span></div>

    <section className={ecommerceStyles.hero}>
      <div>
        <span className={ecommerceStyles.category}>REPORTING & DASHBOARDS · E-COMMERCE ANALYTICS</span>
        <h1>{x.title}</h1>
        <p className={ecommerceStyles.lead}>A sales and performance dashboard that brings revenue, orders, customers, product performance, sales channels and profitability into one clear management view.</p>
        <div className={ecommerceStyles.meta}><span>{c.meta.region}</span><span>{c.meta.period}</span><span>{c.meta.currency}</span></div>
      </div>
      <div className={ecommerceStyles.heroMetrics} aria-label="Project metrics">
        <div><small>Revenue</small><strong>{kpiValue(c,"Revenue")}</strong></div>
        <div><small>Orders</small><strong>{kpiValue(c,"Orders")}</strong></div>
        <div><small>Customers</small><strong>{customerCount}</strong></div>
        <div><small>Gross Margin</small><strong>{kpiValue(c,"Gross Margin")}</strong></div>
      </div>
    </section>

    <section className={ecommerceStyles.showcase}>
      <div className={ecommerceStyles.sectionIntro}><div><p className={ecommerceStyles.eyebrow}>DASHBOARD</p><h2>Explore the dashboard</h2></div><p>Move through the four views to see overall performance, product detail, geographic reporting and revenue concentration. Open the viewer for a larger look.</p></div>
      <EcommerceDashboardShowcase period={c.meta.period} revenue={kpiValue(c,"Revenue")} orders={kpiValue(c,"Orders")} customers={customerCount} averageOrderValue={kpiValue(c,"Average Order Value")} grossMargin={kpiValue(c,"Gross Margin")} monthly={{labels:[...(monthly.labels??[])],data:[...(monthly.data??[])]}} categories={categories} channels={channels}/>
    </section>

    <section className={ecommerceStyles.findings}>
      <p className={ecommerceStyles.eyebrow}>KEY FINDINGS</p><h2>What the dashboard revealed</h2>
      <div className={ecommerceStyles.findingGrid}>{c.findings.slice(0,4).map((finding:any,index:number)=><article className={ecommerceStyles.findingCard} key={finding.title}><span>0{index+1}</span><h3>{finding.title}</h3><p>{finding.text}</p></article>)}</div>
    </section>

    <section className={ecommerceStyles.details}>
      <div className={ecommerceStyles.detailsHeader}><div><p className={ecommerceStyles.eyebrow}>PROJECT DETAILS</p><h2>The work behind the dashboard</h2></div><p>Review the business question, data, method, validation and limits behind the dashboard.</p></div>
      <div className={ecommerceStyles.detailGrid}>
        <details><summary>Business question</summary><div className={ecommerceStyles.detailBody}><p>{c.businessQuestion}</p><p>{c.businessSituation}</p></div></details>
        <details><summary>Data used</summary><div className={ecommerceStyles.detailBody}><p>{c.dataProfile.summary}</p><ul><li><strong>Customers:</strong> {customerCount}</li><li><strong>Period:</strong> {c.dataProfile.period}</li><li><strong>Fields:</strong> {c.dataProfile.fields}</li></ul></div></details>
        <details><summary>Analysis approach</summary><div className={ecommerceStyles.detailBody}><ol>{c.methodology.map((step:string)=><li key={step}>{step}</li>)}</ol><p><Link href="/methodology">Review Averidi&apos;s analytical methodology ↗</Link></p></div></details>
        <details><summary>Data preparation</summary><div className={ecommerceStyles.detailBody}><ol>{c.dataPreparation.map((step:string)=><li key={step}>{step}</li>)}</ol></div></details>
        <details><summary>Validation</summary><div className={ecommerceStyles.detailBody}><ul>{c.qualityChecks.map((check:string)=><li key={check}>{check}</li>)}</ul></div></details>
        <details><summary>What to investigate next</summary><div className={ecommerceStyles.detailBody}><ul>{c.recommendations.map((item:any)=><li key={item.title}><strong>{item.title}:</strong> {item.text}</li>)}</ul></div></details>
        <details><summary>Limitations</summary><div className={ecommerceStyles.detailBody}><ul>{limitations.map((item:string)=><li key={item}>{item}</li>)}</ul></div></details>
      </div>
    </section>

    <section className={ecommerceStyles.output}>
      <p className={ecommerceStyles.eyebrow}>PROJECT OUTPUT</p><h2>What was delivered</h2>
      <div className={ecommerceStyles.outputGrid}>{c.deliverables.slice(0,4).map((item:string,index:number)=><article className={ecommerceStyles.outputItem} key={item}><small>0{index+1}</small><strong>{item}</strong><p>{index===0?"A clear management view of the headline sales measures.":index===1?"A time-based view for spotting movement in revenue performance.":index===2?"Breakdowns that show where sales are coming from.":"A comparison of sales scale and gross-margin performance."}</p></article>)}</div>
      <div className={ecommerceStyles.compactLinks}>{insights.map(item=><Link href={"/insights/"+item.slug} key={item.slug}>{item.title} ↗</Link>)}</div>
    </section>

    <section className={ecommerceStyles.service}>
      <div><p className={ecommerceStyles.eyebrow}>RELATED SERVICE</p><h2>{c.relatedService.name}</h2><p>{c.businessValue}</p></div>
      <div className={ecommerceStyles.actions}><Link className="button" href={"/services/"+c.relatedService.slug}>Explore service</Link><Link className="button secondary" href="/contact">Start a conversation</Link></div>
    </section>

    <section className={ecommerceStyles.cta}>
      <div><p className={ecommerceStyles.eyebrow}>YOUR DATA · YOUR BUSINESS QUESTIONS</p><h2>Need a clearer view of your business performance?</h2><p>Bring the question and the data you already have. Averidi can help turn it into reporting your team can actually use.</p></div>
      <div className={ecommerceStyles.actions}><Link className="button" href="/services">Explore services</Link><Link className="button secondary" href="/start">Find a starting point</Link></div>
    </section>
  </main>;
}

export default async function CaseStudy({params}:{params:Promise<{slug:string}>}){const{slug}=await params;const x=await publishedPortfolioItem(slug);if(!x)notFound();const fallback=portfolioContent.find((item)=>item.slug===x.slug)?.caseStudy;
  const c=parsePortfolioCaseStudy(x.caseStudy,fallback ?? portfolioContent[0].caseStudy);const insights=c.relatedInsightSlugs.length?await db.article.findMany({where:{slug:{in:[...c.relatedInsightSlugs]},published:true},select:{slug:true,title:true,category:true,excerpt:true}}):[];const insightOrder=new Map<string,number>(c.relatedInsightSlugs.map((value,index)=>[value,index]));insights.sort((a,b)=>(insightOrder.get(a.slug)??99)-(insightOrder.get(b.slug)??99));const url=BRAND.siteUrl+"/portfolio/"+x.slug;
  if(x.slug==="ecommerce-sales-dashboard")return <EcommerceCaseStudy x={x} c={c} insights={insights} url={url}/>;
  const caseSchema={"@context":"https://schema.org","@type":"Article","@id":url+"#example","headline":x.title,"description":x.description,"url":url,"author":{"@id":BRAND.siteUrl+"/#organization"},"publisher":{"@id":BRAND.siteUrl+"/#organization"},"about":"Business analytics sample project"};const breadcrumbSchema={"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Home","item":BRAND.siteUrl},{"@type":"ListItem","position":2,"name":"Example Work","item":BRAND.siteUrl+"/portfolio"},{"@type":"ListItem","position":3,"name":x.title,"item":url}]};return <main className="page-shell case-detail case-detail-v2"><script type="application/ld+json" dangerouslySetInnerHTML={{__html:serializeJsonLd(caseSchema)}}/><script type="application/ld+json" dangerouslySetInnerHTML={{__html:serializeJsonLd(breadcrumbSchema)}}/>
  <div className="breadcrumbs"><Link href="/portfolio">Example Work</Link><span>/</span><span>{x.title}</span></div>
  <section className="case-hero"><div className="case-hero-copy"><span className="service-detail-category">{x.category}</span><h1>{x.title}</h1><p>{x.description}</p><div className="case-meta-strip"><span>{c.meta.region}</span><span>{c.meta.currency}</span><span>{c.meta.period}</span></div></div><span className="synthetic-badge">BUSINESS DATA ANALYSIS</span></section>
  <section className="case-disclosure"><b>Project Resources</b><div className="about-trust-links"><Link className="text-link" href="/methodology">Methodology ↗</Link><Link className="text-link" href="/privacy">Project-data handling ↗</Link><Link className="text-link" href="/terms">Service terms ↗</Link></div></section>
  <section className="case-section"><div className="case-section-label"><span>01</span><p>BUSINESS SITUATION</p></div><div><h2>Why the analysis was needed</h2><p>{c.businessSituation}</p></div></section>
  <section className="case-question-panel"><span>BUSINESS QUESTION</span><h2>{c.businessQuestion}</h2></section>
  <section className="case-section"><div className="case-section-label"><span>02</span><p>DATASET</p></div><div><h2>What the analysis used</h2><p className="case-data-summary">{c.dataProfile.summary}</p><div className="case-data-grid">{Object.entries(c.dataProfile).filter(([k])=>k!=="summary").map(([k,v])=><div key={k}><small>{k.replace(/([A-Z])/g," $1").toUpperCase()}</small><strong>{String(v)}</strong></div>)}</div></div></section>
  <section className="case-section"><div className="case-section-label"><span>03</span><p>DATA PREPARATION</p></div><div><h2>How the source was made analysis-ready</h2><ol className="method-list">{c.dataPreparation.map((step,i)=><li key={i}><span>0{i+1}</span><p>{step}</p></li>)}</ol></div></section>
  <section className="case-section"><div className="case-section-label"><span>04</span><p>METHOD</p></div><div><h2>How the analysis was structured</h2><ol className="method-list">{c.methodology.map((step,i)=><li key={i}><span>0{i+1}</span><p>{step}</p></li>)}</ol></div></section>
  <section className="case-kpi-section"><div className="case-section-label"><span>05</span><p>KEY METRICS</p></div><div className="case-kpi-grid">{c.kpis.map(k=><div className="case-kpi-card" key={k.label}><small>{k.label}</small><strong>{k.value}</strong><span>{k.detail}</span></div>)}</div></section>
  <section className="case-analysis-section"><div className="case-section-label"><span>06</span><p>VISUAL ANALYSIS</p></div><div className="analysis-stack">{c.charts.map(chart=><Chart key={chart.id} chart={chart}/>)}</div></section>
  <section className="case-findings-section"><div className="case-section-label"><span>07</span><p>KEY FINDINGS</p></div><div className="findings-grid">{c.findings.map((f,i)=><article key={f.title}><span>0{i+1}</span><h3>{f.title}</h3><p>{f.text}</p></article>)}</div></section>
  {c.tables.length>0&&<section className="case-section case-tables-section"><div className="case-section-label"><span>08</span><p>SUPPORTING TABLES</p></div><div className="analysis-tables">{c.tables.map(table=><DataTable key={table.title} table={table}/>)}</div></section>}
  <section className="case-section"><div className="case-section-label"><span>09</span><p>BUSINESS INTERPRETATION</p></div><div><h2>What the numbers mean</h2><p>{c.businessInterpretation}</p></div></section>
  <section className="case-section"><div className="case-section-label"><span>10</span><p>VALIDATION</p></div><div><h2>What was checked before interpretation</h2><ul className="case-proof-list">{c.qualityChecks.map(x=><li key={x}>{x}</li>)}</ul></div></section>
  <section className="case-section case-recommendations"><div className="case-section-label"><span>11</span><p>DECISION USE</p></div><div><h2>How the findings could inform the next decision</h2><div className="recommendation-grid">{c.recommendations.map((x,i)=><article key={x.title}><span>0{i+1}</span><h3>{x.title}</h3><p>{x.text}</p></article>)}</div></div></section>
  <section className="case-section case-limitations"><div className="case-section-label"><span>12</span><p>LIMITATIONS</p></div><div><h2>What this example does not establish</h2><ul className="case-proof-list">{c.limitations.map(x=><li key={x}>{x}</li>)}</ul></div></section>
  <section className="case-deliverable-panel"><div><p className="eyebrow">DELIVERABLE</p><h2>What a comparable engagement could produce</h2></div><div className="deliverable-list">{c.deliverables.map((d,i)=><div key={d}><span>0{i+1}</span><b>{d}</b></div>)}</div></section>
  <section className="case-section case-value-section"><div className="case-section-label"><span>13</span><p>BUSINESS VALUE</p></div><div><h2>Why the output matters</h2><p>{c.businessValue}</p></div></section>
  {insights.length>0&&<section className="case-section case-related-insights"><div className="case-section-label"><span>14</span><p>RELATED INSIGHTS</p></div><div><h2>Read the practical guidance behind the analysis</h2><div className="related-grid">{insights.map(item=><Link className="related-card" href={"/insights/"+item.slug} key={item.slug}><span>{item.category}</span><strong>{item.title}</strong><small>{item.excerpt||"Read the guide"} ↗</small></Link>)}</div></div></section>}
  <section className="case-related-service"><div><p className="eyebrow">RELATED SERVICE</p><h2>{c.relatedService.name}</h2><p>Apply the same analytical approach to your own U.S. business data and business question.</p></div><div className="cta-row"><Link className="button" href={"/services/"+c.relatedService.slug}>Explore service</Link><Link className="button secondary" href="/contact">Start a conversation</Link></div></section>
  <section className="directory-cta"><div><p className="eyebrow">NEXT</p><h2>Have a similar business question?</h2></div><div className="cta-row"><Link className="button" href="/services">Explore services</Link><Link className="button secondary" href="/start">Find a starting point</Link></div></section>
</main>}
