import Link from "next/link";
import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { serializeJsonLd } from "@/lib/json-ld";
import TrackEventLink from "@/components/analytics/TrackEventLink";

const url=BRAND.siteUrl+"/services/averidi-analyst";
const description="Averidi Analyst is a monthly AI data analysis subscription that prepares supported business data, answers analytical questions and produces verified business outputs.";

export const metadata: Metadata={
  title:{absolute:"Averidi Analyst | AI Data Analysis for Business"},
  description,
  alternates:{canonical:url},
  openGraph:{title:"Averidi Analyst | AI Data Analysis for Business",description,url,type:"website",siteName:BRAND.name,images:[{url:BRAND.socialImagePath}]},
  twitter:{card:"summary_large_image",title:"Averidi Analyst | AI Data Analysis for Business",description,images:[BRAND.socialImagePath]},
};

const capabilities=[
  ["Prepare your data","Upload CSV or XLSX business data. Analyst preserves the source, prepares an analytical copy, profiles quality and records safe preparation decisions automatically."],
  ["Ask in business language","Ask about totals, trends, groups, period changes, distributions, associations and measured contributors without choosing formulas, algorithms or statistical methods."],
  ["Monitor what matters","Track approved metrics, goals, unusual changes and configured alerts, with scheduled summaries available for recurring review."],
  ["Look forward","Use supported forecasting when enough prepared history exists and supported predictive modeling when a clearly defined outcome and suitable historical data support it."],
  ["Work across related datasets","Analyst can combine prepared datasets only after it verifies a safe relationship. Ambiguous, many-to-many or joins that could duplicate records are refused rather than guessed."],
  ["Export business outputs","Export CSV evidence and a branded PDF business analytics report built from approved metrics, source lineage and verified calculations."],
] as const;

const boundaries=[
  "Forecasts require sufficient usable history; the implemented forecasting path requires at least six prepared periods.",
  "Predictive modeling depends on suitable historical data, a measurable outcome and validation safeguards. A model is not produced merely because one is requested.",
  "Correlation, contribution analysis, anomaly flags and predictive relationships do not establish causation.",
  "Analyst does not invent fields, metrics, joins or business outcomes when the available data cannot support them.",
  "Requests outside the prepared data or supported analytical scope are bounded or refused rather than answered with unsupported numbers.",
] as const;

const faqs=[
  ["Do I need to order another Averidi service first?","No. Averidi Analyst is a standalone monthly subscription. You can subscribe without ordering a professional Averidi service."],
  ["Do I need to clean my spreadsheet or configure a schema first?","No. For supported CSV and XLSX data, Analyst prepares an analytical copy, profiles data quality, infers analytical field roles and records its preparation decisions. You are not expected to configure schemas or technical methods."],
  ["What can I ask Averidi Analyst?","Within supported prepared data, Analyst can handle business questions involving summaries, grouped comparisons, period comparisons, distributions, correlations, measured contribution analysis, business-attention review, anomaly detection, supported forecasting and supported predictive modeling."],
  ["Does Analyst use a person to perform my analysis?","No human analyst is required for the standalone Analyst workflow. Supported preparation, calculations, interpretation and model workflows are handled by the product. Professional Averidi Services remain separate when you want a bespoke human-delivered engagement."],
  ["Does Analyst send my business dataset to a hosted AI provider?","Averidi Analyst uses a hosted language model for bounded language understanding, planning and explanation. Raw dataset rows are excluded from those model requests. Verified calculations and analytical operations are performed by Averidi's own controlled analytics code."],
  ["Can Analyst combine more than one dataset?","Yes, but only when it can verify a governed relationship with strong key evidence and safe cardinality. It refuses unsafe or ambiguous joins rather than multiplying records or guessing how datasets relate."],
  ["What happens when I cancel?","Cancellation is scheduled for the end of the current paid billing period. The implemented retention process schedules standalone Analyst workspace data for deletion 90 days after the subscription ends, subject to the Privacy Policy and applicable legal requirements."],
  ["How much does Averidi Analyst cost?","Averidi Analyst uses a monthly subscription price configured through secure checkout. The current public code does not hard-code a price, so the applicable price is presented through the subscription checkout rather than publishing an unverified amount on this page."],
] as const;

export default function AnalystServicePage(){
 const productSchema={"@context":"https://schema.org","@type":"SoftwareApplication","@id":url+"#software","name":"Averidi Analyst","applicationCategory":"BusinessApplication","applicationSubCategory":"Business analytics","operatingSystem":"Web",description,url,"publisher":{"@id":BRAND.siteUrl+"/#organization"},"featureList":capabilities.map(([title])=>title)};
 const breadcrumb={"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Home","item":BRAND.siteUrl},{"@type":"ListItem","position":2,"name":"Services","item":BRAND.siteUrl+"/services"},{"@type":"ListItem","position":3,"name":"Averidi Analyst","item":url}]};
 const faqSchema={"@context":"https://schema.org","@type":"FAQPage","mainEntity":faqs.map(([q,a])=>({"@type":"Question","name":q,"acceptedAnswer":{"@type":"Answer","text":a}}))};
 return <main className="page-shell analyst-public">
  <script type="application/ld+json" dangerouslySetInnerHTML={{__html:serializeJsonLd(productSchema)}}/>
  <script type="application/ld+json" dangerouslySetInnerHTML={{__html:serializeJsonLd(breadcrumb)}}/>
  <script type="application/ld+json" dangerouslySetInnerHTML={{__html:serializeJsonLd(faqSchema)}}/>
  <div className="breadcrumbs"><Link href="/services">Services</Link><span>/</span><span>Averidi Analyst</span></div>
  <section className="analyst-public-hero">
   <div><p className="eyebrow">AVERIDI ANALYST · STANDALONE SUBSCRIPTION</p><h1>AI data analysis for your business, without the technical setup.</h1><p className="lead">Upload supported business data, ask what you need to understand in ordinary business language, and let Averidi Analyst prepare the data, choose supported analytical operations, calculate the evidence and explain what the verified results show.</p><div className="cta-row"><TrackEventLink className="button" href="/account/analyst" event="ANALYST_PUBLIC_CTA_CLICK" metadata={{placement:"primary"}}>Open Analyst &amp; subscribe ↗</TrackEventLink><Link className="button secondary" href="#how-it-works">See how it works</Link></div><p className="analyst-public-note">Monthly subscription · No other Averidi service required · CSV and XLSX uploads · Authenticated JSON snapshots supported after setup</p></div>
   <aside className="analyst-public-proof"><span>AUTONOMOUS WORKFLOW</span><ol><li><b>01</b> Add business data</li><li><b>02</b> Analyst prepares and understands it</li><li><b>03</b> Ask a business question</li><li><b>04</b> Verified calculations run</li><li><b>05</b> Review evidence and outputs</li></ol></aside>
  </section>

  <section className="section analyst-public-intro"><div className="section-heading split-heading"><div><p className="eyebrow">WHAT IT IS</p><h2>A self-service business-data analyst, separate from professional services.</h2></div><p>Averidi Analyst is for subscribers who want to work directly with their own data without commissioning a human-delivered project. Averidi Services remain available for bespoke engagements where a person is part of the delivery.</p></div></section>

  <section className="section" id="how-it-works"><div className="section-heading"><p className="eyebrow">CAPABILITIES</p><h2>From raw business data to evidence-backed analysis.</h2></div><div className="analyst-public-grid">{capabilities.map(([title,text],i)=><article key={title}><span>{String(i+1).padStart(2,"0")}</span><h3>{title}</h3><p>{text}</p></article>)}</div></section>

  <section className="section tinted analyst-public-flow"><div className="section-heading split-heading"><div><p className="eyebrow">AUTONOMOUS BY DESIGN</p><h2>You provide the data and business question. Analyst handles the supported technical workflow.</h2></div><p>You do not need to select an algorithm, configure feature engineering, choose validation methods or write SQL or Python. Analyst uses supported fields and analytical operations, keeps source-version evidence, and refuses unsupported work instead of inventing an answer.</p></div></section>

  <section className="section"><div className="section-heading"><p className="eyebrow">SUPPORTED OUTPUTS</p><h2>Useful analysis that stays connected to its evidence.</h2></div><div className="analyst-public-output"><div><b>Business questions</b><span>Totals · grouped comparisons · period changes · distributions · associations · measured contributors</span></div><div><b>Monitoring</b><span>KPIs · goals · alerts · unusual-change evidence · scheduled summaries</span></div><div><b>Advanced analysis</b><span>Forecasts · scenarios · anomaly evidence · predictive-model evaluation</span></div><div><b>Exports</b><span>CSV evidence · branded PDF business analytics report</span></div></div></section>

  <section className="section analyst-public-boundaries"><div className="section-heading split-heading"><div><p className="eyebrow">ANALYTICAL BOUNDARIES</p><h2>It should say “the data cannot support that” when that is the correct answer.</h2></div><p>Autonomy does not mean unrestricted guessing. The product has clear analytical limits so unsupported claims, unsafe dataset relationships and unreliable modeling requests do not silently become confident-looking results.</p></div><ul>{boundaries.map(x=><li key={x}>{x}</li>)}</ul></section>

  <section className="section tinted"><div className="section-heading"><p className="eyebrow">SUBSCRIPTION</p><h2>Standalone monthly access.</h2><p>No professional-service order is required. Your monthly subscription price is shown before you complete checkout.</p></div><div className="cta-row"><TrackEventLink className="button" href="/account/analyst" event="ANALYST_PUBLIC_CTA_CLICK" metadata={{placement:"primary"}}>Open Analyst &amp; subscribe ↗</TrackEventLink><Link className="text-link" href="/terms">Subscription terms ↗</Link></div></section>

  <section className="section service-faq-section"><div className="section-heading"><p className="eyebrow">AVERIDI ANALYST FAQ</p><h2>What to know before subscribing.</h2></div><div className="faq-list">{faqs.map(([q,a])=><details key={q}><summary>{q}<span>+</span></summary><p>{a}</p></details>)}</div></section>

  <section className="directory-cta service-final service-final-v2"><div><p className="eyebrow">TWO WAYS TO WORK WITH AVERIDI</p><h2>Use Averidi Analyst, or work directly with our analytics team.</h2><p>Choose Averidi Analyst for autonomous subscription access. Choose our professional services when you want an analyst to work directly on your project.</p></div><div className="cta-row"><TrackEventLink className="button" href="/account/analyst" event="ANALYST_PUBLIC_CTA_CLICK" metadata={{placement:"final"}}>Use Averidi Analyst ↗</TrackEventLink><Link className="button secondary" href="/services">Explore professional services</Link></div></section>
 </main>
}
