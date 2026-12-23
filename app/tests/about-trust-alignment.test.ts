import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("About page explains Averidi without invented social proof",()=>{
  const about=readFileSync("app/about/page.tsx","utf8");
  assert.match(about,/WHY AVERIDI/);
  assert.match(about,/WHO WE HELP/);
  assert.match(about,/OUR TEAM/);
  assert.match(about,/ANALYTICAL STANDARDS/);
  assert.match(about,/WHAT CLIENTS CAN EXPECT/);
  assert.match(about,/Question and scope/);
  assert.match(about,/Calculation checks/);
  assert.match(about,/Method and validation/);
  assert.match(about,/illustrative analytical work/);
  assert.doesNotMatch(about,/\bclients served\b|\byears of experience\b|\baward[- ]winning\b|\bindustry[- ]leading\b/i);
});

test("About trust claims remain aligned with contractual operating rules",()=>{
  const about=readFileSync("app/about/page.tsx","utf8");
  const terms=readFileSync("app/terms/page.tsx","utf8");
  for(const phrase of [
    "fixed price",
    "customer-specific deliverables",
  ]){
    const pattern=new RegExp(phrase.replace(/[-/\\^$*+?.()|[\]{}]/g,"\\$&"),"i");
    assert.match(about,pattern);
    assert.match(terms,pattern);
  }
  assert.match(about,/Revisions within the agreed scope are provided at no extra charge/i);
  assert.match(terms,/included at no additional charge/i);
  assert.match(about,/data quality, assumptions and context/);
  assert.match(terms,/estimates, not guarantees/i);
  assert.match(about,/handle client information responsibly/i);
  assert.match(terms,/does not sell, publish or disclose customer project data to unrelated third parties/i);
});

test("methodology documents checks as conditional discipline rather than universal guarantees",()=>{
  const methodology=readFileSync("app/methodology/page.tsx","utf8");
  assert.match(methodology,/Source and definition checks/);
  assert.match(methodology,/Transformation checks/);
  assert.match(methodology,/Reconciliation checks/);
  assert.match(methodology,/Model evaluation/);
  assert.match(methodology,/Interpretation checks/);
  assert.match(methodology,/Not every check applies identically to every service/);
  assert.match(methodology,/No unsupported certainty/);
  assert.match(methodology,/No guaranteed forecasts/);
});

test("contact separates consultation, service finding, diagnostic work, custom scope and NDA needs",()=>{
  const contact=readFileSync("app/contact/page.tsx","utf8");
  const api=readFileSync("app/api/leads/route.ts","utf8");
  const schema=readFileSync("prisma/schema.prisma","utf8");
  assert.match(contact,/A free consultation is separate from the paid \$99 Data (?:&|&amp;) Business Check/i);
  assert.match(contact,/PRE_ORDER_CONSULTATION/);
  assert.match(contact,/CUSTOM_PROJECT/);
  assert.match(contact,/NDA_CONFIDENTIALITY/);
  assert.match(contact,/You do not need to upload project data through this contact form/);
  assert.match(contact,/standard NDA is mutual/);
  assert.match(api,/inquiryTypes=new Set\(\["GENERAL","PRE_ORDER_CONSULTATION","CUSTOM_PROJECT","NDA_CONFIDENTIALITY"\]\)/);
  assert.match(schema,/inquiryType String @default\("GENERAL"\)/);
});

test("homepage trust signals describe real operating safeguards and do not look clickable when they are not",()=>{
  const home=readFileSync("app/page.tsx","utf8");
  assert.match(home,/Question-first analytical approach/);
  assert.match(home,/Analytical checks/);
  assert.match(home,/Confidential project-data handling/);
  assert.match(home,/Customer-specific deliverable ownership/);
  assert.match(home,/Transparent fixed prices and defined scope/);
  assert.match(home,/Free revisions within the scope/);
  assert.doesNotMatch(home,/trust-item-v3[^>]*>[\s\S]{0,250}<i>↗<\/i>/);
  assert.match(home,/How Averidi works and checks analysis/);
});

test("customer-facing standard turnaround is one week from order placement",()=>{
  const presentation=readFileSync("lib/service-presentation.ts","utf8");
  const services=readFileSync("app/services/page.tsx","utf8");
  const seed=readFileSync("prisma/seed.ts","utf8");
  assert.doesNotMatch(presentation,/turnaround:"(?:1–2|From 2|From 3|5–7|7–10) business days"/);
  assert.doesNotMatch(seed,/turnaround:"(?:1-2|2-4|3-5|4-6|5-7|7-10) business days"/);
  assert.match(services,/One week from order placement · Data can be attached now or later/);
  assert.equal((presentation.match(/turnaround:"One week from order placement"/g)||[]).length,7);
  assert.equal((presentation.match(/turnaround:"Monthly"/g)||[]).length,1);
});

test("Example Work connects analytical proof to methodology and legal trust paths",()=>{
  const portfolio=readFileSync("app/portfolio/page.tsx","utf8");
  const casePage=readFileSync("app/portfolio/[slug]/page.tsx","utf8");
  for(const href of ["/methodology","/privacy","/terms"]){
    assert.match(portfolio,new RegExp('href="'+href.replace(/\//g,"\\/")+'"'));
    assert.match(casePage,new RegExp('href="'+href.replace(/\//g,"\\/")+'"'));
  }
  assert.match(portfolio,/ecommerce sales, customer analysis and sales forecasting/i);
  assert.match(casePage,/BUSINESS DATA ANALYSIS/);
});

test("legal pages preserve the approved confidentiality, ownership, retention and refund boundaries",()=>{
  const terms=readFileSync("app/terms/page.tsx","utf8");
  const privacy=readFileSync("app/privacy/page.tsx","utf8");
  assert.match(terms,/optional and is not required for Averidi(?:'|&apos;)s baseline confidentiality obligations/i);
  assert.match(terms,/customer-specific deliverables created for an order transfers to you automatically upon delivery/i);
  assert.match(terms,/100% refund of the one-time project amount actually paid/i);
  assert.match(terms,/more than 24 hours and up to 72 hours.*50% refund/i);
  assert.match(terms,/after 72 hours.*normally non-refundable/i);
  assert.match(terms,/end of the current paid billing period/i);
  assert.match(terms,/normally remains non-refundable and is not prorated/i);
  assert.match(privacy,/90 days after the project closes/i);
  assert.match(privacy,/NDA records and signed NDA PDFs are treated as contractual\/confidentiality records/i);
  assert.match(privacy,/Stripe for payment processing/i);
  assert.match(privacy,/configured email-delivery provider/i);
  assert.match(terms,/href="\/portfolio"/);
  assert.match(privacy,/href="\/portfolio"/);
});

test("draft NDA cannot silently become an execution-ready legal document",()=>{
  const nda=readFileSync("legal/standard-mutual-nda-template.md","utf8");
  assert.match(nda,/DRAFT — REQUIRES PROFESSIONAL LEGAL REVIEW BEFORE USE OR SIGNATURE/);
  assert.match(nda,/\[AVERIDI LEGAL ENTITY\]/);
  assert.match(nda,/\[AVERIDI CONTRACTING ADDRESS\]/);
  assert.match(nda,/\[GOVERNING JURISDICTION\]/);
  assert.match(nda,/\[VENUE — TO BE CONFIRMED BY COUNSEL\]/);
  assert.match(nda,/must not generate or send this Markdown file as an executed NDA/i);
});

