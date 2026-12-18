import { chat } from '@forge/llm';

function stripToJson(text: string): string {
  const cleaned = text.replace(/```json|```/g, '').trim();
  const start = Math.min(
    ...['[', '{'].map((c) => {
      const i = cleaned.indexOf(c);
      return i === -1 ? Number.MAX_SAFE_INTEGER : i;
    }),
  );
  const end = Math.max(cleaned.lastIndexOf(']'), cleaned.lastIndexOf('}'));
  if (start === Number.MAX_SAFE_INTEGER || end === -1) return cleaned;
  return cleaned.slice(start, end + 1);
}

export async function askJson<T>(model: string, system: string, user: string): Promise<T> {
  const res = await chat({
    model,
    max_completion_tokens: 2000,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
  });

  const content = res.choices?.[0]?.message?.content;
  const text = typeof content === 'string' ? content : (content ?? []).map((p) => p.text).join('');
  console.log('LLM raw output:', text.slice(0, 800));

  try {
    return JSON.parse(stripToJson(text)) as T;
  } catch (err) {
    console.error('LLM returned non-JSON output', text.slice(0, 500));
    throw err;
  }
}
