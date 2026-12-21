import { NextRequest, NextResponse } from 'next/server';
import { APP_COOKIE, sb, verifySession } from '@/lib/core';

/** Training data for the scikit-learn cable models (Material Evaluation, /mateval).
 *  save: one confirmed site (features + actual cable metres used), one row per RO.  list: every saved site. */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (d: any, status = 200) => NextResponse.json(d, { status });
const n = (v: any, max = 100000) => { const x = Number(v); return Number.isFinite(x) && x >= 0 && x <= max ? x : null; };

export async function POST(req: NextRequest) {
  const s = verifySession(req.cookies.get(APP_COOKIE)?.value);
  if (!s) return json({ ok: false, error: 'Please sign in again.' }, 401);
  let b: any = {};
  try { b = JSON.parse((await req.text()) || '{}'); } catch {}
  const db = sb();
  try {
    if (b.action === 'save') {
      const ro = String(b.ro || '').trim().toUpperCase().slice(0, 40);
      if (!ro || ro === 'SITE') return json({ ok: false, error: 'Enter the RO code first.' }, 400);
      const x = b.x || {}, y = b.y || {};
      const row = {
        ro, size_m: n(x.size, 5000) ?? 0, tanks: n(x.tanks, 50) ?? 0, dus: n(x.dus, 50) ?? 0, cams: n(x.cams, 200) ?? 0,
        indoor: n(x.indoor, 200) ?? 0, totem: x.totem ? 1 : 0,
        signal_m: n(y.signal), braided_m: n(y.braided), cat6_m: n(y.cat6), saved_by: s.name, saved_at: Date.now(),
      };
      if (row.signal_m == null && row.braided_m == null && row.cat6_m == null) return json({ ok: false, error: 'Enter at least one actual cable length.' }, 400);
      const { error } = await db.from('ml_cable_samples').upsert(row, { onConflict: 'ro' });
      if (error) throw new Error(error.message);
    }
    const { data, error } = await db.from('ml_cable_samples').select('ro,size_m,tanks,dus,cams,indoor,totem,signal_m,braided_m,cat6_m,saved_by,saved_at').order('saved_at');
    if (error) throw new Error(error.message);
    return json({ ok: true, samples: data || [] });
  } catch (e: any) { return json({ ok: false, error: e?.message || 'Something went wrong' }, 500); }
}
