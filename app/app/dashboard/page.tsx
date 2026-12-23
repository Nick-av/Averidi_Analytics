import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Averidi Dashboard | Business Performance at a Glance",
  description:
    "Bring sales, marketing, finance and operations data into clear, useful business dashboards with Averidi Dashboard.",
  alternates: { canonical: "https://www.averidi.com/dashboard" },
};

const dashboardAreas = [
  {
    number: "01",
    name: "Sales Dashboard",
    label: "SEE WHAT DRIVES REVENUE",
    description:
      "Understand sales performance across time, products and customers. Bring key measures together to spot changes, compare results and identify where to look next.",
    points: ["Revenue and sales trends", "Orders and customer performance", "Product and category comparisons"],
    image: "/portfolio/ecommerce-sales-dashboard-card.svg",
    alt: "Illustrative ecommerce sales dashboard with sales performance charts",
    className: "sales",
  },
  {
    number: "02",
    name: "Marketing Dashboard",
    label: "CONNECT ACTIVITY TO OUTCOMES",
    description:
      "Bring available campaign and marketing data into one view. Compare activity and outcomes across channels, with return and conversion measures where the source data supports them.",
    points: ["Channel and campaign comparisons", "Conversions and attributed results", "Spend and return measures when available"],
    image: "/homepage/service-visuals/advanced-analytics.webp",
    alt: "Illustration representing marketing performance trends and analysis",
    className: "marketing",
  },
  {
    number: "03",
    name: "Finance Dashboard",
    label: "MAKE THE NUMBERS CLEARER",
    description:
      "Review financial measures in context and understand how revenue, costs and margins change over time, based on the financial fields available in your data.",
    points: ["Revenue and cost trends", "Profit and margin measures where calculable", "Period-to-period comparisons"],
    image: "/insights/averidi-sales-vs-gross-profit-example.png",
    alt: "Illustrative comparison of sales and gross profit",
    className: "finance",
  },
  {
    number: "04",
    name: "Operations Dashboard",
    label: "UNDERSTAND HOW WORK FLOWS",
    description:
      "Bring operational measures into a structured view to monitor workload, throughput and process performance using the fields available in your datasets.",
    points: ["Operational volume and throughput", "Productivity and cycle-time measures where available", "Trends that help focus follow-up analysis"],
    image: "/homepage/service-visuals/ongoing-analytics.webp",
    alt: "Illustration representing ongoing operational performance reporting",
    className: "operations",
  },
];

const planFeatures = {
  trial: [
    "One calendar month from account creation",
    "No payment card required to create a trial account",
    "Explore the Dashboard workspace and available tools",
    "Review your data and build useful business views",
  ],
  basic: [
    "Ongoing access while the subscription is active",
    "Dashboard features enabled for your plan",
    "Capacity governed by the active plan's limits",
    "Manage billing and subscription from your account",
  ],
};

export default function DashboardProductPage() {
  return (
    <main className="dashboard-product">
      <section className="dp-hero" aria-labelledby="dp-title">
        <div className="dp-hero-copy">
          <p className="eyebrow">AVERIDI DASHBOARD</p>
          <h1 id="dp-title">Your business, <em>in one clear view.</em></h1>
          <p>
            Turn the data you already have into practical dashboards for sales,
            marketing, finance and operations.
          </p>
          <div className="dp-actions">
            <Link className="button" href="/dashboard/app/signup">Start your free trial <span>↗</span></Link>
            <Link className="button secondary" href="/dashboard/app/login">Sign in</Link>
          </div>
          <div className="dp-hero-note"><span aria-hidden="true">✓</span> One calendar month to explore · No card required to create a trial account</div>
        </div>
        <div className="dp-hero-visual" aria-label="Illustrative business dashboard preview">
          <div className="dp-window-bar"><span /><span /><span /><small>BUSINESS OVERVIEW</small></div>
          <div className="dp-preview-top"><div><small>PERFORMANCE SNAPSHOT</small><strong>Business overview</strong></div><span className="dp-preview-pill">EXAMPLE VIEW</span></div>
          <div className="dp-preview-kpis">
            <div><small>Revenue</small><strong>$84,260</strong><span>Sales</span></div>
            <div><small>Orders</small><strong>1,284</strong><span>Activity</span></div>
            <div><small>Customers</small><strong>846</strong><span>Audience</span></div>
          </div>
          <div className="dp-preview-chart">
            <div className="dp-chart-label"><strong>Performance trend</strong><span>Illustrative data</span></div>
            <div className="dp-chart-bars" aria-hidden="true">{[34,48,41,64,56,77,68,91,82,100,86,94].map((height, i) => <i key={i} style={{ height: height + "%" }} />)}</div>
            <div className="dp-chart-axis"><span>Period 1</span><span>Period 6</span><span>Period 12</span></div>
          </div>
          <div className="dp-preview-foot"><span><i /> Data-led overview</span><span>Sales · Marketing · Finance · Operations</span></div>
        </div>
      </section>

      <section className="dp-section dp-pricing" id="pricing" aria-labelledby="dp-pricing-title">
        <div className="dp-section-heading">
          <p className="eyebrow">SIMPLE WAYS TO GET STARTED</p>
          <h2 id="dp-pricing-title">Choose your plan.</h2>
          <p>Start with a trial, then continue with a subscription that fits your workspace.</p>
        </div>
        <div className="dp-plan-grid">
          <article className="dp-plan-card">
            <div className="dp-plan-heading"><span className="dp-plan-kicker">GET STARTED</span><h3>Trial</h3><p>Explore the Dashboard before choosing a paid subscription.</p></div>
            <div className="dp-plan-price"><strong>Free</strong><span>1 calendar month</span></div>
            <ul>{planFeatures.trial.map((feature) => <li key={feature}><span aria-hidden="true">✓</span>{feature}</li>)}</ul>
            <Link className="button secondary dp-plan-button" href="/dashboard/app/signup">Create trial account <span>↗</span></Link>
          </article>
          <article className="dp-plan-card dp-plan-featured">
            <div className="dp-plan-heading"><span className="dp-plan-kicker">FOR CONTINUED USE</span><h3>Basic</h3><p>Continue using the Dashboard with your active subscription.</p></div>
            <div className="dp-plan-price"><strong>Basic</strong><span>Current price and limits shown with your subscription options</span></div>
            <ul>{planFeatures.basic.map((feature) => <li key={feature}><span aria-hidden="true">✓</span>{feature}</li>)}</ul>
            <Link className="button dp-plan-button" href="/dashboard/app/signup">View subscription options <span>↗</span></Link>
          </article>
        </div>
        <p className="dp-pricing-note">Plan capacity and available features follow the active Dashboard subscription configuration.</p>
      </section>

      <section className="dp-section dp-install" id="install" aria-labelledby="dp-install-title">
        <div className="dp-section-heading">
          <p className="eyebrow">ACCESS YOUR DASHBOARD</p>
          <h2 id="dp-install-title">Work the way that suits you.</h2>
          <p>Choose the access method that matches your device and how you work.</p>
        </div>
        <div className="dp-install-grid">
          <article className="dp-install-card"><span className="dp-install-icon" aria-hidden="true">↗</span><span className="dp-install-label">01 · BROWSER</span><h3>Use the web app</h3><p>Open the hosted Dashboard and sign in or create an account to access your workspace online.</p><a href="https://staging.averidi.com/dashboard/app/">Open Averidi Dashboard <span>↗</span></a></article>
          <article className="dp-install-card"><span className="dp-install-icon" aria-hidden="true">▣</span><span className="dp-install-label">02 · WEB INSTALL</span><h3>Install the browser app</h3><p>Open the hosted Dashboard in a supported browser and use its Install option. The PWA stays connected to the hosted service.</p><a href="https://staging.averidi.com/dashboard/app/">Open Dashboard to install <span>↗</span></a></article>
          <article className="dp-install-card"><span className="dp-install-icon" aria-hidden="true">↓</span><span className="dp-install-label">03 · WINDOWS DESKTOP</span><h3>Download for Windows</h3><p>Download the Windows 64-bit desktop installer for a local desktop workspace.</p><a href="https://downloads.averidi.com/desktop/preview/Averidi-Dashboard-Windows-x64.exe">Download Windows installer <span>↓</span></a></article>
          <article className="dp-install-card"><span className="dp-install-icon" aria-hidden="true">⌘</span><span className="dp-install-label">04 · macOS DESKTOP</span><h3>Download for Mac</h3><p>Choose the installer that matches your Mac processor.</p><p><a href="https://downloads.averidi.com/desktop/preview/Averidi-Dashboard-macOS-arm64.dmg">Apple silicon (M-series) <span>↓</span></a></p><p><a href="https://downloads.averidi.com/desktop/preview/Averidi-Dashboard-macOS-x64.dmg">Intel Mac <span>↓</span></a></p></article>
        </div>
        <p className="dp-install-note">The browser app requires an internet connection. The desktop edition is intended for local/offline workflows. <a href="https://downloads.averidi.com/desktop/preview/SHA256SUMS.txt">Verify desktop installer SHA-256 checksums</a> · <a href="https://github.com/NNNNNthe1st/Averidi-dashboard/tree/main/averidi-dashboard/docs/releases" target="_blank" rel="noreferrer">Desktop setup and release guidance</a>.</p>
      </section>

      <section className="dp-section dp-dashboards" aria-labelledby="dp-dashboards-title">
        <div className="dp-section-heading">
          <p className="eyebrow">FOUR VIEWS OF YOUR BUSINESS</p>
          <h2 id="dp-dashboards-title">One consistent experience. Four useful perspectives.</h2>
          <p>Explore the business through the measures that matter to each team. The exact metrics depend on the data you connect.</p>
        </div>
        <div className="dp-area-list">
          {dashboardAreas.map((area) => (
            <article className={"dp-area dp-area-" + area.className} key={area.name}>
              <div className="dp-area-copy">
                <span className="dp-area-number">{area.number}</span>
                <p className="eyebrow">{area.label}</p>
                <h3>{area.name}</h3>
                <p className="dp-area-description">{area.description}</p>
                <ul>{area.points.map((point) => <li key={point}><span aria-hidden="true">↗</span>{point}</li>)}</ul>
              </div>
              <div className="dp-area-image">
                <Image src={area.image} alt={area.alt} width={720} height={480} sizes="(max-width: 760px) 100vw, 50vw" />
                <span>Illustrative business view</span>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
