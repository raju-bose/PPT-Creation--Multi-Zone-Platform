import nodemailer from 'nodemailer';
import { sb } from '@/lib/core';

/** Target dates, engineer scorecard, sending the sign-off link to the client (with reminders), WhatsApp alerts. */

const DAY = 86400000;
export const REMIND_DAYS = 3;
export const MAX_REMINDERS = 3;
const SITE_URL = 'https://ppt-creation-multi-zone-platform.vercel.app';

/* ---------------- target dates ---------------- */
export async function getTargets(): Promise<Map<string, number>> {
  const { data } = await sb().from('site_targets').select('key,target_at').limit(10000);
  return new Map((data || []).map((r: any) => [String(r.key), Number(r.target_at)]));
}
export async function setTargets(keys: string[], at: number | null, by: string) {
  const ks = keys.map((k) => String(k)).filter((k) => /^(nro|prj):[0-9a-f-]{36}$/.test(k)).slice(0, 2000);
  if (!ks.length) throw new Error('No site chosen.');
  if (at === null) {
    const { error } = await sb().from('site_targets').delete().in('key', ks);
    if (error) throw new Error(error.message);
  } else {
    if (!(at > Date.UTC(2020, 0, 1) && at < Date.UTC(2100, 0, 1))) throw new Error('That date does not look right.');
    const { error } = await sb().from('site_targets').upsert(ks.map((key) => ({ key, target_at: at, set_by: by, set_at: Date.now() })), { onConflict: 'key' });
    if (error) throw new Error(error.message);
  }
  return ks.length;
}
/** late = target passed and not completed; risk = within 3 days and under 80% of photos; ok otherwise. */
export function targetState(target: number, done: boolean, pct: number, now = Date.now()): 'done' | 'late' | 'risk' | 'ok' {
  if (done) return 'done';
  const endOfDay = target + DAY; // the target day counts as on time
  if (now > endOfDay) return 'late';
  if (endOfDay - now <= 3 * DAY && pct < 80) return 'risk';
  return 'ok';
}

/* ---------------- engineer scorecard (last 30 days) ---------------- */
const names = (s: string) => String(s || '').split(/[,/&]/).map((x) => x.trim()).filter(Boolean);
export async function scorecard(rows: any[], photos: any[], now = Date.now()) {
  const since = now - 30 * DAY;
  const db = sb();
  const [rs, far] = await Promise.all([
    db.from('reshoots').select('photo_id,requested_at').gte('requested_at', since).limit(5000),
    db.from('photos').select('uploaded_by').gt('geo_dist', 500).gte('uploaded_at', since).limit(5000),
  ]);
  const ids = [...new Set((rs.data || []).map((r: any) => r.photo_id).filter(Boolean))];
  const upBy = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await db.from('photos').select('id,uploaded_by').in('id', ids.slice(i, i + 200));
    for (const p of data || []) upBy.set(p.id, String(p.uploaded_by || '').trim());
  }
  const E = new Map<string, any>();
  const get = (n: string) => {
    const k = n.trim(); if (!k) return null;
    if (!E.has(k.toLowerCase())) E.set(k.toLowerCase(), { name: k, photos: 0, sites: new Set<string>(), done: 0, days: [] as number[], open: 0, reshoots: 0, far: 0 });
    return E.get(k.toLowerCase());
  };
  for (const p of photos) if (Number(p.uploaded_at) >= since) { const e = get(String(p.uploaded_by || '')); if (e) { e.photos++; e.sites.add(p.scope + ':' + p.site_id); } }
  for (const r of rows) for (const n of names(r.engineers)) {
    const e = get(n); if (!e) continue;
    if (r.done && Number(r.pptAt) >= since) { e.done++; const start = Number(r.createdAt) || Number(r.firstUpload) || 0; if (start) e.days.push(Math.max(0, (Number(r.pptAt) - start) / DAY)); }
    else if (!r.done) e.open++;
  }
  for (const r of rs.data || []) { const e = get(upBy.get(r.photo_id) || ''); if (e) e.reshoots++; }
  for (const p of far.data || []) { const e = get(String(p.uploaded_by || '')); if (e) e.far++; }
  return [...E.values()].filter((e) => e.photos || e.done || e.open).map((e) => ({
    name: e.name, photos: e.photos, sites: e.sites.size, done: e.done, open: e.open,
    avgDays: e.days.length ? Math.round((e.days.reduce((a: number, b: number) => a + b, 0) / e.days.length) * 10) / 10 : null,
    reshoots: e.reshoots, reshootPct: e.photos ? Math.round((e.reshoots / e.photos) * 1000) / 10 : 0, far: e.far,
  })).sort((a, b) => b.done - a.done || b.photos - a.photos);
}

/* ---------------- e-mail ---------------- */
export function mailer() {
  const { SMTP_HOST, SMTP_USER, SMTP_PASS } = process.env;
  if (!(SMTP_HOST && SMTP_USER && SMTP_PASS)) throw new Error('Email is not set up yet (SMTP_HOST, SMTP_USER, SMTP_PASS).');
  const port = Number(process.env.SMTP_PORT || 465);
  return { tx: nodemailer.createTransport({ host: SMTP_HOST, port, secure: port === 465, auth: { user: SMTP_USER, pass: SMTP_PASS } }), from: process.env.SMTP_FROM || SMTP_USER };
}
export const okEmail = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);
export function clientMail(site: { code: string; name: string }, url: string, reminder: number) {
  const subject = (reminder ? `Reminder ${reminder}: ` : '') + `Please sign off – ${site.code} ${site.name}`;
  const text = `Dear Sir/Madam,\n\n${reminder ? 'This is a gentle reminder. ' : ''}The Installation & Certification Document for ${site.code} ${site.name} is ready for your review.\n\nPlease open the link below, check the document and photos, and approve it or tell us what to change (no login needed):\n\n${url}\n\nIf a photo needs to be taken again, tap it on that page and add a note.\n\nThank you,\nAditya Infonet – PPT team\n`;
  return { subject, text };
}

/* ---------------- WhatsApp ---------------- */
/** Business-started WhatsApp needs an approved template (default ppt_site_alert, body "Hi {{1}}, {{2}}"). Never throws. */
export async function waAlert(to: string, name: string, text: string) {
  const { WA_TOKEN, WA_PHONE_ID } = process.env;
  if (!WA_TOKEN || !WA_PHONE_ID || !to) return false;
  try {
    const r = await fetch(`https://graph.facebook.com/v21.0/${WA_PHONE_ID}/messages`, {
      method: 'POST', headers: { Authorization: `Bearer ${WA_TOKEN}`, 'content-type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'template', template: { name: process.env.WA_SITE_TEMPLATE || 'ppt_site_alert', language: { code: process.env.WA_ALERT_LANG || 'en' }, components: [{ type: 'body', parameters: [{ type: 'text', text: name }, { type: 'text', text: text.replace(/\s*\n\s*/g, ' | ').slice(0, 1000) }] }] } }),
    });
    if (!r.ok) console.error('[wa]', (await r.text()).slice(0, 200));
    return r.ok;
  } catch (e: any) { console.error('[wa]', e?.message); return false; }
}

/** Reminders: links sent to clients, still not signed after REMIND_DAYS. Called by the daily cron. Never throws. */
export async function clientReminders(makeUrl: (siteId: string) => string) {
  const out = { reminded: 0, closed: 0 };
  try {
    const now = Date.now();
    const { data } = await sb().from('client_sends').select('*').eq('done', false).lte('last_at', now - REMIND_DAYS * DAY + 3600000).limit(200);
    if (!data?.length) return out;
    let m: ReturnType<typeof mailer> | null = null;
    try { m = mailer(); } catch { return out; }
    for (const s of data) {
      const { data: so } = await sb().from('site_signoffs').select('at').eq('site_id', s.site_id).gte('at', s.sent_at).limit(1);
      if (so?.length || s.reminders >= MAX_REMINDERS) { await sb().from('client_sends').update({ done: true }).eq('id', s.id); out.closed++; continue; }
      const { data: st } = await sb().from('sites').select('code,name').eq('id', s.site_id).maybeSingle();
      if (!st) { await sb().from('client_sends').update({ done: true }).eq('id', s.id); continue; }
      const { subject, text } = clientMail(st, makeUrl(s.site_id), s.reminders + 1);
      try {
        await m.tx.sendMail({ from: m.from, to: s.to_email, cc: s.cc ? s.cc.split(',') : undefined, subject, text });
        await sb().from('client_sends').update({ reminders: s.reminders + 1, last_at: now }).eq('id', s.id);
        out.reminded++;
      } catch (e: any) { console.error('[client reminder]', e?.message); }
    }
  } catch (e: any) { console.error('[client reminders]', e?.message); }
  return out;
}
export { SITE_URL };
