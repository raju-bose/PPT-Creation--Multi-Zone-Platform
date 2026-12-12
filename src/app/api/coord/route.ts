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
      case 'work': return json({ ok: true, ...(await work(String(body.day || ''))) });
      case 'calendar': return json({ ok: true, ...(await calendar(String(body.month || ''))) });
      case 'live': return json({ ok: true, ...(await live()) });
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

/** Daily work report: who checked in where, for how long, and how many photos each person uploaded that day (IST). */
async function work(day: string) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
  const from = Date.parse(d + 'T00:00:00+05:30'), to = from + 86400000;
  const db = sb();
  const [v, a, b, pa, pb] = await Promise.all([
    db.from('site_visits').select('*').gte('in_at', from).lt('in_at', to).limit(5000),
    db.from('sites').select('id,code,name').limit(5000),
    db.from('prj_sites').select('id,code,name').limit(5000),
    db.from('photos').select('site_id,uploaded_by,uploaded_at').gte('uploaded_at', from).lt('uploaded_at', to).limit(50000),
    db.from('prj_photos').select('site_id,uploaded_by,uploaded_at').gte('uploaded_at', from).lt('uploaded_at', to).limit(50000),
  ]);
  if (v.error) throw new Error(v.error.message);
  const site: Record<string, string> = {};
  for (const r of [...(a.data || []), ...(b.data || [])]) site[r.id] = (r.code || '') + ' ' + (r.name || '');
  const people: Record<string, { name: string; visits: any[]; photos: number; sites: Set<string> }> = {};
  const P = (n: string) => (people[n] = people[n] || { name: n, visits: [], photos: 0, sites: new Set() });
  for (const r of v.data || []) {
    const p = P(String(r.user_name || '?'));
    p.visits.push({ site: site[r.site_id] || '?', in: Number(r.in_at) || 0, out: Number(r.out_at) || 0, inDist: r.in_dist, outDist: r.out_dist });
    p.sites.add(site[r.site_id] || '?');
  }
  for (const r of [...(pa.data || []), ...(pb.data || [])]) { const p = P(String(r.uploaded_by || '?')); p.photos++; p.sites.add(site[r.site_id] || '?'); }
  const list = Object.values(people).map((p) => ({ name: p.name, photos: p.photos, sites: [...p.sites], visits: p.visits.sort((x, y) => x.in - y.in),
    minutes: p.visits.reduce((t, x) => t + (x.out && x.out > x.in ? Math.round((x.out - x.in) / 60000) : 0), 0) })).sort((x, y) => y.photos + y.minutes - (x.photos + x.minutes));
  return { day: d, people: list };
}

/** Calendar: photos uploaded and site check-ins per day of one month (IST), per site. */
async function calendar(month: string) {
  const m = /^\d{4}-\d{2}$/.test(month) ? month : new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 7);
  const from = Date.parse(m + '-01T00:00:00+05:30');
  const d = new Date(from + 5.5 * 3600000); d.setUTCMonth(d.getUTCMonth() + 1);
  const to = d.getTime() - 5.5 * 3600000;
  const db = sb();
  const [pa, pb, v, a, b] = await Promise.all([
    db.from('photos').select('site_id,uploaded_by,uploaded_at').gte('uploaded_at', from).lt('uploaded_at', to).limit(100000),
    db.from('prj_photos').select('site_id,uploaded_by,uploaded_at').gte('uploaded_at', from).lt('uploaded_at', to).limit(100000),
    db.from('site_visits').select('site_id,user_name,in_at').gte('in_at', from).lt('in_at', to).limit(20000),
    db.from('sites').select('id,code').limit(5000),
    db.from('prj_sites').select('id,code').limit(5000),
  ]);
  const code: Record<string, string> = {};
  for (const r of [...(a.data || []), ...(b.data || [])]) code[r.id] = r.code || '?';
  const dayOf = (t: number) => new Date(t + 5.5 * 3600000).toISOString().slice(0, 10);
  const days: Record<string, { photos: Record<string, number>; people: Record<string, number>; visits: string[] }> = {};
  const D = (k: string) => (days[k] = days[k] || { photos: {}, people: {}, visits: [] });
  for (const p of [...(pa.data || []), ...(pb.data || [])]) {
    const x = D(dayOf(Number(p.uploaded_at))), c = code[p.site_id] || '?', n = String(p.uploaded_by || '?');
    x.photos[c] = (x.photos[c] || 0) + 1; x.people[n] = (x.people[n] || 0) + 1;
  }
  for (const r of v.data || []) D(dayOf(Number(r.in_at))).visits.push(String(r.user_name || '?') + ' @ ' + (code[r.site_id] || '?'));
  return { month: m, days };
}

/** Live map: each engineer's latest known position today (site check-in / check-out GPS), newest first. */
async function live() {
  const since = Date.now() - 36 * 3600000;
  const db = sb();
  const [v, a, b, pa, pb] = await Promise.all([
    db.from('site_visits').select('site_id,user_name,in_at,in_lat,in_lng,out_at,out_lat,out_lng').gte('in_at', since).order('in_at', { ascending: false }).limit(5000),
    db.from('sites').select('id,code,name,latlong').limit(5000),
    db.from('prj_sites').select('id,code,name,latlong').limit(5000),
    db.from('photos').select('site_id,uploaded_by,uploaded_at').gte('uploaded_at', since).order('uploaded_at', { ascending: false }).limit(20000),
    db.from('prj_photos').select('site_id,uploaded_by,uploaded_at').gte('uploaded_at', since).order('uploaded_at', { ascending: false }).limit(20000),
  ]);
  const site: Record<string, any> = {};
  for (const r of [...(a.data || []), ...(b.data || [])]) {
    const m = String(r.latlong || '').match(/(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)/);
    site[r.id] = { code: r.code || '', name: r.name || '', lat: m ? +m[1] : null, lng: m ? +m[2] : null };
  }
  const people: Record<string, any> = {};
  for (const r of v.data || []) {
    const n = String(r.user_name || '?'), out = Number(r.out_at) || 0, t = Math.max(Number(r.in_at) || 0, out);
    const lat = out && r.out_lat != null ? r.out_lat : r.in_lat, lng = out && r.out_lng != null ? r.out_lng : r.in_lng;
    if (lat == null || (people[n] && people[n].at >= t)) continue;
    const s = site[r.site_id] || {};
    people[n] = { name: n, at: t, lat, lng, src: out ? 'check-out' : 'check-in', onSite: !out, site: (s.code || '') + ' ' + (s.name || '') };
  }
  for (const p of [...(pa.data || []), ...(pb.data || [])]) {
    const n = String(p.uploaded_by || '?'), t = Number(p.uploaded_at) || 0, s = site[p.site_id];
    if (!s || s.lat == null || (people[n] && people[n].at >= t)) continue;
    people[n] = { name: n, at: t, lat: s.lat, lng: s.lng, src: 'photo upload', onSite: false, site: s.code + ' ' + s.name };
  }
  return { at: Date.now(), people: Object.values(people).sort((x: any, y: any) => y.at - x.at) };
}
