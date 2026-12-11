// Claude (Anthropic API) helper for image + prompt calls. Model: Opus 5.5 at low effort.
export const CLAUDE_MODEL = process.env.CLAUDE_MODEL || 'claude-opus-5-5';

export async function claudeVision(prompt: string, mime: string, b64: string, maxTokens = 400): Promise<string> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error('ANTHROPIC_API_KEY missing');
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model: CLAUDE_MODEL,
      max_tokens: maxTokens,
      output_config: { effort: 'low' },
      messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: mime, data: b64 } }, { type: 'text', text: prompt }] }],
    }),
    signal: AbortSignal.timeout(30000),
  });
  const t = await r.text();
  if (!r.ok) throw new Error(r.status + ' ' + t.slice(0, 300));
  return (JSON.parse(t)?.content || []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('');
}
