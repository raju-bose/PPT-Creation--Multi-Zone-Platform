import { NextRequest, NextResponse } from 'next/server';
import { APP_COOKIE, sb, verifySession, hashPassword, newPassword, loginKey } from '@/lib/core';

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
  // Admin is read from the database on every call, so a change takes effect at once (old sign-ins included)
  let owner = false;
  { const { data: me } = await sb().from('app_users').select('is_owner,role,active').ilike('login_id', String(s.name || '')).maybeSingle(); owner = !!(me && (me as any).is_owner && (me as any).active !== false); }
  if (!owner) return json({ ok: false, error: 'Only an Admin can open Login credentials.' }, 403);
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
    const log = (action: string, label: string, detail = '') => db.from('activity_log').insert({ at: Date.now(), name: s.name, role: s.role, tool: 'login', action, label, ro: '', site: '', detail, ip, device: dev });
    const clean = (v: any, n: number) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, n);
    const aliasList = (v: any) => String(v ?? '').split(',').map((x) => clean(x, 60)).filter(Boolean).slice(0, 10);
    const { data: all } = await db.from('app_users').select('login_id,aliases,phone');
    const taken = (key: string, except = '') => (all || []).some((u: any) => u.login_id !== except && (loginKey(u.login_id) === key || (u.phone && loginKey(u.phone) === key) || (Array.isArray(u.aliases) && u.aliases.some((a: string) => loginKey(a) === key))));
    if (b.action === 'create') {
      const login = clean(b.login, 60), role = String(b.role || 'ppt');
      if (login.length < 3) return json({ ok: false, error: 'Enter the full name for the login (at least 3 letters).' }, 400);
      if (!ROLE[role]) return json({ ok: false, error: 'Choose the access.' }, 400);
      if (loginKey(login) === 'admin' || taken(loginKey(login))) return json({ ok: false, error: 'A login with that name already exists.' }, 400);
      const aliases = aliasList(b.aliases), phone = clean(b.phone, 20), email = clean(b.email, 120);
      for (const a of aliases) if (taken(loginKey(a))) return json({ ok: false, error: 'The other login ID “' + a + '” is already used.' }, 400);
      if (phone && taken(loginKey(phone))) return json({ ok: false, error: 'That WhatsApp number is already used by another login.' }, 400);
      const pw = b.password ? String(b.password) : newPassword();
      if (pw.length < 8) return json({ ok: false, error: 'The password needs at least 8 characters.' }, 400);
      const { error } = await db.from('app_users').insert({ login_id: login, display_name: login, role, pass_hash: hashPassword(pw), is_owner: false, active: true, last_seen: 0, aliases, email: email || null, phone: phone || null });
      if (error) throw new Error(error.message);
      await log('createUser', 'Created the login ' + login + ' (' + ROLE[role] + ')');
      return json({ ok: true, login, password: pw });
    }
    if (b.action === 'save') {
      const login = String(b.login || '');
      const { data: u } = await db.from('app_users').select('login_id,is_owner').eq('login_id', login).maybeSingle();
      if (!u) return json({ ok: false, error: 'User not found.' }, 404);
      const aliases = aliasList(b.aliases), phone = clean(b.phone, 20), email = clean(b.email, 120);
      for (const a of aliases) if (taken(loginKey(a), login)) return json({ ok: false, error: 'The other login ID “' + a + '” is already used.' }, 400);
      if (phone && taken(loginKey(phone), login)) return json({ ok: false, error: 'That WhatsApp number is already used by another login.' }, 400);
      const { error } = await db.from('app_users').update({ aliases, email: email || null, phone: phone || null }).eq('login_id', login);
      if (error) throw new Error(error.message);
      await log('saveUser', 'Saved the details of ' + login, JSON.stringify({ aliases, email, phone }));
      return json({ ok: true });
    }
    if (b.action === 'delete') {
      const login = String(b.login || '');
      const { data: u } = await db.from('app_users').select('login_id,display_name,role,is_owner,active,aliases,email,phone,created_at').eq('login_id', login).maybeSingle();
      if (!u) return json({ ok: false, error: 'User not found.' }, 404);
      if ((u as any).is_owner) return json({ ok: false, error: 'An owner account cannot be deleted.' }, 400);
      if (login === s.name) return json({ ok: false, error: 'You cannot delete your own login.' }, 400);
      const { error } = await db.from('app_users').delete().eq('login_id', login);
      if (error) throw new Error(error.message);
      await db.from('user_sessions').delete().eq('login_id', login).then(() => 0, () => 0);
      await log('deleteUser', 'Deleted the login ' + login, JSON.stringify(u));
      return json({ ok: true });
    }
    if (b.action === 'role' || b.action === 'active') {
      const login = String(b.login || '');
      const { data: u } = await db.from('app_users').select('login_id,role,is_owner').eq('login_id', login).maybeSingle();
      if (!u) return json({ ok: false, error: 'User not found.' }, 404);
      if (login === s.name) return json({ ok: false, error: 'You cannot change your own access.' }, 400);
      if ((u as any).is_owner) {
        const { count } = await db.from('app_users').select('login_id', { count: 'exact', head: true }).eq('is_owner', true).eq('active', true);
        if ((count || 0) <= 1) return json({ ok: false, error: 'There must always be at least one Admin.' }, 400);
      }
      let upd: any, label: string;
      if (b.action === 'role') {
        const role = String(b.role || '');
        if (role === 'admin') { upd = { role: 'ppt', is_owner: true }; label = 'Gave Admin access to ' + login; }
        else {
          if (!ROLE[role]) return json({ ok: false, error: 'Unknown role.' }, 400);
          upd = { role, is_owner: false }; label = 'Changed the access of ' + login + ' to ' + ROLE[role];
        }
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
      login: u.login_id, name: u.display_name || u.login_id, role: u.is_owner ? 'Admin' : ROLE[u.role] || u.role, roleId: u.is_owner ? 'admin' : u.role, owner: !!u.is_owner, active: u.active !== false,
      lastSeen: Number(u.last_seen) || 0, aliases: u.aliases || [], email: u.email || '', phone: u.phone || '', hasPassword: !!u.pass_hash,
    })) });
  } catch (e: any) { return json({ ok: false, error: e?.message || 'Something went wrong' }, 500); }
}
