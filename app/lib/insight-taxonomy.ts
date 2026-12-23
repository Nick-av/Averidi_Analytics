export type InsightPillar = {
  slug: string;
  name: string;
  shortName: string;
  description: string;
  question: string;
  categories: readonly string[];
  serviceSlug: string;
  serviceName: string;
  additionalServices?: readonly { slug: string; name: string }[];
  exampleWorkSlugs: readonly string[];
};

export const insightPillars: readonly InsightPillar[] = [
  {
    slug: "business-performance",
    name: "Business Performance Analysis",
    shortName: "Performance",
    description: "Practical guidance for understanding sales, customers, KPIs and the business movements behind headline performance.",
    question: "What changed in the business, where did it change, and what deserves attention next?",
    categories: ["Sales Analysis", "KPIs", "Customer Analysis"],
    serviceSlug: "business-performance-analysis",
    serviceName: "Business Performance Analysis",
    exampleWorkSlugs: ["ecommerce-sales-dashboard", "customer-analysis-example"],
  },
  {
    slug: "data-foundations",
    name: "Data Foundations",
    shortName: "Data",
    description: "Guidance for checking, cleaning, structuring and preparing business data before relying on it for analysis or reporting.",
    question: "Is the available data structured and reliable enough to support the business question?",
    categories: ["Data Preparation"],
    serviceSlug: "data-cleaning-exploration",
    serviceName: "Data Cleaning & Exploration",
    exampleWorkSlugs: [],
  },
  {
    slug: "reporting-dashboards",
    name: "Reporting, Dashboards & Automation",
    shortName: "Reporting",
    description: "Guidance for turning recurring business data into useful reports, dashboards and repeatable reporting workflows.",
    question: "What should people see regularly, and how should the reporting process support that decision?",
    categories: ["Dashboards", "Reporting", "Reporting Automation", "Monthly Analytics"],
    serviceSlug: "dashboards-reporting",
    serviceName: "Dashboards & Reporting",
    additionalServices: [
      { slug: "reporting-automation", name: "Reporting Automation" },
      { slug: "monthly-analytics", name: "Monthly Analytics" },
    ],
    exampleWorkSlugs: ["ecommerce-sales-dashboard"],
  },
  {
    slug: "forecasting-modeling",
    name: "Forecasting & Predictive Modeling",
    shortName: "Modeling",
    description: "Guidance for deciding when historical business data can support forecasting or predictive modeling and how model output should be evaluated.",
    question: "Can historical data support a useful estimate of a future value or measurable outcome?",
    categories: ["Forecasting", "Predictive Modeling"],
    serviceSlug: "forecasting-planning",
    serviceName: "Forecasting & Planning",
    additionalServices: [{ slug: "predictive-modeling", name: "Predictive Modeling" }],
    exampleWorkSlugs: ["sales-forecast-example"],
  },
] as const;

export const insightPillarBySlug = new Map(insightPillars.map((pillar) => [pillar.slug, pillar]));
export const insightPillarByCategory = new Map(
  insightPillars.flatMap((pillar) => pillar.categories.map((category) => [category, pillar] as const)),
);

const articleExampleWorkSlugsByCategory: Readonly<Record<string, readonly string[]>> = {
  "Sales Analysis": ["ecommerce-sales-dashboard"],
  KPIs: ["ecommerce-sales-dashboard"],
  "Customer Analysis": ["customer-analysis-example"],
  Dashboards: ["ecommerce-sales-dashboard"],
  Reporting: ["ecommerce-sales-dashboard"],
  "Reporting Automation": [],
  "Monthly Analytics": [],
  Forecasting: ["sales-forecast-example"],
  "Predictive Modeling": [],
  "Data Preparation": [],
};

export function pillarForCategory(category: string): InsightPillar | undefined {
  const pillar = insightPillarByCategory.get(category);
  if (!pillar) return undefined;
  const exampleWorkSlugs = articleExampleWorkSlugsByCategory[category];
  return exampleWorkSlugs === undefined ? pillar : { ...pillar, exampleWorkSlugs };
}
