import type { ReactNode } from 'react';
import type { DashboardViewData } from '../studio/dashboard-view-contracts';
import type { DashboardLayoutPage } from '../../features/views/layout';

export type OperationsDashboardData = DashboardViewData;

export type OperationsDashboardProps = {
  data: OperationsDashboardData | null;
  title: string;
  locale?: string;
  loading: boolean;
  error: string;
  children: ReactNode;
  layoutPage?: DashboardLayoutPage | null;
};
