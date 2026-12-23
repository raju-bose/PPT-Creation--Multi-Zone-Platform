import { NextRequest, NextResponse } from 'next/server';
import { APP_COOKIE, sb, verifySession, hashPassword, newPassword } from '@/lib/core';

/** Users & passwords: owners only (Raju Bose, Vinay Limaye, Avinash). Lists every login and resets passwords.
 *  Passwords are stored only as one-way scrypt hashes, so an existing password can never be shown: only a new one, once. */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (d: any, status = 200) => NextResponse.json(d, { status });
const ROLE: Record<string, string> = { ppt: 'PPT Team', uploader: 'Engineer', viewer: 'View only' };

export async function POST(req: NextRequest) {
  const s = verifySession(req.cookies.get(APP_COOKIE)?.value);
  if (!s) return json({ ok: false, error: 'Please sign in again.' }, 401);
  // owner from the database too, so a sign-in made before the owner flag was set still gets the tab
  let owner = !!s.owner;
  if (!owner) { const { data: me } = await sb().from('app_users').select('is_owner,role,active').ilike('login_id', String(s.name || '')).maybeSingle(); owner = !!(me && (me as any).is_owner && (me as any).active !== false); }
  if (!owner) return json({ ok: false, error: 'Only the owners (Raju Bose, Vinay Limaye, Avinash) can open Users & passwords.' }, 403);
  let b: any = {};
  try { b = JSON.parse((await req.text()) || '{}'); } catch {}
  if (b.ping) return json({ ok: true });
  const db = sb();
  try {
    const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim(), dev = (req.headers.get('user-agent') || '').slice(0, 120);
    if (b.action === 'reset') {
      const login = String(b.login || '');
      const pw = b.password ? String(b.password) : newPassword();
      if (pw.length < 8) return json({ ok: false, error: 'The new password needs at least 8 characters.' }, 400);
      const { data: u } = await db.from('app_users').select('login_id').eq('login_id', login).maybeSingle();
      if (!u) return json({ ok: false, error: 'User not found.' }, 404);
      const { error } = await db.from('app_users').update({ pass_hash: hashPassword(pw), active: true }).eq('login_id', login);
      if (error) throw new Error(error.message);
      await db.from('activity_log').insert({ at: Date.now(), name: s.name, role: s.role, tool: 'login', action: 'resetPassword', label: 'Reset the password of ' + login, ro: '', site: '', detail: '', ip, device: dev });
      return json({ ok: true, login, password: pw });
    }
    if (b.action === 'role' || b.action === 'active') {
      const login = String(b.login || '');
      const { data: u } = await db.from('app_users').select('login_id,role,is_owner').eq('login_id', login).maybeSingle();
      if (!u) return json({ ok: false, error: 'User not found.' }, 404);
      if ((u as any).is_owner) return json({ ok: false, error: 'An owner account cannot be changed here.' }, 400);
      let upd: any, label: string;
      if (b.action === 'role') {
        const role = String(b.role || '');
        if (!ROLE[role]) return json({ ok: false, error: 'Unknown role.' }, 400);
        upd = { role }; label = 'Changed the access of ' + login + ' to ' + ROLE[role];
      } else { upd = { active: !!b.active }; label = (b.active ? 'Enabled' : 'Disabled') + ' the login of ' + login; }
      const { error } = await db.from('app_users').update(upd).eq('login_id', login);
      if (error) throw new Error(error.message);
      await db.from('activity_log').insert({ at: Date.now(), name: s.name, role: s.role, tool: 'login', action: b.action === 'role' ? 'changeRole' : 'setActive', label, ro: '', site: '', detail: '', ip, device: dev });
      return json({ ok: true });
    }
    if (b.action === 'history') {
      const login = String(b.login || '').replace(/[,()%*]/g, ''), from = Date.now() - 90 * 864e5;
      let q = db.from('access_log').select('at,login_id,role,action,detail,ip,device').in('action', ['login', 'login_failed', 'logout', 'password', 'user']).gte('at', from).order('at', { ascending: false }).limit(500);
      if (login) q = q.ilike('login_id', login);
      const { data: acc } = await q;
      let a = db.from('activity_log').select('at,name,action,label,ip,device').eq('tool', 'login').gte('at', from).order('at', { ascending: false }).limit(300);
      if (login) a = a.or(`name.ilike.${login},label.ilike.%${login}%`);
      const { data: adm } = await a;
      const rows = [...(acc || []).map((r: any) => ({ at: +r.at, who: r.login_id, what: String(r.action || '').replace(/_/g, ' '), detail: r.detail || '', ip: r.ip || '', device: r.device || '' })),
        ...(adm || []).map((r: any) => ({ at: +r.at, who: r.name, what: r.label || r.action, detail: '', ip: r.ip || '', device: r.device || '' }))].sort((x, y) => y.at - x.at).slice(0, 500);
      return json({ ok: true, rows });
    }
    const { data, error } = await db.from('app_users').select('login_id,display_name,role,is_owner,active,last_seen,created_at,aliases,email,phone,pass_hash').order('login_id');
    if (error) throw new Error(error.message);
    return json({ ok: true, me: s.name, users: (data || []).map((u: any) => ({
      login: u.login_id, name: u.display_name || u.login_id, role: u.is_owner ? 'Admin' : ROLE[u.role] || u.role, roleId: u.role, owner: !!u.is_owner, active: u.active !== false,
      lastSeen: Number(u.last_seen) || 0, aliases: u.aliases || [], email: u.email || '', phone: u.phone || '', hasPassword: !!u.pass_hash,
    })) });
  } catch (e: any) { return json({ ok: false, error: e?.message || 'Something went wrong' }, 500); }
}
