import { NextRequest, NextResponse } from 'next/server';
import { APP_COOKIE, sb, verifySession } from '@/lib/core';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Every saved Hindi translation in one go, so the Hindi screen appears at once instead of piece by piece. */
export async function GET(req: NextRequest) {
  if (!verifySession(req.cookies.get(APP_COOKIE)?.value)) return NextResponse.json({ ok: false }, { status: 401 });
  const map: Record<string, string> = {};
  for (let from = 0; from < 20000; from += 1000) {
    const { data, error } = await sb().from('ui_i18n').select('src,txt').eq('lang', 'hi').range(from, from + 999);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    (data || []).forEach((r: any) => { if (r.txt) map[r.src] = r.txt; });
    if (!data || data.length < 1000) break;
  }
  return NextResponse.json({ ok: true, map }, { headers: { 'cache-control': 'private, max-age=300' } });
}
