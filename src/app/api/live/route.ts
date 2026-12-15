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
let LAST: { at: number; data: any } = { at: 0, data: null };
/** who worked last on each tool (newest 3 per tool), cached for 30 s */
async function lastWork(db: any, now: number) {
  if (LAST.data && now - LAST.at < 30000) return LAST.data;
  const rows = async (table: string, by: string, at: string, ro: string) => {
    const { data } = await db.from(table).select(`${ro},${by},${at}`).not(by, 'is', null).neq(by, '').order(at, { ascending: false }).limit(3);
    return (data || []).map((r: any) => ({ name: r[by], ro: r[ro] || '', at: Number(r[at]) || 0 }));
  };
  const photos = async (table: string, sites: string) => {
    const { data } = await db.from(table).select('site_id,uploaded_by,uploaded_at').order('uploaded_at', { ascending: false }).limit(60);
    const ids = [...new Set((data || []).map((r: any) => r.site_id))];
    const { data: st } = ids.length ? await db.from(sites).select('id,code').in('id', ids) : { data: [] };
    const code: Record<string, string> = {};
    (st || []).forEach((x: any) => (code[x.id] = x.code));
    const seen = new Set<string>(), out: any[] = [];
    for (const r of data || []) {
      const x = { name: r.uploaded_by || '', ro: code[r.site_id] || '', at: Number(r.uploaded_at) || 0 };
      if (!x.name || seen.has(x.name + '|' + x.ro)) continue;
      seen.add(x.name + '|' + x.ro); out.push(x); if (out.length >= 3) break;
    }
    return out;
  };
  const [nro, projects, clearance, materials, reco] = await Promise.all([
    photos('photos', 'sites'),
    photos('prj_photos', 'prj_sites'),
    rows('clr_sites', 'updated_by', 'updated_at', 'ro'),
    rows('mat_sites', 'updated_by', 'updated_at', 'ro'),
    rows('reco_sheets', 'updated_by', 'updated_at', 'ro'),
  ]);
  LAST = { at: now, data: { nro, projects, clearance, materials, reco } };
  return LAST.data;
}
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
    let last = null;
    try { last = await lastWork(db, now); } catch {}
    return json({ ok: true, me: s.name, admin: s.role === 'ppt', now, users: data || [], last });
  } catch (e: any) {
    return json({ ok: false, error: e && e.message ? e.message : String(e) }, 500);
  }
}
