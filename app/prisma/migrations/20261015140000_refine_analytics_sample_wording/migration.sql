-- Apply only the agreed wording replacements to existing articles.
-- Preserve all other article content, publication status, and metadata.
BEGIN;

UPDATE "Article"
SET "content" = REPLACE("content", 'The example is synthetic. It demonstrates the reasoning process rather than reporting a customer result.', 'The comparison shows why revenue growth and order growth should be examined together.'),
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "slug" = 'small-business-sales-analysis'
  AND STRPOS("content", 'The example is synthetic. It demonstrates the reasoning process rather than reporting a customer result.') > 0;

UPDATE "Article"
SET "content" = REPLACE("content", 'Consider a synthetic sales dashboard containing three headline measures:', 'Consider a sales dashboard containing three headline measures:'),
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "slug" = 'how-to-create-a-business-dashboard'
  AND STRPOS("content", 'Consider a synthetic sales dashboard containing three headline measures:') > 0;

UPDATE "Article"
SET "content" = REPLACE("content", 'Suppose an illustrative dashboard shows:', 'Suppose a dashboard shows:'),
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "slug" = 'small-business-kpis'
  AND STRPOS("content", 'Suppose an illustrative dashboard shows:') > 0;

UPDATE "Article"
SET "content" = REPLACE("content", 'Imagine an illustrative dataset showing sustained growth over recent periods.', 'Imagine a dataset showing sustained growth over recent periods.'),
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "slug" = 'how-to-use-sales-forecasting'
  AND STRPOS("content", 'Imagine an illustrative dataset showing sustained growth over recent periods.') > 0;

UPDATE "Article"
SET "content" = REPLACE("content", 'The synthetic example demonstrates the workflow; it is not a prediction of any real business.', 'Sales forecasts use historical patterns to estimate future outcomes and support planning.'),
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "slug" = 'how-to-use-sales-forecasting'
  AND STRPOS("content", 'The synthetic example demonstrates the workflow; it is not a prediction of any real business.') > 0;

UPDATE "Article"
SET "content" = REPLACE("content", '## Worked synthetic example', '## Worked example'),
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "slug" = 'why-business-data-does-not-match'
  AND STRPOS("content", '## Worked synthetic example') > 0;

UPDATE "Article"
SET "content" = REPLACE("content", 'The figures are synthetic and demonstrate the method rather than a customer result.', 'Sales reconciliation compares metric definitions, adjustments and source records to explain differences between reported totals.'),
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "slug" = 'why-business-data-does-not-match'
  AND STRPOS("content", 'The figures are synthetic and demonstrate the method rather than a customer result.') > 0;

UPDATE "Article"
SET "content" = REPLACE("content", 'The figures are illustrative. The important distinction is that the report carries the interpretation with the numbers.', 'A useful business report pairs performance figures with clear interpretation.'),
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "slug" = 'business-dashboard-vs-report'
  AND STRPOS("content", 'The figures are illustrative. The important distinction is that the report carries the interpretation with the numbers.') > 0;

UPDATE "Article"
SET "content" = REPLACE("content", '## Worked synthetic classification example', '## Worked classification example'),
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "slug" = 'predictive-modeling-for-small-business'
  AND STRPOS("content", '## Worked synthetic classification example') > 0;

UPDATE "Article"
SET "content" = REPLACE("content", 'Synthetic result', 'Result'),
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "slug" = 'predictive-modeling-for-small-business'
  AND STRPOS("content", 'Synthetic result') > 0;

UPDATE "Article"
SET "content" = REPLACE("content", 'These figures are synthetic and are not evidence of performance on another dataset.', 'Model performance depends on the quality, coverage and representativeness of the evaluation data.'),
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "slug" = 'predictive-modeling-for-small-business'
  AND STRPOS("content", 'These figures are synthetic and are not evidence of performance on another dataset.') > 0;

UPDATE "Article"
SET "content" = REPLACE("content", '## Worked synthetic monthly review', '## Worked monthly review'),
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "slug" = 'monthly-business-analytics-guide'
  AND STRPOS("content", '## Worked synthetic monthly review') > 0;

UPDATE "Article"
SET "content" = REPLACE("content", 'The figures are synthetic and demonstrate the review logic.', 'Monthly analytics compares agreed KPIs over time and highlights changes that deserve further attention.'),
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "slug" = 'monthly-business-analytics-guide'
  AND STRPOS("content", 'The figures are synthetic and demonstrate the review logic.') > 0;

COMMIT;
