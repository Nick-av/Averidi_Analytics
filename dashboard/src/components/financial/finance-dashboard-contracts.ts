import type { ReactNode } from 'react';
import type { DashboardViewData } from '../studio/dashboard-view-contracts';

export type FinanceDashboardData = DashboardViewData;

export type FinanceDashboardProps = {
  data: FinanceDashboardData | null;
  title: string;
  locale?: string;
  loading: boolean;
  error: string;
  children: ReactNode;
};
