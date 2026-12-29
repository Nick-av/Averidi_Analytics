import type { ReactNode } from 'react';
import type { DashboardViewData } from '../studio/dashboard-view-contracts';
import type { DashboardLayoutPage } from '../../features/views/layout';
import type { MetricOutcome } from '../../engines/metrics/metric-engine';

export type FinanceDashboardMetricOutcome=MetricOutcome&{evidence?:string[];warnings?:string[];currencyLabel?:string};
export type FinanceDashboardData=Omit<DashboardViewData,'analysis'>&{
 analysis:Omit<DashboardViewData['analysis'],'outcomes'>&{outcomes:FinanceDashboardMetricOutcome[];notes?:string[]}
};
export type FinanceDashboardProps={
 data:FinanceDashboardData|null;
 title:string;
 locale?:string;
 loading:boolean;
 error:string;
 children:ReactNode;
 layoutPage?:DashboardLayoutPage|null;
};
