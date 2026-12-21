import { NextRequest, NextResponse } from 'next/server';
import { APP_COOKIE, sb, verifySession } from '@/lib/core';
import { TOOL_NAMES } from '@/lib/activity';

/** Activity log for admins (PPT team): every change on the platform plus sign-ins, newest first, with filters. */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (d: any, status = 200) => NextResponse.json(d, { status });
const clean = (v: unknown, n = 60) => String(v == null ? '' : v).replace(/[%,()]/g, ' ').trim().slice(0, n);

export async function POST(req: NextRequest) {
  const s = verifySession(req.cookies.get(APP_COOKIE)?.value);
  if (!s) return json({ ok: false, error: 'Please sign in again.' }, 401);
  if (s.role !== 'ppt') return json({ ok: false, error: 'Only the PPT team (admin) can see the activity log.' }, 403);
  let b: any = {};
  try { b = JSON.parse((await req.text()) || '{}'); } catch {}
  const from = Number(b.from) || Date.now() - 7 * 864e5, to = Number(b.to) || Date.now() + 60000;
  const who = clean(b.name), ro = clean(b.ro, 20).toUpperCase(), tool = clean(b.tool, 20), q = clean(b.q);
  const db = sb();
  try {
    let rows: any[] = [];
    if (tool !== 'login') {
      let a = db.from('activity_log').select('at,name,role,tool,action,label,ro,site,detail,ip,device').gte('at', from).lte('at', to).order('at', { ascending: false }).limit(2000);
      if (who) a = a.ilike('name', '%' + who + '%');
      if (ro) a = a.ilike('ro', '%' + ro + '%');
      if (tool) a = a.eq('tool', tool);
      if (b.deletes) a = a.ilike('label', '%deleted%');
      if (q) a = a.or(`label.ilike.%${q}%,site.ilike.%${q}%,detail.ilike.%${q}%`);
      const { data, error } = await a;
      if (error) throw new Error(error.message);
      rows = (data || []).map((r: any) => ({ ...r, toolName: TOOL_NAMES[r.tool] || r.tool }));
    }
    if ((!tool || tool === 'login') && !ro && !b.deletes) {
      let l = db.from('access_log').select('at,login_id,role,action,detail,ip,device').gte('at', from).lte('at', to).order('at', { ascending: false }).limit(1000);
      if (who) l = l.ilike('login_id', '%' + who + '%');
      if (q) l = l.or(`action.ilike.%${q}%,detail.ilike.%${q}%`);
      const { data } = await l;
      for (const r of data || []) rows.push({ at: Number(r.at), name: r.login_id, role: r.role, tool: 'login', toolName: 'Sign-in / account', action: r.action, label: String(r.action || '').replace(/_/g, ' '), ro: '', site: '', detail: r.detail || '', ip: r.ip || '', device: r.device || '' });
    }
    rows.sort((x, y) => Number(y.at) - Number(x.at));
    // sign-in sessions: start, last active, duration, online now
    let sq = db.from('user_sessions').select('login_id,role,start_at,last_at,ended,device,ip,page').lte('start_at', to).gte('last_at', from).order('start_at', { ascending: false }).limit(1000);
    if (who) sq = sq.ilike('login_id', '%' + who + '%');
    const { data: ss } = await sq;
    const now = Date.now();
    const sessions = (ss || []).map((r: any) => {
      const start = Number(r.start_at), lastAt = Number(r.last_at);
      return { name: r.login_id, role: r.role, start, last: lastAt, mins: Math.max(1, Math.round((lastAt - start) / 60000)), online: !r.ended && now - lastAt < 5 * 60000, signedOut: !!r.ended, device: r.device, ip: r.ip, page: r.page };
    });
    return json({ ok: true, rows: rows.slice(0, 3000), tools: TOOL_NAMES, sessions });
  } catch (e: any) {
    return json({ ok: false, error: e && e.message ? e.message : String(e) }, 500);
  }
}
