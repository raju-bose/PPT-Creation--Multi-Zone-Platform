/**
 * Bridge for the separate "AI Operations Management Assistant" app.
 * It lets that app read a compact snapshot of all sites, use this app's Gemini key and send mail,
 * without copying any keys. Every call needs `Authorization: Bearer <OPS_BRIDGE_TOKEN>`.
 */
import { dashboard } from '@/lib/dash';
import { NextResponse } from 'next/server';
import crypto from 'crypto';
import nodemailer from 'nodemailer';
import { overview, engineerStats, summaryLines } from '@/lib/coord';
import { geminiJSON } from '@/lib/gemini';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function allowed(req: Request) {
  const want = process.env.OPS_BRIDGE_TOKEN || '';
  const got = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (want.length < 20 || got.length !== want.length) return false;
  return crypto.timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

const day = (t: number) => (t ? new Date(t + 5.5 * 3600000).toISOString().slice(0, 10) : '');

async function snapshot() {
  const { rows, photos } = await overview();
  const st = engineerStats(rows, photos);
  return {
    at: Date.now(),
    totals: {
      sites: rows.length, done: rows.filter((r) => r.done).length, stuck: rows.filter((r) => r.stuck).length,
      clrOverdue: rows.filter((r) => r.clrOverdue).length, noPpt: rows.filter((r) => !r.pptAt).length,
    },
    summary: summaryLines(rows, photos),
    weeks: st.weeks,
    engineers: st.engineers.slice(0, 80),
    sites: rows.map((r) => ({
      code: r.code, name: r.name, kind: r.kind, state: r.state, zone: r.zone, engineers: r.engineers,
      folders: r.folders, filled: r.filled, missing: r.missing.slice(0, 12), photos: r.photos,
      lastUpload: day(r.lastUpload), ppt: day(r.pptAt), clrSent: r.clrSent, clrPending: r.clrPending, clrDue: day(r.clrDueAt), clrOverdue: r.clrOverdue,
      material: r.material, stages: r.stages, stuck: r.stuck, done: r.done, lat: r.lat, lng: r.lng,
    })),
  };
}

export async function POST(req: Request) {
  if (!allowed(req)) return NextResponse.json({ ok: false, error: 'Not allowed' }, { status: 401 });
  let body: any = {};
  try { body = await req.json(); } catch {}
  try {
    switch (body.action) {
      case 'dash':
        return NextResponse.json(await dashboard({ zone: String(body.zone || 'all'), kind: String(body.kind || 'all') }));
      case 'snapshot':
        return NextResponse.json({ ok: true, ...(await snapshot()) });
      case 'ai': {
        // prompt: what to do; context: any extra JSON from the ops app; withSites: include the live site snapshot
        const prompt = String(body.prompt || '').slice(0, 20000);
        if (!prompt) throw new Error('prompt missing');
        const facts: any = { context: body.context ?? null, today: day(Date.now()) };
        if (body.withSites !== false) { const s = await snapshot(); facts.sites = s.sites; facts.engineers = s.engineers; facts.totals = s.totals; facts.summary = s.summary; }
        const out = await geminiJSON([{ text: prompt + '\n\nDATA (JSON):\n' + JSON.stringify(facts).slice(0, 900000) }], Number(body.temperature) || 0);
        return NextResponse.json({ ok: true, result: out });
      }
      case 'mail': {
        const { SMTP_HOST, SMTP_USER, SMTP_PASS } = process.env;
        if (!(SMTP_HOST && SMTP_USER && SMTP_PASS)) throw new Error('Email is not set up on the PPT app.');
        const to = (Array.isArray(body.to) ? body.to : [body.to]).map(String).filter((x: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)).slice(0, 30);
        if (!to.length) throw new Error('No valid recipient');
        const port = Number(process.env.SMTP_PORT || 465);
        const tx = nodemailer.createTransport({ host: SMTP_HOST, port, secure: port === 465, auth: { user: SMTP_USER, pass: SMTP_PASS } });
        await tx.sendMail({ from: process.env.SMTP_FROM || SMTP_USER, to, subject: String(body.subject || 'Operations report').slice(0, 200), text: String(body.text || '').slice(0, 100000) });
        return NextResponse.json({ ok: true, sent: to.length });
      }
      default:
        throw new Error('Unknown action');
    }
  } catch (e: any) {
    console.error('[ops bridge]', e?.message || e);
    return NextResponse.json({ ok: false, error: e?.message || String(e) }, { status: 400 });
  }
}
