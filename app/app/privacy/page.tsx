import Link from "next/link";
import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Averidi collects, uses and handles account, order, project, analytics and support information.",
  alternates: { canonical: BRAND.siteUrl + "/privacy" },
};

export default function Privacy(){
  return <main className="shell legal-page">
    <article className="card prose legal-card">
      <p className="eyebrow">LEGAL · PRIVACY</p>
      <h1>Privacy Policy</h1>
      <p className="legal-updated">Last updated: November 22, 2026</p>
      <p>This Policy explains how Averidi handles information through its website, customer accounts, ordering system, project workspaces, support functions and business data and analytics services.</p>

      <h2>1. Information we collect</h2>
      <p>Depending on how you use Averidi, information can include your name, email address, optional company and contact details, account and verification information, order and questionnaire responses, project descriptions, requested deadlines, uploaded files, project messages, revision requests, support messages, invoices, payment and subscription status, notifications and records associated with service delivery.</p>
      <p>Authentication and security systems also process information needed to protect accounts and services, including session records and information used for rate limiting and request security.</p>

      <h2>2. Business and project data</h2>
      <p>Files, datasets and other information supplied for an order are used to review and deliver that project, communicate about it, produce agreed deliverables and provide related support. Uploaded files are associated with the relevant order and access to project information is controlled through customer account or secure order access.</p>
      <p>Project data may itself contain information about other individuals. Customers are responsible for ensuring that they are permitted to provide that information for the requested work. Averidi treats non-public customer project data as confidential and uses it for the project and related service operations rather than treating it as public information.</p>
      <p>Averidi Analyst is a standalone subscription. Subscribers may upload supported business-data files or use an authenticated live source without ordering another Averidi service. Analyst preserves the supplied source, creates a protected analytical copy, profiles data quality, applies bounded safe normalization and infers analytical field roles automatically. Material preparation and semantic decisions are recorded with the dataset version.</p>

      <h2>3. Accounts, authentication and cookies</h2>
      <p>Averidi uses cookies necessary for signed-in sessions and secure order access. Current session and order-access cookies are HTTP-only, use SameSite protections and are configured for secure transmission in production. They can remain valid for up to 30 days unless they expire or are cleared earlier.</p>
      <p>Password credentials are stored as password hashes rather than readable passwords. Verification and password-reset processes use time-limited token records.</p>

      <h2>4. Orders, project workspaces and communications</h2>
      <p>Order records can include selected services, prices, project information, questionnaire responses, uploaded files, messages, deliverables, revisions and project status. Order Chat and Support messages are stored so the relevant request or project can be handled and its history maintained.</p>
      <p>Averidi may send transactional email relating to account verification, password reset, orders, payments, project notifications and support. The current application uses an email-delivery provider to send these messages.</p>

      <h2>5. Payments and subscriptions</h2>
      <p>Stripe processes one-time payments and recurring subscription checkout. Averidi sends information needed to create the checkout, such as the customer email, order or service description, amount, currency and internal order or subscription identifiers. Stripe sends payment and subscription status events back to Averidi so orders, invoices, payment records and subscriptions can be updated.</p>
      <p>Payment-card details are handled through Stripe&apos;s payment process rather than stored as card numbers in the Averidi application.</p>

      <h2>6. Website analytics</h2>
      <p>Averidi currently records first-party website analytics events to understand use of the site. For page views, this can include the page path, referring page, UTM source, medium and campaign values, and a grouped traffic-source label. When a visitor is signed in, an analytics event may be associated with that customer account.</p>
      <p>The current page-view implementation sends these analytics records to Averidi&apos;s own application rather than loading a third-party advertising tracker for that purpose.</p>

      <h2>7. Affiliate referrals and partner records</h2>
      <p>If you follow an Averidi affiliate referral link, the referral route may store a signed, HTTP-only, first-party cookie for up to 30 days. The cookie identifies the referral click and its expiry; it is used to preserve the first valid referral attribution while you browse and, where applicable, create or sign in to an account. The cookie is not used as an advertising tracker across unrelated websites. You can clear it through your browser settings, although doing so may prevent referral attribution from being retained.</p>
      <p>For affiliate program operation, Averidi records referral-click information such as the affiliate reference, click time, landing path, referring website host, selected UTM campaign values, and a hashed visitor key used to associate repeat referral activity. The affiliate click record does not store the visitor&apos;s raw IP address. If you create or sign in to an account and the referral is valid, the referral may be associated with that account for eligible purchases and subscription payments under the published affiliate terms.</p>
      <p>For affiliate applicants and partners, Averidi processes application details such as name, email, website, promotion channels and plan, accepted terms version and timestamp, affiliate status, PayPal payout email, referral activity, commission and adjustment records, payout amounts, payment references, and administrative review records. These details are used to review applications, operate attribution, calculate and reconcile commissions, make manual payouts, prevent abuse, and respond to enquiries. PayPal details and payout information are used when manually arranging payments through PayPal. Affiliate portal information is restricted to the relevant partner and authorized Averidi administrators; referred customers&apos; personal details are not displayed in the affiliate portal.</p>

      <h2>8. How we use information</h2>
      <p>Information is used to create and secure accounts; create, administer and deliver orders; review and analyze project data; provide deliverables; process and reconcile payment status; operate recurring services; communicate with customers; respond to support requests; maintain service and security records; understand website use; prevent abuse; and operate and improve Averidi&apos;s services.</p>

      <h2>9. Averidi Analyst and automated analytics processing</h2>
      <p>Averidi Analyst uses Averidi&apos;s deterministic analytics and modeling code to prepare supported business data, plan bounded analytical operations, calculate results and preserve supporting evidence. Verified business calculations are not delegated to a hosted language-model provider.</p>
      <p>In production, Averidi Analyst uses a hosted language-model provider for bounded language understanding, analytical planning and explanation. Averidi sends bounded context needed for those functions, which may include the customer&apos;s question, approved field and metric metadata, limited observed field values, and bounded conversation or working-memory context. Raw dataset rows and records are excluded from the hosted-model request by Averidi&apos;s request-bounding layer. Proposed analytical plans are validated against approved dataset fields and supported operations before Averidi code performs the calculation. The hosted language layer is not permitted to execute arbitrary code, SQL, filesystem operations or unrestricted tools.</p>
      <p>Analyst can also create deterministic month-over-month comparisons and customer-configured KPI threshold alerts from approved metrics. Alert triggering is performed by Averidi&apos;s calculation logic rather than delegated to the AI model. Customers may save verified Analyst answers and may opt into scheduled monthly summaries. When email delivery is enabled for a summary or an alert fires, the relevant summary or alert text is sent through Averidi&apos;s configured transactional email provider.</p>
      <p>Advanced Analyst can derive forecasts, scenario outputs, statistical anomaly evidence and bounded predictive-model evaluations from approved customer data. Forecasts and anomaly records retain the source-version lineage used to calculate them and are removed when a retained source version in that lineage is removed. Predictive-model evaluations are bound to their approved dataset version and are removed with that version.</p>
      <p>Customers may create an authenticated inbound Analyst webhook. Averidi stores only a one-way hash of the webhook secret. Each delivery is treated as a complete dataset snapshot, stored within the subscriber&apos;s protected Analyst workspace and passed through the same autonomous preparation and semantic-reconciliation controls as a manual upload. Schema changes are recorded rather than routed to a human reviewer.</p>

      <h2>10. When information is shared</h2>
      <p>Customer project data is not sold, published or disclosed to unrelated third parties. Information may be processed by service providers where necessary to operate Averidi securely and deliver the service—for example, Stripe for payment processing and the configured email-delivery provider for transactional email—subject to appropriate safeguards where applicable. For Averidi Analyst, the configured hosted language-model provider processes the bounded context described above for language understanding, planning and explanation. Averidi&apos;s request-bounding layer excludes raw dataset rows and records from those hosted-model requests. Information may also be disclosed where required by law, to protect the rights or security of Averidi or others, or as part of a legitimate business reorganization subject to appropriate safeguards.</p>
      <p>Averidi does not make customer project files public merely because they are uploaded for a project. Published <Link href="/portfolio">portfolio material</Link> shows how business data analysis can support clear findings and practical decisions.</p>

      <h2>11. Storage and security</h2>
      <p>The application uses access controls for accounts and orders, hashed passwords and session tokens, same-origin checks on sensitive requests, rate limiting for selected actions, file-type and file-size validation, and audit or operational records for parts of the service. Uploaded project files are stored in the configured Averidi upload storage and linked to the relevant order.</p>
      <p>No online system can guarantee absolute security. Customers should avoid submitting information that is unnecessary for the agreed project and should contact Support if they suspect unauthorized access.</p>

      <h2>12. Retention and deletion</h2>
      <p>For a completed or cancelled one-time project, retained project files, project attachments and retained deliverable files are normally kept in active project storage for 90 days after the project closes and are then deleted through Averidi&apos;s retention process. For Monthly Analytics, data files for a delivered monthly cycle are normally deleted after the same 90-day period. Standalone Averidi Analyst workspace data is normally scheduled for deletion 90 days after the Analyst subscription ends unless the subscription is reactivated before deletion. Analyst source files, prepared copies and derived workspace records are covered by that standalone lifecycle.</p>
      <p>The 90-day period is the standard project-data schedule. A different period may apply where required by law, reasonably necessary for an unresolved matter, or agreed with the customer. A customer may request earlier deletion after a project is completed or cancelled. Averidi reviews the request before carrying it out, and where necessary the automatic deletion schedule can be placed on an auditable hold or rescheduled with a recorded reason.</p>
      <p>Deleting project files does not mean that every record connected with the customer or transaction is deleted. Order records, invoices, payment records, contracts or confidentiality records, consent records, audit and security records, support records and similar business records follow separate retention periods based on accounting, security, dispute-handling, contractual and legal needs. NDA records and signed NDA PDFs are treated as contractual/confidentiality records rather than project-data files and therefore are not automatically deleted on the 90-day project-data schedule.</p>

      <p>Affiliate application, accepted-terms, referral attribution, commission, adjustment, payout and administrative audit records may be retained separately from project files for as long as reasonably necessary to administer the affiliate relationship, reconcile payments, address disputes, prevent abuse, and meet applicable accounting or legal requirements. Referral cookies expire at the end of their stated attribution window or may be cleared earlier through browser settings. A privacy request can be sent to support@averidi.com and will be assessed under applicable law.</p>

      <h2>13. Privacy requests and choices</h2>
      <p>You may contact Averidi to ask about personal information associated with you, request correction or deletion, or raise another privacy concern. Available rights can vary according to where you live and the law that applies. Averidi will assess requests under applicable requirements and may need to verify the requester&apos;s identity before acting.</p>

      <h2>14. International use</h2>
      <p>Averidi is an online service and customers may access it from different locations. Service providers and systems involved in operating the service may process information in locations different from your own. Where applicable law requires safeguards for an international transfer, the appropriate requirements must be followed.</p>

      <h2>15. Children&apos;s privacy</h2>
      <p>Averidi is a business data and analytics service and is not directed to children. Do not create an account or submit personal information through the service if you are not legally able to use the service.</p>

      <h2>16. Third-party services and links</h2>
      <p>The website may direct you to third-party services such as a payment provider. Their handling of information is governed by their own privacy practices when information is processed independently by them.</p>

      <h2>17. Changes to this Policy</h2>
      <p>This Policy may be updated as Averidi&apos;s services, systems or legal requirements change. The current version will be published on this page with its updated date.</p>

      <h2>18. Contact</h2>
      <p>Use the <Link href="/support">Support page</Link> for privacy questions, access, correction or deletion requests, or concerns about project information. See the <Link href="/terms">Terms of Service</Link> for the contractual rules governing use of Averidi.</p>
    </article>
  </main>;
}
