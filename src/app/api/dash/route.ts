import { NextRequest, NextResponse } from 'next/server';
import { APP_COOKIE, verifySession } from '@/lib/core';
import { dashboard } from '@/lib/dash';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Dashboard data for every platform page. Any signed-in user; engineers see the same counts as the team. */
export async function POST(req: NextRequest) {
  const sess = verifySession(req.cookies.get(APP_COOKIE)?.value);
  if (!sess) return NextResponse.json({ ok: false, error: 'Please sign in' }, { status: 401 });
  let body: any = {};
  try { body = await req.json(); } catch {}
  try {
    return NextResponse.json(await dashboard({ zone: String(body.zone || 'all'), kind: String(body.kind || 'all') }), { headers: { 'cache-control': 'no-store' } });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'Failed' }, { status: 500 });
  }
}
