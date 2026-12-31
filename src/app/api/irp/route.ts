import { NextRequest, NextResponse } from 'next/server';
import { APP_COOKIE, nowMs, sb, verifySession } from '@/lib/core';

/** IRP Execution (/irp): every PPT folder (NRO sites + PPT Projects sites) with a Yes/No mark, table irp_execution. */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Only Mahadev's logins ("Mahadev", "Mahadev Narayan More") may tick Yes/No. */
const canTick = (name: unknown) => /^mahadev\b/i.test(String(name || '').trim());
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
        updated_by: s.name,
        updated_at: at,
      })).filter((r: any) => r.folder_key);
      if (!rows.length) return json({ ok: true, saved: 0 });
      const { error } = await db.from('irp_execution').upsert(rows, { onConflict: 'folder_key' });
      if (error) throw new Error(error.message);
      return json({ ok: true, saved: rows.length, by: s.name });
    }
    const [a, b, c] = await Promise.all([
      db.from('sites').select('id,code,name,region').order('code').limit(5000),
      db.from('prj_sites').select('id,project,code,name,region').order('code').limit(5000),
      db.from('irp_execution').select('*').limit(10000),
    ]);
    for (const r of [a, b, c]) if (r.error) throw new Error(r.error.message);
    const marks: Record<string, any> = {};
    for (const m of c.data || []) marks[m.folder_key] = m;
    const folders = [
      ...(a.data || []).map((r: any) => ({ key: 'nro:' + r.id, project: 'NRO', code: r.code, name: r.name || '', region: r.region || '' })),
      ...(b.data || []).map((r: any) => ({ key: 'prj:' + r.id, project: r.project || '', code: r.code, name: r.name || '', region: r.region || '' })),
    ].map((f) => ({ ...f, status: marks[f.key]?.status || '', by: marks[f.key]?.updated_by || '', at: Number(marks[f.key]?.updated_at) || 0 }));
    return json({ ok: true, user: s.name, viewOnly: !tick, canDelete: s.role === 'ppt', folders });
  } catch (e: any) {
    return json({ ok: false, error: e?.message || String(e) }, 500);
  }
}
