import type { Assumption, AssumptionStatus } from './types';

// Status is whatever the remaining evidence says. No evidence means holding.
export function statusFromEvidence(a: Assumption): AssumptionStatus {
  const evidence = a.evidence ?? [];
  if (evidence.length === 0) return 'holding';

  // Entries saved before verdicts were recorded fall back to the old status.
  const severities = evidence.map((e) => e.verdict ?? (a.status === 'broken' ? 'contradicts' : 'threatens'));
  return severities.includes('contradicts') ? 'broken' : 'at_risk';
}

export const STATUS_AFTER_FIX: Record<AssumptionStatus, string> = {
  holding: 'holding again',
  at_risk: 'still at risk because of other tickets',
  broken: 'still broken because of other tickets',
};
