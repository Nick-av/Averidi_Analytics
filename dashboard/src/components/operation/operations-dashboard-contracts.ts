import type { ReactNode } from 'react';
import type { DashboardViewData } from '../studio/dashboard-view-contracts';

export type OperationsDashboardData = DashboardViewData;

export type OperationsDashboardProps = {
  data: OperationsDashboardData | null;
  children: ReactNode;
};
