import type { DashboardWidgetData } from '../../engines/visualization/widgets';
import type { DashboardTargetAnnotations } from '../../features/monitoring/contracts';
import type { SourceQualityAssessment } from '../../features/data-model/source-quality';

/**
 * Neutral data boundary shared by dashboard renderers.
 * Domain-specific fields belong in the owning dashboard's contract.
 */
export type DashboardViewData = DashboardWidgetData & {
  targets?: DashboardTargetAnnotations;
  qualityAssessment?: SourceQualityAssessment;
};
