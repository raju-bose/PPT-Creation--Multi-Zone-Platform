import { NextRequest, NextResponse } from 'next/server';
import { APP_COOKIE, sb, verifySession, hashPassword, newPassword } from '@/lib/core';

/** Users & passwords: owners only (Raju Bose, Vinay Limaye, Avinash). Lists every login and resets passwords.
 *  Passwords are stored only as one-way scrypt hashes, so an existing password can never be shown: only a new one, once. */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (d: any, status = 200) => NextResponse.json(d, { status });
const ROLE: Record<string, string> = { ppt: 'Admin (PPT team)', uploader: 'Engineer', viewer: 'View only' };

export async function POST(req: NextRequest) {
  const s = verifySession(req.cookies.get(APP_COOKIE)?.value);
  if (!s) return json({ ok: false, error: 'Please sign in again.' }, 401);
  if (s.role !== 'ppt' || !s.owner) return json({ ok: false, error: 'Only the owners (Raju Bose, Vinay Limaye, Avinash) can open Users & passwords.' }, 403);
  let b: any = {};
  try { b = JSON.parse((await req.text()) || '{}'); } catch {}
  const db = sb();
  try {
    if (b.action === 'reset') {
      const login = String(b.login || '');
      const pw = b.password ? String(b.password) : newPassword();
      if (pw.length < 8) return json({ ok: false, error: 'The new password needs at least 8 characters.' }, 400);
      const { data: u } = await db.from('app_users').select('login_id').eq('login_id', login).maybeSingle();
      if (!u) return json({ ok: false, error: 'User not found.' }, 404);
      const { error } = await db.from('app_users').update({ pass_hash: hashPassword(pw), active: true }).eq('login_id', login);
      if (error) throw new Error(error.message);
      const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim();
      await db.from('activity_log').insert({ at: Date.now(), name: s.name, role: s.role, tool: 'login', action: 'resetPassword', label: 'Reset the password of ' + login, ro: '', site: '', detail: '', ip, device: (req.headers.get('user-agent') || '').slice(0, 120) });
      return json({ ok: true, login, password: pw });
    }
    const { data, error } = await db.from('app_users').select('login_id,display_name,role,is_owner,active,last_seen,created_at,aliases,email,phone,pass_hash').order('login_id');
    if (error) throw new Error(error.message);
    return json({ ok: true, me: s.name, users: (data || []).map((u: any) => ({
      login: u.login_id, name: u.display_name || u.login_id, role: ROLE[u.role] || u.role, owner: !!u.is_owner, active: u.active !== false,
      lastSeen: Number(u.last_seen) || 0, aliases: u.aliases || [], email: u.email || '', phone: u.phone || '', hasPassword: !!u.pass_hash,
    })) });
  } catch (e: any) { return json({ ok: false, error: e?.message || 'Something went wrong' }, 500); }
}
