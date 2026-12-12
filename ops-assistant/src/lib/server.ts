import { createClient } from '@supabase/supabase-js';

export const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
export const SB_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

/** Calls the PPT platform's /api/ops bridge (live site data, Gemini, mail). */
export async function bridge(action: string, data: Record<string, unknown> = {}) {
  const url = process.env.OPS_BRIDGE_URL, token = process.env.OPS_BRIDGE_TOKEN;
  if (!url || !token) throw new Error('The bridge to the PPT platform is not configured (OPS_BRIDGE_URL / OPS_BRIDGE_TOKEN).');
  const r = await fetch(url, {
    method: 'POST', cache: 'no-store',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
    body: JSON.stringify({ action, ...data }),
    signal: AbortSignal.timeout(55000),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.error || 'PPT platform error ' + r.status);
  return j;
}

/** Checks the caller's Supabase login and that they are in ops_members. Returns a client acting as them. */
export async function member(req: Request) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) throw Object.assign(new Error('Please sign in.'), { status: 401 });
  const db = createClient(SB_URL, SB_KEY, { global: { headers: { Authorization: 'Bearer ' + token } }, auth: { persistSession: false } });
  const { data: u, error } = await db.auth.getUser(token);
  if (error || !u?.user?.email) throw Object.assign(new Error('Please sign in again.'), { status: 401 });
  const { data: m } = await db.from('ops_members').select('email,name,role').ilike('email', u.user.email).maybeSingle();
  if (!m) throw Object.assign(new Error('Your account is not on the team list yet. Ask the admin to add ' + u.user.email + '.'), { status: 403 });
  return { db, me: m as { email: string; name: string; role: string } };
}

export function anonDb() {
  return createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
}

export const todayIST = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
