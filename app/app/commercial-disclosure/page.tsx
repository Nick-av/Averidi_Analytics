import Link from "next/link";
import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import ServiceProviderRequestForm from "@/components/support/ServiceProviderRequestForm";

export const metadata:Metadata={
 title:"Commercial Disclosure",
 description:"Legal and commercial information for purchasing Averidi Business Data & Analytics services.",
 alternates:{canonical:BRAND.siteUrl+"/commercial-disclosure"},
 robots:{index:false,follow:true},
};

export default function CommercialDisclosure(){
 return <main className="shell legal-page"><article className="card prose legal-card">
  <p className="eyebrow">LEGAL · COMMERCIAL DISCLOSURE</p>
  <h1>Commercial Disclosure</h1>
  <p><strong>Disclosure under Japan&apos;s Act on Specified Commercial Transactions</strong></p>
  <p className="legal-updated">Last updated: October 7, 2026</p>
  <p>This page provides commercial information concerning paid services offered under the Averidi Business Data &amp; Analytics brand.</p>

  <h2>Service provider information</h2>
  <p><strong>Trade name:</strong> Averidi Business Data &amp; Analytics</p>
  <p>The service provider&apos;s name, business address and telephone number will be provided without delay upon request in accordance with applicable law.</p>

  <h3>Request Service Provider Information</h3>
  <ServiceProviderRequestForm/>

  <h2>Prices</h2>
  <p>Prices for standard Averidi services are displayed on the applicable service and ordering pages before an order is submitted. Custom work or work outside a published standard service scope is quoted separately and proceeds only after the customer accepts the applicable price. Averidi Analyst is offered as a recurring subscription at the price displayed before subscription checkout.</p>

  <h2>Additional charges</h2>
  <p>Any taxes or other charges that Averidi is legally required to collect will be displayed or applied as required by the applicable transaction. Customers are responsible for any fees independently imposed by their bank, card issuer, payment provider or currency-conversion provider. No shipping charges apply because Averidi provides digital and professional services rather than physical goods.</p>

  <h2>Payment methods</h2>
  <p>Available payment methods are displayed during checkout. Payments are processed through the payment provider presented at checkout.</p>

  <h2>Payment timing</h2>
  <p>For one-time services, payment is due through the applicable checkout after the order has been created and before paid project work proceeds. For recurring services, including Averidi Analyst and other recurring services where offered, the applicable subscription fee is charged according to the billing cycle disclosed before the subscription is confirmed.</p>

  <h2>Service commencement and delivery</h2>
  <p>For standard one-time services using standard timing, the project is assigned a one-week delivery deadline from order placement, subject to the requirements of the selected service and the customer providing the information and usable data necessary to perform the work.</p>
  <p>A customer-requested deadline is not confirmed merely by submitting it. The confirmed project deadline is recorded separately in the project workspace. Where required information or usable data is missing, delivery timing may be adjusted as described in the <Link href="/terms">Terms of Service</Link>.</p>
  <p>For subscription services, access and applicable service periods are governed by the subscription terms presented at purchase and the Terms of Service.</p>

  <h2>Cancellations and refunds</h2>
  <p>For a paid one-time project, a cancellation/refund request submitted within 24 hours of order placement is eligible for a 100% refund of the one-time project amount actually paid; a request submitted more than 24 hours and up to 72 hours after order placement is eligible for a 50% refund; after 72 hours, the one-time project payment is normally non-refundable.</p>
  <p>Exceptions may apply where required by law, in cases of Averidi non-performance, duplicate or billing errors, or other circumstances addressed in the Terms of Service.</p>
  <p>Required revisions within the agreed project scope are included at no additional charge. New questions, datasets, deliverables or materially expanded analysis constitute new work rather than a revision.</p>

  <h2>Recurring services</h2>
  <p>Recurring services are billed at the amount and billing frequency disclosed before subscription. A recurring subscription may be cancelled for the end of the current paid billing period. Unless mandatory rights or separately stated terms require otherwise, the current paid period normally remains non-refundable and is not prorated merely because cancellation is requested during that period. No further recurring charge should be created after cancellation becomes effective.</p>
  <p>Specific conditions applicable to Averidi Analyst and other recurring services are described in the Terms of Service and at the applicable checkout.</p>

  <h2>Digital services</h2>
  <p>Averidi provides professional and digital services. No physical product is shipped. Analytical outputs, reports, dashboards, files and other project deliverables are provided through the applicable Averidi project workspace or another agreed delivery method.</p>

  <h2>Other terms</h2>
  <p>Use of Averidi services is subject to the <Link href="/terms">Terms of Service</Link>. Information concerning the collection, use, storage and handling of personal and project information is provided in the <Link href="/privacy">Privacy Policy</Link>. Nothing in this disclosure limits rights or protections that cannot lawfully be excluded under applicable law.</p>
 </article></main>;
}
