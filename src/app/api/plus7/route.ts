import { withActivity } from '@/lib/activity';
import { NextRequest, NextResponse } from 'next/server';
import { APP_COOKIE, verifySession } from '@/lib/core';
import { aiReview, attendance, attendanceXlsx, billing, driveBackup, driveReady, feedbackSummary, setMin, stockList, stockMove, stockXlsx } from '@/lib/plus7';

/** Spare parts, billing sheet, attendance, AI site check, client feedback, Drive backup. */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;
const json = (d: any, s = 200) => NextResponse.json(d, { status: s, headers: { 'cache-control': 'no-store' } });

async function handlePOST(req: NextRequest) {
  const s = verifySession(req.cookies.get(APP_COOKIE)?.value);
  if (!s) return json({ ok: false, error: 'Please sign in' }, 401);
  let b: any = {};
  try { b = await req.json(); } catch {}
  const ppt = s.role === 'ppt', mgr = ppt || s.role === 'viewer';
  const deny = (w: string) => json({ ok: false, error: 'Only the PPT team' + (w ? ' ' + w : '') + ' can do this.' }, 403);
  try {
    switch (b.action) {
      case 'stock': return json({ ok: true, me: s.name, role: s.role, ...(await stockList(mgr ? (b.name ? String(b.name) : undefined) : s.name)) });
      case 'stockMove': {
        // engineers record what they received or gave back; the PPT team can do it for anyone
        const name = ppt && b.name ? String(b.name) : s.name;
        await stockMove(name, String(b.item || ''), Math.round(Number(b.qty)), String(b.reason || ''), s.name);
        return json({ ok: true, ...(await stockList(mgr && !b.mine ? undefined : name)) });
      }
      case 'stockMin': if (!ppt) return deny(''); await setMin(String(b.item || ''), Number(b.min)); return json({ ok: true });
      case 'stockXlsx': if (!mgr) return deny('and managers'); return json({ ok: true, file: (await stockXlsx()).toString('base64') });
      case 'billing': { if (!mgr) return deny('and managers'); const r = await billing(b.month); return json({ ok: true, label: r.label, key: r.key, count: r.count, file: r.buf.toString('base64') }); }
      case 'attendanceXlsx': { if (!mgr) return deny('and managers'); const r = await attendanceXlsx(b.month); return json({ ok: true, label: r.label, key: r.key, file: r.buf.toString('base64') }); }
      case 'myDay': {
        const t = Date.now(), d0 = t - ((t + 5.5 * 3600000) % 86400000);
        const all = await attendance(d0 - 6 * 86400000, d0 + 86400000);
        return json({ ok: true, days: mgr && !b.mine ? all : all.filter((d) => d.name.toLowerCase() === String(s.name).toLowerCase()) });
      }
      case 'aiReview': return json({ ok: true, ...(await aiReview(b.scope === 'prj' ? 'prj' : 'nro', String(b.siteId || ''))) });
      case 'feedback': if (!mgr) return deny('and managers'); return json({ ok: true, ...(await feedbackSummary()) });
      case 'backupNow': if (!ppt) return deny(''); return json({ ok: true, ready: driveReady(), ...(await driveBackup()) });
      case 'backupState': return json({ ok: true, ready: driveReady() });
      default: return json({ ok: false, error: 'Unknown action' }, 400);
    }
  } catch (e: any) { return json({ ok: false, error: e?.message || 'Server error' }, 400); }
}

/** Every change made here is written to the activity log (see /activity). */
export async function POST(req: NextRequest) {
  let body: any = {};
  try { body = JSON.parse((await req.clone().text()) || '{}'); } catch {}
  return withActivity(req, 'plus7', body, () => handlePOST(req));
}
