import crypto from 'node:crypto';
import { loginKey, sb, sessionSecret } from '@/lib/core';
import { mailer, okEmail } from '@/lib/plus4';

/**
 * One-time code (OTP) login for PPT team accounts. A person who has an e-mail or WhatsApp number saved, on a channel
 * the server can send on, signs in with a 6-digit code instead of a password. Without one, the password still works,
 * so nobody is locked out while contacts are being filled in.
 */
const TTL = 10 * 60 * 1000;
const MAX_TRIES = 5;
const MAX_SENDS = 3; // per 10 minutes per login
const hash = (key: string, code: string) => crypto.createHmac('sha256', sessionSecret()).update(key + ':' + code).digest('hex');

export const mailReady = () => !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
export const waReady = () => !!(process.env.WA_TOKEN && process.env.WA_PHONE_ID);
export function normPhone(p: any) {
  let d = String(p || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.length === 10) d = '91' + d;
  if (d.length < 11 || d.length > 15) throw new Error('The WhatsApp number does not look right. Use 10 digits, or the country code and number.');
  return d;
}
const maskMail = (e: string) => e.replace(/^(.)(.*)(.@.*)$/, (_, a, b, c) => a + '*'.repeat(Math.min(6, b.length)) + c);
const maskPhone = (p: string) => '+' + p.slice(0, 2) + ' ••••• ' + p.slice(-3);

/** Channels this person can get a code on right now (contact saved and server set up). */
export function channels(u: any) {
  const out: { ch: 'email' | 'whatsapp'; to: string }[] = [];
  if (u?.email && okEmail(u.email) && mailReady()) out.push({ ch: 'email', to: maskMail(u.email) });
  if (u?.phone && waReady()) out.push({ ch: 'whatsapp', to: maskPhone(u.phone) });
  return out;
}

async function sendWa(to: string, code: string) {
  const r = await fetch(`https://graph.facebook.com/v21.0/${process.env.WA_PHONE_ID}/messages`, {
    method: 'POST', headers: { Authorization: `Bearer ${process.env.WA_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'template', template: {
      name: process.env.WA_OTP_TEMPLATE || 'ppt_login_otp', language: { code: process.env.WA_OTP_LANG || 'en' },
      components: [{ type: 'body', parameters: [{ type: 'text', text: code }] }, { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: code }] }],
    } }),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) { console.error('[otp wa]', (await r.text()).slice(0, 300)); throw new Error('The WhatsApp code could not be sent. Try e-mail, or ask Raju Bose.'); }
}

export async function sendOtp(u: any, ch: string) {
  const key = loginKey(u.login_id), now = Date.now();
  const can = channels(u).find((c) => c.ch === ch) || channels(u)[0];
  if (!can) throw new Error('No e-mail or WhatsApp number is saved for this login. Ask Raju Bose.');
  const { count } = await sb().from('login_otps').select('id', { count: 'exact', head: true }).eq('login_key', key).gt('created_at', now - TTL);
  if ((count || 0) >= MAX_SENDS) throw new Error('Too many codes asked. Please wait 10 minutes.');
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  if (can.ch === 'email') {
    const m = mailer();
    await m.tx.sendMail({ from: m.from, to: u.email, subject: `${code} is your PPT Platform login code`, text: `Hi ${u.login_id},\n\nYour login code is: ${code}\n\nIt works for 10 minutes. If you did not ask for it, ignore this e-mail.\n` });
  } else await sendWa(u.phone, code);
  await sb().from('login_otps').update({ used: true }).eq('login_key', key).eq('used', false);
  const { error } = await sb().from('login_otps').insert({ login_key: key, code_hash: hash(key, code), channel: can.ch, created_at: now, expires_at: now + TTL });
  if (error) throw new Error(error.message);
  return can;
}

/** true when the code is right; counts wrong tries and burns the code after MAX_TRIES. */
export async function checkOtp(u: any, code: string) {
  const key = loginKey(u.login_id), c = String(code || '').replace(/\D/g, '');
  const { data } = await sb().from('login_otps').select('id,code_hash,expires_at,tries').eq('login_key', key).eq('used', false).order('created_at', { ascending: false }).limit(1);
  const row = data?.[0];
  if (!row || Number(row.expires_at) < Date.now()) throw new Error('The code has expired. Ask for a new code.');
  if (row.tries >= MAX_TRIES) throw new Error('Too many wrong codes. Ask for a new code.');
  const ok = c.length === 6 && crypto.timingSafeEqual(Buffer.from(hash(key, c)), Buffer.from(row.code_hash));
  await sb().from('login_otps').update(ok ? { used: true } : { tries: row.tries + 1 }).eq('id', row.id);
  return ok;
}

export async function setContact(login: string, email: any, phone: any) {
  const e = String(email || '').trim().toLowerCase();
  if (e && !okEmail(e)) throw new Error('That e-mail address does not look right.');
  const p = normPhone(phone);
  const { data, error } = await sb().from('app_users').update({ email: e || null, phone: p || null }).eq('login_id', login).select('login_id');
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error('Login not found.');
  return { email: e, phone: p };
}
