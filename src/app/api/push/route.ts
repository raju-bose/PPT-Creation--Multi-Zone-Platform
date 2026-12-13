import { NextRequest, NextResponse } from 'next/server';
import { APP_COOKIE, sb, verifySession } from '@/lib/core';
import { vapid } from '@/lib/push';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Turn phone alerts on or off for the signed-in user. */
export async function POST(req: NextRequest) {
  const sess = verifySession(req.cookies.get(APP_COOKIE)?.value);
  if (!sess) return NextResponse.json({ ok: false, error: 'Please sign in' }, { status: 401 });
  let body: any = {};
  try { body = await req.json(); } catch {}
  try {
    if (body.action === 'key') return NextResponse.json({ ok: true, key: (await vapid()).publicKey });
    const sub = body.sub, endpoint = String(sub?.endpoint || '');
    if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000) throw new Error('Bad subscription');
    if (body.action === 'off') { await sb().from('push_subs').delete().eq('endpoint', endpoint); return NextResponse.json({ ok: true }); }
    if (!sub?.keys?.p256dh || !sub?.keys?.auth) throw new Error('Bad subscription');
    const { error } = await sb().from('push_subs').upsert({ endpoint, sub: { endpoint, keys: { p256dh: String(sub.keys.p256dh), auth: String(sub.keys.auth) } }, user_name: String(sess.name || ''), role: String(sess.role || '') }, { onConflict: 'endpoint' });
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'Failed' }, { status: 400 });
  }
}
