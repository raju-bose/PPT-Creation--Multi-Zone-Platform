import { NextResponse } from 'next/server';
import { sb } from '@/lib/core';
import { mailer } from '@/lib/plus4';
import { pushTo } from '@/lib/push';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });

/**
 * Security alerts. The database finds them (schema "security": structure changes, Admin rights, password guessing,
 * mass deletions) and calls this address when some are waiting. The call carries and returns no data, and the
 * recipient is stored in the database, so a call from anyone else can only send real waiting alerts to the owner.
 */
export async function POST() {
  try {
    const { data, error } = await sb().rpc('security_alerts_claim');
    if (error) throw new Error(error.message);
    const list: any[] = data?.alerts || [];
    if (!list.length || !data?.to) return NextResponse.json({ ok: true });
    const m = mailer();
    const text = list.map((a) => `${when(a.at)} IST - ${a.title}${a.n > 1 ? ` (${a.n} changes)` : ''}\n${a.detail}`).join('\n\n');
    await m.tx.sendMail({
      from: m.from,
      to: data.to,
      subject: `Security alert - PPT Platform: ${list[0].title}${list.length > 1 ? ` (+${list.length - 1} more)` : ''}`,
      text: `${text}\n\nIf this was you or your team, nothing needs to be done.\n\nIf not: open the platform, switch off the login concerned on the Users page, and change the Admin passwords.\nhttps://ppt-creation-multi-zone-platform.vercel.app/users\nhttps://ppt-creation-multi-zone-platform.vercel.app/activity\n`,
    });
    const { error: e2 } = await sb().rpc('security_alerts_sent', { p_ids: list.map((a) => a.id) });
    if (e2) console.error('[security] confirm', e2.message);
    await pushTo({ names: ['Raju Bose'] }, { title: '🚨 PPT Platform security alert', body: list[0].title, url: '/activity', tag: 'security' });
  } catch (e: any) {
    // not confirmed, so the database asks again in a few minutes
    console.error('[security]', e?.message);
  }
  return NextResponse.json({ ok: true });
}
