import { NextResponse } from 'next/server';
import { bridge, member, todayIST } from '@/lib/server';
import { ASK, TRIAGE, PLAN, REPORT } from '@/lib/prompts';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const { db, me } = await member(req);
    const b: any = await req.json().catch(() => ({}));
    switch (b.action) {
      case 'snapshot':
        return NextResponse.json(await bridge('snapshot'));
      case 'ask': {
        const q = String(b.q || '').trim().slice(0, 2000);
        if (!q) throw new Error('Type a question.');
        const [{ data: tasks }, { data: visits }, { data: hist }] = await Promise.all([
          db.from('ops_tasks').select('kind,title,site_code,priority,status,assignee,due').neq('status', 'done').limit(300),
          db.from('ops_visits').select('engineer,site_code,visit_date,slot,purpose,status').gte('visit_date', todayIST()).limit(300),
          db.from('ops_chats').select('role,content').eq('user_email', me.email).order('at', { ascending: false }).limit(6),
        ]);
        const r = await bridge('ai', { prompt: ASK(q), context: { tasks, visits, recentChat: (hist || []).reverse() } });
        const answer = String(r.result?.answer || 'No answer.');
        await db.from('ops_chats').insert([{ user_email: me.email, role: 'user', content: q }, { user_email: me.email, role: 'assistant', content: answer }]);
        return NextResponse.json({ ok: true, answer, sites: r.result?.sites || [] });
      }
      case 'triage': {
        const r = await bridge('ai', { prompt: TRIAGE, context: { task: b.task } });
        return NextResponse.json({ ok: true, ...r.result });
      }
      case 'plan': {
        const from = String(b.from || todayIST()), to = String(b.to || from);
        const [{ data: tasks }, { data: visits }] = await Promise.all([
          db.from('ops_tasks').select('title,site_code,priority,assignee,due').neq('status', 'done').limit(300),
          db.from('ops_visits').select('engineer,site_code,visit_date,slot').gte('visit_date', from).lte('visit_date', to).neq('status', 'cancelled'),
        ]);
        const r = await bridge('ai', { prompt: PLAN, context: { range: { from, to }, tasks, visits, onlyEngineers: b.engineers || null } });
        return NextResponse.json({ ok: true, visits: r.result?.visits || [], note: r.result?.note || '' });
      }
      case 'report': {
        const [{ data: tasks }, { data: visits }] = await Promise.all([
          db.from('ops_tasks').select('kind,title,site_code,priority,status,assignee,due').neq('status', 'done').limit(300),
          db.from('ops_visits').select('engineer,site_code,site_name,visit_date,slot,purpose,status').gte('visit_date', todayIST()).limit(200),
        ]);
        const r = await bridge('ai', { prompt: REPORT, context: { tasks, visits } });
        const row = { kind: 'manual', title: String(r.result?.title || 'Operations report'), body: String(r.result?.body || ''), stats: r.result?.stats || {} };
        const { data, error } = await db.from('ops_reports').insert(row).select().single();
        if (error) throw new Error(error.message);
        return NextResponse.json({ ok: true, report: data });
      }
      case 'mail': {
        const { data: rep } = await db.from('ops_reports').select('title,body').eq('id', b.id).single();
        if (!rep) throw new Error('Report not found');
        const to = Array.isArray(b.to) && b.to.length ? b.to : [me.email];
        const r = await bridge('mail', { to, subject: rep.title, text: rep.body });
        return NextResponse.json({ ok: true, sent: r.sent });
      }
      default:
        throw new Error('Unknown action');
    }
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || String(e) }, { status: e?.status || 400 });
  }
}
