// Vercel cron, every day 07:45 IST: builds the AI daily report, saves it and emails the team.
import { NextResponse } from 'next/server';
import { anonDb, bridge } from '@/lib/server';
import { REPORT } from '@/lib/prompts';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET || '';
  if (!secret || req.headers.get('authorization') !== 'Bearer ' + secret) return NextResponse.json({ ok: false }, { status: 401 });
  try {
    const db = anonDb();
    const { data: ctx, error } = await db.rpc('ops_cron_context', { p_secret: secret });
    if (error) throw new Error(error.message);
    const r = await bridge('ai', { prompt: REPORT, context: { tasks: ctx.tasks, visits: ctx.visits } });
    const title = String(r.result?.title || 'Daily operations report'), body = String(r.result?.body || '');
    const { error: e2 } = await db.rpc('ops_cron_save_report', { p_secret: secret, p_kind: 'daily', p_title: title, p_body: body, p_stats: r.result?.stats || {} });
    if (e2) throw new Error(e2.message);
    let mailed = 0;
    try { const m = await bridge('mail', { to: ctx.emails, subject: title, text: body + '\n\nOpen the assistant: ' + new URL(req.url).origin }); mailed = m.sent; } catch (e: any) { console.error('[cron] mail', e?.message); }
    return NextResponse.json({ ok: true, mailed });
  } catch (e: any) {
    console.error('[cron]', e?.message || e);
    return NextResponse.json({ ok: false, error: e?.message }, { status: 500 });
  }
}
