import { createClient } from '@supabase/supabase-js';

const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SB_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

/** Uses the PPT platform's /api/ops bridge for Gemini, so no AI key is stored in this app. */
export async function ai(prompt: string, context: unknown) {
  const url = process.env.OPS_BRIDGE_URL, token = process.env.OPS_BRIDGE_TOKEN;
  if (!url || !token) throw new Error('AI is not configured (OPS_BRIDGE_URL / OPS_BRIDGE_TOKEN).');
  const r = await fetch(url, {
    method: 'POST', cache: 'no-store',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
    body: JSON.stringify({ action: 'ai', prompt, context, withSites: false, temperature: 0.4 }),
    signal: AbortSignal.timeout(55000),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.error || 'AI error ' + r.status);
  return j.result || {};
}

/** The signed-in team member (checked against em_members), and a database client acting as them. */
export async function member(req: Request) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) throw Object.assign(new Error('Please sign in.'), { status: 401 });
  const db = createClient(SB_URL, SB_KEY, { global: { headers: { Authorization: 'Bearer ' + token } }, auth: { persistSession: false } });
  const { data: u, error } = await db.auth.getUser(token);
  if (error || !u?.user?.email) throw Object.assign(new Error('Please sign in again.'), { status: 401 });
  const { data: m } = await db.from('em_members').select('*').ilike('email', u.user.email).maybeSingle();
  if (!m) throw Object.assign(new Error('Your email is not on the team list yet. Ask the admin to add ' + u.user.email + '.'), { status: 403 });
  return { db, me: m as any };
}
