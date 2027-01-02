import { NextRequest, NextResponse } from 'next/server';
import { APP_COOKIE, sb, verifySession } from '@/lib/core';

/** Site Certification app (site-certification.vercel.app): only the PPT team and admins (is_owner) may open it from the platform.
 *  GET ?check=1 answers {ok} for the top-bar link; a plain GET sends allowed users on to the app, everyone else home. */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const APP_URL = 'https://site-certification.vercel.app/';

async function allowed(req: NextRequest) {
  const s = verifySession(req.cookies.get(APP_COOKIE)?.value);
  if (!s) return false;
  if (s.role === 'ppt') return true;
  const { data: me } = await sb().from('app_users').select('is_owner,active').ilike('login_id', String(s.name || '')).maybeSingle();
  return !!(me && (me as any).is_owner && (me as any).active !== false);
}

export async function GET(req: NextRequest) {
  const ok = await allowed(req).catch(() => false);
  if (req.nextUrl.searchParams.get('check')) return NextResponse.json({ ok }, { headers: { 'Cache-Control': 'no-store' } });
  return NextResponse.redirect(ok ? APP_URL : new URL('/', req.url), 302);
}
