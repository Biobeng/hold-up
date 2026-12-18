import { findTrackedPages } from './confluence';
import { MAX_ASSUMPTIONS_PER_CHECK, MIN_CONFIDENCE } from './config';
import { askJson } from './llm';
import { JUDGE_SYSTEM, MODEL_JUDGE } from './prompts';
import type { AssumptionStatus, JudgedAssumption } from './types';

const ORDER: Record<AssumptionStatus, number> = { broken: 0, at_risk: 1, holding: 2 };

function parseStatus(raw: unknown): AssumptionStatus | 'all' {
  const s = String(raw ?? 'all').toLowerCase().replace(/[\s-]+/g, '_');
  if (s === 'broken' || s === 'at_risk' || s === 'holding') return s;
  return 'all';
}

// Rovo action: list the assumptions Hold Up is tracking, optionally by status.
export async function listAssumptions(payload: any) {
  const wanted = parseStatus(payload?.status);
  const pages = await findTrackedPages();

  const rows = pages.flatMap((p) =>
    p.assumptions.map((a) => ({
      assumption: a.text,
      status: a.status,
      sourcePage: p.pageTitle,
      flaggedBy: (a.evidence ?? []).map((e) => ({ ticket: e.issueKey, reason: e.note })),
    })),
  );

  const shown = (wanted === 'all' ? rows : rows.filter((r) => r.status === wanted)).sort(
    (a, b) => ORDER[a.status] - ORDER[b.status],
  );

  return {
    totalTracked: rows.length,
    counts: {
      broken: rows.filter((r) => r.status === 'broken').length,
      at_risk: rows.filter((r) => r.status === 'at_risk').length,
      holding: rows.filter((r) => r.status === 'holding').length,
    },
    filter: wanted,
    assumptions: shown,
    note:
      rows.length === 0
        ? 'No assumptions are tracked yet. Save a Confluence spec so Hold Up can extract them.'
        : undefined,
  };
}

// Rovo action: check an idea or plan against the tracked assumptions, no ticket needed.
export async function checkProposedWork(payload: any) {
  const work = String(payload?.proposedWork ?? '').trim();
  if (work.length < 10) {
    return { message: 'Describe the work in a sentence or two so it can be checked.' };
  }

  const pages = await findTrackedPages();
  const flat = pages
    .flatMap((p) => p.assumptions.map((a) => ({ page: p, assumption: a })))
    .slice(0, MAX_ASSUMPTIONS_PER_CHECK);

  if (flat.length === 0) {
    return { message: 'No assumptions are tracked yet. Save a Confluence spec first.' };
  }

  const judged = await askJson<JudgedAssumption[]>(
    MODEL_JUDGE,
    JUDGE_SYSTEM,
    JSON.stringify({
      issue: { key: 'PROPOSED', summary: work.slice(0, 200), description: work.slice(0, 4000) },
      assumptions: flat.map((f) => ({
        id: f.assumption.id,
        text: f.assumption.text,
        source: f.page.pageTitle,
      })),
    }),
  );

  const findings = judged
    .filter((j) => j.verdict !== 'consistent' && j.confidence >= MIN_CONFIDENCE[j.verdict])
    .map((j) => {
      const hit = flat.find((f) => f.assumption.id === j.assumptionId);
      return hit
        ? {
            assumption: hit.assumption.text,
            sourcePage: hit.page.pageTitle,
            verdict: j.verdict === 'contradicts' ? 'contradicts' : 'puts at risk',
            why: j.explanation,
          }
        : null;
    })
    .filter((f): f is NonNullable<typeof f> => f !== null);

  return {
    assumptionsChecked: flat.length,
    conflictsFound: findings.length,
    findings,
  };
}
