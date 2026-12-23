export type ServiceDepthContent = {
  seoTitle: string;
  metaDescription: string;
  intentHeading: string;
  intentBody: string;
  usefulWhen: string[];
  questions: string[];
  approach: { title: string; text: string }[];
  relatedInsightSlugs: string[];
  exampleWorkSlugs: string[];
  relatedServiceSlugs: string[];
  faqs: { question: string; answer: string }[];
};

export const serviceDepthContent: Record<string, ServiceDepthContent> = {
  "data-business-check": {
    seoTitle: "Business Data Assessment for Small Businesses",
    metaDescription: "A data assessment that reviews data quality, usability and the questions your existing data can support before larger analytics work.",
    intentHeading: "Review your data to determine the required analysis and information we can get from it.",
    intentBody: "This service stands before a larger analytics project, when the business has files or exports but is not sure what the data can reliably answer. The review connects defined business question(s) to the structure, quality and analytical potential of the supplied data.",
    usefulWhen: [
      "You have business data but not sure whether it is ready or viable for analysis.",
      "You know the decision or problem, but not which analytical service should come next.",
      "You want material data-quality issues identified before investing in a larger report, dashboard, forecast or analysis."
    ],
    questions: [
      "Can the available data answer the business question(s)/problem we have?",
      "Which quality or structure issues could weaken the analysis?",
      "What useful analysis can reasonably be done with the fields and history available?",
      "What should be cleaned, collected or clarified before the next analytical step?"
    ],
    approach: [
      { title: "Connect question to data", text: "Review the stated business question against the fields, history and level of detail actually available." },
      { title: "Identify material limitations", text: "Focus on quality and structure issues that matter to the intended analytical use rather than producing a generic error list." },
      { title: "Prioritize the next step", text: "Separate what the current data can support now from work that needs cleaning, additional information or a different service." }
    ],
    relatedInsightSlugs: ["small-business-kpis","how-to-clean-business-data"],
    exampleWorkSlugs: [],
    relatedServiceSlugs: ["data-cleaning-exploration","business-performance-analysis"],
    faqs: [
      { question: "Is the Data & Business Check the same as a consultation?", answer: "No. Consultations are free and the customer can request at any time to clarify fit and scope. The Data & Business Check is a paid analytical diagnostic of one defined business question and the data supplied for it." },
      { question: "Does the $99 check include cleaning or a full analysis?", answer: "No. It identifies material data-quality observations, assesses what the data can support and recommends next steps. Full cleaning, analysis, reporting, forecasting and modeling require additional analytical work beyond the $99 Check." },
      { question: "What happens if the data is not ready?", answer: "That is a useful result of the diagnostic. The output identifies the material issues and the practical preparation, cleaning or collection steps needed before relying on a larger analysis." }
    ]
  },
  "data-cleaning-exploration": {
    seoTitle: "Business Data Cleaning & Preparation",
    metaDescription: "Data cleaning, preparation, consolidation and exploration for small and mid-sized businesses that need reliable, analysis-ready data.",
    intentHeading: "Turn messy or unfamiliar business data into a more reliable and understandable analytical source.",
    intentBody: "Cleaning, preparation, consolidation and exploration solve different parts of the same data problem. The selected option determines whether the work focuses on quality, structure, combining compatible sources, or understanding a coherent dataset through exploratory analysis, visualization and summarization.",
    usefulWhen: [
      "Duplicate, missing, inconsistent or badly formatted values are getting in the way of analysis.",
      "A raw export needs to be reshaped or derived into an analysis-ready structure.",
      "Compatible files or exports need to be mapped and consolidated into one coherent dataset.",
      "A coherent dataset needs to be explored and visualized to understand its characteristics, patterns and notable observations before deeper analysis."
    ],
    questions: [
      "Which data-quality problems materially affect the intended analysis?",
      "How should fields, dates, categories and identifiers be standardized?",
      "Can directly related sources be joined without creating duplicate or misleading records?",
      "What distributions, patterns, relationships or unusual observations are visible in the data?",
      "What limitations remain after the data has been processed or explored?"
    ],
    approach: [
      { title: "Work from intended use", text: "Cleaning, preparation and exploration decisions are tied to how the dataset will be understood, analyzed or reported so changes and exploratory analysis remain connected to the purpose of the data." },
      { title: "Explore systematically", text: "When Data Exploration is selected, examine relevant variables, distributions, relationships and unusual observations, using appropriate visualizations to make material patterns easier to understand." },
      { title: "Preserve traceability", text: "Material transformations, assumptions, source relationships and exploratory findings are documented so the delivered output can be understood." },
      { title: "Validate and summarize", text: "Key fields, joins, row counts, totals or analytical observations are checked where applicable, and material findings and limitations are summarized without presenting exploratory patterns as proven causes." }
    ],
    relatedInsightSlugs: ["how-to-clean-business-data","why-business-data-does-not-match","small-business-kpis"],
    exampleWorkSlugs: [],
    relatedServiceSlugs: ["data-business-check","business-performance-analysis"],
    faqs: [
      { question: "Which option should I choose: cleaning, preparation, consolidation or exploration?", answer: "Choose Data Cleaning for quality and consistency issues, Data Preparation when one dataset must be restructured for a defined analytical use, Data Consolidation when compatible related sources need to become one structured dataset, and Data Exploration when you need to understand a coherent dataset through exploratory analysis, visualization and a summary of key findings and limitations." },
      { question: "Does Data Exploration include business analysis?", answer: "Data Exploration examines the supplied dataset to identify and communicate relevant characteristics, distributions, patterns, relationships and unusual observations. It includes exploratory visualizations and a findings summary, but a separate business-performance analysis, management report, dashboard, forecast or predictive model is outside the standard scope." },
      { question: "Can you combine data from multiple systems?", answer: "Yes when the sources are directly related and can reasonably be mapped into one coherent analytical dataset. Ongoing integrations, pipelines or materially separate data domains require a different scope." }
    ]
  },
  "business-performance-analysis": {
    seoTitle: "Business Performance Analysis for Small Businesses",
    metaDescription: "Fixed-price KPI, sales, marketing and customer analysis built around one defined business performance question and the data needed to answer it.",
    intentHeading: "Understand the business performance question that matters to you.",
    intentBody: "Performance analysis is useful when the business already has measures or transaction data but needs to understand a change, compare meaningful dimensions or identify the strongest contributors to a result. The selected option keeps the work centered on the defined KPI, sales, marketing or customer question.",
    usefulWhen: [
      "A KPI moved and you need to understand the measures or dimensions behind the change.",
      "Sales performance needs to be broken down by available products, customers, channels, geography or time.",
      "Marketing or customer data needs a focused comparison rather than another general dashboard."
    ],
    questions: [
      "What changed over the relevant period or comparison?",
      "Which available products, channels, customers, campaigns or segments contribute most to the result?",
      "Are the headline KPIs moving together or telling different stories?",
      "Which findings are supported by the data, and which explanations would require additional evidence?"
    ],
    approach: [
      { title: "Define the performance question", text: "Agree on the outcome, comparison and measures that matter before exploring every available dimension." },
      { title: "Find material drivers", text: "Use relevant breakdowns and comparisons to identify where meaningful changes occur in the supplied data." },
      { title: "Separate finding from explanation", text: "Report what the data supports directly and avoid presenting observational patterns as proven causes." }
    ],
    relatedInsightSlugs: ["small-business-sales-analysis","small-business-kpis","customer-analysis-for-small-business"],
    exampleWorkSlugs: ["customer-analysis-example","ecommerce-sales-dashboard"],
    relatedServiceSlugs: ["dashboards-reporting","forecasting-planning"],
    faqs: [
      { question: "What is included in Business Performance Analysis?", answer: "Choose one fixed-price option: KPI Analysis, Sales Analysis, Marketing Analysis or Customer Analysis. Each option centers on one defined business question and the relevant measures and dimensions available in the supplied data." },
      { question: "Can one order cover sales, marketing and customer analysis together?", answer: "Not when those are materially separate analytical objectives. A standard order covers one selected performance-analysis option; a broader combined engagement can be discussed as a custom project." },
      { question: "Will the analysis prove why performance changed?", answer: "Not automatically. Business data can show patterns, relationships and contributors, but causal claims require evidence and study designs that ordinary observational data may not provide." }
    ]
  },
  "dashboards-reporting": {
    seoTitle: "Business Dashboards & Reports for Small Businesses",
    metaDescription: "Fixed-price business reports and dashboards built around defined KPIs, business questions and a clear management or reporting audience.",
    intentHeading: "Give decision-makers one clear view of the measures and changes that matter.",
    intentBody: "A report explains a defined business question in a shareable analytical output. A dashboard provides a structured view for monitoring related KPIs and trends. Both begin with the audience and decisions the output needs to support.",
    usefulWhen: [
      "Management needs a concise report that combines measures, charts, findings and interpretation.",
      "Important KPIs are scattered across spreadsheets or exports and need one coherent dashboard view.",
      "The business needs consistent definitions and a clearer reporting structure before considering automation."
    ],
    questions: [
      "Which KPIs and comparisons should the audience see first?",
      "What trends or breakdowns help explain changes in the headline measures?",
      "Which definitions and notes are needed so the output is interpreted consistently?",
      "Is a one-time report or a reusable dashboard the better output for the decision?"
    ],
    approach: [
      { title: "Design around the audience", text: "Start with the reporting purpose, decisions and questions rather than filling a page with every available metric." },
      { title: "Validate displayed measures", text: "Check important calculations, figures and views against the prepared source data before delivery." },
      { title: "Make interpretation easier", text: "Use hierarchy, definitions and concise context so the output shows what deserves attention, not just what can be charted." }
    ],
    relatedInsightSlugs: ["how-to-create-a-business-dashboard","business-dashboard-vs-report","how-to-build-a-business-report","small-business-kpis"],
    exampleWorkSlugs: ["ecommerce-sales-dashboard"],
    relatedServiceSlugs: ["reporting-automation","monthly-analytics"],
    faqs: [
      { question: "What is the difference between the Business Report and Business Dashboard options?", answer: "The report is a structured decision-oriented analytical document. The dashboard is a reusable view of an agreed set of related KPIs, trends and supported filters. Each is a separate fixed-price option." },
      { question: "Does the dashboard include automatic data refresh?", answer: "Not as part of the standard dashboard scope. Ongoing automated refresh, substantial integrations or recurring reporting workflows belong in Reporting Automation or a custom project." },
      { question: "Can forecasting be included in the dashboard price?", answer: "Forecasting or predictive modeling is outside the standard reporting scope unless the forecast or model output is already supplied as an input to the reporting work." }
    ]
  },
  "reporting-automation": {
    seoTitle: "Reporting Automation for Small Businesses",
    metaDescription: "Automate one stable recurring reporting workflow with defined inputs, repeatable transformations, validation points and a documented output.",
    intentHeading: "Reduce repetitive reporting work when the inputs and output are stable enough to repeat.",
    intentBody: "Reporting automation is most useful after a recurring process is already understood. The service maps workflow, identifies repeatable transformations and calculations, automates appropriate steps, tests representative inputs and documents what still requires human review.",
    usefulWhen: [
      "The same weekly or monthly report is rebuilt through a repeatable sequence of manual steps.",
      "Recurring source files have a stable or reasonably standard structure.",
      "The required output and business rules are already clear enough to test repeatedly."
    ],
    questions: [
      "Which steps in the current reporting process are genuinely repeatable?",
      "Where should validation or human review remain in the workflow?",
      "Are the recurring inputs stable enough for dependable automation?",
      "What documentation is needed so the workflow can be operated and checked after handover?"
    ],
    approach: [
      { title: "Map before automating", text: "Document the existing inputs, transformations, calculations, checks and output before replacing manual steps." },
      { title: "Automate the stable parts", text: "Keep judgment-heavy or unstable steps visible rather than forcing every part of the process into automation." },
      { title: "Test representative cycles", text: "Run the workflow against representative customer inputs and document operating and validation points for handover." }
    ],
    relatedInsightSlugs: ["reporting-automation-for-small-business","how-to-build-a-business-report"],
    exampleWorkSlugs: [],
    relatedServiceSlugs: ["dashboards-reporting","monthly-analytics"],
    faqs: [
      { question: "What kind of reporting process is suitable for automation?", answer: "A good candidate has recurring inputs, a defined output and business rules that are stable enough to repeat. Highly variable or judgment-heavy processes may need standardization before automation." },
      { question: "Does the $799 service include a custom software application?", answer: "No. The standard scope covers one defined reporting workflow. General-purpose software, bespoke applications, large data platforms and major external-system integrations require a custom scope." },
      { question: "Will every step be fully automatic?", answer: "Not necessarily. The workflow identifies steps that can be automated reliably and makes any necessary manual review or validation points explicit." }
    ]
  },
  "forecasting-planning": {
    seoTitle: "Sales & Demand Forecasting for Small Businesses",
    metaDescription: "Fixed-price business forecasting for one defined sales, demand, revenue, orders or capacity planning question using suitable historical data.",
    intentHeading: "Use historical data and relevant patterns to make informed predictions about future outcomes.",
    intentBody: "Forecasting uses historical data to estimate future outcomes for a defined target and time horizon. The analysis examines underlying trends, patterns, relevant market variables and customer behavior to produce the most reliable forecast the available data can support.",
    usefulWhen: [
      "Sales, demand, revenue, orders or capacity need a forward-looking planning estimate.",
      "The business has enough usable historical observations for a defined target.",
      "A planning decision needs a documented forecast rather than an informal extension of recent trends."
    ],
    questions: [
      "Is there enough relevant history to forecast the selected target responsibly?",
      "What trends, time-based patterns or seasonality are visible in the historical data?",
      "How should the forecasting approach be evaluated against held-out or historical periods?",
      "What uncertainty, assumptions or known business events should affect planning interpretation?"
    ],
    approach: [
      { title: "Define target and horizon", text: "Specify exactly what is being forecast, at what frequency and how far ahead the planning decision requires." },
      { title: "Evaluate the approach", text: "Use validation appropriate to the available time series instead of presenting an unexplained future line." },
      { title: "Communicate uncertainty", text: "Explain assumptions, limitations and planning implications so the forecast is used as an estimate rather than a guarantee." }
    ],
    relatedInsightSlugs: ["how-to-use-sales-forecasting","small-business-sales-analysis"],
    exampleWorkSlugs: ["sales-forecast-example"],
    relatedServiceSlugs: ["business-performance-analysis","predictive-modeling"],
    faqs: [
      { question: "How much historical data do I need for forecasting?", answer: "There is no universal row or month threshold. Suitability depends on the target, frequency, horizon, stability and patterns in the history. The supplied data is reviewed before the forecast is relied on." },
      { question: "Does a forecast guarantee future sales or demand?", answer: "No. Forecasts are estimates based on historical information, assumptions and the chosen method. Actual results can differ because business conditions and future events change." },
      { question: "Can the standard service forecast several unrelated targets?", answer: "The standard scope covers one primary forecast target for one planning question and horizon. Several independent targets or a production forecasting system require a broader scope." }
    ]
  },
  "predictive-modeling": {
    seoTitle: "Predictive Modeling for Small Business Data",
    metaDescription: "Build and evaluate one classification or regression model for a defined measurable business outcome when historical labeled data supports prediction.",
    intentHeading: "Use historical data to anticipate outcomes and act earlier.",
    intentBody: "Predictive modeling can help businesses identify risks and opportunities earlier, prioritize resources and better understand likely customer outcomes.",
    usefulWhen: [
      "Historical records contain a measurable outcome the business wants to estimate for new cases.",
      "A classification or numeric prediction could support prioritization, planning or another defined business use.",
      "The business needs a model that can help proactively address business problems and identify opportunities."
    ],
    questions: [
      "Which measurable factors are associated with stronger future business outcomes?",
      "Which of our current customers are at the highest risk of leaving for a competitor next month?",
      "How much inventory of Product X do we need in our Boston warehouse next quarter to avoid stockouts without overpaying for storage?",
      "What is the statistical probability that this loan applicant will default on their payments over the next three years?"
    ],
    approach: [
      { title: "Define target and use", text: "Connect the measurable outcome to one practical business use before selecting algorithms or features." },
      { title: "Protect evaluation", text: "Separate model fitting from evaluation in a way appropriate to the data so reported performance is not simply training fit." },
      { title: "Interpret before deployment", text: "Explain performance, important limitations and suitable use without implying that a model is a production application or a guaranteed decision system." }
    ],
    relatedInsightSlugs: ["predictive-modeling-for-small-business","how-to-use-sales-forecasting"],
    exampleWorkSlugs: [],
    relatedServiceSlugs: ["forecasting-planning","business-performance-analysis"],
    faqs: [
      { question: "What data is needed for predictive modeling?", answer: "The standard service requires historical business data with a clearly defined measurable target and relevant explanatory variables. Whether the data is sufficient depends on the prediction problem and is reviewed as part of the work." },
      { question: "Will Averidi guarantee a minimum model accuracy?", answer: "No. Model performance depends on the signal, quality, coverage and representativeness of the available data. Evaluation results and limitations are reported rather than guaranteeing an accuracy level." },
      { question: "Does the $899 service include deployment or a prediction API?", answer: "No. The standard service covers one modeling target, evaluation and analytical output. Production APIs, real-time scoring, applications and large-scale engineering are outside the standard scope." }
    ]
  },
  "monthly-analytics": {
    seoTitle: "Monthly Business Analytics for Small Businesses",
    metaDescription: "Ongoing monthly business analytics for one agreed performance scope, with recurring KPI review, comparisons, findings and one agreed monthly output.",
    intentHeading: "Consistently track important areas of business performance.",
    intentBody: "Monthly Analytics provides recurring analysis of an agreed performance scope. Each paid cycle includes findings and one agreed report or recurring analytical output.",
    usefulWhen: [
      "Management needs a consistent monthly view of various business-performance areas.",
      "The same KPIs and recurring questions need interpretation as new monthly data arrives.",
      "The business wants recurring and consistent analysis of specific KPIs or dimensions."
    ],
    questions: [
      "What changed this month compared with the relevant prior period or baseline?",
      "Which agreed KPIs or dimensions deserve attention?",
      "Are material movements persistent, isolated or linked to known business context?",
      "What should be investigated or monitored in the next cycle?"
    ],
    approach: [
      { title: "Keep definitions stable", text: "Use the agreed KPI definitions and recurring scope consistently so period-to-period comparisons remain meaningful." },
      { title: "Investigate material movement", text: "Focus each cycle on changes that matter within the agreed scope rather than simply reproducing the same metrics each month." },
      { title: "Carry context forward", text: "Use relevant prior-period findings and supplied business context to make the recurring output more useful over time." }
    ],
    relatedInsightSlugs: ["monthly-business-analytics-guide","small-business-kpis","how-to-build-a-business-report","business-dashboard-vs-report"],
    exampleWorkSlugs: [],
    relatedServiceSlugs: ["business-performance-analysis","dashboards-reporting"],
    faqs: [
      { question: "What does the $399 monthly price cover?", answer: "It covers one agreed recurring business-performance scope per paid monthly cycle, including the related KPIs, comparisons, investigation of material movements and one agreed recurring analytical output." },
      { question: "Is Monthly Analytics unlimited analysis?", answer: "No. Monthly Analytics is not unlimited analysis. The subscription has one agreed recurring scope. New dashboards, forecasts, predictive models, automation projects or materially separate business areas are separate work." },
      { question: "Can I cancel Monthly Analytics?", answer: "Yes. You may cancel anytime; cancellation normally takes effect at the end of the current paid billing period, with no further recurring charge after the cancellation becomes effective." }
    ]
  }
};

export const serviceDepthBySlug = new Map(Object.entries(serviceDepthContent));