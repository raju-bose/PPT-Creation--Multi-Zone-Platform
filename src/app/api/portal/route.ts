import { withActivity } from '@/lib/activity';
import { NextRequest, NextResponse } from 'next/server';
import { APP_COOKIE, baseUrl, nowMs, sb, verifySession } from '@/lib/core';
import { checkPortal, portalToken, signoffUrl } from '@/lib/signlink';
import { portalView } from '@/lib/plus5';

/**
 * Client portal (/portal): one link per client showing all their sites – progress, the latest PPT / PDF,
 * sign-off status and a sign-off link for each finished site. No login; the PPT team makes and switches off links.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (d: any, s = 200) => NextResponse.json(d, { status: s, headers: { 'cache-control': 'no-store' } });

async function handlePOST(req: NextRequest) {
  let body: any = {};
  try { body = await req.json(); } catch { /* empty */ }
  try {
    if (body.action === 'view') {
      const id = checkPortal(String(body.t || ''));
      const v = id ? await portalView(id) : null;
      if (!v) return json({ ok: false, error: 'This link is not valid any more. Please ask the PPT team for a new one.' }, 403);
      const base = baseUrl(req);
      return json({ ok: true, ...v, sites: v.sites.map((s: any) => ({ ...s, signUrl: s.doc ? signoffUrl(s.id, base) : '' })) });
    }
    const s = verifySession(req.cookies.get(APP_COOKIE)?.value);
    if (!s || s.role !== 'ppt') return json({ ok: false, error: 'Only the PPT team can manage client portals.' }, 403);
    const db = sb();
    switch (body.action) {
      case 'list': {
        const { data } = await db.from('client_portals').select('id,name,site_ids,created_by,created_at,active').order('created_at', { ascending: false }).limit(200);
        const base = baseUrl(req);
        return json({ ok: true, portals: (data || []).map((p: any) => ({ ...p, sites: (p.site_ids || []).length, url: base + '/portal#t=' + portalToken(p.id) })) });
      }
      case 'save': {
        const name = String(body.name || '').trim().slice(0, 80);
        if (name.length < 2) throw new Error('Please give the client a name.');
        const ids = (Array.isArray(body.siteIds) ? body.siteIds : []).map(String).filter((x: string) => /^[0-9a-f-]{36}$/.test(x)).slice(0, 2000);
        if (!ids.length) throw new Error('Choose at least one site.');
        const row: any = { name, site_ids: ids };
        const q = body.id ? db.from('client_portals').update(row).eq('id', String(body.id)).select('id').single()
          : db.from('client_portals').insert({ ...row, created_by: s.name, created_at: nowMs() }).select('id').single();
        const { data, error } = await q;
        if (error) throw new Error(error.message);
        return json({ ok: true, id: data.id, url: baseUrl(req) + '/portal#t=' + portalToken(data.id) });
      }
      case 'active': {
        const { error } = await db.from('client_portals').update({ active: !!body.active }).eq('id', String(body.id || ''));
        if (error) throw new Error(error.message);
        return json({ ok: true });
      }
      default: return json({ ok: false, error: 'Unknown action' }, 400);
    }
  } catch (e: any) {
    return json({ ok: false, error: e?.message || 'Server error' }, 400);
  }
}

/** Every change made here is written to the activity log (see /activity). */
export async function POST(req: NextRequest) {
  let body: any = {};
  try { body = JSON.parse((await req.clone().text()) || '{}'); } catch {}
  return withActivity(req, 'portal', body, () => handlePOST(req));
}
