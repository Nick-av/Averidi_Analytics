import type { ReactNode } from 'react';
import type { DashboardViewData } from '../studio/dashboard-view-contracts';

export type FinanceDashboardData = DashboardViewData;

export type FinanceDashboardProps = {
  data: FinanceDashboardData | null;
  children: ReactNode;
};
