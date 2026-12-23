import Link from "next/link";
import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { serializeJsonLd } from "@/lib/json-ld";

export const metadata: Metadata = {
  title: "About Our Business Data & Analytics Approach",
  description: "Learn how Averidi helps small and mid-sized businesses turn existing data into decisions through question-first analytics.",
  alternates: { canonical: BRAND.siteUrl + "/about" },
  openGraph: {
    title: "About Averidi | Business Data & Analytics",
    description: "Question-first business analytics with defined scope, analytical checks, clear limitations and practical outputs.",
    url: BRAND.siteUrl + "/about",
    type: "website",
    siteName: BRAND.name,
    images: [{ url: BRAND.socialImagePath }]
  },
  twitter: { card: "summary_large_image", images: [BRAND.socialImagePath] },
};

const principles = [
  ["01","Start with the business question","Our method follows the business question and the available data."],
  ["02","Keep the work practical","Our analytics results in clear, understandable outputs that help businesses make informed decisions."],
  ["03","Appropriate methods","Not every question needs a complex model. The selected analytical approach matches the problem, data and intended use."],
  ["04","Make limitations visible","Forecasts, models and analysis depend on data quality, assumptions and context. Relevant limitations are clearly explained."]
];

const standards = [
  ["01","Question and scope","Define the business question, intended use and agreed output before selecting analytical techniques."],
  ["02","Data review","Check whether the supplied data is readable, sufficiently structured and relevant to the question before relying on it."],
  ["03","Preparation checks","Review, clean and transform the data as needed, then use visualization and exploration to understand it clearly."],
  ["04","Calculation checks","Reconcile important totals, calculations and outputs against the available source data where applicable."],
  ["05","Method and validation","Use methods appropriate to the question and data, with suitable evaluation or validation for forecasts and predictive models."],
  ["06","Interpretation","Separate supported findings from assumptions, estimates and limitations so the output does not imply more certainty than the data supports."]
];

const workflow = [
  ["01","Question","Clarify what the business is trying to understand or decide."],
  ["02","Data","Review whether the available data can support that question."],
  ["03","Analysis & modeling","Prepare the data and apply methods appropriate to the agreed scope."],
  ["04","Check","Review important calculations, transformations and analytical outputs."],
  ["05","Communicate","Deliver the agreed report, dashboard, forecast, model or analytical output with useful context."]
];

const expectations = [
  ["Defined before work","Published standard services have a defined scope and fixed price. If the requirement is materially different, it is discussed, an agreement is reached, and then work commences."],
  ["Review before commencement","Averidi reviews the order, available data and required information before analytical work begins, and clarification can be requested when needed."],
  ["Corrections within scope","Revisions within the agreed scope are provided at no extra charge."],
  ["Customer-specific ownership","Customer data remains the customer's. Ownership of customer-specific deliverables transfers automatically upon delivery, subject to any project-specific written terms."],
  ["Confidentiality","Customer data, business information and project materials are treated as confidential and used only as necessary to provide the agreed services, subject to applicable legal requirements and agreed terms."],
];

export default function About(){
  const schema={
    "@context":"https://schema.org",
    "@type":"AboutPage",
    "@id":BRAND.siteUrl+"/about#page",
    "url":BRAND.siteUrl+"/about",
    "name":"About Averidi",
    "description":"How Averidi approaches business data and analytics for small and mid-sized businesses.",
    "about":{"@id":BRAND.siteUrl+"/#organization"}
  };

  return <main className="page-shell about-page">
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:serializeJsonLd(schema)}}/>

    <section className="directory-hero about-hero">
      <div>
        <p className="eyebrow">ABOUT AVERIDI · BUSINESS DATA &amp; ANALYTICS</p>
        <h1>Solving business problems through <em>data analytics and data modeling.</em></h1>
        <p className="directory-lead">Averidi helps small and mid-sized businesses turn existing business data into decisions through practical analysis, modeling, reporting, dashboards and forecasting.</p>
        <div className="cta-row">
          <Link className="button" href="/services">Explore services ↗</Link>
          <Link className="button secondary" href="/portfolio">See example work</Link>
        </div>
      </div>
      <div className="directory-facts">
        <span><b>Question</b> before technique</span>
        <span><b>Data</b> checked before conclusions</span>
        <span><b>Output</b> built for practical use</span>
      </div>
    </section>

    <section className="section about-intro">
      <div className="section-heading">
        <p className="eyebrow">WHY AVERIDI</p>
        <h2>Using data analytics to create a competitive advantage.</h2>
      </div>
      <div className="about-two-column">
        <p>Businesses face various problems, and in many cases, useful answers are hidden in their spreadsheets, system exports, customer records, sales history and operational data. Understanding this data helps businesses understand their past, improve their course of action and plan for the future, giving them a competitive advantage.</p>
        <p>Averidi is built around closing the data analytics knowledge gap. We connect the business question to the available data, choose an appropriate analytical approach, check the work and communicate the result in a form that can support the next decision.</p>
      </div>
    </section>

    <section className="section tinted about-audience">
      <div className="about-split">
        <div className="section-heading">
          <p className="eyebrow">WHO WE HELP</p>
          <h2>For businesses that need to understand what their data can do for them.</h2>
        </div>
        <div className="about-copy">
          <p>Averidi is designed for small and mid-sized businesses working with the data they already collect. The starting point may be a messy dataset, an unclear KPI, a performance question, repetitive reporting or a need to understand what future performance could look like.</p>
          <p>You do not need to arrive with the technical method already chosen. The work starts with what you are trying to understand, the data available and the output that would be useful.</p>
          <Link className="text-link" href="/start">Find a practical starting point ↗</Link>
        </div>
      </div>
    </section>

    <section className="section about-approach">
      <div className="section-heading">
        <p className="eyebrow">OUR APPROACH</p>
        <h2>Our approach is based on answering business questions and improving operations.</h2>
        <p>Some questions need clear descriptive analysis. Others benefit from dashboards, scenario modeling, forecasting or predictive modeling. The method changes; the discipline does not.</p>
      </div>
      <div className="about-principles">
        {principles.map(([n,title,text])=><article key={n}><span>{n}</span><h3>{title}</h3><p>{text}</p></article>)}
      </div>
    </section>

    <section className="section tinted about-standards-section">
      <div className="section-heading">
        <p className="eyebrow">ANALYTICAL STANDARDS</p>
        <h2>“Checked” should mean more than a final glance at the output.</h2>
        <p>The exact checks depend on the service and data, but the work follows a consistent discipline from question definition through interpretation.</p>
      </div>
      <div className="about-standards">
        {standards.map(([n,title,text])=><article key={n}><span>{n}</span><div><h3>{title}</h3><p>{text}</p></div></article>)}
      </div>
      <div className="section-link"><Link className="text-link" href="/methodology">See the analytical methodology ↗</Link></div>
    </section>

    <section className="section about-team-section">
      <div className="about-team-panel">
        <div>
          <p className="eyebrow">OUR TEAM</p>
          <h2>Business thinking and analytical work, brought together.</h2>
        </div>
        <div>
          <p>The Averidi team works across the analytical process: understanding the business question, reviewing and preparing data, carrying out analysis or modeling, checking the work and communicating findings clearly.</p>
          <p>This approach keeps the analytical method connected to the business context from the beginning of a project through to the final deliverable. The focus is not on applying the most technical method available; it is on using an appropriate method well and making the result understandable.</p>
        </div>
      </div>
    </section>

    <section className="section about-workflow-section">
      <div className="section-heading">
        <p className="eyebrow">HOW WE WORK</p>
        <h2>From your business question to a useful analytical result.</h2>
      </div>
      <div className="about-workflow">
        {workflow.map(([n,title,text])=><article key={n}><span>{n}</span><strong>{title}</strong><p>{text}</p></article>)}
      </div>
      <div className="section-link"><Link className="text-link" href="/methodology">Read the full methodology ↗</Link></div>
    </section>

    <section className="section about-expectations-section">
      <div className="section-heading split-heading">
        <div><p className="eyebrow">WHAT CLIENTS CAN EXPECT</p><h2>Clear expectations from scope to delivery.</h2></div>
        <p>The commercial and project process is designed to make the agreed scope, price, status and output understandable before and during the work.</p>
      </div>
      <div className="about-expectations">
        {expectations.map(([title,text],i)=><article key={title}><span>{String(i+1).padStart(2,"0")}</span><div><h3>{title}</h3><p>{text}</p></div></article>)}
      </div>
    </section>

    <section className="section tinted about-trust">
      <div className="about-split">
        <div className="section-heading">
          <p className="eyebrow">CLARITY &amp; TRUST</p>
          <h2>Clear expectations. Responsible work.</h2>
        </div>
        <div className="about-copy">
          <p>We believe trust comes from being clear about what we will do and accountable for what we deliver. Clients should understand the scope, price and expected output before work begins.</p>
          <p>We communicate openly, handle client information responsibly and address issues that could materially affect the agreed work.</p>
        </div>
      </div>
    </section>

    <section className="directory-cta about-final-cta">
      <div>
        <p className="eyebrow">START WITH THE QUESTION</p>
        <h2>Order one of our services, or discuss the requirements with us first.</h2>
        <p>Explore the standard services and fixed prices, review illustrative analytical work, or request a free consultation when you need help clarifying the right scope.</p>
      </div>
      <div className="cta-row">
        <Link className="button" href="/services">Explore services ↗</Link>
        <Link className="button secondary" href="/contact">Discuss a project</Link>
      </div>
    </section>
  </main>;
}
