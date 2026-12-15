import { NextRequest, NextResponse } from 'next/server';
import { APP_COOKIE, nowMs, sb, verifySession } from '@/lib/core';

/**
 * Live status: who has which page open right now (NRO platform, PPT Projects, Clearance mail,
 * Material Balance Sheet, Material Reconciliation). Every open page sends a beat every 30 s;
 * someone counts as online for 90 s after their last beat.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ONLINE_MS = 90 * 1000;
const PAGES = ['nro', 'projects', 'clearance', 'materials', 'reco'];
const json = (data: any, status = 200) => NextResponse.json(data, { status });
const str = (v: unknown, max: number, re: RegExp) => String(v == null ? '' : v).replace(re, '').slice(0, max);

export async function POST(req: NextRequest) {
  const s = verifySession(req.cookies.get(APP_COOKIE)?.value);
  if (!s) return json({ ok: false, error: 'Please sign in again.' }, 401);
  let body: any = {};
  try {
    body = JSON.parse((await req.text()) || '{}');
  } catch {
    return json({ ok: false, error: 'Bad request' }, 400);
  }
  const db = sb();
  const now = nowMs();
  const tab = str(body.tab, 24, /[^A-Za-z0-9]/g);
  try {
    if (tab && body.action === 'leave') {
      await db.from('live_presence').delete().eq('name', s.name).eq('tab', tab);
      return json({ ok: true });
    }
    if (tab && body.action === 'beat') {
      const page = PAGES.includes(String(body.page)) ? String(body.page) : 'nro';
      const ro = str(body.ro, 20, /[^A-Za-z0-9_-]/g).toUpperCase();
      await db.from('live_presence').upsert({ name: s.name, tab, page, ro, role: s.role, at: now }, { onConflict: 'name,tab' });
    }
    const { data } = await db.from('live_presence').select('name,page,ro,role,at').gt('at', now - ONLINE_MS).order('at', { ascending: false });
    // old rows are cleared now and then
    if (Math.random() < 0.05) await db.from('live_presence').delete().lt('at', now - 24 * 3600 * 1000);
    return json({ ok: true, me: s.name, now, users: data || [] });
  } catch (e: any) {
    return json({ ok: false, error: e && e.message ? e.message : String(e) }, 500);
  }
}
