import { NextRequest, NextResponse } from 'next/server';
import nodemailer from 'nodemailer';
import { APP_COOKIE, nowMs, sb, verifySession, zoneLabel } from '@/lib/core';

/**
 * Pending uploads (/pending): for every site folder, the photo folders that are still empty,
 * grouped by the coordinator who looks after the site (table site_coordinators).
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const COORDINATORS = ['Gaurav', 'Yughandhar', 'Mahesh', 'Puspendra', 'Avinash', 'Gourav Thome', 'Mahadev', 'Raju Bose'];

const json = (data: any, status = 200) => NextResponse.json(data, { status });

async function pending() {
  const db = sb();
  const [a, b, pa, pb, c] = await Promise.all([
    db.from('sites').select('*').limit(5000),
    db.from('prj_sites').select('*').limit(5000),
    db.from('photos').select('site_id,folder_id').limit(100000),
    db.from('prj_photos').select('site_id,folder_id').limit(100000),
    db.from('site_coordinators').select('*').limit(10000),
  ]);
  if (a.error) throw new Error(a.error.message);
  const have = new Set<string>();
  for (const p of [...(pa.data || []), ...(pb.data || [])]) have.add(p.site_id + '|' + p.folder_id);
  const coord: Record<string, string> = {};
  for (const r of c.data || []) coord[r.site_key] = r.coordinator;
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
      coordinator: coord[key] || '',
      folders: folders.length,
      missing,
      pptDone: !!(r.ppt_created_at || r.ppt_updated_at),
    };
  });
}

async function emails(): Promise<Record<string, string>> {
  const { data } = await sb().from('coordinator_contacts').select('name,email');
  const out: Record<string, string> = {};
  for (const r of data || []) if (r.email) out[r.name] = r.email;
  return out;
}

/** Daily email: one mail per coordinator who has an email saved and at least one site with empty folders. */
async function sendDaily(only?: string) {
  const { SMTP_HOST, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) throw new Error('Email is not set up yet (SMTP_HOST, SMTP_USER, SMTP_PASS).');
  const tx = nodemailer.createTransport({ host: SMTP_HOST, port: Number(process.env.SMTP_PORT || 465), secure: Number(process.env.SMTP_PORT || 465) === 465, auth: { user: SMTP_USER, pass: SMTP_PASS } });
  const [sites, mail] = await Promise.all([pending(), emails()]);
  const sent: string[] = [];
  for (const name of COORDINATORS) {
    if (only && name !== only) continue;
    const to = mail[name];
    const list = sites.filter((s) => s.coordinator === name && s.missing.length);
    if (!to || !list.length) continue;
    const lines = list.map((s) => `${s.code} ${s.name} (${s.kind}, ${s.state}): ${s.missing.join(', ')}`);
    await tx.sendMail({
      from: process.env.SMTP_FROM || SMTP_USER,
      to,
      subject: `PPT pending uploads: ${list.length} site${list.length > 1 ? 's' : ''}`,
      text: `Hi ${name},\n\nThese site folders still need photos before the PPT can be completed:\n\n${lines.map((l) => '- ' + l).join('\n')}\n\nFull list: https://ppt-creation-multi-zone-platform.vercel.app/pending\n`,
    });
    sent.push(name);
  }
  return sent;
}

/** Vercel Cron (daily 9:00 AM IST). Only runs when CRON_SECRET is set and matches. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== 'Bearer ' + secret) return json({ ok: false, error: 'Not allowed' }, 401);
  try {
    return json({ ok: true, sent: await sendDaily() });
  } catch (e: any) {
    console.error('[pending] daily email failed', e?.message);
    return json({ ok: false, error: e?.message }, 500);
  }
}

export async function POST(req: NextRequest) {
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
        return json({ ok: true, user: s.name, canAssign: s.role === 'ppt', coordinators: COORDINATORS, sites: await pending(), emails: s.role === 'ppt' ? await emails() : {} });
      case 'setEmail': {
        if (s.role !== 'ppt') return json({ ok: false, error: 'Only the PPT team can change emails.' }, 403);
        const who = String(body.name || ''), email = String(body.email || '').trim();
        if (!COORDINATORS.includes(who)) throw new Error('Unknown coordinator.');
        if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('That email does not look right.');
        const { error } = await sb().from('coordinator_contacts').upsert({ name: who, email, updated_by: s.name, updated_at: nowMs() }, { onConflict: 'name' });
        if (error) throw new Error(error.message);
        return json({ ok: true });
      }
      case 'sendNow': {
        if (s.role !== 'ppt') return json({ ok: false, error: 'Only the PPT team can send alerts.' }, 403);
        return json({ ok: true, sent: await sendDaily(String(body.name || '') || undefined) });
      }
      case 'assign': {
        if (s.role !== 'ppt') return json({ ok: false, error: 'Only the PPT team can assign coordinators.' }, 403);
        const key = String(body.key || '');
        const who = String(body.coordinator || '');
        if (!/^(nro|prj):[\w-]+$/.test(key)) throw new Error('Bad site.');
        if (who && !COORDINATORS.includes(who)) throw new Error('Unknown coordinator.');
        const { error } = await sb().from('site_coordinators').upsert({ site_key: key, coordinator: who, updated_by: s.name, updated_at: nowMs() }, { onConflict: 'site_key' });
        if (error) throw new Error(error.message);
        return json({ ok: true });
      }
      default:
        return json({ ok: false, error: 'Unknown action' }, 400);
    }
  } catch (e: any) {
    return json({ ok: false, error: e?.message || 'Server error' }, 500);
  }
}
