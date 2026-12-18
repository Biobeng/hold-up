import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Heading,
  Inline,
  Lozenge,
  Stack,
  Strong,
  Text,
  useProductContext,
} from '@forge/react';
import { requestConfluence } from '@forge/bridge';

type Status = 'holding' | 'at_risk' | 'broken';

interface Evidence {
  issueKey: string;
  note: string;
  at: string;
}

interface Assumption {
  id: string;
  text: string;
  status: Status;
  evidence: Evidence[];
}

const LABEL: Record<Status, string> = {
  holding: 'Holding',
  at_risk: 'At risk',
  broken: 'Broken',
};

const APPEARANCE: Record<Status, 'success' | 'moved' | 'removed'> = {
  holding: 'success',
  at_risk: 'moved',
  broken: 'removed',
};

// Worst first, so problems are at the top
const ORDER: Record<Status, number> = { broken: 0, at_risk: 1, holding: 2 };

// Show the whole note when it is reasonably short, otherwise cut at a sentence
// end (or at a word) so it never stops mid-word.
function shortNote(note: string, max = 320): string {
  if (note.length <= max) return note;
  const cut = note.slice(0, max);
  const sentenceEnd = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  if (sentenceEnd > 120) return cut.slice(0, sentenceEnd + 1);
  const wordEnd = cut.lastIndexOf(' ');
  return cut.slice(0, wordEnd > 0 ? wordEnd : max) + '...';
}

const App = () => {
  const context = useProductContext();
  const [items, setItems] = useState<Assumption[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pageId: string | undefined = (context as any)?.extension?.content?.id;

  useEffect(() => {
    if (!pageId) return;
    (async () => {
      try {
        const res = await requestConfluence(
          `/wiki/api/v2/pages/${pageId}/properties?key=assumption-watch`,
          { headers: { Accept: 'application/json' } },
        );
        if (!res.ok) throw new Error(`Request failed with status ${res.status}`);
        const data = await res.json();
        setItems(data.results?.[0]?.value?.assumptions ?? []);
      } catch (e) {
        setError(String(e));
      }
    })();
  }, [pageId]);

  if (error) return <Text>Could not load assumptions: {error}</Text>;
  if (!items) return <Text>Loading assumptions...</Text>;
  if (items.length === 0) {
    return <Text>No assumptions tracked on this page yet. Save the page to extract them.</Text>;
  }

  const sorted = [...items].sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  const count = (s: Status) => items.filter((i) => i.status === s).length;

  return (
    <Stack space="space.200">
      <Heading as="h3">Hold Up: {items.length} tracked assumptions</Heading>
      <Inline space="space.100">
        <Lozenge appearance="removed" isBold>{`${count('broken')} broken`}</Lozenge>
        <Lozenge appearance="moved" isBold>{`${count('at_risk')} at risk`}</Lozenge>
        <Lozenge appearance="success" isBold>{`${count('holding')} holding`}</Lozenge>
      </Inline>

      {sorted.map((a) => {
        const latest = a.evidence?.[a.evidence.length - 1];
        const extra = (a.evidence?.length ?? 0) - 1;
        return (
          <Stack key={a.id} space="space.075">
            <Inline>
              <Lozenge appearance={APPEARANCE[a.status]}>{LABEL[a.status]}</Lozenge>
            </Inline>
            <Text>
              <Strong>{a.text}</Strong>
            </Text>
            {latest ? (
              <Text>
                Flagged by {latest.issueKey}
                {extra > 0 ? ` and ${extra} more` : ''}: {shortNote(latest.note)}
              </Text>
            ) : null}
          </Stack>
        );
      })}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
