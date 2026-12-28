import { NextRequest, NextResponse } from 'next/server';
import { APP_COOKIE, verifySession } from '@/lib/core';
import { dashboard } from '@/lib/dash';
import { setTargets } from '@/lib/plus4';
import { sb } from '@/lib/core';
import { pushTo } from '@/lib/push';
import { validityOf, VALID_DAYS } from '@/lib/coord';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Dashboard data for every platform page. Any signed-in user; engineers see the same counts as the team. */
// Short server cache: many people open pages at once; the heavy query runs at most once a minute per filter.
const cache = new Map<string, { t: number; p: Promise<any> }>();
function cached(zone: string, kind: string) {
  const k = zone + '|' + kind, hit = cache.get(k);
  if (hit && Date.now() - hit.t < 60000) return hit.p;
  const p = dashboard({ zone, kind }); cache.set(k, { t: Date.now(), p }); p.catch(() => cache.delete(k));
  return p;
}

export async function POST(req: NextRequest) {
  const sess = verifySession(req.cookies.get(APP_COOKIE)?.value);
  if (!sess) return NextResponse.json({ ok: false, error: 'Please sign in' }, { status: 401 });
  let body: any = {};
  try { body = await req.json(); } catch {}
  if (body.action === 'ppts') {
    // Latest saved PPT of each chosen site, as short-lived download links (PPT team and viewers only, like PPT versions).
    if (sess.role !== 'ppt' && sess.role !== 'viewer') return NextResponse.json({ ok: false, error: 'Only the PPT team can download PPTs' }, { status: 403 });
    const keys: string[] = (Array.isArray(body.keys) ? body.keys : []).slice(0, 100).map((k: any) => String(k));
    const out = await Promise.all(keys.map(async (k) => {
      const id = k.split(':').pop()!.replace(/[^\w-]/g, '');
      if (!id) return { key: k, url: null };
      const { data } = await sb().storage.from('ppt-versions').list(id, { limit: 100, sortBy: { column: 'name', order: 'desc' } });
      const f = (data || []).find((x) => /\.pptx$/.test(x.name));
      if (!f) return { key: k, url: null };
      const { data: u } = await sb().storage.from('ppt-versions').createSignedUrl(id + '/' + f.name, 1800);
      return { key: k, url: u?.signedUrl || null };
    }));
    return NextResponse.json({ ok: true, files: out }, { headers: { 'cache-control': 'no-store' } });
  }
  // Folder validity: 6 months from the DPR start date (or created date); the PPT team can see, extend or unblock.
  if (body.action === 'validity' || body.action === 'setValidity') {
    try {
      const key = String(body.key || ''); const m = /^(nro|prj):([\w-]+)$/.exec(key); if (!m) throw new Error('Site missing');
      const table = m[1] === 'prj' ? 'prj_sites' : 'sites';
      const { data: row } = await sb().from(table).select('*').eq('id', m[2]).maybeSingle();
      if (!row) throw new Error('Site not found');
      if (body.action === 'setValidity') {
        if (sess.role !== 'ppt') return NextResponse.json({ ok: false, error: 'Only the admin (PPT team) can change the folder validity' }, { status: 403 });
        const at = Date.parse(String(body.date || '') + 'T23:59:59+05:30');
        if (!Number.isFinite(at)) throw new Error('Pick the new date.');
        const { error } = await sb().from(table).update({ valid_until: at }).eq('id', m[2]);
        if (error) throw new Error(error.message);
        cache.clear();
        return NextResponse.json({ ok: true, validUntil: at });
      }
      const v = validityOf(row);
      return NextResponse.json({ ok: true, admin: sess.role === 'ppt', base: v.base, validUntil: v.until, fromDpr: !!(row as any).dpr_start, expired: Date.now() > v.until });
    } catch (e: any) { return NextResponse.json({ ok: false, error: e?.message || 'Failed' }, { status: 400 }); }
  }
  if (body.action === 'unblockAsk' || body.action === 'unblock') {
    // A site is Blocked once its folder validity (6 months from DPR start) is over. Anyone can ask the PPT team (admin) to unblock it; only the PPT team can unblock (adds 6 months).
    try {
      const key = String(body.key || ''); if (!/^(nro|prj):[\w-]+$/.test(key)) throw new Error('Site missing');
      const now = Date.now(), code = String(body.code || key).slice(0, 40);
      if (body.action === 'unblockAsk') {
        const reason = String(body.reason || '').trim().slice(0, 300);
        if (reason.length < 3) throw new Error('Please write why the site has had no photos (e.g. waiting for material).');
        const { error } = await sb().from('site_unblocks').upsert({ site_key: key, requested_by: sess.name, requested_at: now, reason }, { onConflict: 'site_key' });
        if (error) throw new Error(error.message);
        try { await pushTo({ roles: ['ppt'] }, { title: `🔓 Unblock asked: ${code}`, body: `${sess.name}: ${reason}`, url: '/platform.html', tag: 'unblock-' + key }); } catch {}
      } else {
        if (sess.role !== 'ppt') return NextResponse.json({ ok: false, error: 'Only the admin (PPT team) can unblock a site' }, { status: 403 });
        const { error } = await sb().from('site_unblocks').upsert({ site_key: key, approved_by: sess.name, approved_at: now }, { onConflict: 'site_key' });
        if (error) throw new Error(error.message);
        const mm = /^(nro|prj):([\w-]+)$/.exec(key);
        if (mm) await sb().from(mm[1] === 'prj' ? 'prj_sites' : 'sites').update({ valid_until: now + VALID_DAYS * 86400000 }).eq('id', mm[2]);
        const { data: u } = await sb().from('site_unblocks').select('requested_by').eq('site_key', key).maybeSingle();
        if (u?.requested_by) { try { await pushTo({ names: [u.requested_by] }, { title: `🔓 ${code} unblocked`, body: `${sess.name} unblocked it. The folder is valid for 6 more months.`, url: '/platform.html#site=' + encodeURIComponent(code), tag: 'unblock-' + key }); } catch {} }
      }
      cache.clear();
      return NextResponse.json({ ok: true });
    } catch (e: any) { return NextResponse.json({ ok: false, error: e?.message || 'Failed' }, { status: 400 }); }
  }
  if (body.action === 'setTarget') {
    if (sess.role !== 'ppt') return NextResponse.json({ ok: false, error: 'Only the PPT team can set target dates' }, { status: 403 });
    try {
      const at = body.date ? Date.parse(String(body.date) + 'T00:00:00+05:30') : null;
      if (body.date && !Number.isFinite(at)) throw new Error('That date does not look right.');
      const n = await setTargets(Array.isArray(body.keys) ? body.keys : [], at as number | null, sess.name);
      cache.clear();
      return NextResponse.json({ ok: true, n });
    } catch (e: any) { return NextResponse.json({ ok: false, error: e?.message || 'Failed' }, { status: 400 }); }
  }
  try {
    const d = await cached(String(body.zone || 'all'), String(body.kind || 'all'));
    return NextResponse.json({ ...d, role: sess.role }, { headers: { 'cache-control': 'no-store' } });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'Failed' }, { status: 500 });
  }
}
