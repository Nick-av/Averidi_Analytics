export const portfolioContent = [
  {
    "slug": "ecommerce-sales-dashboard",
    "title": "E-commerce Sales Dashboard",
    "category": "Reporting & Dashboards",
    "description": "A sales-performance dashboard built around a U.S. e-commerce dataset, showing revenue, order volume, product mix, channels and profitability.",
    "caseStudy": {
      "version": 2,
      "meta": {
        "region": "United States",
        "currency": "USD",
        "dataStatus": "Synthetic data",
        "period": "January 2024 – December 2025",
        "projectType": "Sample project"
      },
      "businessSituation": "A growing online retailer had sales data across orders, products and channels, but management needed a consistent view of performance for recurring reviews. The main challenge was bringing the core measures into one reporting structure without losing the detail needed to explain changes.",
      "businessQuestion": "How are sales performing over time, which categories and channels are driving revenue, and where does revenue performance differ from profitability?",
      "dataProfile": {
        "summary": "Order-level sales data covering 21,360 orders across 24 months.",
        "records": "21,360 orders",
        "customers": "8,240 customers",
        "fields": "Order date, product, category, channel, region, quantity, revenue, discount and cost",
        "period": "January 2024 – December 2025"
      },
      "methodology": [
        "Validated order dates, revenue and cost fields.",
        "Calculated revenue, order volume, average order value and gross margin.",
        "Aggregated performance by month, product category and sales channel.",
        "Compared revenue contribution with gross profitability to identify differences in performance.",
        "Designed a management view around the measures most relevant to recurring sales reviews."
      ],
      "kpis": [
        {
          "label": "Revenue",
          "value": "$2.123M",
          "detail": "24-month sales period"
        },
        {
          "label": "Orders",
          "value": "21,360",
          "detail": "Completed orders in the dataset"
        },
        {
          "label": "Average Order Value",
          "value": "$99.39",
          "detail": "Revenue ÷ orders"
        },
        {
          "label": "Gross Margin",
          "value": "31.8%",
          "detail": "Gross profit as a share of revenue"
        }
      ],
      "charts": [
        {
          "id": "monthly-revenue",
          "type": "line",
          "title": "Monthly Revenue",
          "subtitle": "Revenue by month, January 2024 – December 2025",
          "unit": "$000s",
          "labels": [
            "Jan 24",
            "Feb 24",
            "Mar 24",
            "Apr 24",
            "May 24",
            "Jun 24",
            "Jul 24",
            "Aug 24",
            "Sep 24",
            "Oct 24",
            "Nov 24",
            "Dec 24",
            "Jan 25",
            "Feb 25",
            "Mar 25",
            "Apr 25",
            "May 25",
            "Jun 25",
            "Jul 25",
            "Aug 25",
            "Sep 25",
            "Oct 25",
            "Nov 25",
            "Dec 25"
          ],
          "data": [
            68,
            72,
            70,
            75,
            73,
            79,
            81,
            77,
            83,
            86,
            91,
            88,
            82,
            85,
            89,
            94,
            91,
            98,
            101,
            96,
            104,
            108,
            113,
            119
          ]
        },
        {
          "id": "category-revenue",
          "type": "bar",
          "title": "Revenue by Category",
          "subtitle": "Revenue contribution across the product portfolio",
          "unit": "$000s",
          "labels": [
            "Electronics",
            "Home",
            "Lifestyle",
            "Accessories",
            "Other"
          ],
          "data": [
            660,
            500,
            420,
            320,
            223
          ]
        },
        {
          "id": "channel-revenue",
          "type": "bar",
          "title": "Revenue by Channel",
          "subtitle": "Sales contribution by channel",
          "unit": "$000s",
          "labels": [
            "Website",
            "Marketplace",
            "Wholesale"
          ],
          "data": [
            1165,
            615,
            343
          ]
        }
      ],
      "tables": [
        {
          "title": "Category Performance",
          "columns": [
            "Category",
            "Revenue",
            "Share of Revenue",
            "Gross Margin"
          ],
          "rows": [
            [
              "Electronics",
              "$660K",
              "31.1%",
              "27.4%"
            ],
            [
              "Home",
              "$500K",
              "23.6%",
              "32.8%"
            ],
            [
              "Lifestyle",
              "$420K",
              "19.8%",
              "34.6%"
            ],
            [
              "Accessories",
              "$320K",
              "15.1%",
              "38.1%"
            ],
            [
              "Other",
              "$223K",
              "10.5%",
              "29.7%"
            ]
          ]
        },
        {
          "title": "Channel Performance",
          "columns": [
            "Channel",
            "Revenue",
            "Share of Revenue"
          ],
          "rows": [
            [
              "Website",
              "$1.165M",
              "54.9%"
            ],
            [
              "Marketplace",
              "$615K",
              "29.0%"
            ],
            [
              "Wholesale",
              "$343K",
              "16.2%"
            ]
          ]
        }
      ],
      "findings": [
        {
          "title": "Revenue strengthened during 2025",
          "text": "Monthly revenue moved from a $68K starting point in January 2024 to $119K in December 2025, with the strongest monthly values concentrated toward the end of the period."
        },
        {
          "title": "Revenue is concentrated in two categories",
          "text": "Electronics and Home generated $1.160M combined, representing approximately 54.7% of total revenue."
        },
        {
          "title": "The largest category is not the highest-margin category",
          "text": "Electronics generated the most revenue but carried a 27.4% gross margin, while Accessories generated less revenue with a 38.1% gross margin."
        },
        {
          "title": "The website is the primary sales channel",
          "text": "Website sales contributed $1.165M, or approximately 54.9% of total revenue, making it the largest channel in the dataset."
        }
      ],
      "businessInterpretation": "The dashboard separates sales volume from profitability so that a high-revenue category is not automatically treated as the strongest category. It also makes the monthly trend and channel mix visible in the same reporting view.",
      "deliverables": [
        "Sales KPI dashboard",
        "Monthly revenue trend",
        "Category and channel performance views",
        "Profitability comparison",
        "Concise findings summary"
      ],
      "businessValue": "The output provides a recurring management view that can be used to review sales performance, investigate changes and focus discussion on product and channel differences.",
      "relatedService": {
        "slug": "dashboards-reporting",
        "name": "Dashboards & Reporting"
      },
      "disclosure": "This fictional example uses synthetic data and does not represent actual customer results.",
      "dataPreparation": [
        "Standardized order dates and reviewed product-category and channel labels before aggregation.",
        "Checked revenue, cost, quantity and discount fields for usable numeric values and retained the order-level grain as the analytical source.",
        "Derived gross profit from revenue less cost and gross margin from gross profit divided by revenue.",
        "Created monthly, category and channel summaries from the same prepared order-level dataset so headline totals could be reconciled."
      ],
      "qualityChecks": [
        "Category revenue reconciles to the $2.123M overall revenue total.",
        "Channel revenue independently reconciles to the same $2.123M overall revenue total.",
        "Average order value recalculates to $99.39 from $2.123M revenue across 21,360 orders.",
        "Category gross-margin comparisons were checked against the prepared revenue and cost measures before interpretation."
      ],
      "limitations": [
        "The findings demonstrate the analytical approach, key performance patterns, and business insights presented in this sample project.",
        "The example does not include inventory availability, returns, taxes, shipping economics or customer-acquisition cost, so those factors are not used to explain profitability.",
        "Channel views show revenue contribution; channel-level margin is not available in this example and should not be inferred from the category margin table.",
        "The dashboard describes observed performance and does not establish why a category or channel changed."
      ],
      "recommendations": [
        {
          "title": "Review revenue and margin together",
          "text": "Keep category revenue and gross margin visible in the same management review so growth is not judged on sales value alone."
        },
        {
          "title": "Investigate the Electronics margin gap",
          "text": "Before prioritizing further Electronics growth, break down cost, discount and product mix to understand why its 27.4% gross margin trails several smaller categories."
        },
        {
          "title": "Extend channel analysis before reallocating spend",
          "text": "Website contributes 54.9% of revenue, but channel-level profitability is not shown. Add channel cost and acquisition measures before making budget or channel-mix decisions."
        }
      ],
      "relatedInsightSlugs": [
        "small-business-sales-analysis",
        "how-to-create-a-business-dashboard"
      ]
    }
  },
  {
    "slug": "customer-analysis-example",
    "title": "Customer Analysis Example",
    "category": "Business Analysis",
    "description": "A customer-behavior analysis using a U.S. transaction dataset to identify differences in value, purchasing frequency and recent activity.",
    "caseStudy": {
      "version": 2,
      "meta": {
        "region": "United States",
        "currency": "USD",
        "dataStatus": "Synthetic data",
        "period": "January 2024 – December 2025",
        "projectType": "Sample project"
      },
      "businessSituation": "A business had a growing customer base and a large transaction history, but customer value and activity varied considerably. Management wanted a clearer way to distinguish repeat, new, occasional and less-active customers using consistent customer-level measures.",
      "businessQuestion": "Which customer groups contribute the most value, how does purchasing behavior differ between groups, and where are there meaningful differences in recent activity?",
      "dataProfile": {
        "summary": "Customer and transaction records covering 8,240 customers and 38,460 transactions.",
        "records": "38,460 transactions",
        "customers": "8,240 customers",
        "fields": "Customer ID, transaction date, transaction value, product category, acquisition channel, order count and last purchase date",
        "period": "January 2024 – December 2025"
      },
      "methodology": [
        "Aggregated transactions to the customer level.",
        "Calculated recency, purchase frequency and customer monetary value.",
        "Grouped customers into business-friendly behavioral segments.",
        "Compared customer counts and revenue contribution across segments.",
        "Reviewed the distribution of value and activity to identify materially different customer groups."
      ],
      "kpis": [
        {
          "label": "Customers",
          "value": "8,240",
          "detail": "Unique customers analyzed"
        },
        {
          "label": "Transactions",
          "value": "38,460",
          "detail": "Transactions in the analysis period"
        },
        {
          "label": "Revenue",
          "value": "$2.740M",
          "detail": "Transaction value across the dataset"
        },
        {
          "label": "High-Value Revenue Share",
          "value": "27.0%",
          "detail": "Revenue from 660 high-value repeat customers"
        }
      ],
      "charts": [
        {
          "id": "segment-count",
          "type": "bar",
          "title": "Customers by Segment",
          "subtitle": "Distribution of the customer base",
          "unit": "Customers",
          "labels": [
            "High-value repeat",
            "Regular",
            "New",
            "Occasional",
            "At-risk",
            "Inactive"
          ],
          "data": [
            660,
            1920,
            1720,
            2130,
            1080,
            730
          ]
        },
        {
          "id": "segment-revenue",
          "type": "bar",
          "title": "Revenue by Segment",
          "subtitle": "Revenue contribution by customer group",
          "unit": "$000s",
          "labels": [
            "High-value repeat",
            "Regular",
            "New",
            "Occasional",
            "At-risk",
            "Inactive"
          ],
          "data": [
            740,
            760,
            320,
            390,
            340,
            190
          ]
        }
      ],
      "tables": [
        {
          "title": "Customer Segment Summary",
          "columns": [
            "Segment",
            "Customers",
            "Revenue",
            "Average Revenue / Customer"
          ],
          "rows": [
            [
              "High-value repeat",
              "660",
              "$740K",
              "$1,121"
            ],
            [
              "Regular",
              "1,920",
              "$760K",
              "$396"
            ],
            [
              "New",
              "1,720",
              "$320K",
              "$186"
            ],
            [
              "Occasional",
              "2,130",
              "$390K",
              "$183"
            ],
            [
              "At-risk",
              "1,080",
              "$340K",
              "$315"
            ],
            [
              "Inactive",
              "730",
              "$190K",
              "$260"
            ]
          ]
        }
      ],
      "findings": [
        {
          "title": "A small group contributes a large share of revenue",
          "text": "High-value repeat customers represented 660 customers, or 8.0% of the customer base, but generated $740K, approximately 27.0% of total revenue."
        },
        {
          "title": "Regular customers form the largest revenue pool",
          "text": "The Regular segment generated $760K from 1,920 customers, slightly exceeding the revenue contribution of the High-value repeat segment."
        },
        {
          "title": "Customer activity varies substantially",
          "text": "The analysis separates recent and repeat behavior from customers with lower frequency or longer gaps since their last purchase, making the customer base easier to prioritize for further analysis."
        },
        {
          "title": "At-risk customers represent a distinct analytical group",
          "text": "The At-risk segment contains 1,080 customers and $340K in historical revenue, making it materially different from the Inactive segment and useful for retention-focused analysis."
        }
      ],
      "businessInterpretation": "The segmentation shows why customer count alone is not enough to understand the customer base. Revenue contribution, frequency and recency create materially different groups that can be analyzed separately for retention, CRM and customer-value planning.",
      "deliverables": [
        "Customer segmentation",
        "Customer value and activity analysis",
        "Segment comparison table",
        "Customer behavior findings",
        "Potential CRM analysis framework"
      ],
      "businessValue": "The output gives management a clearer customer-level view and a structured basis for deciding which groups warrant deeper retention, acquisition or lifecycle analysis.",
      "relatedService": {
        "slug": "business-performance-analysis",
        "name": "Business Performance Analysis"
      },
      "disclosure": "This fictional example uses synthetic data and does not represent actual customer results.",
      "dataPreparation": [
        "Validated customer identifiers, transaction dates and transaction values before customer-level aggregation.",
        "Aggregated transaction history to one analytical record per customer while preserving transaction counts and total historical value.",
        "Calculated recency from the end of the analysis period, purchase frequency from transaction counts and monetary value from transaction totals.",
        "Created mutually exclusive behavioral segments so every customer is represented once in the segment summaries."
      ],
      "qualityChecks": [
        "Segment customer counts reconcile to all 8,240 customers in the prepared customer table.",
        "Segment revenue reconciles to the $2.740M transaction-value total.",
        "The 660 High-value repeat customers represent 8.0% of customers and their $740K represents approximately 27.0% of revenue.",
        "Average revenue per customer in the supporting table was recalculated from each segment's revenue and customer count."
      ],
      "limitations": [
        "Customer segments are defined using behavioral characteristics and clearly specified thresholds, providing a consistent basis for comparison and interpretation.",
        "Historical transaction value is not the same as customer lifetime value because future purchases, servicing cost and margin are not modeled.",
        "The example does not include campaign exposure or experimental evidence, so it cannot show that a retention action caused a customer to purchase.",
        "Acquisition channel is available in the source profile but channel economics are outside this focused customer-segmentation example."
      ],
      "recommendations": [
        {
          "title": "Protect high-value repeat relationships",
          "text": "Use the High-value repeat group as a priority population for deeper retention and product-mix analysis because 8.0% of customers account for about 27.0% of historical revenue."
        },
        {
          "title": "Separate at-risk from inactive customers",
          "text": "Test retention questions on the 1,080 At-risk customers separately from the Inactive group rather than treating all less-recent customers as one population."
        },
        {
          "title": "Track movement between segments",
          "text": "For recurring analysis, measure how customers move between New, Regular, At-risk and other states over time instead of treating the segmentation as a one-time label."
        }
      ],
      "relatedInsightSlugs": [
        "customer-analysis-for-small-business"
      ]
    }
  },
  {
    "slug": "sales-forecast-example",
    "title": "Sales Forecast Example",
    "category": "Advanced Analytics",
    "description": "A six-month sales forecast built from 36 months of U.S. sales history, using a seasonal year-over-year method, backtesting, and planning considerations.",
    "caseStudy": {
      "version": 2,
      "meta": {
        "region": "United States",
        "currency": "USD",
        "dataStatus": "Synthetic data",
        "period": "January 2023 – June 2026",
        "projectType": "Sample project"
      },
      "businessSituation": "A business had three years of monthly sales history but relied mainly on recent performance when planning upcoming periods. The objective was to create a forward-looking view that could be used as a planning input while keeping the assumptions and limitations visible.",
      "businessQuestion": "What does the historical sales pattern suggest for the next six months, and how does the forecast compare with the most recent six-month period?",
      "dataProfile": {
        "summary": "Thirty-six months of monthly sales history followed by a six-month forecast period.",
        "records": "36 monthly historical observations",
        "forecastHorizon": "6 months",
        "fields": "Month and revenue",
        "period": "January 2023 – December 2025 historical; January 2026 – June 2026 forecast"
      },
      "methodology": [
        "Reviewed the 36-month series for trend and recurring same-month behavior rather than extrapolating only the latest month.",
        "Backtested a seasonal year-over-year growth rule on 2025: each 2025 month was estimated from the corresponding 2024 month using the growth observed from 2023 to 2024.",
        "Evaluated the 2025 holdout using mean absolute percentage error (MAPE), obtaining 0.7% MAPE.",
        "For January–June 2026, averaged the two observed same-month year-over-year growth rates and applied that average to the corresponding 2025 month.",
        "Compared the six-month forecast total with the immediately preceding six actual months and treated the result as a planning baseline, not a guaranteed outcome."
      ],
      "kpis": [
        {
          "label": "Historical Revenue",
          "value": "$10.425M",
          "detail": "36 months of historical sales data"
        },
        {
          "label": "Forecast Horizon",
          "value": "6 months",
          "detail": "January 2026 – June 2026"
        },
        {
          "label": "Forecast Revenue",
          "value": "$2.272M",
          "detail": "Total seasonal-growth forecast for six months"
        },
        {
          "label": "Backtest MAPE",
          "value": "0.7%",
          "detail": "2025 holdout backtest — 0.7% MAPE; not evidence of future accuracy"
        }
      ],
      "charts": [
        {
          "id": "historical-sales",
          "type": "line",
          "title": "Historical Sales Trend",
          "subtitle": "36 months of historical monthly revenue",
          "unit": "$000s",
          "labels": [
            "Jan 23",
            "Feb 23",
            "Mar 23",
            "Apr 23",
            "May 23",
            "Jun 23",
            "Jul 23",
            "Aug 23",
            "Sep 23",
            "Oct 23",
            "Nov 23",
            "Dec 23",
            "Jan 24",
            "Feb 24",
            "Mar 24",
            "Apr 24",
            "May 24",
            "Jun 24",
            "Jul 24",
            "Aug 24",
            "Sep 24",
            "Oct 24",
            "Nov 24",
            "Dec 24",
            "Jan 25",
            "Feb 25",
            "Mar 25",
            "Apr 25",
            "May 25",
            "Jun 25",
            "Jul 25",
            "Aug 25",
            "Sep 25",
            "Oct 25",
            "Nov 25",
            "Dec 25"
          ],
          "data": [
            210,
            218,
            225,
            232,
            228,
            240,
            248,
            245,
            255,
            262,
            270,
            268,
            250,
            258,
            266,
            275,
            272,
            284,
            292,
            289,
            301,
            310,
            318,
            325,
            298,
            307,
            316,
            328,
            324,
            339,
            347,
            344,
            358,
            366,
            375,
            382
          ]
        },
        {
          "id": "forecast",
          "type": "forecast",
          "title": "Sales Forecast",
          "subtitle": "Historical sales followed by six-month forecast",
          "unit": "$000s",
          "labels": [
            "Jul 25",
            "Aug 25",
            "Sep 25",
            "Oct 25",
            "Nov 25",
            "Dec 25",
            "Jan 26",
            "Feb 26",
            "Mar 26",
            "Apr 26",
            "May 26",
            "Jun 26"
          ],
          "actual": [
            347,
            344,
            358,
            366,
            375,
            382
          ],
          "forecast": [
            null,
            null,
            null,
            null,
            null,
            null,
            355,
            364,
            374,
            390,
            386,
            403
          ]
        }
      ],
      "tables": [
        {
          "title": "Forecast Period",
          "columns": [
            "Month",
            "Forecast Revenue"
          ],
          "rows": [
            [
              "Jan 2026",
              "$355K"
            ],
            [
              "Feb 2026",
              "$364K"
            ],
            [
              "Mar 2026",
              "$374K"
            ],
            [
              "Apr 2026",
              "$390K"
            ],
            [
              "May 2026",
              "$386K"
            ],
            [
              "Jun 2026",
              "$403K"
            ]
          ]
        },
        {
          "title": "Validation Summary",
          "columns": [
            "Check",
            "Result",
            "Interpretation"
          ],
          "rows": [
            [
              "2025 holdout backtest",
              "0.7% MAPE",
              "Low backtest error on the sample dataset"
            ],
            [
              "Jan–Jun 2026 forecast",
              "$2.272M",
              "Six-month planning baseline"
            ],
            [
              "Previous six actual months",
              "$2.172M",
              "Jul–Dec 2025 comparison period"
            ],
            [
              "Forecast vs. previous six months",
              "+4.6%",
              "Comparison, not a causal growth claim"
            ]
          ]
        }
      ],
      "findings": [
        {
          "title": "The historical series has a sustained upward pattern",
          "text": "Monthly revenue increases from $210K in January 2023 to $382K in December 2025, with positive same-month year-over-year growth throughout the period."
        },
        {
          "title": "The seasonal growth method performs well in the backtest",
          "text": "Applying 2023-to-2024 same-month growth to estimate the 2025 holdout produces 0.7% MAPE. This result measures performance on the sample dataset and should not be generalized to other datasets or future forecasts."
        },
        {
          "title": "The six-month planning baseline is $2.272M",
          "text": "The January–June 2026 forecast totals $2.272M, compared with $2.172M across July–December 2025, a difference of approximately 4.6%."
        },
        {
          "title": "The method preserves month-specific movement",
          "text": "The forecast ranges from $355K in January to $403K in June and does not force every month into a straight-line increase; May is below April because the method retains same-month historical structure."
        }
      ],
      "businessInterpretation": "The forecast provides a transparent planning baseline derived from historical sales patterns. The backtest evaluates performance on a held-out year, while the final projection preserves month-specific growth behavior. Planning decisions should also consider pricing, promotions, launches, capacity, and market conditions.",
      "deliverables": [
        "Six-month sales forecast",
        "Historical trend visualization",
        "Forecast comparison",
        "Monthly forecast table",
        "Method and interpretation notes"
      ],
      "businessValue": "The example shows a complete forecasting workflow: prepare the time series, define a transparent method, test it on a held-out period, produce the forecast, state its limitations and connect the result to a planning decision.",
      "relatedService": {
        "slug": "forecasting-planning",
        "name": "Forecasting & Planning"
      },
      "disclosure": "This fictional example uses synthetic data and does not represent actual customer results.",
      "dataPreparation": [
        "Sorted the monthly revenue series chronologically and confirmed one observation for each month from January 2023 through December 2025.",
        "Checked the 36 historical values for missing months and unusually large discontinuities before calculating year-over-year changes.",
        "Calculated same-month year-over-year growth for 2024 versus 2023 and 2025 versus 2024 so recurring calendar position is preserved.",
        "Kept 2025 separate as a validation period for the initial backtest before using all available history for the final six-month projection."
      ],
      "qualityChecks": [
        "Confirmed the historical series contains 36 consecutive monthly observations with no missing months.",
        "The 2025 holdout backtest was completed before generating the final 2026 projection and produced 0.7% MAPE on the sample dataset.",
        "The six forecast months sum to $2.272M and the Jul–Dec 2025 comparison period sums to $2.172M.",
        "The reported +4.6% comparison was recalculated from the two six-month totals."
      ],
      "limitations": [
        "The synthetic dataset exhibits stable year-over-year behavior, contributing to the 0.7% backtest MAPE. Forecast performance will depend on the characteristics of the data being analyzed.",
        "Only monthly revenue and calendar position are modeled. Promotions, price changes, product launches, economic conditions and capacity constraints are not explanatory variables.",
        "The method uses a short three-year history, so structural changes or new seasonal patterns may not be represented.",
        "The point forecast does not include a probabilistic prediction interval. Additional uncertainty estimates can support planning decisions when appropriate."
      ],
      "recommendations": [
        {
          "title": "Use $2.272M as a baseline, not a commitment",
          "text": "Treat the six-month total as a reference scenario for planning and compare it with management assumptions before setting inventory, staffing or sales commitments."
        },
        {
          "title": "Add known future business events",
          "text": "Adjust or scenario-test the baseline when promotions, pricing changes, launches, closures or capacity changes are already known but absent from the historical series."
        },
        {
          "title": "Reforecast as actuals arrive",
          "text": "Compare each new month with the forecast, record the error and update the model when the recent pattern materially departs from the historical relationship."
        }
      ],
      "relatedInsightSlugs": [
        "how-to-use-sales-forecasting"
      ]
    }
  }
] as const;

export type PortfolioCaseStudy = typeof portfolioContent[number]["caseStudy"];
export type PortfolioChart = PortfolioCaseStudy["charts"][number];

function isPortfolioCaseStudy(value: unknown): value is PortfolioCaseStudy {
  if (!value || typeof value !== "object") return false;
  const c=value as Partial<PortfolioCaseStudy>;
  return Boolean(
    c.meta &&
    typeof c.meta === "object" &&
    c.dataProfile &&
    typeof c.dataProfile === "object" &&
    Array.isArray(c.dataPreparation) &&
    Array.isArray(c.methodology) &&
    Array.isArray(c.kpis) &&
    Array.isArray(c.charts) &&
    Array.isArray(c.tables) &&
    Array.isArray(c.findings) &&
    Array.isArray(c.qualityChecks) &&
    Array.isArray(c.limitations) &&
    Array.isArray(c.recommendations) &&
    Array.isArray(c.relatedInsightSlugs) &&
    Array.isArray(c.deliverables) &&
    c.relatedService &&
    typeof c.relatedService === "object"
  );
}

export function parsePortfolioCaseStudy(
  value: string,
  fallback: PortfolioCaseStudy
): PortfolioCaseStudy {
  try {
    const parsed: unknown = JSON.parse(value);
    return isPortfolioCaseStudy(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}
