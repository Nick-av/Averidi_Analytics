import type { DashboardTemplateKey, DashboardWidget, DashboardWidgetKind } from '../generation/dashboard-templates';

export type GovernedVisualDomain = 'FINANCIAL' | 'MARKETING' | 'OPERATIONS';
export type DomainVisualSection = 'KPI' | 'TREND' | 'BREAKDOWN';

export type DomainVisualizationConfig = {
  schemaVersion: 1;
  domain: GovernedVisualDomain;
  sections: {
    kpis: string[];
    trends: string[];
    breakdowns: string[];
  };
  chartPolicy: {
    dateGrouping: 'CONFIRMED_BUSINESS_DAY';
    missingDimension: 'EXPLICIT_BUCKET';
    breakdownOrdering: 'LABEL_ASCENDING';
    maxGroups: 100;
  };
};

export type DomainChartContract = {
  domain: GovernedVisualDomain;
  role: 'TREND' | 'BREAKDOWN';
  metricKey: string;
  metricFormat: string;
  dimension: { field: string; role: 'DATE' | 'DIMENSION'; concept?: string };
  grouping: {
    dateGrouping: 'CONFIRMED_BUSINESS_DAY' | 'NOT_APPLICABLE';
    missingDimension: 'EXPLICIT_BUCKET';
    ordering: 'LABEL_ASCENDING';
    maxGroups: 100;
  };
};

const domainFor = (template: DashboardTemplateKey): GovernedVisualDomain | null =>
  template === 'FINANCIAL' || template === 'MARKETING' || template === 'OPERATIONS' ? template : null;

export function resolveDomainVisualizationConfig(
  template: DashboardTemplateKey,
  widgets: readonly DashboardWidget[],
  configured?: DomainVisualizationConfig
): DomainVisualizationConfig | undefined {
  const domain = domainFor(template);
  if (!domain) return undefined;
  const ids = new Set(widgets.map(widget => widget.id));
  const configuredIds = configured?.domain === domain && configured.schemaVersion === 1 ? configured.sections : undefined;
  const collect = (kind: DomainVisualSection, preferred: string[] | undefined) => {
    const selected = (preferred ?? []).filter(id => ids.has(id));
    const selectedSet = new Set(selected);
    const matches = widgets.filter(widget => {
      if (selectedSet.has(widget.id)) return false;
      if (kind === 'KPI') return widget.kind === 'KPI';
      if (kind === 'TREND') return widget.kind === 'LINE';
      return widget.kind !== 'KPI' && widget.kind !== 'LINE' && widget.kind !== 'SALES_TREND';
    }).map(widget => widget.id);
    return [...selected, ...matches];
  };
  return {
    schemaVersion: 1,
    domain,
    sections: {
      kpis: collect('KPI', configuredIds?.kpis),
      trends: collect('TREND', configuredIds?.trends),
      breakdowns: collect('BREAKDOWN', configuredIds?.breakdowns)
    },
    chartPolicy: {
      dateGrouping: 'CONFIRMED_BUSINESS_DAY',
      missingDimension: 'EXPLICIT_BUCKET',
      breakdownOrdering: 'LABEL_ASCENDING',
      maxGroups: 100
    }
  };
}

export function buildDomainChartContract(
  template: DashboardTemplateKey,
  widget: DashboardWidget,
  dimension?: { field: string; role: 'DATE' | 'DIMENSION'; concept?: string },
  metricFormat?: string
): DomainChartContract | undefined {
  const domain = domainFor(template);
  if (!domain || widget.kind === 'KPI' || widget.kind === 'SALES_TREND' || !dimension) return undefined;
  return {
    domain,
    role: widget.kind === 'LINE' ? 'TREND' : 'BREAKDOWN',
    metricKey: widget.metricKey,
    metricFormat: metricFormat ?? 'NUMBER',
    dimension,
    grouping: {
      dateGrouping: dimension.role === 'DATE' ? 'CONFIRMED_BUSINESS_DAY' : 'NOT_APPLICABLE',
      missingDimension: 'EXPLICIT_BUCKET',
      ordering: 'LABEL_ASCENDING',
      maxGroups: 100
    }
  };
}
