import { NextRequest, NextResponse } from 'next/server';
import { APP_COOKIE, sb, verifySession } from '@/lib/core';

/**
 * The IP scheme saved on the platform (🌐 IP Scheme) for one RO code, so Clearance, Material Reconciliation
 * and the Material Balance Sheet use the same IPs automatically.  GET /api/ipscheme?ro=ASF034
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const s = verifySession(req.cookies.get(APP_COOKIE)?.value);
  if (!s) return NextResponse.json({ ok: false, error: 'Please sign in again.' }, { status: 401 });
  const ro = String(req.nextUrl.searchParams.get('ro') || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!ro) return NextResponse.json({ ok: false, error: 'RO code is required' }, { status: 400 });
  const db = sb();
  const [a, b] = await Promise.all([
    db.from('sites').select('code,ip_scheme,updated_at').ilike('code', ro),
    db.from('prj_sites').select('code,ip_scheme,updated_at').ilike('code', ro),
  ]);
  const all = [...(a.data || []), ...(b.data || [])].filter((r: any) => r.ip_scheme && Array.isArray(r.ip_scheme.rows));
  all.sort((x: any, y: any) => (Number(y.ip_scheme.at) || 0) - (Number(x.ip_scheme.at) || 0));
  const sc: any = all[0]?.ip_scheme;
  const ok = (v: any) => /^\d{1,3}(\.\d{1,3}){3}$/.test(String(v || '').trim());
  const rows = sc ? sc.rows.filter((r: any) => ok(r.ip)).map((r: any) => ({
    name: String(r.name || ''), net: r.net === 'cctv' ? 'cctv' : 'main', ip: String(r.ip).trim(),
    gw: ok(r.gw) ? String(r.gw).trim() : ok(sc[r.net === 'cctv' ? 'cctv' : 'main']?.gw) ? String(sc[r.net === 'cctv' ? 'cctv' : 'main'].gw).trim() : '',
    mask: ok(r.mask) ? String(r.mask).trim() : ok(sc[r.net === 'cctv' ? 'cctv' : 'main']?.mask) ? String(sc[r.net === 'cctv' ? 'cctv' : 'main'].mask).trim() : '', port: String(r.port || ''),
    make: String(r.make || ''), model: String(r.model || ''), sn: String(r.sn || ''),
  })) : [];
  return NextResponse.json({ ok: true, ro, rows, by: sc?.by || '', at: Number(sc?.at) || 0, main: sc?.main || null, cctv: sc?.cctv || null },
    { headers: { 'cache-control': 'no-store' } });
}
