import Link from "next/link";
import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { serializeJsonLd } from "@/lib/json-ld";

export const metadata: Metadata = {
  title: "Analytics Methodology",
  description: "How Averidi defines business questions, reviews and prepares data, checks analytical work, validates models and communicates findings and limitations.",
  alternates: { canonical: BRAND.siteUrl + "/methodology" },
  openGraph: {
    title: "Averidi Analytics Methodology",
    description: "How Averidi defines questions, reviews data, checks analytical work and communicates supported findings and limitations.",
    url: BRAND.siteUrl + "/methodology",
    type: "website",
    siteName: BRAND.name,
    images: [{ url: BRAND.socialImagePath }]
  },
  twitter: { card: "summary_large_image", images: [BRAND.socialImagePath] },
};

const steps=[
 ["01","Define the question","Clarify the business question, intended decision, available data and expected output before choosing analytical techniques."],
 ["02","Review the data","Check structure, readability, missing values, duplicates, field consistency and whether the available data can support the question."],
 ["03","Prepare and analyze","Clean, transform, join or summarize data as required by the agreed scope, then apply analysis appropriate to the question."],
 ["04","Check the work","Reconcile important totals and calculations, review transformations and outputs, and check that findings are supported by the available data."],
 ["05","Communicate clearly","Present the agreed report, dashboard, forecast or analytical output with definitions, context and limitations that matter to interpretation."]
];

const checks=[
 ["Source and definition checks","Confirm the relevant fields, units, periods, identifiers and business definitions available for the question."],
 ["Transformation checks","Review material cleaning, joins, derived fields and transformations used to produce the analytical dataset."],
 ["Reconciliation checks","Compare important counts, totals or calculated measures with source information where reconciliation is applicable."],
 ["Analytical checks","Review calculations, comparisons and visual outputs for consistency with the prepared data and agreed question."],
 ["Model evaluation","For forecasting or predictive work, use evaluation or validation appropriate to the data and modeling problem rather than presenting model output without performance context."],
 ["Interpretation checks","Distinguish observed evidence from assumptions, estimates and business interpretation, and state limitations that materially affect use of the result."]
];

const boundaries=[
 ["No method for its own sake","A more complex technique is not automatically a better answer. Method choice should be justified by the question, data and intended use."],
 ["No unsupported certainty","Correlation, patterns or model output should not be presented as proof of causation when the data and design do not support that conclusion."],
 ["No guaranteed forecasts","Forecasts and predictive outputs estimate uncertain outcomes. They do not guarantee future performance or business results."],
 ["No hidden material limitations","Missing history, weak coverage, inconsistent definitions or other material constraints should be surfaced when they affect interpretation."]
];

export default function Methodology(){
 const schema={
   "@context":"https://schema.org",
   "@type":"WebPage",
   "@id":BRAND.siteUrl+"/methodology#page",
   "url":BRAND.siteUrl+"/methodology",
   "name":"Averidi Analytics Methodology",
   "description":"How Averidi defines questions, reviews data, checks analytical work and communicates supported findings and limitations.",
   "about":{"@id":BRAND.siteUrl+"/#organization"}
 };
 return <main className="page-shell methodology-page">
  <script type="application/ld+json" dangerouslySetInnerHTML={{__html:serializeJsonLd(schema)}}/>

  <section className="directory-hero">
    <div>
      <p className="eyebrow">METHODOLOGY</p>
      <h1>From business question to checked analytical output.</h1>
      <p className="directory-lead">The exact method depends on the service, question and available data. The discipline stays consistent: define what needs to be answered, understand the data, apply an appropriate method, check the work and communicate what the evidence can—and cannot—support.</p>
    </div>
    <div className="directory-facts">
      <span><b>Question</b> defines the analytical purpose</span>
      <span><b>Checks</b> follow the work, not just the final chart</span>
      <span><b>Limits</b> stay visible in interpretation</span>
    </div>
  </section>

  <section className="section">
    <div className="section-heading"><p className="eyebrow">COMMON WORKFLOW</p><h2>Five stages keep the method connected to the business problem.</h2></div>
    <div className="service-workflow-grid">{steps.map(([n,t,d])=><article key={n}><span>{n}</span><b>{t}</b><p>{d}</p></article>)}</div>
  </section>

  <section className="section tinted">
    <div className="section-heading">
      <p className="eyebrow">ANALYTICAL CHECKS</p>
      <h2>Quality control depends on what happened before the final output.</h2>
      <p>Not every check applies identically to every service. These are the main categories used where relevant to the agreed work and available data.</p>
    </div>
    <div className="method-check-grid">{checks.map(([title,text],i)=><article key={title}><span>{String(i+1).padStart(2,"0")}</span><h3>{title}</h3><p>{text}</p></article>)}</div>
  </section>

  <section className="section">
    <div className="section-heading"><p className="eyebrow">INTERPRETATION BOUNDARIES</p><h2>Good analysis also says where the evidence stops.</h2></div>
    <div className="method-boundaries">{boundaries.map(([title,text])=><article key={title}><h3>{title}</h3><p>{text}</p></article>)}</div>
  </section>

  <section className="section methodology-references">
    <div className="section-heading"><p className="eyebrow">TECHNICAL REFERENCES</p><h2>Primary references behind the modeling standard.</h2><p>Averidi&apos;s workflow is business-oriented, but model selection, fitting and validation are established analytical disciplines. These primary NIST references provide technical background for the validation principles described above.</p></div>
    <div className="editorial-standard-grid">
      <article><h3>NIST — Process Modeling</h3><p>The NIST/SEMATECH Engineering Statistics Handbook describes model selection, model fitting and model validation as an iterative model-building framework.</p><a className="text-link" href="https://www.itl.nist.gov/div898/handbook/pmd/section4/pmd41.htm" target="_blank" rel="noopener noreferrer">View primary source ↗</a></article>
      <article><h3>NIST — Model Validation</h3><p>NIST&apos;s model-validation guidance explains why fit statistics alone are insufficient and why residual behavior and assumptions must be examined.</p><a className="text-link" href="https://www.itl.nist.gov/div898/handbook/pmd/section4/pmd44.htm" target="_blank" rel="noopener noreferrer">View primary source ↗</a></article>
    </div>
    <div className="section-link"><Link className="text-link" href="/editorial-standards">Read our Editorial &amp; Evidence Standards ↗</Link></div>
  </section>

  <section className="section tinted">
    <div className="about-split">
      <div className="section-heading"><p className="eyebrow">PROJECT EXPECTATIONS</p><h2>The analytical method sits inside a defined project process.</h2></div>
      <div className="about-copy">
        <p>For a standard service, the published fixed price applies to its defined standard scope. Averidi reviews the order and available data before analytical work commences. If the requested work falls outside that scope, different paid work is discussed before it proceeds.</p>
        <p>Required corrections that bring the delivered work into line with the agreed project requirements are included at no additional charge. A new question, new dataset, additional deliverable or materially expanded analysis is separate work rather than a revision.</p>
        <p>Customer-specific deliverables belong to the customer upon delivery, while Averidi retains generally applicable methods, reusable templates, software, workflows and know-how.</p>
        <div className="about-trust-links"><Link className="text-link" href="/services">Review service scopes ↗</Link><Link className="text-link" href="/terms">Read the service terms ↗</Link></div>
      </div>
    </div>
  </section>

  <section className="directory-cta">
    <div><p className="eyebrow">SEE THE METHOD IN CONTEXT</p><h2>Review an analytical example or choose the business question you need answered.</h2><p>Sample work shows the relationship between a business situation, analytical method, finding and practical output.</p></div>
    <div className="cta-row"><Link className="button" href="/portfolio">See Example Work ↗</Link><Link className="button secondary" href="/services">Explore services</Link></div>
  </section>
 </main>;
}
