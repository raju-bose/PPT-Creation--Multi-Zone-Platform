import { NextRequest, NextResponse } from 'next/server';
import { APP_COOKIE, verifySession } from '@/lib/core';
import { dashboard } from '@/lib/dash';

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
  try {
    return NextResponse.json(await cached(String(body.zone || 'all'), String(body.kind || 'all')), { headers: { 'cache-control': 'no-store' } });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'Failed' }, { status: 500 });
  }
}
