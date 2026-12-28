export const DASHBOARD_JOURNEY_STEPS = [
  { stage: 'OBJECTIVE_SELECTION', label: 'Choose business objective' },
  { stage: 'DATA_SELECTION', label: 'Add data' },
  { stage: 'DATA_REVIEW', label: 'Review data' },
  { stage: 'DOMAIN_CONFIRMATION', label: 'Confirm column meanings' },
  { stage: 'DASHBOARD_GENERATION', label: 'Generate dashboard' },
  { stage: 'DASHBOARD_READY', label: 'View dashboard' },
] as const;

export type DashboardJourneyStage = typeof DASHBOARD_JOURNEY_STEPS[number]['stage'];
