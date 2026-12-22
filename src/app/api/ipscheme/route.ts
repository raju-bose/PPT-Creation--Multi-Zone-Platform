import { NextRequest, NextResponse } from 'next/server';
import { APP_COOKIE, sb, verifySession } from '@/lib/core';
import { siteExcel, applySiteExcel, fetchAllSites } from '@/lib/site-excel';

/**
 * The IP scheme saved on the platform (🌐 IP Scheme) for one RO code, so Clearance, Material Reconciliation
 * and the Material Balance Sheet use the same IPs automatically.  GET /api/ipscheme?ro=ASF034
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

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
  // serial numbers / IPs from Excel files uploaded in the site's subfolders: used when nothing was entered from the start
  let xl: any = { rows: [], files: [], gw: '', cctvGw: '' };
  try { xl = await siteExcel(ro); } catch { /* ignore */ }
  const fromExcel = !rows.length && xl.rows.some((r: any) => r.ip);
  const outRows = fromExcel ? xl.rows.filter((r: any) => r.ip).map((r: any) => ({ name: r.name, net: r.net, ip: r.ip, gw: r.gw || (r.net === 'cctv' ? xl.cctvGw : xl.gw) || '', mask: r.mask || '', port: '', make: r.make, model: r.model, sn: r.sn })) : rows;
  return NextResponse.json({ ok: true, ro, rows: outRows, source: fromExcel ? 'excel' : sc ? 'scheme' : '', excel: { files: xl.files, rows: xl.rows }, by: fromExcel ? 'Excel: ' + xl.files.join(', ') : sc?.by || '', at: Number(sc?.at) || 0, main: sc?.main || null, cctv: sc?.cctv || null },
    { headers: { 'cache-control': 'no-store' } });
}

/** POST /api/ipscheme {ro}: fetch serial no. / IP from the site's subfolder Excel into the IP scheme and Material Reconciliation. */
export async function POST(req: NextRequest) {
  const s = verifySession(req.cookies.get(APP_COOKIE)?.value);
  if (!s) return NextResponse.json({ ok: false, error: 'Please sign in again.' }, { status: 401 });
  if (s.role === 'viewer') return NextResponse.json({ ok: false, error: 'This login is view only.' }, { status: 403 });
  let b: any = {}; try { b = await req.json(); } catch { /* empty */ }
  if (b.all) {
    if (s.role !== 'ppt') return NextResponse.json({ ok: false, error: 'Only admins can fetch for all sites.' }, { status: 403 });
    const out = await fetchAllSites(s.name);
    console.log('[excel-fetch] all', s.name, JSON.stringify(out.totals));
    return NextResponse.json({ ok: true, ...out });
  }
  const ro = String(b.ro || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!ro) return NextResponse.json({ ok: false, error: 'RO code is required' }, { status: 400 });
  try { const r = await applySiteExcel(ro, s.name); console.log('[excel-fetch]', ro, s.name, JSON.stringify({ files: r.files, rows: r.excelRows, ip: r.ip, mat: r.mat })); return NextResponse.json({ ok: true, ro, ...r }); }
  catch (e: any) { console.error('[excel-fetch] failed', ro, e); return NextResponse.json({ ok: false, error: e?.message || String(e) }, { status: 500 }); }
}
