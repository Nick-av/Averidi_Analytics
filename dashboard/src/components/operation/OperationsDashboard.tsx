'use client';

import { DashboardLayoutGrid, DashboardLayoutItem } from '../studio/DashboardLayoutGrid';
import type { DashboardLayoutPage } from '../../features/views/layout';
import type { OperationsDashboardProps, OperationsDashboardData } from './operations-dashboard-contracts';
import type { MetricOutcome } from '../../engines/metrics/metric-engine';
import { formatDashboardMetricValue } from '../../engines/metrics/format';
import styles from './OperationsDashboard.module.css';

const OPERATIONS_METRICS = [
  { key: 'OPERATIONS_COMPLETED_TOTAL', label: 'Completed work' },
  { key: 'OPERATIONS_LABOR_HOURS', label: 'Labor hours' },
  { key: 'OPERATIONS_PRODUCTIVITY', label: 'Productivity' },
  { key: 'OPERATIONS_AVG_CYCLE_HOURS', label: 'Average cycle time' },
  { key: 'OPERATIONS_ERRORS_TOTAL', label: 'Operational errors' },
  { key: 'OPERATIONS_INSPECTED_TOTAL', label: 'Inspected units' },
  { key: 'OPERATIONS_DEFECT_RATE', label: 'Defect rate' },
] as const;

type OperationsWidget = OperationsDashboardData['widgets'][number];
type OperationsComparison = NonNullable<OperationsDashboardData['analysis']['comparison']>[string];

function metricValue(outcome: MetricOutcome, locale: string) {
  return formatDashboardMetricValue(outcome.value, outcome.definition.format, locale, outcome.lineage.currency);
}

function OperationsMetricCard({ outcome, label, locale, comparison }: { outcome?: MetricOutcome; label: string; locale: string; comparison?: OperationsComparison }) {
  return (
    <article className={styles.kpiCard}>
      <h3>{label}</h3>
      {outcome?.status === 'READY' ? <strong className={styles.kpiValue}>{metricValue(outcome, locale)}</strong> : <strong className={styles.kpiValue}>Unavailable</strong>}
      {outcome?.reason ? <p className={styles.reason}>{outcome.reason}</p> : null}
      {outcome && comparison ? <p className={styles.reason}>Previous period: {formatDashboardMetricValue(comparison.previous, outcome.definition.format, locale, outcome.lineage.currency)} · Change: {comparison.percentage === null ? 'Unavailable' : new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 }).format(comparison.percentage)}</p> : null}
      {outcome ? <details className={styles.details}><summary>Calculation basis</summary>
        <p>{outcome.definition.description}</p><p>{outcome.definition.formula}</p>
        <p>Source rows: {outcome.lineage.rowCount}</p><p>Reporting period: {outcome.lineage.period?`${outcome.lineage.period.start} to ${outcome.lineage.period.end}`:'No complete period coverage; all selected prepared records are included.'}</p><p>Source fields: {outcome.lineage.fields.join(', ') || 'Unavailable'}</p>
      </details> : <p className={styles.reason}>This metric is not available in the current governed Operations result.</p>}
    </article>
  );
}

function OperationsTrendPanel({ widget, locale, comparison }: { widget: OperationsWidget; locale: string; comparison?: OperationsComparison }) {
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
      <details className={styles.details}><summary>Calculation details</summary><p>{widget.outcome.definition.description}</p><p>{widget.outcome.definition.formula}</p><p>Reporting period: {widget.outcome.lineage.period?`${widget.outcome.lineage.period.start} to ${widget.outcome.lineage.period.end}`:'Not identified; all selected prepared records are included.'}</p><p>Source fields: {widget.outcome.lineage.fields.join(', ') || 'Unavailable'}</p><p>Dataset version: {widget.outcome.lineage.datasetVersionId}</p><p>{widget.outcome.lineage.rowCount} contributing rows</p></details>
    </article>
  );
}

function OperationsBreakdownPanel({ widget, locale }: { widget: OperationsWidget; locale: string }) {
  const values = widget.series.map(point => point.value).filter((value): value is number => value !== null && Number.isFinite(value));
  const max = Math.max(1, ...values.map(value => Math.abs(value)));
  return (
    <article className={styles.panel}>
      <h3>{widget.title}</h3><p className={styles.muted}>Grouped by interpreted {widget.dimensionField} field.</p>
      <table className={styles.chartTable}><thead><tr><th scope="col">{widget.dimensionField}</th><th scope="col">{widget.outcome.definition.label}</th></tr></thead>
        <tbody>{widget.series.map(point => <tr key={point.groupKey}><th scope="row"><span className={styles.barTrack} aria-hidden="true"><span className={styles.barFill} style={{ width: `${point.value === null ? 0 : Math.abs(point.value) / max * 100}%` }}/></span>{point.label}</th><td>{formatDashboardMetricValue(point.value, widget.outcome.definition.format, locale, widget.outcome.lineage.currency)}</td></tr>)}</tbody>
      </table>
      <details className={styles.details}><summary>Calculation details</summary><p>{widget.outcome.definition.description}</p><p>{widget.outcome.definition.formula}</p><p>Source fields: {widget.outcome.lineage.fields.join(', ') || 'Unavailable'}</p></details>
    </article>
  );
}

export default function OperationsDashboard({ data, title, locale = 'en-US', loading, error, children, layoutPage }: OperationsDashboardProps) {
  const outcomes = data?.analysis.outcomes ?? [];
  const widgets = data?.widgets ?? [];
  const trendIds = new Set(data?.visualization?.sections.trends ?? widgets.filter(widget => widget.kind === 'LINE').map(widget => widget.id));
  const breakdownIds = new Set(data?.visualization?.sections.breakdowns ?? widgets.filter(widget => ['BAR', 'HORIZONTAL_BAR', 'DONUT', 'TABLE'].includes(widget.kind)).map(widget => widget.id));
  const onPage = (id: string) => !layoutPage || layoutPage.widgets.some(placement => placement.widgetId === id);
  const trends = widgets.filter(widget => trendIds.has(widget.id) && onPage(widget.id));
  const breakdowns = widgets.filter(widget => breakdownIds.has(widget.id) && onPage(widget.id));
  const kpiWidgets = widgets.filter(widget => widget.kind === 'KPI' && onPage(widget.id));
  return (
    <section className={styles.operationsDashboard} aria-label="Operations dashboard">
      {children}
      <header className={styles.header}><div><h2>{title}</h2><p className={styles.muted}>Operational throughput, labor efficiency, cycle time and quality</p></div></header>
      {loading ? <p role="status" className={styles.status}>Calculating Operations metrics…</p> : null}
      {error ? <p role="alert" className={styles.status}>{error}</p> : null}
      {data ? <>
        <div className={styles.quality}>
          <span>{data.analysis.quality.selectedRows.toLocaleString(locale)} selected source rows</span>
          <span>Calculation quality: {data.analysis.quality.status}</span>
          <span>Metric eligibility: individually validated</span>
        </div>
        <DashboardLayoutGrid>
          {kpiWidgets.length ? <h3 style={{ gridColumn: '1 / -1' }}>Operations overview</h3> : null}
          {OPERATIONS_METRICS.map(metric => { const widget = kpiWidgets.find(item => item.metricKey === metric.key); return widget ? <DashboardLayoutItem key={widget.id} widgetId={widget.id} page={layoutPage}><OperationsMetricCard label={metric.label} outcome={outcomes.find(item => item.key === metric.key)} locale={locale} comparison={data.analysis.comparison?.[metric.key]}/></DashboardLayoutItem> : null; })}
          {trends.length ? <h3 style={{ gridColumn: '1 / -1' }}>Operational trends</h3> : null}
          {trends.map(widget => <DashboardLayoutItem key={widget.id} widgetId={widget.id} page={layoutPage}><OperationsTrendPanel widget={widget} locale={locale} comparison={data.analysis.comparison?.[widget.metricKey]}/></DashboardLayoutItem>)}
          {breakdowns.length ? <h3 style={{ gridColumn: '1 / -1' }}>Workload and quality breakdowns</h3> : null}
          {breakdowns.map(widget => <DashboardLayoutItem key={widget.id} widgetId={widget.id} page={layoutPage}><OperationsBreakdownPanel widget={widget} locale={locale}/></DashboardLayoutItem>)}
        </DashboardLayoutGrid>
        {data.analysis.notes?.length ? <section className={styles.notice} aria-label="Operations dataset notes"><h3>Dataset notes</h3><ul>{data.analysis.notes.map((note,index)=><li key={index}>{note}</li>)}</ul></section> : null}
        <section className={styles.notice} aria-label="Operations measurement safeguards">
          <h3>Operational measurement safeguards</h3>
          <p>Completed work, labor hours and cycle hours are calculated over the same selected prepared records. Productivity is completed work divided by productive labor hours. Average cycle time is recorded cycle hours divided by completed work. Missing or incompatible inputs affect only the dependent measure.</p>
          <p>Defect rate is shown only when the source field explicitly identifies defective units and inspected-unit records are available. Generic incident/error counts remain separate and are not relabelled as defects.</p>
          {outcomes.filter(outcome => outcome.status !== 'READY').length ? <ul>{outcomes.filter(outcome => outcome.status !== 'READY').map(outcome => <li key={outcome.key}><strong>{outcome.definition.label}:</strong> {outcome.reason ?? 'Not available from the current prepared records.'}</li>)}</ul> : <p className={styles.reason}>All displayed Operations metrics passed their current domain calculation checks.</p>}
          {data.analysis.quality.issues.length ? <ul>{data.analysis.quality.issues.map((issue, index) => <li key={issue.code + index}>{issue.message}</li>)}</ul> : null}
          {data.analysis.quality.warnings.length ? <ul>{data.analysis.quality.warnings.map((warning, index) => <li key={warning.code + index}>{warning.message}</li>)}</ul> : null}
        </section>
      </> : !loading && !error ? <p className={styles.status}>Operations data is not available yet.</p> : null}
    </section>
  );
}
