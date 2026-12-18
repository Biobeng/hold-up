import { kvs } from '@forge/kvs';
import { randomUUID } from 'node:crypto';
import { addLabel, findTrackedPages, getPage, loadAssumptions, saveAssumptions } from './confluence';
import { MAX_ASSUMPTIONS_PER_CHECK, MIN_CONFIDENCE, RESOLVE_BELOW } from './config';
import { commentOnIssue, getIssue } from './jira';
import { askJson } from './llm';
import { EXTRACT_SYSTEM, JUDGE_SYSTEM, MODEL_EXTRACT, MODEL_JUDGE } from './prompts';
import { STATUS_AFTER_FIX, statusFromEvidence } from './status';
import { adfToText, hashText, htmlToText, normalize, similarity } from './text';
import type { Assumption, ExtractedAssumption, JudgedAssumption, PageAssumptions } from './types';

const MIN_PAGE_CHARS = 200;
const MATCH_THRESHOLD = 0.55;

// ---------------------------------------------------------------------------
// Confluence side: page created or updated -> extract assumptions
// ---------------------------------------------------------------------------
export async function onConfluencePage(event: any) {
  console.log('confluence event', JSON.stringify(event));
  const pageId = String(event?.content?.id ?? event?.page?.id ?? event?.id ?? '');
  if (!pageId) {
    console.warn('No page id found in event');
    return;
  }

  const page = await getPage(pageId);
  let text = htmlToText(page.html);
  if (!text && page.adf) {
    try {
      text = adfToText(JSON.parse(page.adf)).trim();
    } catch {
      console.warn('Could not parse ADF body');
    }
  }

  console.log('page text chars', text.length);

  if (text.length < MIN_PAGE_CHARS) {
    console.log(`Page ${pageId} too short (${text.length} chars), skipping`);
    return;
  }

  const existing = await loadAssumptions(pageId);

  // Show the model what we already track so it can reuse ids instead of
  // rewording the same assumption into a "new" one (which would lose its status).
  const known = existing.length
    ? `Previously tracked assumptions (id: text):\n${existing.map((a) => `${a.id}: ${a.text}`).join('\n')}\n\n`
    : '';

  const extracted = await askJson<ExtractedAssumption[]>(
    MODEL_EXTRACT,
    EXTRACT_SYSTEM,
    `Page title: ${page.title}\n\n${known}Page text:\n${text.slice(0, 24000)}`,
  );

  const byId = new Map(existing.map((a) => [a.id, a]));
  const byText = new Map(existing.map((a) => [normalize(a.text), a]));
  const used = new Set<string>();
  const now = new Date().toISOString();
  const merged: Assumption[] = [];

  for (const e of extracted) {
    const t = e?.text?.trim();
    if (!t) continue;

    // Match order: the model's id, an exact text match, then closest wording.
    let prior =
      (e.matchesId ? byId.get(e.matchesId) : undefined) ??
      byText.get(normalize(t)) ??
      closestMatch(t, existing, used);
    if (prior && used.has(prior.id)) prior = undefined;

    if (prior) {
      used.add(prior.id);
      merged.push(prior); // keeps status, evidence and wording
    } else {
      merged.push({ id: randomUUID(), text: t, status: 'holding', evidence: [], createdAt: now });
    }
  }

  await saveAssumptions(pageId, merged);
  if (merged.length > 0) await addLabel(pageId);
  console.log(`Page ${pageId}: tracking ${merged.length} assumptions`);
}

function closestMatch(text: string, pool: Assumption[], used: Set<string>): Assumption | undefined {
  let best: Assumption | undefined;
  let bestScore = MATCH_THRESHOLD;
  for (const a of pool) {
    if (used.has(a.id)) continue;
    const score = similarity(text, a.text);
    if (score > bestScore) {
      best = a;
      bestScore = score;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Jira side: issue created or updated -> check against tracked assumptions,
// raise new flags and clear flags the ticket no longer earns
// ---------------------------------------------------------------------------
interface Resolved {
  assumption: Assumption;
  pageTitle: string;
}

export async function onJiraIssue(event: any) {
  console.log('jira event', JSON.stringify(event));
  const issueKey: string | undefined = event?.issue?.key;
  if (!issueKey) return;

  const issue = await getIssue(issueKey);
  const issueText = `${issue.summary}\n\n${issue.description}`.trim();
  if (issueText.length < 20) return;

  // Skip if this exact text was already checked.
  const hash = hashText(issueText);
  const seen = await kvs.get(`checked:${issueKey}`);
  if (seen === hash) return;

  const pages = await findTrackedPages();
  const flat = pages
    .flatMap((p) => p.assumptions.map((a) => ({ page: p, assumption: a })))
    .slice(0, MAX_ASSUMPTIONS_PER_CHECK);

  if (flat.length === 0) {
    await kvs.set(`checked:${issueKey}`, hash);
    return;
  }

  const payload = {
    issue: { key: issue.key, summary: issue.summary, description: issue.description.slice(0, 6000) },
    assumptions: flat.map((f) => ({
      id: f.assumption.id,
      text: f.assumption.text,
      source: f.page.pageTitle,
    })),
  };

  const judged = await askJson<JudgedAssumption[]>(MODEL_JUDGE, JUDGE_SYSTEM, JSON.stringify(payload));

  const hits = judged.filter(
    (j) =>
      j.verdict !== 'consistent' &&
      j.confidence >= MIN_CONFIDENCE[j.verdict] &&
      flat.some((f) => f.assumption.id === j.assumptionId),
  );

  // Anything the model is still even mildly worried about keeps its flag.
  const stillConcerning = new Set(
    judged.filter((j) => j.verdict !== 'consistent' && j.confidence >= RESOLVE_BELOW).map((j) => j.assumptionId),
  );
  const evaluated = new Set(flat.map((f) => f.assumption.id));

  const resolved = await updateAssumptions(issueKey, hits, pages, evaluated, stillConcerning);

  const comment = buildComment(hits, resolved, pages);
  if (comment) await commentOnIssue(issueKey, comment);

  await kvs.set(`checked:${issueKey}`, hash);
}

// A deleted ticket can no longer be a reason for a flag.
export async function onJiraIssueDeleted(event: any) {
  const issueKey: string | undefined = event?.issue?.key;
  if (!issueKey) return;
  console.log('jira delete event', issueKey);

  const pages = await findTrackedPages();
  for (const page of pages) {
    let changed = false;
    for (const a of page.assumptions) {
      if (!a.evidence.some((ev) => ev.issueKey === issueKey)) continue;
      a.evidence = a.evidence.filter((ev) => ev.issueKey !== issueKey);
      a.status = statusFromEvidence(a);
      changed = true;
    }
    if (changed) await saveAssumptions(page.pageId, page.assumptions);
  }
  await kvs.delete(`checked:${issueKey}`);
}

async function updateAssumptions(
  issueKey: string,
  hits: JudgedAssumption[],
  pages: PageAssumptions[],
  evaluated: Set<string>,
  stillConcerning: Set<string>,
): Promise<Resolved[]> {
  const now = new Date().toISOString();
  const hitById = new Map(hits.map((h) => [h.assumptionId, h]));
  const resolved: Resolved[] = [];

  for (const page of pages) {
    let pageChanged = false;

    for (const a of page.assumptions) {
      if (!evaluated.has(a.id)) continue; // not looked at this time, leave it alone

      const hit = hitById.get(a.id);
      const hadFlag = a.evidence.some((ev) => ev.issueKey === issueKey);

      if (hit) {
        // One entry per ticket, so editing a ticket updates its evidence instead of stacking copies.
        a.evidence = a.evidence.filter((ev) => ev.issueKey !== issueKey);
        a.evidence.push({
          issueKey,
          note: hit.explanation,
          at: now,
          verdict: hit.verdict === 'contradicts' ? 'contradicts' : 'threatens',
        });
        a.status = statusFromEvidence(a);
        pageChanged = true;
      } else if (hadFlag && !stillConcerning.has(a.id)) {
        a.evidence = a.evidence.filter((ev) => ev.issueKey !== issueKey);
        a.status = statusFromEvidence(a);
        resolved.push({ assumption: a, pageTitle: page.pageTitle });
        pageChanged = true;
      }
    }

    if (pageChanged) await saveAssumptions(page.pageId, page.assumptions);
  }

  return resolved;
}

function bullet(runs: object[]) {
  return { type: 'listItem', content: [{ type: 'paragraph', content: runs }] };
}

function buildComment(hits: JudgedAssumption[], resolved: Resolved[], pages: PageAssumptions[]) {
  const content: object[] = [];

  if (hits.length > 0) {
    const items = hits.map((hit) => {
      const page = pages.find((p) => p.assumptions.some((a) => a.id === hit.assumptionId));
      const a = page?.assumptions.find((x) => x.id === hit.assumptionId);
      const label = hit.verdict === 'contradicts' ? 'Contradicts' : 'Puts at risk';
      return bullet([
        { type: 'text', text: `${label}: `, marks: [{ type: 'strong' }] },
        { type: 'text', text: `"${a?.text ?? ''}" ` },
        { type: 'text', text: `(from ${page?.pageTitle ?? 'a Confluence page'}). ${hit.explanation}` },
      ]);
    });

    const hard = hits.some((h) => h.verdict === 'contradicts');
    content.push({
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Hold Up: ', marks: [{ type: 'strong' }] },
        {
          type: 'text',
          text: hard
            ? 'this work conflicts with something the team assumed earlier.'
            : 'this work may put something the team assumed earlier at risk.',
        },
      ],
    });
    content.push({ type: 'bulletList', content: items });
  }

  if (resolved.length > 0) {
    content.push({
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Hold Up: ', marks: [{ type: 'strong' }] },
        {
          type: 'text',
          text:
            hits.length > 0
              ? 'this ticket no longer affects:'
              : 'this work no longer conflicts with what the team assumed.',
        },
      ],
    });
    content.push({
      type: 'bulletList',
      content: resolved.map((r) =>
        bullet([
          { type: 'text', text: `"${r.assumption.text}" ` },
          { type: 'text', text: `(from ${r.pageTitle}) is now ${STATUS_AFTER_FIX[r.assumption.status]}.` },
        ]),
      ),
    });
  }

  return content.length > 0 ? { version: 1, type: 'doc', content } : null;
}

// Rovo agent actions (see rovo.ts)
export { checkProposedWork, listAssumptions } from './rovo';
