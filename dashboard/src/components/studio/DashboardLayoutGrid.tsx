import type { ReactNode } from 'react';
import type { DashboardLayoutPage } from '../../features/views/layout';

/** Neutral placement surface shared by domain renderers; each domain still owns its widgets and content. */
export function DashboardLayoutGrid({ children }: { children: ReactNode }) {
  return <div role="group" aria-label="Dashboard page widgets" style={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0, 1fr))', gridAutoRows: '48px', gap: 16, alignItems: 'stretch' }}>{children}</div>;
}

export function DashboardLayoutItem({ widgetId, page, children }: { widgetId: string; page?: DashboardLayoutPage | null; children: ReactNode }) {
  const placement = page?.widgets.find(widget => widget.widgetId === widgetId);
  return <div data-widget-id={widgetId} style={{ minWidth: 0, ...(placement ? { gridColumn: `${placement.x + 1} / span ${placement.width}`, gridRow: `${placement.y + 1} / span ${placement.height}` } : { gridColumn: 'span 4', gridRow: 'span 3' }) }}>{children}</div>;
}
