import { NextRequest, NextResponse } from 'next/server';
import { APP_COOKIE, nowMs, sb, verifySession } from '@/lib/core';

/** Material Reconciliation (/materials): site folders in table mat_sites, shared by everyone signed in. */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const json = (data: any, status = 200) => NextResponse.json(data, { status });
const roOf = (v: unknown) => String(v == null ? '' : v).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20);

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
  try {
    switch (String(body.action || '')) {
      case 'list': {
        const { data, error } = await db.from('mat_sites').select('*').order('ro');
        if (error) throw new Error(error.message);
        return json({ ok: true, user: s.name, sites: (data || []).map((r: any) => ({ ...r.data, ro: r.ro, updatedBy: r.updated_by, updatedAt: Number(r.updated_at) || 0 })) });
      }
      case 'save': {
        const site = body.site || {};
        const ro = roOf(site.ro);
        if (!ro) throw new Error('RO code missing.');
        const items = Array.isArray(site.items) ? site.items.slice(0, 500) : [];
        const data = { ...site, ro, items };
        if (JSON.stringify(data).length > 500000) throw new Error('This site sheet is too large.');
        const { error } = await db.from('mat_sites').upsert({ ro, data, updated_by: s.name, updated_at: nowMs() }, { onConflict: 'ro' });
        if (error) throw new Error(error.message);
        return json({ ok: true, updatedBy: s.name, updatedAt: nowMs() });
      }
      case 'delete': {
        const ro = roOf(body.ro);
        const { error } = await db.from('mat_sites').delete().eq('ro', ro);
        if (error) throw new Error(error.message);
        return json({ ok: true });
      }
      default:
        return json({ ok: false, error: 'Unknown action' }, 400);
    }
  } catch (e: any) {
    return json({ ok: false, error: e?.message || 'Error' }, 500);
  }
}
