import type { ReactNode } from 'react';
import type { DashboardViewData } from '../studio/dashboard-view-contracts';
import type { DashboardLayoutPage } from '../../features/views/layout';

export type MarketingDashboardData = DashboardViewData;

export type MarketingDashboardProps = {
  data: MarketingDashboardData | null;
  title: string;
  locale?: string;
  loading: boolean;
  error: string;
  children: ReactNode;
  layoutPage?: DashboardLayoutPage | null;
};
