'use client';

import { DashboardLayoutGrid, DashboardLayoutItem } from '../studio/DashboardLayoutGrid';
import type { DashboardLayoutPage } from '../../features/views/layout';
import type { MarketingDashboardProps, MarketingDashboardData } from './marketing-dashboard-contracts';
import type { MetricOutcome } from '../../engines/metrics/metric-engine';
import { formatDashboardMetricValue } from '../../engines/metrics/format';
import styles from './MarketingDashboard.module.css';

const MARKETING_METRICS = [
  { key: 'MARKETING_SPEND', label: 'Marketing spend' },
  { key: 'MARKETING_CONVERSIONS', label: 'Conversions' },
  { key: 'MARKETING_REPORTED_REVENUE', label: 'Reported revenue (not attributed)' },
  { key: 'ATTRIBUTED_REVENUE', label: 'Attributed revenue' },
  { key: 'ATTRIBUTED_CONVERSIONS', label: 'Attributed conversions' },
  { key: 'MARKETING_CONVERSION_RATE', label: 'Conversion rate' },
  { key: 'MARKETING_ROAS', label: 'Return on ad spend (ROAS)' },
  { key: 'MARKETING_ROI', label: 'Revenue-based marketing ROI' },
  { key: 'MARKETING_CAC', label: 'Customer acquisition cost (CAC)' },
] as const;

type MarketingWidget = MarketingDashboardData['widgets'][number];
type MarketingComparison = NonNullable<MarketingDashboardData['analysis']['comparison']>[string];

function metricValue(outcome: MetricOutcome, locale: string) {
  return formatDashboardMetricValue(outcome.value, outcome.definition.format, locale, outcome.lineage.currency);
}

function MarketingMetricCard({ outcomes, label, locale, comparisons }: { outcomes: MetricOutcome[]; label: string; locale: string; comparisons?: Record<string,MarketingComparison> }) {
  return (
    <article className={styles.kpiCard}>
      <h3>{label}</h3>
      {outcomes.length ? outcomes.map((outcome,index) => {
        const currency=outcome.lineage.currency;
        const comparisonKey=outcome.key+(currency?'_'+currency:'');
        const comparison=comparisons?.[comparisonKey];
        return <div key={currency??'unlabelled-'+index}>
          <p className={styles.muted}>{currency??(outcomes.length>1?'Currency not established':'')}</p>
          {outcome.status==='READY'?<strong className={styles.kpiValue}>{metricValue(outcome,locale)}</strong>:<strong className={styles.kpiValue}>Unavailable</strong>}
          {outcome.reason?<p className={styles.reason}>{outcome.reason}</p>:null}
          {comparison?<p className={styles.reason}>Previous period: {formatDashboardMetricValue(comparison.previous,outcome.definition.format,locale,outcome.lineage.currency)} · Change: {comparison.percentage===null?'Unavailable':new Intl.NumberFormat(locale,{style:'percent',maximumFractionDigits:2}).format(comparison.percentage)}</p>:null}
          <details className={styles.details}><summary>Calculation basis</summary>
            <p>{outcome.definition.description}</p><p>{outcome.definition.formula}</p>
            <p>Currency: {outcome.lineage.currency??'Not established'} · Source rows: {outcome.lineage.rowCount}</p>
            <p>Source fields: {outcome.lineage.fields.join(', ')||'Unavailable'}</p>
          </details>
        </div>;
      }) : <p className={styles.reason}>This metric is not available in the current governed Marketing result.</p>}
    </article>
  );
}

function MarketingTrendPanel({ widget, locale, comparison }: { widget: MarketingWidget; locale: string; comparison?: MarketingComparison }) {
  const points = widget.series;
  const valid = points.filter(point => point.value !== null && Number.isFinite(point.value));
  const values = valid.map(point => point.value as number);
  const min = Math.min(0, ...values), max = Math.max(0, ...values), span = max - min || 1;
  const coordinates = valid.map((point, index) => `${12 + index * 616 / Math.max(1, valid.length - 1)},${184 - ((point.value as number) - min) / span * 160}`).join(' ');
  return (
    <article className={styles.panel}>
      <h3>{widget.title}</h3><p className={styles.muted}>Grouped by confirmed date field: {widget.dimensionField}</p>
      {comparison ? <p className={styles.reason}>Previous period: {formatDashboardMetricValue(comparison.previous, widget.outcome.definition.format, locale, widget.outcome.lineage.currency)} · Change: {comparison.percentage === null ? 'Unavailable' : new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 }).format(comparison.percentage)}</p> : null}
      {widget.outcome.status === 'READY' && valid.length > 1 && valid.length === points.length ? <svg className={styles.chart} role="img" aria-label={`${widget.title} trend`} viewBox="0 0 640 210">
        <line x1="8" x2="632" y1="184" y2="184" stroke="currentColor" opacity=".18"/>
        <polyline fill="none" stroke="#326b91" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" points={coordinates}/>
        {valid.map((point, index) => <circle key={point.groupKey} cx={12 + index * 616 / Math.max(1, valid.length - 1)} cy={184 - ((point.value as number) - min) / span * 160} r="4" fill="#326b91"><title>{point.label}: {formatDashboardMetricValue(point.value, widget.outcome.definition.format, locale, widget.outcome.lineage.currency)}</title></circle>)}
      </svg> : <p className={styles.reason}>{widget.outcome.reason ?? 'Not enough complete observations to draw this trend.'}</p>}
      <table className={styles.chartTable}><thead><tr><th scope="col">Period</th><th scope="col">{widget.title}</th></tr></thead>
        <tbody>{points.map(point => <tr key={point.groupKey}><th scope="row">{point.label}</th><td>{formatDashboardMetricValue(point.value, widget.outcome.definition.format, locale, widget.outcome.lineage.currency)}{point.reason ? ` — ${point.reason}` : ''}</td></tr>)}</tbody>
      </table>
      <details className={styles.details}><summary>Calculation details</summary><p>{widget.outcome.definition.description}</p><p>{widget.outcome.definition.formula}</p><p>Source fields: {widget.outcome.lineage.fields.join(', ') || 'Unavailable'}</p><p>Dataset version: {widget.outcome.lineage.datasetVersionId}</p><p>{widget.outcome.lineage.rowCount} contributing rows</p></details>
    </article>
  );
}

function MarketingBreakdownPanel({ widget, locale }: { widget: MarketingWidget; locale: string }) {
  const values = widget.series.map(point => point.value).filter((value): value is number => value !== null && Number.isFinite(value));
  const max = Math.max(1, ...values.map(value => Math.abs(value)));
  return (
    <article className={styles.panel}>
      <h3>{widget.title}</h3><p className={styles.muted}>Grouped by confirmed {widget.dimensionField} field.</p>
      <table className={styles.chartTable}><thead><tr><th scope="col">{widget.dimensionField}</th><th scope="col">{widget.outcome.definition.label}</th></tr></thead>
        <tbody>{widget.series.map(point => <tr key={point.groupKey}><th scope="row"><span className={styles.barTrack} aria-hidden="true"><span className={styles.barFill} style={{ width: `${point.value === null ? 0 : Math.abs(point.value) / max * 100}%` }}/></span>{point.label}</th><td>{formatDashboardMetricValue(point.value, widget.outcome.definition.format, locale, widget.outcome.lineage.currency)}</td></tr>)}</tbody>
      </table>
      <details className={styles.details}><summary>Calculation details</summary><p>{widget.outcome.definition.description}</p><p>{widget.outcome.definition.formula}</p><p>Source fields: {widget.outcome.lineage.fields.join(', ') || 'Unavailable'}</p></details>
    </article>
  );
}

export default function MarketingDashboard({ data, title, locale = 'en-US', loading, error, children, layoutPage }: MarketingDashboardProps) {
  const outcomes = data?.analysis.outcomes ?? [];
  const widgets = data?.widgets ?? [];
  const trendIds = new Set(data?.visualization?.sections.trends ?? widgets.filter(widget => widget.kind === 'LINE').map(widget => widget.id));
  const breakdownIds = new Set(data?.visualization?.sections.breakdowns ?? widgets.filter(widget => ['BAR', 'HORIZONTAL_BAR', 'DONUT', 'TABLE'].includes(widget.kind)).map(widget => widget.id));
  const onPage = (id: string) => !layoutPage || layoutPage.widgets.some(placement => placement.widgetId === id) || id === 'marketing-cac-kpi';
  const hasMultipleCurrencies = (metricKey:string) => outcomes.filter(item=>item.key===metricKey).length>1;
  const trends = widgets.filter(widget => trendIds.has(widget.id) && onPage(widget.id) && !hasMultipleCurrencies(widget.metricKey));
  const breakdowns = widgets.filter(widget => breakdownIds.has(widget.id) && onPage(widget.id) && !hasMultipleCurrencies(widget.metricKey));
  const currencyPartitionedChartsOmitted = widgets.some(widget=>(trendIds.has(widget.id)||breakdownIds.has(widget.id))&&hasMultipleCurrencies(widget.metricKey));
  const kpiWidgets = widgets.filter(widget => widget.kind === 'KPI' && onPage(widget.id));
  const attributionOutcomes = outcomes.filter(outcome => ['ATTRIBUTED_REVENUE', 'ATTRIBUTED_CONVERSIONS', 'MARKETING_ROAS', 'MARKETING_ROI', 'MARKETING_CAC'].includes(outcome.key));
  const attributionReady = attributionOutcomes.some(outcome => outcome.status === 'READY');
  return (
    <section className={styles.marketingDashboard} aria-label="Marketing dashboard">
      {children}
      <header className={styles.header}><div><h2>{title}</h2><p className={styles.muted}>Marketing performance · source-reported attribution only</p></div></header>
      {loading ? <p role="status" className={styles.status}>Calculating Marketing metrics…</p> : null}
      {error ? <p role="alert" className={styles.status}>{error}</p> : null}
      {data ? <>
        <div className={styles.quality}>
          <span>{data.analysis.quality.selectedRows.toLocaleString(locale)} selected source rows</span>
          <span>Reporting currencies: {[...new Set(outcomes.map(item => item.lineage.currency).filter((value): value is string => Boolean(value)))].join(', ') || 'Not established'}</span>
          <span>Calculation quality: {data.analysis.quality.status}</span>
          <span>Attribution: {attributionReady ? 'Source-reported metrics available' : 'Not confirmed / unavailable'}</span>
          {currencyPartitionedChartsOmitted?<span>Trend and breakdown charts are hidden where a metric has multiple currencies; each currency remains separately available in the KPI results.</span>:null}
        </div>
        <DashboardLayoutGrid>
          {kpiWidgets.length ? <h3 style={{ gridColumn: '1 / -1' }}>Marketing overview</h3> : null}
          {MARKETING_METRICS.map(metric => { const widget = kpiWidgets.find(item => item.metricKey === metric.key); return widget ? <DashboardLayoutItem key={widget.id} widgetId={widget.id} page={layoutPage}><MarketingMetricCard label={metric.label} outcomes={outcomes.filter(item => item.key === metric.key)} locale={locale} comparisons={data.analysis.comparison ?? {}}/></DashboardLayoutItem> : null; })}
          {trends.length ? <h3 style={{ gridColumn: '1 / -1' }}>Marketing trends</h3> : null}
          {trends.map(widget => <DashboardLayoutItem key={widget.id} widgetId={widget.id} page={layoutPage}><MarketingTrendPanel widget={widget} locale={locale} comparison={data.analysis.comparison?.[widget.metricKey+(widget.outcome.lineage.currency?'_'+widget.outcome.lineage.currency:'')] }/></DashboardLayoutItem>)}
          {breakdowns.length ? <h3 style={{ gridColumn: '1 / -1' }}>Campaign and channel performance</h3> : null}
          {breakdowns.map(widget => <DashboardLayoutItem key={widget.id} widgetId={widget.id} page={layoutPage}><MarketingBreakdownPanel widget={widget} locale={locale}/></DashboardLayoutItem>)}
        </DashboardLayoutGrid>
        {data.analysis.notes?.length ? <section className={styles.notice} aria-label="Marketing dataset notes"><h3>Dataset notes</h3><ul>{data.analysis.notes.map((note,index)=><li key={index}>{note}</li>)}</ul></section> : null}
        <section className={styles.notice} aria-label="Marketing attribution and metric safeguards">
          <h3>Attribution and measurement safeguards</h3>
          <p>Attributed revenue and conversions are used only when source evidence establishes attribution. Customer acquisition cost (CAC) is calculated automatically only from source-attributed new-customer counts with complete, unique customer identities and compatible non-duplicated spend. Marketing spend is deduplicated only when campaign, date and conversion identifiers establish the repeated spend relationship. Currency is inferred from source fields and kept separate.</p>
          {attributionOutcomes.filter(outcome => outcome.status !== 'READY').length ? <ul>{attributionOutcomes.filter(outcome => outcome.status !== 'READY').map(outcome => <li key={outcome.key}><strong>{outcome.definition.label}:</strong> {outcome.reason ?? 'Not available under the current confirmed inputs.'}</li>)}</ul> : <p className={styles.reason}>All displayed attribution-dependent metrics passed their current domain calculation checks.</p>}
          {data.analysis.quality.issues.length ? <ul>{data.analysis.quality.issues.map((issue, index) => <li key={issue.code + index}>{issue.message}</li>)}</ul> : null}
          {data.analysis.quality.warnings.length ? <ul>{data.analysis.quality.warnings.map((warning, index) => <li key={warning.code + index}>{warning.message}</li>)}</ul> : null}
        </section>
      </> : !loading && !error ? <p className={styles.status}>Marketing data is not available yet.</p> : null}
    </section>
  );
}
