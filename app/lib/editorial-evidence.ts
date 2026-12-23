export type EditorialSource = {
  title: string;
  publisher: string;
  url: string;
  note: string;
};

export const insightSources: Readonly<Record<string, readonly EditorialSource[]>> = {
  "us-small-business-revenue-hiring-2026": [
    {title:"Intuit QuickBooks Small Business Index — October 2026",publisher:"Intuit QuickBooks",url:"https://quickbooks.intuit.com/r/small-business-data/index/october-2026/",note:"Primary source for September 2026 real revenue, employment, industry and state estimates for US businesses with one to nine employees."},
    {title:"Intuit QuickBooks Small Business Index — Q3 2026",publisher:"Intuit QuickBooks",url:"https://quickbooks.intuit.com/r/small-business-data/index/q3-2026/",note:"Primary source for quarterly revenue and employment trends and the utilities sector comparison."},
    {title:"NFIB Jobs Report — Small Business Hiring Slows in September",publisher:"National Federation of Independent Business",url:"https://www.nfib.com/news/press-release/nfib-jobs-report-small-business-hiring-slows-in-september/",note:"September 2026 survey evidence for recruitment activity, hard-to-fill vacancies, qualified applicants and hiring intentions."},
  ],
  "how-to-use-sales-forecasting": [
    {title:"Time Series Analysis Handbook",publisher:"National Institute of Standards and Technology (NIST)",url:"https://www.itl.nist.gov/div898/handbook/pmc/section4/pmc4.htm",note:"Primary technical reference for time-series analysis, model identification and forecasting concepts."},
  ],
  "predictive-modeling-for-small-business": [
    {title:"Model Validation",publisher:"National Institute of Standards and Technology (NIST)",url:"https://www.itl.nist.gov/div898/handbook/pmd/section4/pmd44.htm",note:"Primary technical reference for evaluating whether a fitted model adequately represents the data and intended use."},
  ],
  "rising-costs-customer-spending-small-business": [
    {title:"Small Business Index Q3 2026 — Current Challenges",publisher:"U.S. Chamber of Commerce",url:"https://www.uschamber.com/small-business/small-business-index-q3-2026/current-challenges",note:"Primary survey source for the share of small businesses citing inflation, revenue, supply-chain issues, employee benefits and access to capital as top concerns."},
    {title:"Consumer Price Index — September 2026",publisher:"U.S. Bureau of Labor Statistics",url:"https://www.bls.gov/news.release/archives/cpi_10142026.htm",note:"Primary government source for the 3.7% all-items year-over-year CPI increase used as economic context."},
    {title:"Advance Monthly Sales for Retail and Food Services — August 2026",publisher:"U.S. Census Bureau",url:"https://www.census.gov/retail/sales.html",note:"Primary government source for August 2026 retail and food-service sales estimates and the qualification that the estimates are not adjusted for price changes."},
    {title:"Holiday Outlook 2026",publisher:"PwC",url:"https://www.pwc.com/us/en/industries/consumer-markets/library/holiday-outlook-trends.html",note:"Current consumer survey source for budgeting behavior and the influence of deals and discounts during the 2026 holiday season."},
    {title:"CNBC/NRF Retail Monitor — September 2026",publisher:"National Retail Federation",url:"https://nrf.com/research-insights/center-retail-consumer-insights/cnbc-nrf-retail-monitor",note:"Current retail source for September 2026 retail-sales growth and context on affordability, promotions and value pricing."},
  ],
};

export const editorialPrinciples = [
  "Separate observed evidence from interpretation, assumptions and estimates.",
  "Use primary or authoritative sources when an external factual claim needs support.",
  "Connect data analysis to the business question it helps answer.",
  "Show material analytical limitations rather than hiding uncertainty.",
  "Update guidance when a material method, source or business rule changes.",
] as const;
