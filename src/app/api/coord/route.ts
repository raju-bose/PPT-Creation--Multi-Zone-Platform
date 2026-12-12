import { NextRequest, NextResponse } from 'next/server';
import { APP_COOKIE, sb, verifySession } from '@/lib/core';
import { geminiModels } from '@/lib/gemini';
import { engineerStats, overview, summaryLines } from '@/lib/coord';

/** Coordinator page (/coord): site progress dashboard, engineer performance, search, Ask AI, daily summary. */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const json = (data: any, status = 200) => NextResponse.json(data, { status });

export async function POST(req: NextRequest) {
  const s = verifySession(req.cookies.get(APP_COOKIE)?.value);
  if (!s) return json({ ok: false, error: 'Please sign in again.' }, 401);
  if (s.role !== 'ppt' && s.role !== 'viewer') return json({ ok: false, error: 'The coordinator page is for the PPT team.' }, 403);
  let body: any = {};
  try { body = JSON.parse((await req.text()) || '{}'); } catch { return json({ ok: false, error: 'Bad request' }, 400); }
  try {
    switch (String(body.action || '')) {
      case 'overview': {
        const { rows, photos } = await overview();
        return json({ ok: true, user: s.name, rows, eng: engineerStats(rows, photos), summary: summaryLines(rows, photos) });
      }
      case 'search': return json({ ok: true, ...(await search(String(body.q || ''))) });
      case 'ask': return json({ ok: true, ...(await ask(String(body.q || ''))) });
      default: return json({ ok: false, error: 'Unknown action' }, 400);
    }
  } catch (e: any) {
    console.error('[coord]', e?.message);
    return json({ ok: false, error: e?.message || 'Server error' }, 500);
  }
}

/** Search by site code / name / state / engineer, by uploader or caption, by date (dd/mm/yyyy), or by a serial number in clearance data. */
async function search(q0: string) {
  const q = q0.trim().toLowerCase();
  if (q.length < 2) throw new Error('Type at least 2 letters.');
  const { rows } = await overview();
  const sites = rows.filter((r) => [r.code, r.name, r.state, r.zone, r.engineers, r.kind, ...r.uploaders].join(' ').toLowerCase().includes(q)).slice(0, 100);
  const db = sb();
  const dm = q.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/) || q.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  let day: number[] | null = null;
  if (dm) { const [y, m, d] = dm[1].length === 4 ? [+dm[1], +dm[2], +dm[3]] : [+dm[3], +dm[2], +dm[1]]; const t = Date.UTC(y, m - 1, d) - 5.5 * 3600000; day = [t, t + 86400000]; }
  const like = '%' + q.replace(/[%_]/g, '') + '%';
  const photoQ = (t: string) => {
    let x = db.from(t).select('site_id,folder_id,file_name,caption,uploaded_by,uploaded_at').order('uploaded_at', { ascending: false }).limit(200);
    x = day ? x.gte('uploaded_at', day[0]).lt('uploaded_at', day[1]) : x.or(`uploaded_by.ilike.${like},caption.ilike.${like},file_name.ilike.${like}`);
    return x;
  };
  const [pa, pb, clr] = await Promise.all([photoQ('photos'), photoQ('prj_photos'), db.from('clr_sites').select('ro,data').limit(5000)]);
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const photos = [...(pa.data || []).map((p: any) => ({ ...p, k: 'nro:' + p.site_id })), ...(pb.data || []).map((p: any) => ({ ...p, k: 'prj:' + p.site_id }))]
    .map((p: any) => { const r = byKey.get(p.k); return r && { site: r.code + ' ' + r.name, code: r.code, scope: r.scope, file: p.file_name, caption: p.caption || '', by: p.uploaded_by || '', at: Number(p.uploaded_at) || 0 }; })
    .filter(Boolean).slice(0, 200);
  const serials: any[] = [];
  if (!day && q.length >= 4) for (const r of clr.data || []) {
    const txt = JSON.stringify(r.data || {}); const i = txt.toLowerCase().indexOf(q);
    if (i >= 0) serials.push({ code: r.ro, text: txt.slice(Math.max(0, i - 50), i + q.length + 50).replace(/[{}"\\]/g, ' ').replace(/\s+/g, ' ') });
  }
  return { sites, photos, serials: serials.slice(0, 50) };
}

/** Ask AI about all sites (Gemini). Answers in plain words and lists the matching site codes. */
async function ask(q: string) {
  q = q.trim().slice(0, 400);
  if (!q) throw new Error('Type a question.');
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('AI is not configured (GEMINI_API_KEY missing).');
  const { rows } = await overview();
  const d = (t: number) => (t ? new Date(t + 5.5 * 3600000).toISOString().slice(0, 10) : '');
  const data = rows.map((r) => ({ c: r.code, n: r.name, k: r.kind, st: r.state, z: r.zone, eng: r.engineers, f: r.filled + '/' + r.folders, miss: r.missing.slice(0, 30), ppt: r.pptAt ? d(r.pptAt) : 'no', clrSent: r.clrSent, clrPending: r.clrPending, mat: r.material || 'none', last: d(r.lastUpload), stuck: r.stuck }));
  const prompt = `You answer questions from coordinators about fuel-retail-outlet site work in India. Today is ${d(Date.now())}.
Data, one object per site: c=site code, n=name, k=kind (NRO or project), st=state, z=zone, eng=assigned engineers, f=photo folders filled/total, miss=empty photo folder names, ppt=date PPT generated or "no", clrSent/clrPending=clearance mails sent / still pending, mat=material balance sheet ("sheet"), reconciliation only ("reco") or none, last=last photo upload date, stuck=no upload for 3+ days and not finished.
${JSON.stringify(data)}
Question: "${q.replace(/"/g, "'")}"
Answer briefly and exactly from the data (no guessing). Reply ONLY with JSON: {"answer":"<2-4 short sentences>","codes":["<site codes that match, max 200>"]}`;
  let last = '';
  for (const gm of await geminiModels(key)) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${gm.trim()}:generateContent`, {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0, responseMimeType: 'application/json' } }),
        signal: AbortSignal.timeout(45000),
      });
      const t = await r.text();
      if (!r.ok) { last += ' | ' + gm + ': ' + r.status; continue; }
      const txt = (JSON.parse(t)?.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || '').join('');
      const o = JSON.parse((txt.match(/\{[\s\S]*\}/) || ['{}'])[0]);
      const codes = new Set((Array.isArray(o.codes) ? o.codes : []).map((x: any) => String(x).toUpperCase()));
      return { answer: String(o.answer || '').slice(0, 1200), sites: rows.filter((r) => codes.has(String(r.code).toUpperCase())) };
    } catch (e: any) { last += ' | ' + gm + ': ' + (e?.message || e); }
  }
  console.error('[coord] ask failed', last);
  throw new Error('AI is busy, please try again.');
}
