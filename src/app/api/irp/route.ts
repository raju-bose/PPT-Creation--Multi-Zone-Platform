import { NextRequest, NextResponse } from 'next/server';
import { APP_COOKIE, nowMs, sb, verifySession } from '@/lib/core';
import { countedFolders } from '@/lib/coord';

/** IRP Execution (/irp): every PPT folder (NRO sites + PPT Projects sites) with a Yes/No mark, table irp_execution. */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Only Mahadev's logins ("Mahadev", "Mahadev Narayan More") may tick Yes/No. */
const canTick = (name: unknown) => /^mahadev\b/i.test(String(name || '').trim());
/** All photo rows, 1000 at a time (the API returns at most 1000 rows per call). */
async function allRows(db: any, table: string) {
  const out: any[] = [];
  for (let from = 0; from < 200000; from += 1000) {
    const { data, error } = await db.from(table).select('site_id,folder_id,uploaded_at').order('id').range(from, from + 999);
    if (error) return { data: null, error };
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return { data: out, error: null };
}
const json = (data: any, status = 200) => NextResponse.json(data, { status });

export async function POST(req: NextRequest) {
  const s = verifySession(req.cookies.get(APP_COOKIE)?.value);
  if (!s) return json({ ok: false, error: 'Please sign in again.' }, 401);
  let body: any = {};
  try { body = JSON.parse((await req.text()) || '{}'); } catch { return json({ ok: false, error: 'Bad request' }, 400); }
  const db = sb();
  // Admins = owner logins (is_owner in app_users: Raju Bose, Vinay Limaye, Avinash)
  const { data: me } = await db.from('app_users').select('is_owner,active').ilike('login_id', String(s.name || '')).maybeSingle();
  const tick = canTick(s.name) || !!(me && (me as any).is_owner && (me as any).active !== false);
  try {
    if (body.action === 'delete') {
      if (s.role !== 'ppt') return json({ ok: false, error: 'Only the PPT team and admins can delete.' }, 403);
      const keys = (Array.isArray(body.keys) ? body.keys : []).map((k: any) => String(k).slice(0, 100)).slice(0, 5000);
      if (!keys.length) return json({ ok: true, deleted: 0 });
      const { error } = await db.from('irp_execution').delete().in('folder_key', keys);
      if (error) throw new Error(error.message);
      return json({ ok: true, deleted: keys.length });
    }
    if (body.action === 'save') {
      if (!tick) return json({ ok: false, error: 'Only Mahadev and admins can tick Yes/No. Everyone else can view and export to Excel.' }, 403);
      const at = nowMs();
      const rows = (Array.isArray(body.rows) ? body.rows : []).slice(0, 5000).map((r: any) => ({
        folder_key: String(r.key || '').slice(0, 100),
        project: String(r.project || '').slice(0, 40),
        code: String(r.code || '').slice(0, 60),
        name: String(r.name || '').slice(0, 200),
        status: r.status === 'yes' || r.status === 'no' ? r.status : '',
        remark: String(r.remark || '').slice(0, 1000),
        stages: Object.fromEntries([25, 50, 75, 100].map((p) => { const g = (r.stages || {})[p] || {}; const d = String(g.date || ''); return [String(p), { done: !!g.done, date: /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : '' }]; })),
        updated_by: s.name,
        updated_at: at,
      })).filter((r: any) => r.folder_key);
      if (!rows.length) return json({ ok: true, saved: 0 });
      const { error } = await db.from('irp_execution').upsert(rows, { onConflict: 'folder_key' });
      if (error) throw new Error(error.message);
      return json({ ok: true, saved: rows.length, by: s.name });
    }
    const [a, b, c, pa, pb] = await Promise.all([
      db.from('sites').select('id,code,name,region,subfolders,ph_req').order('code').limit(5000),
      db.from('prj_sites').select('id,project,code,name,region,subfolders,ph_req').order('code').limit(5000),
      db.from('irp_execution').select('*').limit(10000),
      allRows(db, 'photos'),
      allRows(db, 'prj_photos'),
    ]);
    for (const r of [a, b, c, pa, pb]) if (r.error) throw new Error(r.error.message);
    const marks: Record<string, any> = {};
    for (const m of c.data || []) marks[m.folder_key] = m;
    // first upload time of each folder, per site
    const first = new Map<string, Map<string, number>>();
    const addPh = (scope: string, list: any[]) => { for (const p of list) { const k = scope + ':' + p.site_id, t = Number(p.uploaded_at) || 0; if (!first.has(k)) first.set(k, new Map()); const m = first.get(k)!, f = String(p.folder_id); if (!m.has(f) || (t && t < m.get(f)!)) m.set(f, t); } };
    addPh('nro', pa.data || []); addPh('prj', pb.data || []);
    const now = nowMs(), DAY = 86400000;
    const calc = (key: string, r: any) => {
      const fm = first.get(key) || new Map<string, number>();
      const counted = countedFolders(r, (id) => fm.has(id));
      const times = counted.filter((f: any) => fm.has(f.id)).map((f: any) => fm.get(f.id)!).sort((x: number, y: number) => x - y);
      const pct = counted.length ? Math.round((times.length * 100) / counted.length) : 0;
      // ageing: days since the folder went above 90% (the upload that took it past 90%); stops when IRP is marked Yes
      let ageing = 0, over90At = 0;
      if (counted.length && times.length * 100 > counted.length * 90) {
        const need = Math.floor((counted.length * 90) / 100) + 1;
        over90At = times[need - 1] || 0;
        const m = marks[key], end = m?.status === 'yes' ? Number(m.updated_at) || now : now;
        ageing = over90At ? Math.max(0, Math.floor((end - over90At) / DAY)) : 0;
      }
      return { pct, ageing, over90At };
    };
    const folders = [
      ...(a.data || []).map((r: any) => ({ key: 'nro:' + r.id, project: 'NRO', code: r.code, name: r.name || '', region: r.region || '', ...calc('nro:' + r.id, r) })),
      ...(b.data || []).map((r: any) => ({ key: 'prj:' + r.id, project: r.project || '', code: r.code, name: r.name || '', region: r.region || '', ...calc('prj:' + r.id, r) })),
    ].map((f) => ({ ...f, status: marks[f.key]?.status || '', remark: marks[f.key]?.remark || '', stages: marks[f.key]?.stages || {}, by: marks[f.key]?.updated_by || '', at: Number(marks[f.key]?.updated_at) || 0 }));
    return json({ ok: true, user: s.name, viewOnly: !tick, canDelete: s.role === 'ppt', folders });
  } catch (e: any) {
    return json({ ok: false, error: e?.message || String(e) }, 500);
  }
}
