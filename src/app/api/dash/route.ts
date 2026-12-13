import { NextRequest, NextResponse } from 'next/server';
import { APP_COOKIE, verifySession } from '@/lib/core';
import { dashboard } from '@/lib/dash';
import { setTargets } from '@/lib/plus4';
import { sb } from '@/lib/core';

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
