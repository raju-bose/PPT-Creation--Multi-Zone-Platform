/**
 * Which Gemini models to call. Google retires model names (gemini-2.0-flash, gemini-2.5-flash...),
 * so instead of a fixed list we ask the API which "flash" models this key can use, newest first.
 * GEMINI_MODELS (comma-separated) still wins when set.
 */
const FALLBACK = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.6-flash'];
let cache: { at: number; list: string[] } | null = null;

function ver(name: string) {
  const m = name.match(/gemini-(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : 0;
}

export async function geminiModels(key: string): Promise<string[]> {
  const env = (process.env.GEMINI_MODELS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (env.length) return env;
  if (cache && Date.now() - cache.at < 6 * 3600_000) return cache.list;
  try {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000', {
      headers: { 'x-goog-api-key': key },
      signal: AbortSignal.timeout(8000),
    });
    if (r.ok) {
      const j: any = await r.json();
      const names: string[] = (j?.models || [])
        .filter((m: any) => (m?.supportedGenerationMethods || []).includes('generateContent'))
        .map((m: any) => String(m?.name || '').replace(/^models\//, ''))
        .filter((n: string) => /^gemini-\d+(\.\d+)?-flash(-lite)?$/.test(n));
      names.sort((a, b) => ver(b) - ver(a) || Number(a.endsWith('-lite')) - Number(b.endsWith('-lite')));
      if (names.length) {
        // best flash, best flash-lite (fast), next flash
        const flash = names.filter((n) => !n.endsWith('-lite')), lite = names.filter((n) => n.endsWith('-lite'));
        const pick = [flash[0], lite[0], flash[1]].filter(Boolean) as string[];
        const list = [...pick, ...FALLBACK.filter((f) => !pick.includes(f))];
        cache = { at: Date.now(), list };
        return list;
      }
    } else {
      console.error('[gemini] model list failed', r.status, (await r.text()).slice(0, 200));
    }
  } catch (e: any) {
    console.error('[gemini] model list failed', e?.message || e);
  }
  return FALLBACK;
}

/** One Gemini call that returns parsed JSON, trying each available flash model in turn. */
export async function geminiJSON(parts: any[], temperature = 0): Promise<any> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('AI is not configured (GEMINI_API_KEY missing).');
  let last = '';
  for (const gm of await geminiModels(key)) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${gm.trim()}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ parts }], generationConfig: { temperature, responseMimeType: 'application/json' } }),
        signal: AbortSignal.timeout(40000),
      });
      const t = await r.text();
      if (!r.ok) { last += ' | ' + gm + ': ' + r.status; continue; }
      const txt = (JSON.parse(t)?.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || '').join('');
      const m = txt.match(/\{[\s\S]*\}/);
      return m ? JSON.parse(m[0]) : {};
    } catch (e: any) { last += ' | ' + gm + ': ' + (e?.message || e); }
  }
  console.error('[gemini] all models failed', last);
  throw new Error('AI is busy, please try again.');
}
