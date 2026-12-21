import { withActivity } from '@/lib/activity';
import { NextRequest, NextResponse } from 'next/server';
import nodemailer from 'nodemailer';
import { APP_COOKIE, nowMs, sb, verifySession, zoneLabel } from '@/lib/core';
import { overview, summaryLines } from '@/lib/coord';
import { pushTo } from '@/lib/push';
import { ageDays, weeklyXlsx, AGE_WARN_DAYS, AGE_ESC_DAYS } from '@/lib/plus3';
import { clientReminders, waAlert } from '@/lib/plus4';
import { monthlyReport, sendPlans } from '@/lib/plus5';
import { clearanceAlerts } from '@/lib/plus6';
import { stockAlerts, driveBackup } from '@/lib/plus7';
import { signoffUrl } from '@/lib/signlink';
import { COVERAGE, COORDINATORS, CC, covers } from '@/lib/zones';

/** Weekly Excel progress report by email to every coordinator (their zones) with the CC list. */
async function sendWeekly(only?: string) {
  const { SMTP_HOST, SMTP_USER, SMTP_PASS } = process.env;
  if (!(SMTP_HOST && SMTP_USER && SMTP_PASS)) throw new Error('Email is not set up yet (SMTP_HOST, SMTP_USER, SMTP_PASS).');
  const tx = nodemailer.createTransport({ host: SMTP_HOST, port: Number(process.env.SMTP_PORT || 465), secure: Number(process.env.SMTP_PORT || 465) === 465, auth: { user: SMTP_USER, pass: SMTP_PASS } });
  const c = await contacts(), sent: string[] = [], day = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
  for (const name of COORDINATORS) {
    if (only && name !== only) continue;
    const to = c.email[name]; if (!to) continue;
    const { buf, summary } = await weeklyXlsx((r) => covers(name, r.region));
    await tx.sendMail({
      from: process.env.SMTP_FROM || SMTP_USER, to, cc: CC.map((n) => c.email[n]).filter(Boolean),
      subject: `Weekly progress report · ${day}`,
      text: `Hi ${name},\n\nWeekly progress for your zones: ${summary}.\n\nThe attached Excel has three sheets: Zones, Open sites (oldest first) and Engineers.\n\nDashboard: https://ppt-creation-multi-zone-platform.vercel.app/platform.html\n`,
      attachments: [{ filename: `Weekly_report_${day}.xlsx`, content: buf }],
    });
    sent.push(name);
  }
  return { sent };
}

/** Sites open too long: engineers after AGE_WARN_DAYS, the PPT team / managers after AGE_ESC_DAYS. Never throws. */
async function ageingAlerts() {
  try {
    const ov = await overview(), now = Date.now();
    const old = ov.rows.filter((r) => !r.done && ageDays(r, now) >= AGE_WARN_DAYS);
    const byEng = new Map<string, string[]>();
    for (const r of old) for (const e of String(r.engineers || '').split(/[,/&]/).map((x) => x.trim()).filter(Boolean)) { if (!byEng.has(e)) byEng.set(e, []); byEng.get(e)!.push(`${r.code} (${ageDays(r, now)}d)`); }
    for (const [e, list] of byEng) await pushTo({ names: [e] }, { title: `⏰ ${list.length} site${list.length === 1 ? '' : 's'} open over ${AGE_WARN_DAYS} days`, body: list.slice(0, 6).join(', ') + (list.length > 6 ? ' …' : ''), url: '/platform.html', tag: 'age-eng' });
    const esc = old.filter((r) => ageDays(r, now) >= AGE_ESC_DAYS).sort((a, b) => ageDays(b, now) - ageDays(a, now));
    if (esc.length) {
      const c = await contacts();
      for (const name of COORDINATORS) {
        const mine = esc.filter((r) => covers(name, r.region));
        if (mine.length && c.phone[name]) await waAlert(c.phone[name], name, `🚨 ${mine.length} site${mine.length === 1 ? '' : 's'} open over ${AGE_ESC_DAYS} days: ` + mine.slice(0, 8).map((r) => `${r.code} (${ageDays(r, now)}d)`).join(', ') + (mine.length > 8 ? ' …' : '') + ' – ppt-creation-multi-zone-platform.vercel.app/platform.html');
      }
    }
    if (esc.length) await pushTo({ roles: ['ppt', 'viewer'] }, { title: `🚨 ${esc.length} site${esc.length === 1 ? '' : 's'} open over ${AGE_ESC_DAYS} days`, body: esc.slice(0, 6).map((r) => `${r.code} ${ageDays(r, now)}d`).join(', ') + (esc.length > 6 ? ' …' : ''), url: '/platform.html', tag: 'age-esc' });
  } catch (e: any) { console.error('[pending] ageing', e?.message); }
}

/**
 * Pending uploads (/pending): for every site folder, the photo folders that are still empty,
 * grouped by the coordinators who cover the site's zone (COVERAGE below).
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const json = (data: any, status = 200) => NextResponse.json(data, { status });

async function pending() {
  const db = sb();
  const [a, b, pa, pb] = await Promise.all([
    db.from('sites').select('*').limit(5000),
    db.from('prj_sites').select('*').limit(5000),
    db.from('photos').select('site_id,folder_id').limit(100000),
    db.from('prj_photos').select('site_id,folder_id').limit(100000),
  ]);
  if (a.error) throw new Error(a.error.message);
  const have = new Set<string>();
  for (const p of [...(pa.data || []), ...(pb.data || [])]) have.add(p.site_id + '|' + p.folder_id);
  const rows = [...(a.data || []).map((r: any) => ({ r, k: 'nro' })), ...(b.data || []).map((r: any) => ({ r, k: 'prj' }))];
  return rows.map(({ r, k }) => {
    const folders = (Array.isArray(r.subfolders) ? r.subfolders : []).map((f: any) => ({
      id: typeof f === 'object' ? f.id : f,
      name: typeof f === 'object' ? f.name || f.title || f.id : f,
    }));
    const missing = folders.filter((f: any) => !have.has(r.id + '|' + f.id)).map((f: any) => f.name);
    const key = k + ':' + r.id;
    return {
      key,
      code: r.code,
      name: r.name,
      kind: k === 'nro' ? 'NRO' : r.project,
      state: r.state,
      zone: zoneLabel(r.region),
      region: r.region,
      coordinators: COORDINATORS.filter((n) => covers(n, r.region)),
      folders: folders.length,
      missing,
      pptDone: !!(r.ppt_created_at || r.ppt_updated_at),
    };
  });
}

async function contacts() {
  const { data } = await sb().from('coordinator_contacts').select('*');
  const email: Record<string, string> = {}, phone: Record<string, string> = {};
  for (const r of data || []) {
    if (r.email) email[r.name] = r.email;
    if (r.phone) phone[r.name] = r.phone;
  }
  return { email, phone };
}

/**
 * WhatsApp: business-started messages need a template approved in Meta (default name ppt_pending_alert,
 * body like "Hi {{1}}, pending uploads to complete the PPT: {{2}}"). Needs WA_TOKEN and WA_PHONE_ID.
 */
async function sendWhatsApp(to: string, name: string, summary: string) {
  const { WA_TOKEN, WA_PHONE_ID } = process.env;
  if (!WA_TOKEN || !WA_PHONE_ID) throw new Error('WhatsApp is not set up yet (WA_TOKEN, WA_PHONE_ID).');
  const r = await fetch(`https://graph.facebook.com/v21.0/${WA_PHONE_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${WA_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: {
        name: process.env.WA_ALERT_TEMPLATE || 'ppt_pending_alert',
        language: { code: process.env.WA_ALERT_LANG || 'en' },
        components: [{ type: 'body', parameters: [{ type: 'text', text: name }, { type: 'text', text: summary.slice(0, 1000) }] }],
      },
    }),
  });
  if (!r.ok) throw new Error('WhatsApp send failed: ' + (await r.text()).slice(0, 300));
}

/** Daily alert: email and/or WhatsApp to each coordinator who has at least one site with empty folders. */
async function sendDaily(only?: string, via: 'all' | 'email' | 'whatsapp' = 'all') {
  const { SMTP_HOST, SMTP_USER, SMTP_PASS } = process.env;
  const smtp = !!(SMTP_HOST && SMTP_USER && SMTP_PASS);
  const wa = !!(process.env.WA_TOKEN && process.env.WA_PHONE_ID);
  if (via === 'email' && !smtp) throw new Error('Email is not set up yet (SMTP_HOST, SMTP_USER, SMTP_PASS).');
  if (via === 'whatsapp' && !wa) throw new Error('WhatsApp is not set up yet (WA_TOKEN, WA_PHONE_ID).');
  const tx = smtp ? nodemailer.createTransport({ host: SMTP_HOST, port: Number(process.env.SMTP_PORT || 465), secure: Number(process.env.SMTP_PORT || 465) === 465, auth: { user: SMTP_USER, pass: SMTP_PASS } }) : null;
  const [sites, c, ov] = await Promise.all([pending(), contacts(), overview()]);
  const sent: string[] = [], failed: string[] = [];
  for (const name of COORDINATORS) {
    if (only && name !== only) continue;
    const list = sites.filter((s) => covers(name, s.region) && s.missing.length);
    const mine = ov.rows.filter((r) => covers(name, r.region)), keys = new Set(mine.map((r) => r.key));
    const daily = summaryLines(mine, ov.photos.filter((p: any) => keys.has(p.scope + ':' + p.site_id)));
    if (!list.length && !mine.length) continue;
    const lines = list.map((s) => `${s.code} ${s.name} (${s.kind}, ${s.state}): ${s.missing.join(', ')}`);
    const to = c.email[name];
    if (tx && to && via !== 'whatsapp') {
      await tx.sendMail({
        from: process.env.SMTP_FROM || SMTP_USER,
        to,
        cc: CC.map((n) => c.email[n]).filter(Boolean),
        subject: `Daily site summary · ${list.length} site${list.length === 1 ? '' : 's'} pending uploads`,
        text: `Hi ${name},\n\nDaily summary for your sites:\n\n${daily.join('\n')}\n\nSite folders that still need photos before the PPT can be completed:\n\n${lines.map((l) => '- ' + l).join('\n') || '- none'}\n\nCoordinator dashboard: https://ppt-creation-multi-zone-platform.vercel.app/coord\nFull pending list: https://ppt-creation-multi-zone-platform.vercel.app/pending\n`,
      });
      sent.push(name + ' (email)');
    }
    const ph = c.phone[name];
    if (wa && ph && via !== 'email') {
      try {
        await sendWhatsApp(ph, name, daily.filter((l) => !l.startsWith('  ')).join(' | ') + ' | Pending: ' + lines.slice(0, 10).join('; ') + ' | ppt-creation-multi-zone-platform.vercel.app/coord');
        sent.push(name + ' (WhatsApp)');
      } catch (e: any) {
        console.error('[pending] whatsapp', name, e?.message);
        failed.push(name + ' (WhatsApp): ' + e?.message);
      }
    }
  }
  return { sent, failed };
}

/** Vercel Cron (daily 9:00 AM IST). Only runs when CRON_SECRET is set and matches. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== 'Bearer ' + secret) return json({ ok: false, error: 'Not allowed' }, 401);
  try {
    const out = await sendDaily();
    try {
      const ov = await overview(); const stuck = ov.rows.filter((r) => r.stuck);
      if (stuck.length) await pushTo({ roles: ['ppt', 'viewer'] }, { title: `⏸ ${stuck.length} site${stuck.length === 1 ? '' : 's'} stuck`, body: stuck.slice(0, 5).map((r) => r.code + ' ' + r.name).join(', ') + (stuck.length > 5 ? ' …' : '') + ' – no upload for several days', url: '/coord/', tag: 'stuck-daily' });
    } catch {}
    await ageingAlerts();
    const clientRem = await clientReminders((id) => signoffUrl(id));
    const plansSent = await sendPlans();
    const clrLate = await clearanceAlerts();
    const stockLow = await stockAlerts();
    let backup: any = null;
    if (new Date(Date.now() + 5.5 * 3600000).getUTCDay() === 0) { try { backup = await driveBackup(20); } catch (e: any) { backup = { error: e?.message }; } }
    let monthly: any = null;
    if (new Date(Date.now() + 5.5 * 3600000).getUTCDate() === 1) { try { monthly = { sent: (await monthlyReport(true)).sent.length }; } catch (e: any) { monthly = { error: e?.message }; } }
    let weekly: any = null;
    if (new Date(Date.now() + 5.5 * 3600000).getUTCDay() === 1) { try { weekly = await sendWeekly(); } catch (e: any) { weekly = { error: e?.message }; } }
    return json({ ok: true, ...out, weekly, clientRem, plansSent, monthly, clrLate, stockLow, backup });
  } catch (e: any) {
    console.error('[pending] daily email failed', e?.message);
    return json({ ok: false, error: e?.message }, 500);
  }
}

async function handlePOST(req: NextRequest) {
  const s = verifySession(req.cookies.get(APP_COOKIE)?.value);
  if (!s) return json({ ok: false, error: 'Please sign in again.' }, 401);
  let body: any = {};
  try {
    body = JSON.parse((await req.text()) || '{}');
  } catch {
    return json({ ok: false, error: 'Bad request' }, 400);
  }
  try {
    switch (String(body.action || '')) {
      case 'list':
        return json({ ok: true, user: s.name, canAssign: s.role === 'ppt', coordinators: COORDINATORS, cc: CC, coverage: COVERAGE, sites: await pending(), ...(s.role === 'ppt' ? await contacts().then((c) => ({ emails: c.email, phones: c.phone })) : { emails: {}, phones: {} }) });
      case 'setEmail': {
        if (s.role !== 'ppt') return json({ ok: false, error: 'Only the PPT team can change emails.' }, 403);
        const who = String(body.name || '');
        if (![...COORDINATORS, ...CC].includes(who)) throw new Error('Unknown coordinator.');
        const row: any = { name: who, updated_by: s.name, updated_at: nowMs() };
        if (body.email !== undefined) {
          row.email = String(body.email || '').trim();
          if (row.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(row.email)) throw new Error('That email does not look right.');
        }
        if (body.phone !== undefined) {
          row.phone = String(body.phone || '').replace(/\D/g, '');
          if (row.phone.length === 10) row.phone = '91' + row.phone;
          if (row.phone && (row.phone.length < 11 || row.phone.length > 15)) throw new Error('Give the WhatsApp number with country code, e.g. 919876543210.');
        }
        const { error } = await sb().from('coordinator_contacts').upsert(row, { onConflict: 'name' });
        if (error) throw new Error(error.message);
        return json({ ok: true });
      }
      case 'sendNow': {
        if (s.role !== 'ppt') return json({ ok: false, error: 'Only the PPT team can send alerts.' }, 403);
        return json({ ok: true, ...(await sendDaily(String(body.name || '') || undefined, body.via === 'email' || body.via === 'whatsapp' ? body.via : 'all')) });
      }
      case 'weeklyNow': {
        if (s.role !== 'ppt') return json({ ok: false, error: 'Only the PPT team can send the weekly report.' }, 403);
        return json({ ok: true, ...(await sendWeekly(String(body.name || '') || undefined)) });
      }
      case 'monthlyNow': {
        if (s.role !== 'ppt') return json({ ok: false, error: 'Only the PPT team can send the monthly report.' }, 403);
        const r = await monthlyReport(true);
        return json({ ok: true, label: r.label, sent: r.sent });
      }
      case 'monthlyXlsx': {
        if (s.role !== 'ppt' && s.role !== 'viewer') return json({ ok: false, error: 'Only the PPT team and managers can download the report.' }, 403);
        const r = await monthlyReport(false);
        return json({ ok: true, label: r.label, lines: r.lines, file: r.buf.toString('base64') });
      }
      case 'weeklyXlsx': {
        if (s.role !== 'ppt' && s.role !== 'viewer') return json({ ok: false, error: 'Only the PPT team and managers can download the report.' }, 403);
        const { buf, summary } = await weeklyXlsx(body.zone && body.zone !== 'all' ? (r) => r.region === body.zone : undefined);
        return json({ ok: true, summary, file: buf.toString('base64') });
      }
      default:
        return json({ ok: false, error: 'Unknown action' }, 400);
    }
  } catch (e: any) {
    return json({ ok: false, error: e?.message || 'Server error' }, 500);
  }
}

/** Every change made here is written to the activity log (see /activity). */
export async function POST(req: NextRequest) {
  let body: any = {};
  try { body = JSON.parse((await req.clone().text()) || '{}'); } catch {}
  return withActivity(req, 'pending', body, () => handlePOST(req));
}
