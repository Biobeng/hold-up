import api, { route } from '@forge/api';
import type { Assumption, PageAssumptions } from './types';

export const PROP_KEY = 'assumption-watch';
export const LABEL = 'assumption-watch';

export interface PageContent {
  id: string;
  title: string;
  authorId?: string;
  html: string;
  adf: string;
}

export async function getPage(pageId: string): Promise<PageContent> {
  const fetchBody = async (format: string) => {
    const res = await api
      .asApp()
      .requestConfluence(route`/wiki/api/v2/pages/${pageId}?body-format=${format}`, {
        headers: { Accept: 'application/json' },
      });
    if (!res.ok) throw new Error(`getPage ${pageId} (${format}) failed: ${res.status}`);
    return (await res.json()) as any;
  };

  const data = await fetchBody('storage');
  const html: string = data.body?.storage?.value ?? '';
  console.log('storage body length', html.length, 'body keys', Object.keys(data.body ?? {}));

  let adf = '';
  if (!html.trim()) {
    const adfData = await fetchBody('atlas_doc_format');
    adf = adfData.body?.atlas_doc_format?.value ?? '';
    console.log('adf body length', adf.length);
  }

  return { id: String(data.id), title: data.title, authorId: data.authorId, html, adf };
}

interface PropertyRecord {
  id: string;
  version: number;
  value: { assumptions: Assumption[] };
}

async function getProperty(pageId: string): Promise<PropertyRecord | null> {
  const res = await api
    .asApp()
    .requestConfluence(route`/wiki/api/v2/pages/${pageId}/properties?key=${PROP_KEY}`, {
      headers: { Accept: 'application/json' },
    });
  if (!res.ok) return null;
  const data: any = await res.json();
  const hit = data.results?.[0];
  if (!hit) return null;
  return { id: hit.id, version: hit.version?.number ?? 1, value: hit.value };
}

export async function loadAssumptions(pageId: string): Promise<Assumption[]> {
  const prop = await getProperty(pageId);
  return prop?.value?.assumptions ?? [];
}

export async function saveAssumptions(pageId: string, assumptions: Assumption[]): Promise<void> {
  const existing = await getProperty(pageId);
  const headers = { Accept: 'application/json', 'Content-Type': 'application/json' };

  if (existing) {
    const res = await api
      .asApp()
      .requestConfluence(route`/wiki/api/v2/pages/${pageId}/properties/${existing.id}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          key: PROP_KEY,
          value: { assumptions },
          version: { number: existing.version + 1 },
        }),
      });
    if (!res.ok) throw new Error(`update property failed: ${res.status} ${await res.text()}`);
    return;
  }

  const res = await api
    .asApp()
    .requestConfluence(route`/wiki/api/v2/pages/${pageId}/properties`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ key: PROP_KEY, value: { assumptions } }),
    });
  if (!res.ok) throw new Error(`create property failed: ${res.status} ${await res.text()}`);
}

// The label lets the Jira side find pages that have tracked assumptions via CQL.
export async function addLabel(pageId: string): Promise<void> {
  const res = await api
    .asApp()
    .requestConfluence(route`/wiki/rest/api/content/${pageId}/label`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify([{ prefix: 'global', name: LABEL }]),
    });
  if (!res.ok) console.warn(`addLabel ${pageId} failed: ${res.status}`);
}

export async function findTrackedPages(limit = 25): Promise<PageAssumptions[]> {
  const cql = `label = "${LABEL}" and type = page order by lastmodified desc`;
  const res = await api
    .asApp()
    .requestConfluence(route`/wiki/rest/api/search?cql=${cql}&limit=${limit}`, {
      headers: { Accept: 'application/json' },
    });
  if (!res.ok) {
    console.error(`CQL search failed: ${res.status} ${await res.text()}`);
    return [];
  }
  const data: any = await res.json();
  const pages: PageAssumptions[] = [];

  for (const r of data.results ?? []) {
    const id = String(r.content?.id ?? '');
    if (!id) continue;
    const assumptions = await loadAssumptions(id);
    if (assumptions.length) {
      pages.push({ pageId: id, pageTitle: r.content?.title ?? r.title ?? id, assumptions });
    }
  }
  return pages;
}
