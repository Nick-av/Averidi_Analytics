'use client';

import type { FinanceDashboardProps } from './finance-dashboard-contracts';

/**
 * Finance renderer boundary. Its domain-owned composition is introduced in
 * the Finance visual-system phase; until then it preserves the shared view.
 */
export default function FinanceDashboard({ children }: FinanceDashboardProps) {
  return <>{children}</>;
}
