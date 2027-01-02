import { NextRequest, NextResponse } from 'next/server';
import { APP_COOKIE, sb, verifySession } from '@/lib/core';

/** Site Certification (/site-cert): built into the platform, open only to the PPT team (role ppt) and admins (is_owner).
 *  Uses the platform sign-in. GET ?check=1 -> {ok} for the top-bar link; plain GET opens the page (or home).
 *  POST {fn, args}: the same functions the old stand-alone app had (sc_me, sc_list, sc_save, ...). Tables sc_*. */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const STATUS = ['Fully Executed', 'Partially Executed', 'In Progress', 'Not Started'];
const REGIONS = ['East', 'North'];
const COLS = 'id,region,site_code,site_name,scope,business_type,site_engineer,network,cai_visit,it_clearance,status,missing,faulty,pending,visits,man_days,extra_man_days,updated_by,updated_at';

async function who(req: NextRequest) {
  const s = verifySession(req.cookies.get(APP_COOKIE)?.value);
  if (!s) return null;
  const name = String(s.name || '');
  if (s.role === 'ppt') return { name };
  const { data: me } = await sb().from('app_users').select('is_owner,active').ilike('login_id', name).maybeSingle();
  return me && (me as any).is_owner && (me as any).active !== false ? { name } : null;
}
const json = (d: any, status = 200) => NextResponse.json(d, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (message: string) => json({ code: 'P0001', message }, 400);
const txt = (v: any, max: number) => String(v ?? '').trim().slice(0, max);
const num = (v: any) => { const n = Number(v); if (!isFinite(n) || n < 0 || n > 9999) throw new Error('Visits and man days must be between 0 and 9999.'); return n; };

export async function GET(req: NextRequest) {
  const u = await who(req).catch(() => null);
  if (req.nextUrl.searchParams.get('check')) return json({ ok: !!u });
  return NextResponse.redirect(new URL(u ? '/site-cert/' : '/', req.url), 302);
}

export async function POST(req: NextRequest) {
  const u = await who(req).catch(() => null);
  if (!u) return json({ message: 'SESSION_EXPIRED' }, 401);
  let body: any = {};
  try { body = JSON.parse((await req.text()) || '{}'); } catch { return fail('Bad request'); }
  const a = body.args || {}, db = sb();
  try {
    switch (body.fn) {
      case 'sc_me': return json({ name: u.name, role: 'admin', region: 'Both', must_change: false });
      case 'sc_list': { const { data, error } = await db.from('sc_certifications').select(COLS).order('updated_at', { ascending: false }); if (error) throw error; return json(data || []); }
      case 'sc_engineers': { const { data } = await db.from('sc_engineers').select('name').order('name'); return json((data || []).map((r: any) => r.name)); }
      case 'sc_engineers_save': {
        const names = [...new Set((Array.isArray(a.p) ? a.p : []).map((n: any) => txt(n, 80)).filter(Boolean))] as string[];
        await db.from('sc_engineers').delete().neq('name', '\u0000');
        if (names.length) { const { error } = await db.from('sc_engineers').insert(names.map(name => ({ name }))); if (error) throw error; }
        return json(names.sort());
      }
      case 'sc_dprs': { const { data, error } = await db.from('sc_dprs').select('id,cert_id,dpr_date,file_name,uploaded_by').order('dpr_date', { ascending: false }); if (error) throw error; return json(data || []); }
      case 'sc_dpr_add': {
        const data = String(a.p_data || '');
        if (!a.p_cert || !/^\d{4}-\d{2}-\d{2}$/.test(String(a.p_date)) || !data) return fail('Choose the DPR date and file.');
        if (data.length > 7_100_000) return fail('The file must be 5 MB or smaller.');
        const { error } = await db.from('sc_dprs').insert({ cert_id: a.p_cert, dpr_date: a.p_date, file_name: txt(a.p_name, 200) || 'DPR', data, uploaded_by: u.name });
        if (error) throw error; return json(true);
      }
      case 'sc_dpr_get': { const { data } = await db.from('sc_dprs').select('file_name,data').eq('id', a.p_id).maybeSingle(); if (!data) return fail('This DPR no longer exists.'); return json(data); }
      case 'sc_dpr_delete': { await db.from('sc_dprs').delete().eq('id', a.p_id); return json(true); }
      case 'sc_delete': { await db.from('sc_certifications').delete().eq('id', a.p_id); return json(true); }
      case 'sc_save': {
        const p = a.p || {};
        const row: any = {
          region: txt(p.region, 10), site_code: txt(p.site_code, 40).toUpperCase(), site_name: txt(p.site_name, 200), scope: txt(p.scope, 80),
          business_type: txt(p.business_type, 40), site_engineer: txt(p.site_engineer, 200), network: txt(p.network, 40),
          cai_visit: /^\d{4}-\d{2}-\d{2}$/.test(String(p.cai_visit || '')) ? p.cai_visit : null, it_clearance: txt(p.it_clearance, 40), status: txt(p.status, 40),
          missing: txt(p.missing, 1000) || 'Nil', faulty: txt(p.faulty, 1000) || 'Nil', pending: txt(p.pending, 1000) || 'Nil',
          visits: num(p.visits), man_days: num(p.man_days), extra_man_days: num(p.extra_man_days), updated_by: u.name, updated_at: new Date().toISOString(),
        };
        if (!REGIONS.includes(row.region)) return fail('Select the region.');
        if (!STATUS.includes(row.status)) return fail('Select the execution status.');
        if (!row.site_code || !row.site_name || !row.scope) return fail('Enter the site code, site name and scope.');
        let q;
        if (p.id) {
          const { data: cur } = await db.from('sc_certifications').select('updated_at').eq('id', p.id).maybeSingle();
          if (!cur) return fail('This certification was deleted.');
          if (p.updated_at && new Date((cur as any).updated_at).getTime() !== new Date(p.updated_at).getTime()) return fail('Someone else changed this certification. Close it and open it again.');
          q = db.from('sc_certifications').update(row).eq('id', p.id);
        } else q = db.from('sc_certifications').insert(row);
        const { data, error } = await q.select(COLS).single();
        if (error) return fail((error as any).code === '23505' ? 'A certification for this site code and scope already exists in this region.' : 'Could not save.');
        return json(data);
      }
      case 'sc_users': return json([]);
      case 'sc_logout': return json(true);
      default: return fail('Not available here. Sign-in and logins are managed by the PPT platform.');
    }
  } catch (e: any) { return fail(e?.message && /^[A-Z]/.test(e.message) && e.message.length < 120 ? e.message : 'Could not complete this.'); }
}
