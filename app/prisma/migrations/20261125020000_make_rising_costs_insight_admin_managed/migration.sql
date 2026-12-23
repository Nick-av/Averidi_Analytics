-- Move the bespoke Rising Costs page visuals and contextual links into the
-- database article body so the shared admin editor controls the public article.
-- Each insertion is conditional and additive: never replace the article body.
DO $insights$
DECLARE
  article_content TEXT;
BEGIN
  SELECT "content" INTO article_content
  FROM "Article"
  WHERE "slug" = 'rising-costs-customer-spending-small-business'
  FOR UPDATE;

  IF article_content IS NOT NULL THEN
    IF STRPOS(article_content, 'small-business-challenges-q3-2026.svg') = 0 THEN
      article_content := REPLACE(
        article_content,
        $marker$For a small business, the more useful question is: **if your revenue is changing, what is actually driving it?**$marker$,
        $marker$For a small business, the more useful question is: **if your revenue is changing, what is actually driving it?**$marker$
        || E'\n\n'
        || $image$![Bar chart showing inflation as the leading challenge reported by U.S. small businesses in Q3 2026](/insights/rising-costs-selective-customers/small-business-challenges-q3-2026.svg "U.S. Chamber of Commerce Small Business Index, Q3 2026.")$image$
      );
    END IF;

    IF STRPOS(article_content, 'revenue-growth-diagnostic.svg') = 0 THEN
      article_content := REPLACE(
        article_content,
        $marker$## Revenue can rise while demand weakens$marker$,
        $marker$## Revenue can rise while demand weakens$marker$
        || E'\n\n'
        || $image$![Revenue growth diagnostic moving from revenue to orders, units, average order value, customers, products, discounts, channels and margin](/insights/rising-costs-selective-customers/revenue-growth-diagnostic.svg "A practical sequence for looking beneath headline revenue.")$image$
      );
    END IF;

    IF STRPOS(article_content, 'product-contribution-revenue-change.svg') = 0 THEN
      article_content := REPLACE(
        article_content,
        $marker$## A higher order value can hide a shift in what customers buy$marker$,
        $marker$## A higher order value can hide a shift in what customers buy$marker$
        || E'\n\n'
        || $image$![Chart showing how four products combine to a fourteen-thousand-dollar revenue increase](/insights/rising-costs-selective-customers/product-contribution-revenue-change.svg "How changes across four products combine to the overall revenue increase.")$image$
      );
    END IF;

    IF STRPOS(article_content, 'higher-revenue-weaker-signals.svg') = 0 THEN
      article_content := REPLACE(
        article_content,
        $marker$## More revenue does not guarantee more profit$marker$,
        $marker$## More revenue does not guarantee more profit$marker$
        || E'\n\n'
        || $image$![Chart showing revenue growth alongside declining orders, units, repeat customers and gross profit](/insights/rising-costs-selective-customers/higher-revenue-weaker-signals.svg "Revenue can rise even as orders, units, repeat customers and gross profit fall.")$image$
      );
    END IF;

    IF STRPOS(article_content, 'five-step-performance-investigation.svg') = 0 THEN
      article_content := REPLACE(
        article_content,
        $marker$## A simple way to investigate a change$marker$,
        $marker$## A simple way to investigate a change$marker$
        || E'\n\n'
        || $image$![Five-step sequence: identify, decompose, segment, compare and interpret](/insights/rising-costs-selective-customers/five-step-performance-investigation.svg "Five steps for investigating a change in performance.")$image$
      );
    END IF;

    article_content := REPLACE(article_content,
      $old$U.S. Chamber of Commerce's Q3 2026 Small Business Index$old$,
      $new$[U.S. Chamber of Commerce](https://www.uschamber.com/small-business/small-business-index-q3-2026/current-challenges)'s Q3 2026 Small Business Index$new$);
    article_content := REPLACE(article_content,
      $old$Bureau of Labor Statistics$old$,
      $new$[Bureau of Labor Statistics](https://www.bls.gov/news.release/archives/cpi_10142026.htm)$new$);
    article_content := REPLACE(article_content,
      $old$Census Bureau estimates$old$,
      $new$[Census Bureau](https://www.census.gov/retail/sales.html) estimates$new$);
    article_content := REPLACE(article_content,
      $old$PwC's 2026 Holiday Outlook$old$,
      $new$[PwC](https://www.pwc.com/us/en/industries/consumer-markets/library/holiday-outlook-trends.html)'s 2026 Holiday Outlook$new$);
    article_content := REPLACE(article_content,
      $old$CNBC/NRF Retail Monitor$old$,
      $new$[CNBC/NRF Retail Monitor](https://nrf.com/research-insights/center-retail-consumer-insights/cnbc-nrf-retail-monitor)$new$);
    article_content := REPLACE(article_content,
      $old$For a deeper introduction to this breakdown, see How Small Businesses Can Use Sales Analysis.$old$,
      $new$For a deeper introduction to this breakdown, see [How Small Businesses Can Use Sales Analysis](/insights/small-business-sales-analysis).$new$);
    article_content := REPLACE(article_content,
      $old$For more on that analysis, see Customer Analysis for Small Businesses: What to Look For.$old$,
      $new$For more on that analysis, see [Customer Analysis for Small Businesses: What to Look For](/insights/customer-analysis-for-small-business).$new$);
    article_content := REPLACE(article_content,
      $old$This is also why consistent definitions matter; see Small Business KPIs: Where to Start.$old$,
      $new$This is also why consistent definitions matter; see [Small Business KPIs: Where to Start](/insights/small-business-kpis).$new$);

    UPDATE "Article"
    SET "content" = article_content,
        "updatedAt" = CURRENT_TIMESTAMP
    WHERE "slug" = 'rising-costs-customer-spending-small-business';
  END IF;
END
$insights$;
