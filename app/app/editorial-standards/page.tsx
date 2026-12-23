import Link from "next/link";
import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { serializeJsonLd } from "@/lib/json-ld";
import { editorialPrinciples } from "@/lib/editorial-evidence";

const url=BRAND.siteUrl+"/editorial-standards";
export const metadata: Metadata={
 title:"Editorial & Evidence Standards",
 description:"How Averidi creates, reviews, sources and updates analytics guidance using evidence.",
 alternates:{canonical:url},
 openGraph:{title:"Averidi Editorial & Evidence Standards",description:"How Averidi creates, sources and maintains public analytics guidance.",url,type:"website",siteName:BRAND.name,images:[{url:BRAND.socialImagePath}]},
 twitter:{card:"summary_large_image",images:[BRAND.socialImagePath]},
};

const sections=[
 ["Evidence before authority","Averidi does not treat a confident statement as evidence. When public guidance depends on an external factual or technical claim, the preferred reference is a primary source, standards body, government source or original technical documentation. Secondary sources are used only when they add necessary context."],
 ["Analysis versus interpretation","Observed values, calculated results, assumptions and business interpretation are different things. Public guidance and analytical examples should keep those distinctions visible so a reader can tell what the data establishes and what requires judgment."],
 ["Analytics in practice","Averidi’s analytics content explains business questions, data analysis methods, findings and the decisions they can inform."],
 ["Sources and references","Where a guide materially relies on an external technical source, the article can display a Sources & further reading section with the publisher, source title and why it is relevant. A reference supports the specific concept it is attached to; its presence does not imply endorsement of Averidi."],
 ["Updates and corrections","Guidance should be updated when a material method, source, product capability or business rule changes. Published and updated dates remain visible on Insight articles. Material inaccuracies should be corrected rather than preserved for appearance of consistency."],
 ["Commercial independence","Averidi's public guidance may link to a relevant Averidi service because readers may want help applying the method. That commercial path does not change the evidence standard: a service page is not used as proof of an external factual claim."],
] as const;

export default function EditorialStandards(){
 const schema={"@context":"https://schema.org","@type":"WebPage","@id":url+"#page",url,name:"Averidi Editorial & Evidence Standards",description:"How Averidi creates, reviews, sources and updates public analytics guidance.","about":{"@id":BRAND.siteUrl+"/#organization"},"isPartOf":{"@id":BRAND.siteUrl+"/#website"}};
 return <main className="page-shell editorial-page">
  <script type="application/ld+json" dangerouslySetInnerHTML={{__html:serializeJsonLd(schema)}}/>
  <nav className="breadcrumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><span>Editorial Standards</span></nav>
  <section className="directory-hero"><div><p className="eyebrow">EDITORIAL &amp; EVIDENCE STANDARDS</p><h1>Useful guidance should show where its confidence comes from.</h1><p className="directory-lead">These standards govern Averidi&apos;s public analytics guidance: how evidence is distinguished from interpretation, when external sources are used, how analytical methods are explained, and how published material is maintained.</p></div><div className="directory-facts"><span><b>Evidence</b> before unsupported claims</span><span><b>Sources</b> chosen for authority and relevance</span><span><b>Limits</b> kept visible</span></div></section>
  <section className="section"><div className="section-heading"><p className="eyebrow">CORE PRINCIPLES</p><h2>Five rules for public analytical guidance.</h2></div><ol className="editorial-principles">{editorialPrinciples.map((x,i)=><li key={x}><span>{String(i+1).padStart(2,"0")}</span><p>{x}</p></li>)}</ol></section>
  <section className="section tinted"><div className="section-heading"><p className="eyebrow">HOW THE STANDARD WORKS</p><h2>Authority should be inspectable, not implied.</h2></div><div className="editorial-standard-grid">{sections.map(([title,text])=><article key={title}><h3>{title}</h3><p>{text}</p></article>)}</div></section>
  <section className="section"><div className="about-split"><div className="section-heading"><p className="eyebrow">ANALYTICAL METHOD</p><h2>Editorial evidence and analytical validation are related, but not interchangeable.</h2></div><div className="about-copy"><p>The editorial standard governs what Averidi publishes. The Analytics Methodology explains how business-data work is defined, checked, validated and interpreted. Readers can inspect both rather than relying on a generic claim of expertise.</p><div className="about-trust-links"><Link className="text-link" href="/methodology">Read the Analytics Methodology ↗</Link><Link className="text-link" href="/insights">Browse Insights ↗</Link></div></div></div></section>
 </main>
}
