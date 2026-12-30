'use client';

import { DashboardLayoutGrid, DashboardLayoutItem } from '../studio/DashboardLayoutGrid';
import type { DashboardLayoutPage } from '../../features/views/layout';
import type { FinanceDashboardProps, FinanceDashboardMetricOutcome } from './finance-dashboard-contracts';
import type { MetricOutcome } from '../../engines/metrics/metric-engine';
import type { DashboardViewData } from '../studio/dashboard-view-contracts';
import { formatDashboardMetricValue } from '../../engines/metrics/format';
import styles from './FinanceDashboard.module.css';

const FINANCE_METRICS = [
  { key: 'RECORDED_REVENUE', label: 'Recorded revenue' },
  { key: 'GROSS_REVENUE', label: 'Gross revenue' },
  { key: 'NET_REVENUE', label: 'Net revenue' },
  { key: 'DISCOUNTS', label: 'Discounts' },
  { key: 'REFUNDS', label: 'Refunds' },
  { key: 'RETURNS', label: 'Returns' },
  { key: 'TAX', label: 'Tax' },
  { key: 'SHIPPING', label: 'Shipping' },
  { key: 'COGS', label: 'Cost of goods sold' },
  { key: 'COST', label: 'Recorded cost' },
  { key: 'TOTAL_COST', label: 'Total cost' },
  { key: 'OPERATING_EXPENSES', label: 'Operating expenses' },
  { key: 'OTHER_COST', label: 'Other costs' },
  { key: 'GROSS_PROFIT', label: 'Gross profit' },
  { key: 'GROSS_MARGIN', label: 'Gross margin' },
  { key: 'OPERATING_PROFIT', label: 'Operating profit' },
  { key: 'PROFIT', label: 'Profit using recorded costs' },
] as const;

type FinanceWidget = DashboardViewData['widgets'][number];
type FinanceComparison = NonNullable<DashboardViewData['analysis']['comparison']>[string];

function valueLabel(outcome: MetricOutcome, locale: string) {
  return formatDashboardMetricValue(outcome.value, outcome.definition.format, locale, outcome.lineage.currency) +
    (outcome.lineage.unit ? (outcome.definition.format === 'CURRENCY' ? ' / ' + outcome.lineage.unit : outcome.definition.format === 'COUNT' ? ' ' + outcome.lineage.unit : '') : '');
}

function FinanceMetricCard({ outcome, label, locale, comparison }: { outcome?: FinanceDashboardMetricOutcome; label: string; locale: string; comparison?: FinanceComparison }) {
  return (
    <article className={styles.kpiCard}>
      <h3>{label}</h3>
      {outcome?.status === 'READY' ? <strong className={styles.kpiValue}>{valueLabel(outcome, locale)}</strong> : <strong className={styles.kpiValue}>Unavailable</strong>}
      {outcome?.reason ? <p className={styles.reason}>{outcome.reason}</p> : null}
      {outcome && comparison ? <p className={styles.reason}>Previous period: {formatDashboardMetricValue(comparison.previous, outcome.definition.format, locale, outcome.lineage.currency)} · Change: {comparison.percentage === null ? 'Unavailable' : new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 }).format(comparison.percentage)}</p> : null}
      {outcome ? <details className={styles.details}><summary>Calculation basis</summary>
        <p>{outcome.definition.description}</p><p>{outcome.definition.formula}</p>
        <p>{outcome.definition.format === 'COUNT' ? 'Unit' : outcome.definition.format === 'PERCENT' ? 'Format' : 'Currency'}: {outcome.definition.format === 'COUNT' ? outcome.lineage.unit ?? 'items' : outcome.definition.format === 'PERCENT' ? 'Percentage' : outcome.lineage.currency ?? outcome.currencyLabel ?? 'Not established'} · Source rows: {outcome.lineage.rowCount}</p>
        {outcome.lineage.fields.length ? <p>Confirmed fields: {outcome.lineage.fields.join(', ')}</p> : null}
        {outcome.evidence?.length ? <p>Evidence: {outcome.evidence.join(' ')}</p> : null}
        {outcome.warnings?.length ? <ul>{outcome.warnings.map((warning,index)=><li key={index}>{warning}</li>)}</ul> : null}
      </details> : <p className={styles.reason}>This metric is not part of the current Finance calculation result.</p>}
    </article>
  );
}

function FinanceTrendPanel({ widget, locale, comparison }: { widget: FinanceWidget; locale: string; comparison?: FinanceComparison }) {
  const points = widget.series;
  const valid = points.filter(point => point.value !== null && Number.isFinite(point.value));
  const values = valid.map(point => point.value as number);
  const min = Math.min(0, ...values), max = Math.max(0, ...values), span = max - min || 1;
  const chartPoints = valid.map((point, index) => `${12 + index * 616 / Math.max(1, valid.length - 1)},${184 - ((point.value as number) - min) / span * 160}`).join(' ');
  return (
    <article className={styles.panel}>
      <h3>{widget.title}</h3><p className={styles.muted}>{widget.dimensionField ? `By ${widget.dimensionField}` : 'Financial trend'}</p>
      {comparison ? <p className={styles.reason}>Previous period: {formatDashboardMetricValue(comparison.previous, widget.outcome.definition.format, locale, widget.outcome.lineage.currency)} · Change: {comparison.percentage === null ? 'Unavailable' : new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 }).format(comparison.percentage)}</p> : null}
      {widget.outcome.status === 'READY' && valid.length > 1 && valid.length === points.length ? (
        <svg className={styles.chart} role="img" aria-label={`${widget.title} financial trend`} viewBox="0 0 640 210">
          <line x1="8" x2="632" y1="184" y2="184" stroke="currentColor" opacity=".18"/>
          <polyline fill="none" stroke="#326b91" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" points={chartPoints}/>
          {valid.map((point, index) => <circle key={point.groupKey} cx={12 + index * 616 / Math.max(1, valid.length - 1)} cy={184 - ((point.value as number) - min) / span * 160} r="4" fill="#326b91"><title>{point.label}: {formatDashboardMetricValue(point.value, widget.outcome.definition.format, locale, widget.outcome.lineage.currency)}</title></circle>)}
        </svg>
      ) : <p className={styles.reason}>{widget.outcome.reason ?? 'Not enough complete observations to draw this trend. Exact values remain available below.'}</p>}
      {widget.outcome.status === 'READY' ? <table className={styles.chartTable}><thead><tr><th scope="col">{widget.dimensionField ?? 'Period'}</th><th scope="col">{widget.title}</th></tr></thead>
        <tbody>{points.map(point => <tr key={point.groupKey}><th scope="row">{point.label}</th><td>{formatDashboardMetricValue(point.value, widget.outcome.definition.format, locale, widget.outcome.lineage.currency)}{point.reason ? ` — ${point.reason}` : ''}</td></tr>)}</tbody>
      </table> : null}
      <details className={styles.details}><summary>Calculation details</summary><p>{widget.outcome.definition.description}</p><p>{widget.outcome.definition.formula}</p><p>Source fields: {widget.outcome.lineage.fields.join(', ') || 'Unavailable'}</p><p>Dataset version: {widget.outcome.lineage.datasetVersionId}</p><p>{widget.outcome.lineage.rowCount} contributing rows</p></details>
    </article>
  );
}

function FinanceBreakdownPanel({ widget, locale }: { widget: FinanceWidget; locale: string }) {
  const values = widget.series.map(point => point.value).filter((value): value is number => value !== null && Number.isFinite(value));
  const max = Math.max(1, ...values.map(value => Math.abs(value)));
  return (
    <article className={styles.panel}>
      <h3>{widget.title}</h3><p className={styles.muted}>Confirmed source grouping by {widget.dimensionField}.</p>
      {widget.outcome.status === 'READY' ? <table className={styles.chartTable}><thead><tr><th scope="col">{widget.dimensionField}</th><th scope="col">Amount</th></tr></thead>
        <tbody>{widget.series.map(point => <tr key={point.groupKey}><th scope="row"><span className={styles.barTrack} aria-hidden="true"><span className={styles.barFill} style={{ width: `${point.value === null ? 0 : Math.abs(point.value) / max * 100}%` }}/></span>{point.label}</th><td>{formatDashboardMetricValue(point.value, widget.outcome.definition.format, locale, widget.outcome.lineage.currency)}</td></tr>)}</tbody>
      </table> : <p className={styles.reason}>{widget.outcome.reason ?? 'This breakdown is unavailable for the current currency selection.'}</p>}
      <details className={styles.details}><summary>Calculation details</summary><p>{widget.outcome.definition.description}</p><p>{widget.outcome.definition.formula}</p><p>Source fields: {widget.outcome.lineage.fields.join(', ') || 'Unavailable'}</p></details>
    </article>
  );
}

export default function FinanceDashboard({ data, title, locale = 'en-US', loading, error, children, layoutPage }: FinanceDashboardProps) {
  const outcomes = data?.analysis.outcomes ?? [];
  const widgets = data?.widgets ?? [];
  const trendIds = new Set(data?.visualization?.sections.trends ?? widgets.filter(widget => widget.kind === 'LINE').map(widget => widget.id));
  const breakdownIds = new Set(data?.visualization?.sections.breakdowns ?? widgets.filter(widget => ['BAR', 'HORIZONTAL_BAR', 'DONUT', 'TABLE'].includes(widget.kind)).map(widget => widget.id));
  const onPage = (id: string) => !layoutPage || layoutPage.widgets.some(placement => placement.widgetId === id);
  const trends = widgets.filter(widget => trendIds.has(widget.id) && onPage(widget.id));
  const breakdowns = widgets.filter(widget => breakdownIds.has(widget.id) && onPage(widget.id));
  const kpiWidgets = widgets.filter(widget => widget.kind === 'KPI' && onPage(widget.id));
  return (
    <section className={styles.financeDashboard} aria-label="Finance dashboard">
      {children}
      <header className={styles.header}><div><h2>{title}</h2><p className={styles.muted}>Financial performance · governed Finance calculations</p></div></header>
      {loading ? <p role="status" className={styles.status}>Calculating Finance metrics…</p> : null}
      {error ? <p role="alert" className={styles.status}>{error}</p> : null}
      {data ? <>
        <div className={styles.quality}>
          <span>{data.analysis.quality.selectedRows.toLocaleString(locale)} selected source rows</span>
          <span>Reporting currencies: {[...new Set(outcomes.map(item => item.lineage.currency ?? item.currencyLabel).filter((value): value is string => Boolean(value)))].join(', ') || 'Not established'}</span>
          <span>Shared data checks: {data.analysis.quality.status} · Finance measures are assessed independently</span>
        </div>
        <DashboardLayoutGrid>
          {kpiWidgets.length ? <h3 style={{ gridColumn: '1 / -1' }}>Financial overview</h3> : null}
          {FINANCE_METRICS.flatMap(metric => {
            const matches = outcomes.filter(item => item.key === metric.key);
            const widget = kpiWidgets.find(item => item.metricKey === metric.key);
            if (!matches.length) return [<DashboardLayoutItem key={metric.key} widgetId={`finance-fixed-${metric.key}`}><FinanceMetricCard label={metric.label} locale={locale}/></DashboardLayoutItem>];
            return matches.map((outcome, index) => {
              const currencyLabelValue = outcome.lineage.currency ?? outcome.currencyLabel;
              const currencyLabel = currencyLabelValue ? ` · ${currencyLabelValue}` : '';
              const id = `finance-${metric.key}-${outcome.lineage.currency ?? 'unspecified'}-${index}`;
              const useWidgetPlacement = Boolean(widget && index === 0);
              return <DashboardLayoutItem key={id} widgetId={useWidgetPlacement ? widget!.id : id} page={useWidgetPlacement ? layoutPage : null}><FinanceMetricCard label={metric.label + currencyLabel} outcome={outcome} locale={locale} comparison={data.analysis.comparison?.[metric.key + ((outcome.lineage.currency ?? outcome.currencyLabel) ? '_' + (outcome.lineage.currency ?? outcome.currencyLabel) : '')]}/></DashboardLayoutItem>;
            });
          })}
          {kpiWidgets.filter(widget => !FINANCE_METRICS.some(metric => metric.key === widget.metricKey)).map(widget => <DashboardLayoutItem key={widget.id} widgetId={widget.id} page={layoutPage}><FinanceMetricCard label={widget.title} outcome={widget.outcome} locale={locale} comparison={data.analysis.comparison?.[widget.metricKey]}/></DashboardLayoutItem>)}
          {trends.length ? <h3 style={{ gridColumn: '1 / -1' }}>Financial trends</h3> : null}
          {trends.map(widget => <DashboardLayoutItem key={widget.id} widgetId={widget.id} page={layoutPage}><FinanceTrendPanel widget={widget} locale={locale} comparison={data.analysis.comparison?.[widget.metricKey]}/></DashboardLayoutItem>)}
          {breakdowns.length ? <h3 style={{ gridColumn: '1 / -1' }}>Financial breakdowns</h3> : null}
          {breakdowns.map(widget => <DashboardLayoutItem key={widget.id} widgetId={widget.id} page={layoutPage}><FinanceBreakdownPanel widget={widget} locale={locale}/></DashboardLayoutItem>)}
        </DashboardLayoutGrid>
        {(() => { const notes = [...new Set([...(data.analysis.notes ?? []), ...outcomes.flatMap(item => item.notes ?? item.warnings ?? [])])]; return notes.length ? <section className={styles.panel} aria-label="Finance dataset notes"><h3>Dataset notes</h3><ul>{notes.map((note, index) => <li key={index}>{note}</li>)}</ul></section> : null; })()}
        <section className={styles.panel} aria-label="Finance calculation safeguards">
          <h3>Finance calculation safeguards</h3>
          <p>Calculation quality: {data.analysis.quality.status}. Finance calculates each supported measure independently, separates currency totals and withholds only measures affected by incomplete values or repeated document totals.</p>
          {data.analysis.quality.issues.length ? <ul>{data.analysis.quality.issues.map((issue, index) => <li key={issue.code + index}>{issue.message}</li>)}</ul> : <p className={styles.muted}>No governed calculation quality issues were reported for this selection.</p>}
          {data.analysis.quality.warnings.length ? <ul>{data.analysis.quality.warnings.map((warning, index) => <li key={warning.code + index}>{warning.message}</li>)}</ul> : null}
        </section>
      </> : !loading && !error ? <p className={styles.status}>Finance data is not available yet.</p> : null}
    </section>
  );
}
