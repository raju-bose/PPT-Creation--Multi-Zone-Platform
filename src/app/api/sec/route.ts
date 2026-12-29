import { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { APP_COOKIE, sb, verifySession } from '@/lib/core';
const json = (d: any, status = 200) => NextResponse.json(d, { status, headers: { 'cache-control': 'no-store' } });
import { PROBE_RE, secLog } from '@/lib/security';

export const dynamic = 'force-dynamic';

async function isOwner(req: NextRequest) {
  const s = verifySession(req.cookies.get(APP_COOKIE)?.value);
  if (!s) return null;
  const { data } = await sb().from('app_users').select('is_owner,active').ilike('login_id', String(s.name || '')).maybeSingle();
  return data && (data as any).is_owner && (data as any).active !== false ? s : null;
}

/** Every page that does not exist ends here (fallback rewrite): probes for code / secrets are recorded, all get a plain 404. */
export async function GET(req: NextRequest) {
  const p = String(req.nextUrl.searchParams.get('p') || '').slice(0, 300);
  if (p && PROBE_RE.test(p)) {
    const s = verifySession(req.cookies.get(APP_COOKIE)?.value);
    await secLog(req, 'probe', 'Asked for ' + p, s?.name || '', s?.role || '');
  }
  return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
}

/** Admins only: the alarm list (bell), the unseen count, and "mark as seen". */
export async function POST(req: NextRequest) {
  const s = await isOwner(req);
  if (!s) return json({ ok: false, error: 'Only an Admin can see security alerts.' }, 403);
  let b: any = {};
  try { b = JSON.parse((await req.text()) || '{}'); } catch {}
  const db = sb();
  if (b.action === 'count') {
    const { count } = await db.from('security_events').select('id', { count: 'exact', head: true }).eq('seen', false);
    return json({ ok: true, unseen: count || 0 });
  }
  if (b.action === 'seen') {
    await db.from('security_events').update({ seen: true }).eq('seen', false);
    return json({ ok: true });
  }
  const { data, error } = await db.from('security_events').select('*').order('last_at', { ascending: false }).limit(200);
  if (error) return json({ ok: false, error: error.message }, 500);
  return json({ ok: true, events: data || [] });
}
