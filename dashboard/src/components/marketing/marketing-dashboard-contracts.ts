import type { ReactNode } from 'react';
import type { DashboardViewData } from '../studio/dashboard-view-contracts';

export type MarketingDashboardData = DashboardViewData;

export type MarketingDashboardProps = {
  data: MarketingDashboardData | null;
  children: ReactNode;
};
