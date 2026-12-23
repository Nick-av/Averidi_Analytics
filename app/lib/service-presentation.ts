export type ServiceOption = {
  name: string;
  price: number;
  note: string;
  included: string[];
  receive: string[];
};
export type PresentedService = {
  name: string; slug: string; category: string; price: number; recurring?: boolean;
  turnaround: string; description: string; question: string; why: string;
  work: string[]; receive: string[]; inputs: string[]; suitableFor: string[];
  standardScope: string[]; outsideScope: string[]; customQuoteWhen: string;
  options?: ServiceOption[]; capabilities: string[];
};

export const presentedServices: PresentedService[] = [
  {
    name:"Data & Business Check",slug:"data-business-check",category:"Data Services",price:99,turnaround:"One week from order placement",
    description:"We diagnose your available business data, data quality, determine business information that it can communicate and advise on suitable next analytical steps.",
    question:"Where should we start with the data we already have?",
    why:"A business can have plenty of data without knowing what it can reliably answer. This check connects the available data to practical business questions and next steps.",
    work:["Review the supplied data and its structure","Check important quality and consistency issues","Assess the stated business question against the available data","Identify practical analytical opportunities and next steps"],
    receive:["Data and structure observations","Important data-quality findings","Business-question assessment","Prioritized analytical next steps"],
    inputs:["Relevant business data such as Excel, CSV or spreadsheet exports","A short description of what you want to understand","Context or field definitions where available"],
    suitableFor:["Businesses with data but no clear analytical starting point","Owners who want an independent first assessment before commissioning larger work"],
    standardScope:["Focused review of the data supplied","Assessment of structure, usability and material data-quality issues","Identification of useful analyses the available data can reasonably support","Prioritized next-step recommendations"],
    outsideScope:["Let's make a custom project","Explain to us what you need and our analyst will support you in finding a solution","You can also request for an online consultative meeting to discuss your project."],
    customQuoteWhen:"Use another standard service for the follow-on analytical work. Contact Averidi before ordering when what you need is beyond the scope of this service.",
    capabilities:["Data review","Data quality","Business questions","Next-step planning"]
  },
  {
    name:"Data Cleaning & Exploration",slug:"data-cleaning-exploration",category:"Data Services",price:199,turnaround:"One week from order placement",
    description:"Clean, prepare, consolidate or explore business data so it is more reliable, understandable and useful for analysis and decision-making.",
    question:"Can this data be cleaned, structured, explored and made useful?",
    why:"Messy or unfamiliar data can block useful analysis. Choose the option that matches the data need: clean a coherent dataset, prepare it for a defined analytical purpose, consolidate compatible sources, or explore the data to understand its characteristics and notable patterns.",
    work:["Review the supplied data against the selected option and intended use","Resolve relevant missing, duplicate, inconsistent or structural issues where required by the selected option","Examine relevant distributions, patterns, relationships and unusual observations where exploration is selected","Use appropriate visualizations to support exploratory understanding where relevant","Validate the resulting data or analytical observations as applicable","Document material findings, changes, assumptions and remaining limitations"],
    receive:["Data prepared according to the agreed data operation.","Relevant data-quality, preparation or exploratory notes","Summary of material changes, findings and limitations where applicable"],
    inputs:["CSV, Excel or similar tabular business data","Context or data definitions where available","The intended analytical or reporting use where relevant"],
    suitableFor:["Businesses with messy, inconsistent or unfamiliar data","Teams preparing data for analysis or reporting","Businesses that need compatible sources brought into one usable structure","Businesses that need to understand a dataset's characteristics and notable patterns before deeper analysis"],
    standardScope:["Respective service corresponds to a data set or a set of related data sets","Normal inspection, validation and documentation required to complete that selected option","Exploratory checks required to support data-processing work, or exploratory analysis and visualization when Data Exploration is the selected option","Delivery of the agreed dataset or exploratory output plus relevant notes, findings and limitations"],
    outsideScope:["Let's make a custom project","Explain to us what you need and our analyst will support you in finding a solution","You can also request for an online consultative meeting to discuss your project."],
    customQuoteWhen:"Use another standard service for the follow-on analytical work. Contact Averidi before ordering when what you need is beyond the scope of this service.",
    options:[
      {name:"Data Cleaning",price:199,note:"Clean and standardize a coherent dataset.",included:["Identify and address relevant duplicates, missing values, inconsistent formats and obvious data-quality issues","Standardize fields needed for the stated use","Validate the cleaned output and document material changes"],receive:["Cleaned dataset","Cleaning and data-quality summary"]},
      {name:"Data Preparation",price:249,note:"Restructure data for defined analytical or reporting purpose.",included:["Review the raw structure against the stated analytical purpose","Reshape, derive or standardize fields reasonably required for that purpose","Validate the analysis-ready structure and document preparation decisions"],receive:["Analysis-ready dataset","Preparation and field-structure notes"]},
      {name:"Data Consolidation",price:299,note:"Combine compatible sources into structured dataset.",included:["Map directly related sources and joining fields","Combine compatible records into one structured analytical dataset","Check joins, duplicates, row counts or totals where applicable and document source relationships"],receive:["Consolidated dataset","Source-mapping and consistency notes"]},
      {name:"Data Exploration",price:299,note:"Explore a coherent dataset to understand its structure, distributions, patterns, relationships and notable observations through exploratory analysis and visualization.",included:["Profile the dataset and examine relevant variables, distributions and data characteristics","Explore relevant patterns, relationships, group differences, unusual values and potential anomalies","Create appropriate exploratory visualizations to make material patterns and observations easier to understand","Summarize the main exploratory findings, data limitations and areas that may warrant further analysis"],receive:["Exploratory data analysis","Relevant exploratory visualizations","Summary of key findings and data limitations"]}
    ],
    capabilities:["Data cleaning","Data preparation","Data consolidation","Data exploration","Data visualization","Summarization","Data-quality validation"]
  },
  {
    name:"Business Performance Analysis",slug:"business-performance-analysis",category:"Business Analysis",price:249,turnaround:"One week from order placement",
    description:"Analyze KPIs, sales, customer behavior or marketing performance to understand what is changing and make better-informed business plans.",
    question:"What is happening in the business, and where should attention go?",
    why:"Business questions often cross several analytical labels. Do you want to know how your business is performing? Do you want to understand your customer segments, sales or evaluate marketing strategies? Select the performance area that best matches your situation, and we will analyze the relevant data to provide a clearer picture.",
    work:["Confirm the business question and relevant measures","Prepare the supplied data as reasonably required for the analysis","Analyze trends, comparisons and relevant dimensions","Investigate material changes and patterns","Translate supported findings into business implications"],
    receive:["Focused analysis for the selected performance option(s)","Charts and visual analysis where useful","Key findings and performance observations","Business implications and recommendations where supported by the data"],
    inputs:["Relevant business data for the selected analysis","A clearly stated business question or objective","Existing KPI or business definitions where available"],
    suitableFor:["Businesses reviewing performance or investigating a change","Owners who need evidence behind sales, customer, marketing or KPI decisions","Teams that need a focused analysis rather than a recurring reporting system"],
    standardScope:["One selected performance-analysis option centered on a defined business question","Analysis of the relevant measures, periods and dimensions reasonably available in the supplied data","Normal preparation and quality checks required to support the analysis","A decision-oriented analytical output with findings, interpretation and relevant visual evidence"],
    outsideScope:["Let's make a custom project","Explain to us what you need and our analyst will support you in finding a solution","You can also request for an online consultative meeting to discuss your project."],
    customQuoteWhen:"Use another standard service for the follow-on analytical work. Contact Averidi before ordering when what you need is beyond the scope of this service.",
    options:[
      {name:"KPI Analysis",price:249,note:"Focused review of the measures that explain a defined performance question.",included:["Review relevant KPI definitions and calculations","Compare performance across the agreed period, benchmark or available dimensions","Identify material movements and measures that deserve attention"],receive:["KPI analysis","Performance observations","KPI recommendations where appropriate"]},
      {name:"Sales Analysis",price:299,note:"Analyze a defined sales-performance question across relevant available dimensions.",included:["Analyze sales trends and changes over the relevant period","Examine available product, customer, channel, geography or order dimensions where relevant to the question","Identify material contributors to the observed sales result"],receive:["Sales analysis","Trend and driver findings","Business implications and recommendations where supported"]},
      {name:"Marketing Analysis",price:299,note:"Analyze a defined campaign, channel or acquisition-performance question.",included:["Review relevant marketing measures and definitions","Compare campaigns, channels, periods or available acquisition dimensions relevant to the question","Identify material changes in performance or efficiency where the required measures exist"],receive:["Marketing analysis","Channel or campaign findings","Business implications where supported"]},
      {name:"Customer Analysis",price:349,note:"Analyze a defined customer-behavior, segment or value question.",included:["Connect customer and transaction information where the supplied identifiers support it","Analyze relevant purchasing behavior, segments, frequency, value or retention indicators","Compare customer groups around the stated business question"],receive:["Customer analysis","Segment and behavior findings","Business implications where supported"]}
    ],
    capabilities:["KPI analysis","Sales analysis","Marketing analysis","Customer analysis","Performance visualization"]
  },
  {
    name:"Dashboards & Reporting",slug:"dashboards-reporting",category:"Reporting & Dashboards",price:299,turnaround:"One week from order placement",
    description:"Bring important KPIs, trends and findings into one clear report or dashboard to support business decisions.",
    question:"How should important business information be presented and monitored?",
    why:"Reports and dashboards solve related communication problems, but their output and presentation are different. Select the output you need and Averidi structures it around the agreed audience, questions and KPIs.",
    work:["Confirm the audience, reporting questions and measures","Prepare the supplied data and calculations required for the selected output","Build clear charts, tables or dashboard views","Check figures and views against source data","Document important definitions, findings or usage notes"],
    receive:["Business report or one dashboard, depending on the selected option","Clear KPI and trend views appropriate to the selected output","Supporting definitions, notes or interpretation"],
    inputs:["Relevant business data","Questions or KPIs the output should cover","Intended audience and reporting context","Preferred output or tooling constraints where relevant"],
    suitableFor:["Businesses needing a shareable management report","Teams wanting a clear performance dashboard","Owners replacing fragmented spreadsheet reporting with one defined output"],
    standardScope:["One selected reporting option built around one agreed reporting purpose and audience","A coherent set of related KPIs, trends and views needed to answer the agreed reporting questions","Normal data preparation and calculation work required to produce and validate the output","Delivery of the selected report or dashboard plus relevant notes and definitions"],
    outsideScope:["Let's make a custom project","Explain to us what you need and our analyst will support you in finding a solution","You can also request for an online consultative meeting to discuss your project."],
    customQuoteWhen:"Contact Averidi before ordering when the project needs multiple independent outputs, substantial integration or engineering, a bespoke application, or a reporting system materially beyond one defined report or dashboard.",
    options:[
      {name:"Business Report",price:299,note:"Structured and detailed report for agreed business questions or reporting purpose.",included:["Analyze and organize the agreed measures and supporting evidence","Create appropriate charts and tables","Present key findings, context and business implications in a shareable report"],receive:["Business report","Charts and tables","Key findings and interpretation"]},
      {name:"Business Dashboard",price:499,note:"One dashboard focused on an agreed set of related KPIs, trends and business questions.",included:["Define and calculate the agreed dashboard measures","Build the dashboard views and relevant filters supported by the data/tool","Validate the displayed figures and provide usage/definition notes"],receive:["Business dashboard","KPI and trend views","Dashboard definitions and handover notes"]}
    ],
    capabilities:["Business reports","Business dashboards","KPI reporting","Charts and tables","Management reporting"]
  },
  {
    name:"Reporting Automation",slug:"reporting-automation",category:"Reporting & Dashboards",price:799,turnaround:"One week from order placement",
    description:"Reduce repeated reporting work by automating one defined workflow using consistent data inputs.",
    question:"Can we automate the report we keep rebuilding?",
    why:"Repeated weekly or monthly reporting can consume valuable time. Our reporting automation service focuses on one stable reporting workflow that can be mapped, standardized, and automated where appropriate.",
    work:["Map the current recurring reporting process","Review the recurring inputs, transformations and validation points","Standardize and automate repeatable steps where the environment supports it","Test the workflow against representative inputs","Document operation, review points and handover"],
    receive:["Repeatable reporting workflow for the agreed process","Workflow documentation","Validation and handover notes","Clear identification of any steps that should remain manual"],
    inputs:["Representative recurring data exports or accessible sources","The current reporting process and business rules","The required recurring output","Access or tooling information needed to assess implementation feasibility"],
    suitableFor:["Businesses that keep rebuilding the same report repeatedly","Teams spending significant time on a stable manual reporting process","Businesses with sufficiently consistent recurring inputs"],
    standardScope:["One defined recurring reporting workflow with stable or reasonably standardized inputs and one agreed recurring output","Mapping, standardization and automation of repeatable transformations/calculations reasonably contained within that workflow","Testing using representative customer-provided inputs","Documentation and handover for the implemented workflow"],
    outsideScope:["Let's make a custom project","Explain to us what you need and our analyst will support you in finding a solution","You can also request for an online consultative meeting to discuss your project."],
    customQuoteWhen:"Contact Averidi before ordering when automation spans multiple independent workflows, requires substantial API/infrastructure engineering, custom application development, or major external-system integration.",
    capabilities:["Reporting workflows","Repeatable transformations","Automated outputs","Validation points","Documentation and handover"]
  },
  {
    name:"Forecasting & Planning",slug:"forecasting-planning",category:"Advanced Analytics",price:599,turnaround:"One week from order placement",
    description:"Use historical data to forecast sales, demand, revenue or another agreed measure, with assumptions and uncertainty explained to support planning.",
    question:"What could future performance look like, and how can that support planning?",
    why:"Historical data can provide a structured basis for estimating future values when there is enough relevant history. The standard service focuses on one forecast target and the planning decision it needs to support.",
    work:["Confirm the forecast target, horizon and planning use","Review historical coverage, frequency and patterns","Prepare the relevant time-series data","Build and evaluate an appropriate forecasting approach","Explain uncertainty, assumptions and planning implications"],
    receive:["Forecast for the agreed target and horizon","Forecast visualization","Method, validation and assumption notes","Business interpretation and planning implications"],
    inputs:["Suitable historical data with a usable time field","One clearly defined forecast target","Required forecast horizon","Planning context and known business events where relevant"],
    suitableFor:["Businesses planning sales, demand, revenue, orders or capacity","Teams with sufficient historical data for a defined forecasting question"],
    standardScope:["One primary forecast target for one defined planning question and horizon","Evaluation of an appropriate forecasting approach using the supplied historical data","Reasonable segmentation or supporting analysis where it directly improves interpretation of the primary forecast","Forecast output, uncertainty/limitations and planning interpretation"],
    outsideScope:["Let's make a custom project","Explain to us what you need and our analyst will support you in finding a solution","You can also request for an online consultative meeting to discuss your project."],
    customQuoteWhen:"Contact Averidi before ordering when the project requires several independent forecast targets, a production forecasting system, ongoing automated forecasting, or materially separate scenario/modeling work.",
    capabilities:["Sales forecasting","Demand forecasting","Revenue forecasting","Forecast evaluation","Scenario and sensitivity interpretation"]
  },
  {
    name:"Predictive Modeling",slug:"predictive-modeling",category:"Advanced Analytics",price:899,turnaround:"One week from order placement",
    description:"Build a stable and well-evaluated predictive model around a clearly defined measurable business outcome. This can help uncover factors related to sales, customers and the market. The range of business problems this field can address is wide and growing and using historical data to better understand current conditions and estimate future outcomes.",
    question:"Can historical data help estimate a defined business outcome?",
    why:"Predictive modeling helps businesses estimate outcomes before they happen. For example, historical data can help identify customers who may be at risk of churning, allowing the business to act before they leave. Understanding what is likely to happen can help a business act earlier and stay a step ahead.",
    work:["Define and validate the prediction target and intended business use","Review and prepare relevant historical variables","Develop and compare appropriate candidate approaches","Evaluate model performance using suitable validation","Interpret performance, important drivers and business limitations"],
    receive:["Predictive model for the agreed target","Model performance evaluation","Method and validation notes","Interpretation of important factors where appropriate","Business-use implications and limitations"],
    inputs:["Historical business data containing or supporting the defined target outcome","One clearly defined measurable prediction target","Relevant explanatory variables available before the prediction point","The business decision or action the prediction would support"],
    suitableFor:["Businesses with a specific predictive question","Teams with suitable historical data","Businesses with a clearly defined measurable prediction target and explanatory data","Customers who need model evaluation and interpretation rather than a production software system"],
    standardScope:["One defined classification or regression target and one primary business use","Preparation of relevant supplied variables and development/evaluation of suitable candidate models","Appropriate validation and performance reporting","Interpretation of model behavior, limitations and business usefulness"],
    outsideScope:["Let's make a custom project","Explain to us what you need and our analyst will support you in finding a solution","You can also request for an online consultative meeting to discuss your project."],
    customQuoteWhen:"Contact Averidi before ordering when the project requires multiple targets, production deployment, real-time scoring, substantial data engineering, custom application development or an ongoing model-monitoring program.",
    capabilities:["Classification","Regression","Model evaluation","Feature analysis","Prediction interpretation"]
  },
  {
    name:"Monthly Analytics",slug:"monthly-analytics",category:"Ongoing Analytics",price:399,recurring:true,turnaround:"Monthly",
    description:"Ongoing monthly analysis of agreed performance scope, covering the KPIs, changes and recurring questions that matter to the business.",
    question:"What changed this month, and what deserves attention?",
    why:"Performance is easier to manage when important changes are reviewed consistently rather than rediscovered from scratch each month. Our ongoing analytics service follows an agreed analytical scope consistently each month.",
    work:["Review the agreed monthly data and KPI definitions","Update the agreed measures and comparisons","Compare the current period with relevant prior periods","Investigate material changes within the agreed scope","Prepare the recurring findings and agreed monthly output"],
    receive:["One monthly analytics report or agreed recurring analytical output","Updated KPI/performance views within the agreed scope","Monthly findings and issues that deserve attention"],
    inputs:["Monthly business data supplied in the agreed structure","Agreed KPIs, business area and recurring analytical questions","Relevant context for material business changes where available"],
    suitableFor:["Businesses wanting ongoing monthly analytical support","Owners who want consistent recurring performance visibility","Teams with a reasonably stable monthly data and reporting scope"],
    standardScope:["One agreed recurring business-performance scope reviewed once per monthly cycle","A coherent set of related KPIs and recurring questions agreed at setup","Monthly comparison, investigation of material movements and one agreed recurring output","Reasonable continuity adjustments to existing measures as the business context changes without creating a separate analytical project"],
    outsideScope:["Let's make a custom project","Explain to us what you need and our analyst will support you in finding a solution","You can also request for an online consultative meeting to discuss your project."],
    customQuoteWhen:"Contact Averidi before subscribing when the monthly requirement covers multiple independent business areas, several separate outputs, substantial recurring data engineering, or a broader fractional-analytics function.",
    capabilities:["Monthly performance review","KPI monitoring","Recurring insights","Period comparison","Report or dashboard updates within the agreed scope"]
  }
];

export const serviceCategories = [
  {name:"Data Services",number:"01",title:"Make your existing data usable.",description:"Start with a diagnostic, or clean, prepare and structure the data you already have."},
  {name:"Business Analysis",number:"02",title:"Understand what is happening in the business.",description:"Analyze KPIs, sales, customers and marketing around the business question you need to answer."},
  {name:"Reporting & Dashboards",number:"03",title:"Turn information into something the business can use.",description:"Communicate and monitor performance through reports, dashboards and repeatable reporting workflows."},
  {name:"Advanced Analytics",number:"04",title:"Let's Look at the Future",description:"Use suitable business data for forecasting, planning and clearly answering defined predictive questions."},
  {name:"Ongoing Analytics",number:"05",title:"Keep the analysis moving.",description:"Maintain a consistent monthly view of agreed performance measures, changes and issues that deserve attention."}
];

export const presentedServiceBySlug = new Map(presentedServices.map((service)=>[service.slug,service]));
