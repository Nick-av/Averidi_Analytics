import {PrismaClient} from "@prisma/client";
import {presentedServices} from "../lib/service-presentation";
import {canonicalQuestionnaireForService} from "../lib/service-questionnaires";

const db=new PrismaClient();

const processSteps=["Tell us what you want to understand","Place your order and add data when ready","We inspect and prepare the data","We analyze and interpret the results","We deliver the agreed output"];
const faq=["What file formats do you accept?||CSV, Excel, JSON, TXT and PDF files are supported for standard orders.","How much data can I send?||Standard orders accept up to 10 files at 25 MB each through the current upload flow.","When do I pay?||Your order is created first. You can complete payment and upload data from the order workspace; payment does not depend on data already being uploaded.","Can I provide more data later?||Yes. Additional files can be uploaded through the order workspace and discussed through Order Chat."];

const services=[
{name:"Data & Business Check",slug:"data-business-check",category:"Data Services",description:"A focused diagnostic of your available business data, key questions and useful next analytical steps.",price:99,turnaround:"One week from order placement",inputs:["Excel, CSV, Google Sheets export, or similar business data","A short description of what you want to understand"],deliverables:["Data quality and structure review","Key observations and business questions","Recommended next analytical steps"],suitableFor:["Businesses with data but no clear starting point","Owners who want an independent first look"],featured:true},
{name:"Data Cleaning",slug:"data-cleaning",category:"Data Services",description:"Clean inconsistent, duplicated or incomplete business data so it is ready for reliable analysis.",price:199,turnaround:"One week from order placement",inputs:["CSV or Excel files","Data dictionary or context where available"],deliverables:["Cleaned dataset","Cleaning summary","Key data-quality observations"],suitableFor:["Businesses with messy exports","Teams preparing data for analysis"],featured:false},
{name:"Data Preparation",slug:"data-preparation",category:"Data Services",description:"Transform raw business data into an analysis-ready structure with consistent fields and useful dimensions.",price:249,turnaround:"One week from order placement",inputs:["CSV or Excel files","Desired analysis or reporting purpose"],deliverables:["Analysis-ready dataset","Preparation notes","Field and structure summary"],suitableFor:["Businesses preparing recurring analysis","Teams combining operational exports"],featured:false},
{name:"Data Consolidation",slug:"data-consolidation",category:"Data Services",description:"Bring compatible datasets together into a structured source for reporting and analysis.",price:299,turnaround:"One week from order placement",inputs:["Multiple CSV or Excel exports","Description of how the sources relate"],deliverables:["Consolidated dataset","Source mapping summary","Data consistency notes"],suitableFor:["Businesses using multiple spreadsheets","Teams needing one reporting source"],featured:false},
{name:"KPI Analysis",slug:"kpi-analysis",category:"Business Analysis",description:"Identify and analyze the business performance measures that matter to your stated objectives.",price:249,turnaround:"One week from order placement",inputs:["Business data","Existing KPI definitions, if available","Business objective"],deliverables:["KPI analysis","Performance observations","KPI recommendations where appropriate"],suitableFor:["SMBs reviewing performance","Owners needing clearer performance measures"],featured:false},
{name:"Sales Analysis",slug:"sales-analysis",category:"Business Analysis",description:"Analyze sales performance, trends, products, channels and other dimensions available in your data.",price:299,turnaround:"One week from order placement",inputs:["Sales export or transaction data","Relevant product, channel or customer fields"],deliverables:["Sales analysis","Trend and performance findings","Business implications and recommendations"],suitableFor:["E-commerce and retail businesses","Businesses reviewing sales performance"],featured:true},
{name:"Marketing Analysis",slug:"marketing-analysis",category:"Business Analysis",description:"Analyze marketing performance, channels, campaigns and acquisition data to clarify what is changing.",price:299,turnaround:"One week from order placement",inputs:["Marketing or campaign data","Channel/campaign context"],deliverables:["Marketing analysis","Channel and campaign findings","Business implications"],suitableFor:["Marketing-led businesses","Teams comparing acquisition activity"],featured:false},
{name:"Customer Analysis",slug:"customer-analysis",category:"Business Analysis",description:"Analyze customer behavior, segments, purchasing patterns and available retention indicators.",price:349,turnaround:"One week from order placement",inputs:["Customer or transaction data","Relevant customer fields"],deliverables:["Customer analysis","Segments and behavior findings","Business implications"],suitableFor:["E-commerce and subscription businesses","Businesses exploring customer behavior"],featured:true},
{name:"Business Report",slug:"business-report",category:"Reporting & Dashboards",description:"Turn business data and analysis into a concise, decision-oriented report.",price:249,turnaround:"One week from order placement",inputs:["Business data","Questions or KPIs to cover"],deliverables:["Business report","Charts and tables where useful","Key findings and implications"],suitableFor:["Owners and managers","Businesses needing a shareable performance report"],featured:false},
{name:"Business Dashboard",slug:"business-dashboard",category:"Reporting & Dashboards",description:"Create a clear dashboard for monitoring the business metrics and dimensions relevant to your goals.",price:499,turnaround:"One week from order placement",inputs:["Business data","Preferred KPIs or reporting questions"],deliverables:["Business dashboard","KPI views","Dashboard notes and interpretation"],suitableFor:["SMBs needing recurring visibility","Teams replacing manual spreadsheet reporting"],featured:true},
{name:"Sales & Demand Forecasting",slug:"forecasting",category:"Advanced Analytics",description:"Use historical business data to build a practical forward-looking sales or demand forecast.",price:599,turnaround:"One week from order placement",inputs:["Historical sales or demand data","Time/date field and relevant dimensions"],deliverables:["Forecast model/output","Forecast visualization","Method and interpretation notes"],suitableFor:["Businesses with sufficient historical data","Teams planning inventory, sales or capacity"],featured:true},
{name:"Predictive Modeling",slug:"predictive-modeling",category:"Advanced Analytics",description:"Build a predictive model around a defined business outcome using suitable historical data.",price:899,turnaround:"One week from order placement",inputs:["Historical business dataset","Clearly defined target outcome","Relevant explanatory variables"],deliverables:["Predictive model output","Performance evaluation","Interpretation and business implications"],suitableFor:["Businesses with a specific predictive question","Teams with suitable historical data"],featured:false},
{name:"Reporting Automation",slug:"reporting-automation",category:"Reporting & Dashboards",description:"Reduce repetitive reporting work by designing an automated reporting workflow around your recurring data.",price:799,turnaround:"One week from order placement",inputs:["Recurring data export or source","Current reporting process","Desired reporting output"],deliverables:["Automation design","Automated reporting workflow where supported","Documentation and handover notes"],suitableFor:["Businesses repeating the same reports","Teams spending time on manual reporting"],featured:false},
{name:"Monthly Analytics",slug:"monthly-analytics",category:"Ongoing Analytics",description:"A recurring monthly analytics service covering performance, trends, insights and agreed reporting outputs.",price:399,turnaround:"Monthly",inputs:["Monthly business data","Agreed KPIs and reporting scope"],deliverables:["Monthly analytics report","Recurring performance insights","Agreed dashboard/report updates"],suitableFor:["Businesses wanting ongoing analytical support","Owners who want recurring performance visibility"],featured:true}
];

import {portfolioContent} from "../lib/portfolio-content";
const portfolio=portfolioContent;

const articles=[
{
slug:"small-business-sales-analysis",
title:"How Small Businesses Can Use Sales Analysis",
category:"Sales Analysis",
excerpt:"A practical framework for turning sales transactions into useful answers about revenue, orders, products, customers and channels.",
content:`# Start with the business question

Sales analysis is most useful when it answers a specific business question. Instead of starting with a chart, start by deciding what you need to understand: whether sales are growing, which products are contributing, whether order value is changing, or which customers and channels are driving the result.

The available data determines how far the analysis can go. A typical sales dataset may contain dates, order IDs, product names, quantities, prices, customers and channels. You do not need every field for every question, but you do need consistent definitions and enough history to make the comparison meaningful.

## The core questions

A useful first pass usually asks:

- How are revenue and order volume changing over time?
- Which products or services contribute most to revenue?
- Is the change broad-based or concentrated in a few products or customers?
- Are average order values changing?
- Which sales channels or customer groups are moving differently?
- Are there periods where performance changes sharply?

These questions move the analysis from a headline total to the underlying drivers.

## A simple analysis workflow

**1. Check the source data.** Review dates, duplicates, missing values, currencies, product names and transaction definitions before calculating KPIs.

**2. Establish the baseline.** Calculate the measures that describe the current situation, such as revenue, orders and average order value.

**3. Compare periods.** Use consistent time periods so that increases and decreases are interpreted against a meaningful baseline.

**4. Break the result down.** Compare products, customers, channels or other dimensions that are actually available in the data.

**5. Interpret the change.** A useful finding explains what changed and where it changed. It should also identify what deserves further investigation rather than claiming a cause that the data cannot establish.

## Example: when revenue and orders move differently

Imagine an illustrative dataset where revenue increases by 18.4% while orders increase by 11.2%. The two measures are moving in the same direction, but revenue is growing faster than order volume.

That difference makes average order value worth examining. If average order value also increased, the business can investigate whether product mix, pricing, quantities per order or customer mix contributed to the change.

The comparison shows why revenue growth and order growth should be examined together.

## Common mistakes

A sales report can become misleading when it:

- compares periods with different definitions or incomplete dates;
- treats missing records as zero sales;
- mixes currencies without an explicit conversion approach;
- ranks products without considering whether the time periods are comparable;
- presents correlation as proof of causation;
- focuses on a single KPI without checking the underlying components.

## What a useful output should contain

For a small business, the first useful output does not need dozens of charts. A focused analysis can contain:

| Question | Useful measure | Useful breakdown |
| --- | --- | --- |
| Are sales changing? | Revenue and orders | Time |
| Is order value changing? | Average order value | Time |
| What contributes to sales? | Revenue | Product or service |
| Where is performance different? | Revenue or orders | Customer or channel |
| What deserves attention? | Largest changes | Relevant dimension |

The important part is connecting each measure to a decision or follow-up question.

## A practical next step

If the business already has transaction data but is unsure what it can reliably answer, the first step is often to inspect the data structure and quality before building a larger analysis. From there, the work can move into sales analysis, reporting or a dashboard depending on the question.

**Takeaway:** sales analysis is not simply calculating revenue. It is a structured process for finding meaningful changes, understanding where those changes occur and deciding what deserves attention next.`,
seoTitle:"Sales Analysis for Small Businesses: A Practical Guide",
metaDescription:"Learn how small businesses can use sales analysis to understand revenue, orders, products, customers and channels.",
relatedSlugs:["small-business-kpis","how-to-create-a-business-dashboard"],
featured:true
},
{
slug:"how-to-create-a-business-dashboard",
title:"How to Create a Business Dashboard",
category:"Dashboards",
excerpt:"A practical guide to planning a business dashboard around decisions, KPIs, data quality and useful views rather than decoration.",
content:`# Build the dashboard around decisions

A business dashboard should make an important question easier to answer. The first step is therefore not choosing colors, charts or software. It is deciding what someone needs to know when they open the dashboard.

For example, a management dashboard might need to answer whether sales are on track, which products are changing, whether customer activity is moving and which KPI needs attention. Each view should exist because it helps answer one of those questions.

## Start with a small KPI set

A dashboard becomes harder to use when every available metric is included. Start with a small set of measures connected to the business objective.

Useful KPI groups can include:

- Revenue and order volume for sales performance.
- Average order value for transaction-level behavior.
- Customer counts or repeat-purchase measures for customer activity.
- Channel or campaign measures where acquisition data is available.
- Operational measures when they directly support the decision being monitored.

The exact KPI set depends on the business. A metric is useful because of the question it answers, not because it is commonly displayed.

## Prepare the data before designing the view

A polished dashboard cannot compensate for unreliable source data. Before building the visual layer, check:

- field names and definitions;
- date ranges and missing periods;
- duplicate records;
- category consistency;
- units and currencies;
- calculations used to produce each KPI.

Documenting definitions is particularly important when a dashboard will be updated repeatedly. A KPI should mean the same thing from one reporting period to the next.

## Choose views that expose change

A dashboard is useful when important changes can be seen quickly. Depending on the question, this might require:

- a KPI headline for the current value;
- a trend view for movement over time;
- a comparison for products, channels or customer groups;
- a small table when exact values matter;
- a note explaining an important change.

Not every question needs a chart. Sometimes a clear comparison table is more useful.

## Example dashboard logic

Consider a sales dashboard containing three headline measures:

| KPI | Example value | Why it matters |
| --- | --- | --- |
| Revenue | Current period | Shows overall sales value |
| Orders | Current period | Shows transaction volume |
| Average order value | Revenue ÷ orders | Helps explain revenue movement |

If revenue rises while orders remain almost unchanged, average order value becomes an important part of the interpretation. The dashboard should make that relationship visible rather than forcing the user to calculate it manually.

## Common dashboard mistakes

Avoid:

- showing KPIs without definitions;
- adding charts that do not answer a business question;
- mixing incompatible time periods;
- using too many visual elements on the first screen;
- hiding important data-quality limitations;
- designing a dashboard before understanding the source data.

A dashboard is a reporting interface, not a substitute for analysis.

## A practical dashboard structure

A focused first version can follow this sequence:

**Headline:** the most important KPIs.

**Trend:** how the key measures are changing.

**Breakdown:** where the change is occurring.

**Detail:** exact values or records needed for investigation.

**Interpretation:** a short explanation of the most important movement.

This structure keeps the dashboard connected to decisions.

## When a dashboard is not the first step

If the business does not yet know which KPIs matter, or if the source data is inconsistent, building a dashboard immediately can create more confusion. A data check, cleaning exercise or KPI analysis may be the better starting point.

**Takeaway:** a useful dashboard is a decision tool. Start with the questions, establish reliable KPI definitions, prepare the data, then choose the simplest views that make important changes easy to understand.`,
seoTitle:"How to Create a Business Dashboard: Practical Guide",
metaDescription:"Learn how to plan a useful business dashboard around decisions, KPIs, reliable data and clear performance views.",
relatedSlugs:["small-business-sales-analysis","small-business-kpis"],
featured:false
},
{
slug:"small-business-kpis",
title:"Small Business KPIs: Where to Start",
category:"KPIs",
excerpt:"A practical guide to choosing KPIs that connect business objectives with measurable performance and consistent definitions.",
content:`# Start with the business objective

A KPI is useful when it helps answer an important business question. The goal is not to collect the largest possible set of numbers. It is to identify a manageable group of measures that show whether the business is moving in the direction that matters.

A business focused on sales growth will need different measures from a business focused on customer retention or operational efficiency.

## Connect objectives to measures

A simple framework is:

**Business objective → question → KPI → breakdown → action**

For example, if the objective is to improve sales performance, the question might be “Where is sales performance changing?” Revenue and orders can provide the starting point, while product, customer, channel and time breakdowns can help show where the change occurs.

## Common KPI groups

| Business area | Example KPI | What it can help show |
| --- | --- | --- |
| Sales | Revenue | Sales value over a defined period |
| Sales | Orders | Transaction volume |
| Sales | Average order value | Value generated per order |
| Customers | Active customers | Current customer activity |
| Customers | Repeat purchase rate | Repeat buying behavior |
| Marketing | Cost per acquisition | Acquisition efficiency where reliable cost and outcome data exist |
| Operations | On-time completion rate | Operational delivery performance |

These are examples, not a universal KPI list. The right measures depend on the business model and available data.

## Define every KPI

Two teams can use the same KPI name and calculate it differently. Before relying on a measure, document:

- the exact formula;
- the data source;
- the time period;
- inclusions and exclusions;
- currency or unit;
- update frequency.

For example, “revenue” should specify whether refunds, taxes, discounts or other adjustments are included.

## Look at movement, not only the current number

A KPI becomes more informative when it is compared consistently. Depending on the business question, useful comparisons include:

- current period versus previous period;
- current period versus the same period last year;
- actual versus a defined target;
- product or channel comparisons;
- customer-segment comparisons.

The comparison should match the question. A seasonal business may need year-over-year comparisons rather than only month-to-month comparisons.

## Example: interpreting three sales KPIs

Suppose a dashboard shows:

| KPI | Current movement | Possible analytical question |
| --- | --- | --- |
| Revenue | Up | What is contributing to the increase? |
| Orders | Up more slowly | Is average order value also increasing? |
| Average order value | Up | Which products or customers contribute to the change? |

The figures do not prove why performance changed. They identify the next questions to investigate.

## Common KPI mistakes

A KPI system becomes less useful when:

- too many metrics compete for attention;
- definitions change between reporting periods;
- targets are used without reliable baselines;
- a metric is treated as a cause rather than an indicator;
- data quality limitations are hidden;
- the KPI is disconnected from an actual decision.

A small, consistently defined set of useful measures is usually easier to manage than a large collection of loosely defined numbers.

## A practical starting process

If you are unsure where to begin:

1. Write down the business objective.
2. Turn it into a measurable question.
3. Identify the data available.
4. Select a small number of candidate KPIs.
5. Define each calculation and period.
6. Test the measures against the source data.
7. Review whether the KPIs actually help answer the original question.

If the available data cannot support the desired KPI, that is itself an important finding. The next step may be data cleaning, preparation or consolidation rather than immediately building a dashboard.

**Takeaway:** good KPIs connect business objectives to consistent measurements. Start with the decision, define the measure carefully and use comparisons to understand movement.`,
seoTitle:"Small Business KPIs: How to Choose and Use the Right Metrics",
metaDescription:"A practical guide to choosing small business KPIs, defining them consistently and using comparisons to understand performance.",
relatedSlugs:["small-business-sales-analysis","how-to-create-a-business-dashboard"],
featured:false
},
{
slug:"how-to-clean-business-data",
title:"How to Clean Business Data Before Analysis",
category:"Data Preparation",
excerpt:"A practical checklist for finding duplicates, missing values, inconsistent fields and other issues before business analysis.",
content:`# Clean the data before trusting the analysis

Data cleaning is the step between receiving an export and being able to use it confidently. It does not mean changing every unusual value. It means identifying issues that could affect the business question and documenting what was changed, retained or excluded.

## Start with the structure

Before changing records, inspect the dataset:

- What does one row represent?
- Which field identifies a record?
- Which columns contain dates, numbers, categories or free text?
- Are units and currencies consistent?
- What period does the file cover?
- Are there multiple files representing different sources or periods?

These questions establish the boundaries of the cleaning work.

## Check the common problem areas

Duplicate records can inflate totals. Missing values can make calculations incomplete. Inconsistent labels can split one category into several groups.

Typical checks include:

| Issue | What to check | Why it matters |
| --- | --- | --- |
| Duplicates | Repeated IDs or identical records | Can inflate counts and totals |
| Missing values | Required fields and calculation inputs | Can distort KPIs |
| Categories | Spelling and naming consistency | Can split groups |
| Dates | Format and valid range | Can break period comparisons |
| Numbers | Types, units and outliers | Can affect calculations |
| Currency | Currency field and conversion basis | Can make totals incomparable |

The correct treatment depends on the business context. A missing value should not automatically be replaced with zero.

## Keep a cleaning record

A professional cleaning process should leave an explanation of important transformations. Record what was checked, what was changed and why.

This is particularly important when the cleaned data will be reused for dashboards or recurring reports.

## What cleaning should not do

Cleaning should not silently change business meaning. If a value looks unusual but may be legitimate, flag it rather than deleting it simply because it is inconvenient.

Likewise, data cleaning should not be used to manufacture a desired result. The purpose is to create a more reliable analytical foundation.

## Practical next step

If the data is difficult to interpret, start with a data-quality review before building KPIs or dashboards. The review can show whether cleaning, preparation or consolidation is required.

**Takeaway:** reliable analysis begins with knowing what the data represents, identifying issues that affect the question and documenting the decisions made during cleaning.`,
seoTitle:"How to Clean Business Data Before Analysis",
metaDescription:"A practical guide to cleaning business data by checking duplicates, missing values, inconsistent fields, dates and units.",
relatedSlugs:["small-business-sales-analysis","small-business-kpis","why-business-data-does-not-match"],
featured:false
},
{
slug:"how-to-build-a-business-report",
title:"How to Build a Business Report That Leads to Decisions",
category:"Reporting",
excerpt:"A practical framework for turning business data into a concise report with KPIs, trends, findings and clear next questions.",
content:`# A business report should answer a question

A report becomes useful when a reader can understand what happened, why it deserves attention and what should be investigated next. The report does not need to contain every available number.

## Build the report around a decision

Start by defining the audience and the decision the report supports. A monthly management report, for example, may need to explain performance changes rather than reproduce the entire transaction dataset.

A focused structure is:

1. Headline KPIs.
2. Important changes.
3. Relevant breakdowns.
4. Findings and interpretation.
5. Questions or actions for follow-up.

## Use KPIs as anchors

KPIs provide the stable measures around which the report can be organized. Definitions should remain consistent between reporting periods.

A useful report distinguishes the number from its interpretation. “Revenue increased” is a measurement. “Revenue increased while order volume changed more slowly” is an analytical observation that suggests another question.

## Use charts selectively

A chart should make a comparison or trend easier to see. If the exact values are more important than the pattern, a table may be better.

Avoid filling the report with visual elements that do not change the reader's understanding.

## Separate finding from cause

Business data can show relationships and changes, but it may not prove the reason for those changes. A good report states what the data supports and identifies where further investigation is needed.

## Practical report checklist

| Section | Purpose |
| --- | --- |
| KPI summary | Establish the current position |
| Trend | Show movement over time |
| Breakdown | Locate the important change |
| Finding | Explain what the analysis shows |
| Next question | Define what deserves attention |

**Takeaway:** a good business report is a decision-support document. It reduces the work required to understand the data without pretending that every observed change has a proven cause.`,
seoTitle:"How to Build a Business Report for Small Business",
metaDescription:"Learn how to structure a business report around KPIs, trends, findings and practical decision-making.",
relatedSlugs:["how-to-create-a-business-dashboard","small-business-kpis","business-dashboard-vs-report","monthly-business-analytics-guide"],
featured:false
},
{
slug:"how-to-use-sales-forecasting",
title:"Sales Forecasting for Small Businesses: Where to Start",
category:"Forecasting",
excerpt:"A practical introduction to sales forecasting, including historical data, time periods, assumptions, uncertainty and interpretation.",
content:`# Forecasting starts with suitable history

A sales forecast uses historical observations to estimate future values. It can support planning, but the usefulness of a forecast depends heavily on the quality, coverage and behavior of the historical data.

## Check whether the data fits the question

Before forecasting, review:

- the length of available history;
- the consistency of the time intervals;
- missing periods;
- major changes in products, pricing or channels;
- obvious structural changes in the business;
- the forecast horizon required.

Six months of history may not answer the same question as several years of history, particularly when seasonality matters.

## Define the forecasting unit

Decide what is being forecast. It could be total monthly sales, weekly orders, product demand or another measurable outcome.

The forecast should use a time definition that matches the business decision. Inventory planning may require a different horizon from annual budgeting.

## Evaluate the result, not only the line

A forecast should be evaluated against historical observations or a suitable validation approach. The purpose is to understand how useful the forecasting method is for the stated question.

Forecasts also contain uncertainty. A single future number should not be presented as a guaranteed outcome.

## Example interpretation

Imagine a dataset showing sustained growth over recent periods. A forecast may extend that historical pattern into several future periods, but the interpretation should also discuss assumptions and limitations.

Sales forecasts use historical patterns to estimate future outcomes and support planning.

## Practical next step

If the business has historical sales data and a clearly defined planning question, first check whether the time series is suitable. Data preparation and quality checks should happen before selecting a forecasting approach.

**Takeaway:** forecasting is a structured estimate, not a promise. Start with appropriate historical data, define the business decision and explain the assumptions and uncertainty behind the output.`,
seoTitle:"Sales Forecasting for Small Businesses: A Practical Guide",
metaDescription:"Learn where to start with sales forecasting, including historical data, time periods, assumptions and forecast interpretation.",
relatedSlugs:["small-business-sales-analysis","small-business-kpis","predictive-modeling-for-small-business"],
featured:false
},
{
slug:"customer-analysis-for-small-business",
title:"Customer Analysis for Small Businesses: What to Look For",
category:"Customer Analysis",
excerpt:"A practical guide to using customer and transaction data to understand segments, purchasing behavior and customer value.",
content:`# Look beyond the customer count

Knowing how many customers a business has is useful, but it rarely explains customer behavior by itself. Customer analysis becomes more informative when it examines frequency, value, recency and meaningful segments available in the data.

## Start with the business question

Possible questions include:

- Which customer groups contribute most to sales?
- How frequently do customers purchase?
- Which segments are changing?
- Are repeat customers behaving differently from new customers?
- Which customers or segments deserve further investigation?

The available fields determine which questions can be answered reliably.

## Segment carefully

Segments can be based on characteristics such as customer type, geography, product behavior or purchasing frequency. The segmentation should have a business purpose.

A segment is not automatically useful simply because it can be created.

## Connect customer and transaction data

Customer analysis often requires combining customer records with transaction information. Check that IDs and relationships are consistent before calculating customer-level measures.

Useful measures may include:

| Measure | Question |
| --- | --- |
| Customer count | How many customers are active? |
| Revenue per customer | How much value is associated with each customer? |
| Purchase frequency | How often do customers buy? |
| Repeat purchase rate | How much activity comes from returning customers? |
| Segment share | Which groups contribute to the observed result? |

## Do not overstate the result

Customer data can reveal patterns, but a pattern does not automatically explain customer motivation. If the data shows that one segment purchases more often, the report can state that observation and identify possible questions for further research.

## Practical next step

If customer and transaction information already exists, begin by checking whether the records can be linked consistently. From there, segment and compare behavior around a defined business question.

**Takeaway:** customer analysis is most useful when it connects customer behavior to a business decision rather than producing segments for their own sake.`,
seoTitle:"Customer Analysis for Small Businesses: Practical Guide",
metaDescription:"Learn how small businesses can use customer and transaction data to analyze segments, purchasing behavior and customer value.",
relatedSlugs:["small-business-sales-analysis","small-business-kpis"],
featured:false
},
{
slug:"reporting-automation-for-small-business",
title:"Reporting Automation: When Repetitive Reporting Is Worth Automating",
category:"Reporting Automation",
excerpt:"A practical guide to deciding which recurring reporting tasks can be standardized or automated and what should remain under review.",
content:`# Start by mapping the current reporting process

Automation is most useful when a business repeatedly performs the same steps with sufficiently consistent inputs. Before automating anything, document how the report is produced today.

## Find the repeated work

Map:

- where the data comes from;
- how files are received;
- which transformations are repeated;
- which calculations are performed;
- how charts or tables are produced;
- who reviews the result;
- how the final report is distributed.

This exposes both automation opportunities and manual steps that exist for a reason.

## Standardize before automating

If the input structure changes every month, automation can become fragile. Standardizing file names, fields, definitions and reporting periods can make the workflow much more reliable.

Automation should not hide data-quality problems. A repeatable process can reproduce a bad input just as efficiently as a good one.

## Keep appropriate review points

Not every part of reporting should necessarily be automatic. A human review can remain useful for unusual movements, source-data issues or findings that require business context.

A practical workflow can therefore be:

**Recurring input → validation → transformation → calculation → report → review → delivery**

## Measure the improvement

The benefit of automation is not simply “less manual work.” Consider:

- time saved;
- consistency;
- reduction in repetitive errors;
- faster reporting;
- clearer ownership;
- easier handover.

## Practical next step

If the same report is rebuilt every week or month, document the current process first. Then identify which steps are stable enough to standardize or automate.

**Takeaway:** good reporting automation begins with a clear process and reliable inputs. Automate repeatable work while keeping appropriate validation and business review in the workflow.`,
seoTitle:"Reporting Automation for Small Businesses: Where to Start",
metaDescription:"A practical guide to deciding when recurring business reporting can be standardized or automated.",
relatedSlugs:["how-to-build-a-business-report","how-to-create-a-business-dashboard"],
featured:false
},
{
slug:"why-business-data-does-not-match",
title:"Why Business Data Does Not Match Across Reports",
category:"Data Preparation",
excerpt:"A reconciliation framework for finding why totals differ across spreadsheets, exports, dashboards or reporting systems before choosing which number to trust.",
content:`# Start by assuming the numbers may be answering different questions

Two reports can show different totals without either calculation being obviously broken. The difference may come from scope, timing, grain, filters, definitions or transformation rules.

The useful question is not “which number looks right?” It is “what exact records and rules produced each number?”

## Use a reconciliation ladder

Work from the broadest definition toward individual records:

1. **Metric definition.** Confirm what the number means.
2. **Time boundary.** Confirm dates, time zones and whether partial periods are included.
3. **Population.** Confirm which transactions, customers, products or statuses are included.
4. **Grain.** Confirm what one row represents in each source.
5. **Adjustments.** Check refunds, cancellations, discounts, taxes, fees and currency treatment.
6. **Transformations.** Review joins, deduplication, calculated fields and exclusions.
7. **Record-level exceptions.** Only then investigate the remaining unmatched records.

This order matters. Comparing rows before agreeing on the definition can create a large amount of unnecessary work.

## Worked example

Suppose a sales export reports **$128,400** while a management report shows **$124,900** for the same month. The gap is **$3,500**.

A reconciliation might find:

| Check | Export | Management report | Difference |
| --- | --- | --- | --- |
| Gross completed sales | $128,400 | $128,400 | $0 |
| Refunded orders | Included | -$2,100 | $2,100 |
| Test/internal orders | Included | -$900 | $900 |
| Late cancellation | Included | -$500 | $500 |
| Final reported sales | $128,400 | $124,900 | $3,500 |

The arithmetic now reconciles. The remaining business decision is which definition should be used for the intended KPI.

Sales reconciliation compares metric definitions, adjustments and source records to explain differences between reported totals.

## Check the grain before joining data

A common source of unexplained inflation is joining tables at incompatible levels. If one order has several line items, joining an order-level total onto every line can repeat that total.

Before joining sources, write down what one row represents in each table. Then identify the key that should connect them and test whether the relationship is one-to-one, one-to-many or many-to-many.

## Treat definitions as part of the data product

Once a difference is resolved, document the rule. A recurring report should not require the same argument every month.

For an important KPI, keep a compact definition covering:

- calculation;
- source;
- included and excluded statuses;
- time basis;
- currency or unit treatment;
- owner of the definition.

## When not to force a match

Some reports are intentionally different. A finance view, an operational view and a marketing view may use different recognition dates or populations.

The goal is not to make every system show the same number. The goal is to make the differences explainable and appropriate to the decision each report supports.

**Takeaway:** reconcile definitions before records. A controlled difference is often more useful than a forced match whose logic nobody can explain.`,
seoTitle:"Why Business Data Does Not Match Across Reports",
metaDescription:"A practical reconciliation framework for finding why business totals differ across spreadsheets, exports, dashboards and reports.",
relatedSlugs:["how-to-clean-business-data","small-business-kpis","how-to-build-a-business-report"],
featured:false
},
{
slug:"business-dashboard-vs-report",
title:"Business Dashboard vs Report: Which Do You Need?",
category:"Dashboards",
excerpt:"A decision framework for choosing between a dashboard, a periodic report or both based on the business question, audience, update frequency and need for interpretation.",
content:`# Choose the output after defining the decision

A dashboard and a business report can use the same underlying data but serve different jobs. The choice should follow the way the information will be used.

A dashboard is usually strongest when people need repeated visibility into a stable set of measures. A report is usually stronger when the main value is interpretation of a particular period, question or change.

## Compare the decision pattern

| Decision factor | Dashboard | Report |
| --- | --- | --- |
| Main use | Ongoing monitoring | Period-specific explanation |
| Update pattern | Repeated or refreshed | Scheduled or one-off |
| KPI set | Relatively stable | Can change with the question |
| Detail | Interactive or layered views | Curated narrative and tables |
| Interpretation | Often concise | Usually more explicit |
| Best question | What is happening now? | What happened and what matters? |

This is not a rule that every dashboard must be live or every report must be static. It is a way to match the output to the information need.

## Use a dashboard when the questions repeat

A dashboard is a good candidate when the same people repeatedly ask the same questions from similarly structured data.

For example, a sales manager may need to monitor revenue, orders, average order value and product performance every week. If definitions and inputs are stable, a dashboard can reduce the effort required to rebuild the same view.

## Use a report when interpretation is the main product

A report can be more useful when the business needs a concise explanation of a period or analytical question.

Suppose monthly revenue falls 6% while order count falls 2%. A report can show the numbers, break down the change and explain that lower average order value contributed to the larger revenue decline. It can then identify which product or customer groups deserve investigation.

A useful business report pairs performance figures with clear interpretation.

## Use both when monitoring and explanation are both recurring

A practical monthly analytics workflow may use a dashboard for stable KPIs and a short report for the changes that deserve attention.

The dashboard answers “where are we?” The report answers “what changed enough to discuss?”

This combination is useful only when both outputs have a job. Duplicating the same charts in two formats adds maintenance without adding clarity.

## Five questions before choosing

1. Who will use the output?
2. What decision should it support?
3. How often does the question repeat?
4. How stable are the source data and KPI definitions?
5. Does the user need monitoring, interpretation or both?

If those questions are unclear, the output format is being chosen too early.

**Takeaway:** choose a dashboard for repeatable visibility, a report for focused interpretation, and both only when each solves a distinct part of the decision process.`,
seoTitle:"Business Dashboard vs Report: How to Choose",
metaDescription:"Compare business dashboards and reports by purpose, audience, update frequency, KPI stability and need for interpretation.",
relatedSlugs:["how-to-create-a-business-dashboard","how-to-build-a-business-report","monthly-business-analytics-guide"],
featured:false
},
{
slug:"predictive-modeling-for-small-business",
title:"Predictive Modeling for Small Business: When Is It Useful?",
category:"Predictive Modeling",
excerpt:"A practical guide to deciding whether historical business data can support a predictive model, including targets, baselines, validation, leakage and business use.",
content:`# Prediction needs a measurable target

Predictive modeling is useful only when the business can define what it wants to estimate and has historical examples containing the information needed to learn that relationship.

“Use AI on our customer data” is not yet a modeling problem. “Estimate which active accounts are likely to renew in the next 60 days” is closer because the outcome, population and time horizon can be defined.

## Pass four gates before modeling

**1. Decision gate.** What action could change because of the prediction?

**2. Target gate.** Can the outcome be measured consistently in historical data?

**3. Information gate.** Are the input fields available at the moment the prediction would actually be made?

**4. Evaluation gate.** Is there enough historical data to compare the model with a meaningful baseline on unseen observations?

If one of these gates fails, more modeling complexity does not solve the underlying problem.

## Start with a baseline

A model should earn its complexity. Compare it with a simple baseline that reflects the business problem.

For a classification problem, the baseline might be the majority class or a simple business rule. For a numeric prediction, it might be the historical average or a recent-period estimate.

The correct evaluation measure depends on the cost of different errors. Accuracy alone can be misleading when one outcome is rare.

## Worked classification example

Imagine 5,000 historical accounts, of which 15% did not renew. A model is evaluated on a held-out set of 1,000 accounts.

| Evaluation item | Result |
| --- | --- |
| Non-renewal rate | 15% |
| Baseline | Predict every account renews |
| Model output | Risk score from 0 to 1 |
| Review threshold | Top 20% highest-risk accounts |
| Business question | Can the team focus review on a smaller group? |

The model should then be evaluated on how well the selected high-risk group captures relevant cases and how many false alerts it creates. The threshold is a business choice as well as a statistical one.

Model performance depends on the quality, coverage and representativeness of the evaluation data.

## Watch for leakage

A model has leakage when it uses information that would not genuinely be available at prediction time.

For example, a field created after a customer cancels cannot legitimately be used to predict that cancellation beforehand. Leakage can make validation results look impressive while producing a model that fails in real use.

A practical feature review asks: **Would this value be known at the exact moment the prediction is supposed to happen?**

## Validation should resemble future use

Randomly splitting data is not always appropriate. If the model will predict future periods, a time-aware validation design may better represent the intended use.

The validation design, target definition, baseline and evaluation measure should be explained with the result. A performance number without those details is difficult to interpret.

## Know when descriptive analysis is enough

If the real question is “which customers bought the most last quarter?”, predictive modeling is unnecessary. Descriptive customer analysis can answer it directly.

Use a model when the decision genuinely concerns an unknown outcome and the historical data supports learning and testing that prediction.

**Takeaway:** predictive modeling starts with a decision, measurable target and honest validation—not with an algorithm. A model is useful when its tested output can improve a real business decision.`,
seoTitle:"Predictive Modeling for Small Business: Practical Guide",
metaDescription:"Learn when small-business data can support predictive modeling, including targets, baselines, validation, leakage and business use.",
relatedSlugs:["customer-analysis-for-small-business","how-to-use-sales-forecasting","small-business-kpis"],
featured:false
},
{
slug:"monthly-business-analytics-guide",
title:"Monthly Business Analytics: What Should the Review Include?",
category:"Monthly Analytics",
excerpt:"A practical structure for recurring monthly analytics that keeps KPI definitions stable, explains material changes and separates routine monitoring from new analytical questions.",
content:`# A monthly review should create continuity

Monthly analytics is not simply a new report every 30 days. Its value comes from using stable definitions and a repeatable review process so that changes can be compared over time.

The recurring question is usually: **what changed, how material is the change, where did it occur, and what deserves follow-up?**

## Build a stable monthly spine

A practical recurring review can use five layers:

1. **Data status.** Confirm the period is complete and the expected sources arrived.
2. **Headline KPIs.** Recalculate the agreed measures using unchanged definitions.
3. **Comparisons.** Compare with the prior period, target or appropriate historical baseline.
4. **Breakdowns.** Investigate the dimensions most relevant to material movement.
5. **Interpretation.** Separate supported findings from questions that require more evidence.

This stable spine makes each month comparable without forcing every review to discuss the same issues.

## Worked monthly review

Suppose the agreed monthly scope tracks revenue, orders and average order value.

| KPI | Prior month | Current month | Change |
| --- | ---: | ---: | ---: |
| Revenue | $210,000 | $218,400 | +4.0% |
| Orders | 2,100 | 2,058 | -2.0% |
| Average order value | $100.00 | $106.12 | +6.1% |

Revenue increased even though order count fell. The arithmetic points to higher average order value as the immediate contributor.

The next analytical step is not to declare why customers spent more. It is to inspect product mix, pricing, quantities or customer segments if those fields are available.

Monthly analytics compares agreed KPIs over time and highlights changes that deserve further attention.

## Define what counts as a material change

Not every movement deserves the same attention. A recurring process should distinguish normal variation from changes worth investigating.

Materiality can be defined using business context, an agreed percentage or absolute threshold, target variance, or a combination. The rule should be understandable and should not change simply because a particular result is inconvenient.

## Keep new questions separate from recurring scope

A monthly service works best when the recurring scope is stable. A completely new dataset, new model or unrelated analytical question may require separate work because it changes the method and effort rather than merely updating the agreed review.

This distinction keeps the recurring output predictable while still allowing important new questions to be scoped deliberately.

## Preserve definitions and an audit trail

For recurring KPIs, record the calculation, source, period and material transformations. When a definition legitimately changes, note when it changed and why.

Without that history, a trend can appear to move because the measurement changed rather than because the business changed.

## What the monthly output should accomplish

At the end of the review, the reader should be able to answer:

- What changed?
- How large was the change?
- Where was it concentrated?
- What does the available data support?
- What should be checked or decided next?

**Takeaway:** good monthly analytics combines stable measurement with selective investigation. Keep the recurring spine consistent, then spend analytical attention on the changes that matter.`,
seoTitle:"Monthly Business Analytics: A Practical Review Framework",
metaDescription:"A practical monthly analytics framework covering data status, stable KPIs, comparisons, material changes, interpretation and follow-up.",
relatedSlugs:["small-business-kpis","how-to-build-a-business-report","business-dashboard-vs-report"],
featured:false
}
];

async function main(){
 const maxOrder = await db.order.aggregate({ _max: { number: true } });
 const nextOrderNumber = (maxOrder._max.number ?? 0) + 1;
 await db.orderSequence.upsert({ where: { id: "orders" }, update: { nextNumber: nextOrderNumber }, create: { id: "orders", nextNumber: nextOrderNumber } });
 const canonicalSlugs=presentedServices.map(s=>s.slug);for(const s of presentedServices){const data={name:s.name,category:s.category,description:s.description,price:s.price,currency:"USD",turnaround:s.turnaround,inputs:JSON.stringify(s.inputs),deliverables:JSON.stringify(s.receive),suitableFor:JSON.stringify(s.suitableFor),process:JSON.stringify(processSteps),faq:JSON.stringify(faq),featured:s.slug==="data-business-check",orderQuestionnaire:JSON.stringify(canonicalQuestionnaireForService(s.slug)??[]),active:true};await db.service.upsert({where:{slug:s.slug},update:data,create:{slug:s.slug,...data}})}await db.service.updateMany({where:{slug:{notIn:canonicalSlugs}},data:{active:false}});await db.service.upsert({where:{slug:"averidi-analyst"},update:{name:"Averidi Analyst",category:"Software",description:"Standalone autonomous business-data analytics subscription.",price:0,currency:"USD",turnaround:"Ongoing",active:false,customOrderAvailable:false},create:{slug:"averidi-analyst",name:"Averidi Analyst",category:"Software",description:"Standalone autonomous business-data analytics subscription.",price:0,currency:"USD",turnaround:"Ongoing",active:false,customOrderAvailable:false}});
 for(const p of portfolio){await db.portfolioItem.upsert({where:{slug:p.slug},update:{title:p.title,category:p.category,description:p.description,caseStudy:JSON.stringify(p.caseStudy),published:true},create:{slug:p.slug,title:p.title,category:p.category,description:p.description,caseStudy:JSON.stringify(p.caseStudy),published:true}})}

 // Seed only missing articles. Existing records may be editorially managed in Admin;
 // rerunning setup must never overwrite their content, publication state or SEO fields.
 await db.article.createMany({
  data:articles.map(a=>({slug:a.slug,title:a.title,category:a.category,content:a.content,excerpt:a.excerpt,relatedSlugs:JSON.stringify(a.relatedSlugs),featured:a.featured,seoTitle:a.seoTitle,metaDescription:a.metaDescription,published:true,publishedAt:new Date()})),
  skipDuplicates:true
 })
}
main().finally(()=>db.$disconnect());