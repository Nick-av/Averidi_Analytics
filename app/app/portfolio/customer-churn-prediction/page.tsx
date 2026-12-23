import Link from "next/link";
import type {Metadata} from "next";
import {BRAND} from "@/lib/brand";
import {serializeJsonLd} from "@/lib/json-ld";
import SlideDeck from "./SlideDeck";
import styles from "./customer-retention.module.css";

const title="AI-Powered Customer Retention System for Company A";
const metadataTitle="Customer Churn Prediction & Retention — Example Work";
const description="Customer churn prediction example for a US telecommunications company using XGBoost, model evaluation, explainability and targeted retention analysis.";
const url=BRAND.siteUrl+"/portfolio/customer-churn-prediction";

export const metadata:Metadata={
  title:metadataTitle,
  description,
  keywords:["customer churn prediction","telecommunications analytics","subscriber churn","customer retention analytics","XGBoost churn prediction","predictive modeling"],
  alternates:{canonical:url},
  openGraph:{title:metadataTitle,description,url,type:"article",siteName:BRAND.name,images:[{url:BRAND.socialImagePath}]},
  twitter:{card:"summary_large_image",title:metadataTitle,description,images:[BRAND.socialImagePath]}
};

export default function CustomerRetentionPortfolio(){
  const articleSchema={"@context":"https://schema.org","@type":"Article","@id":url+"#example","headline":title,"description":description,"url":url,"author":{"@id":BRAND.siteUrl+"/#organization"},"publisher":{"@id":BRAND.siteUrl+"/#organization"},"about":["Customer churn prediction","Telecommunications","Subscriber churn","Customer retention","Predictive modeling","Machine learning","XGBoost"]};
  const breadcrumbSchema={"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Home","item":BRAND.siteUrl},{"@type":"ListItem","position":2,"name":"Example Work","item":BRAND.siteUrl+"/portfolio"},{"@type":"ListItem","position":3,"name":title,"item":url}]};

  return <main className={styles.page}>
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:serializeJsonLd(articleSchema)}}/>
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:serializeJsonLd(breadcrumbSchema)}}/>

    <nav className={styles.breadcrumbs} aria-label="Breadcrumb"><Link href="/portfolio">Example Work</Link><span>/</span><span>Customer retention</span></nav>

    <section className={styles.hero}>
      <div className={styles.heroCopy}>
        <p className={styles.eyebrow}>ADVANCED ANALYTICS · PREDICTIVE MODELING</p>
        <h1>{title}</h1>
        <p>Company A, a telecommunications company operating in the United States, was experiencing a decline in its customer and subscriber base. This project used historical subscriber data and machine learning to identify customers at risk of churn, understand the factors influencing their likelihood of leaving, and support targeted retention decisions.</p>
      </div>
      <div className={styles.heroFacts} aria-label="Presentation facts">
        <div><small>Presentation</small><strong>14 slides</strong></div>
        <div><small>Model reported</small><strong>XGBoost</strong></div>
        <div><small>Records described</small><strong>100,000 customers</strong></div>
        <div><small>Decision threshold</small><strong>0.330</strong></div>
      </div>
    </section>

    <section className={styles.disclosure} aria-labelledby="challenge-heading">
      <h2 id="challenge-heading">The Challenge</h2>
      <p>Company A is a telecommunications company operating in the United States. The company was experiencing a decline in its customer and subscriber base. It needed a way to identify subscribers at risk of leaving, understand the factors contributing to customer churn, and take targeted retention action before those customers were lost.</p>
      <h3>Our Approach</h3>
      <p>The project developed an AI-powered customer retention system using historical subscriber data and machine learning. The system was designed to predict churn risk, identify the factors influencing customer departures, and support proactive, targeted retention strategies.</p>
    </section>

    <SlideDeck/>

    <section className={styles.disclosure} aria-labelledby="project-summary-heading">
      <h2 id="project-summary-heading">Project Summary</h2>
      <p>Historical subscriber data was analyzed to identify patterns associated with customer churn. The project progressed from exploratory churn analysis and feature engineering to an XGBoost classification model designed to identify subscribers with elevated churn risk.</p>
      <p>The model was evaluated on a 15,000-customer test set using a decision threshold of 0.330. The presentation reports a ROC-AUC of 0.695, recall of 91.4%, precision of 55.2%, and an F1 score of 0.688.</p>
      <p>The resulting system was designed to support proactive retention by identifying high-risk subscribers, explaining the factors contributing to their churn risk, and helping prioritize targeted retention actions.</p>
    </section>

    <section className={styles.context} aria-labelledby="project-context-heading">
      <div>
        <p className={styles.kicker}>PROJECT CONTEXT</p>
        <h2 id="project-context-heading">What the Analysis Demonstrates</h2>
        <p>The analysis moves from the customer churn problem and exploratory findings to a predictive early-warning system for identifying subscribers at risk of leaving. It describes feature engineering, an XGBoost model, a 15,000-customer test set, a 0.330 decision threshold, customer-level explanations, and suggested retention actions tied to identified risk factors.</p>
        <p className={styles.sourceNote}>The presentation also contains its own references and a commercial quotation. Those slides are retained in the viewer in their original order and wording.</p>
        <div className={styles.actions}><Link href="/services/predictive-modeling">Explore Predictive Modeling →</Link><Link href="/portfolio">View all Example Work →</Link></div>
      </div>
      <div>
        <p className={styles.sourceNote}>The model was evaluated on its ability to distinguish churn risk and identify at-risk subscribers for retention intervention.</p>
        <div className={styles.metrics} aria-label="Model metrics reported in the presentation">
          <div className={styles.metric}><small>Reported ROC-AUC</small><strong>0.695</strong></div>
          <div className={styles.metric}><small>Reported Recall</small><strong>91.4%</strong></div>
          <div className={styles.metric}><small>Reported Precision</small><strong>55.2%</strong></div>
          <div className={styles.metric}><small>Reported F1</small><strong>0.688</strong></div>
        </div>
      </div>
    </section>

    <nav className={styles.footerNav} aria-label="Example Work navigation"><Link href="/portfolio">← Back to Example Work</Link></nav>
  </main>;
}
