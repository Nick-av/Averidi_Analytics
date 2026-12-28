'use client';

import type { MarketingDashboardProps } from './marketing-dashboard-contracts';

/**
 * Marketing renderer boundary. Its domain-owned composition is introduced in
 * the Marketing visual-system phase; until then it preserves the shared view.
 */
export default function MarketingDashboard({ children }: MarketingDashboardProps) {
  return <>{children}</>;
}
