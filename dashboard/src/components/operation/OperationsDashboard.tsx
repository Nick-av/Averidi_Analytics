'use client';

import type { OperationsDashboardProps } from './operations-dashboard-contracts';

/**
 * Operations renderer boundary. Its domain-owned composition is introduced in
 * the Operations visual-system phase; until then it preserves the shared view.
 */
export default function OperationsDashboard({ children }: OperationsDashboardProps) {
  return <>{children}</>;
}
