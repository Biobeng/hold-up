import api, { route } from '@forge/api';
import { adfToText } from './text';

export interface IssueText {
  key: string;
  summary: string;
  description: string;
}

export async function getIssue(issueKey: string): Promise<IssueText> {
  const res = await api
    .asApp()
    .requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary,description`, {
      headers: { Accept: 'application/json' },
    });
  if (!res.ok) throw new Error(`getIssue ${issueKey} failed: ${res.status}`);
  const data: any = await res.json();
  return {
    key: issueKey,
    summary: data.fields?.summary ?? '',
    description: adfToText(data.fields?.description).trim(),
  };
}

export async function commentOnIssue(issueKey: string, adfBody: object): Promise<void> {
  const res = await api
    .asApp()
    .requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: adfBody }),
    });
  if (!res.ok) throw new Error(`comment on ${issueKey} failed: ${res.status} ${await res.text()}`);
}
