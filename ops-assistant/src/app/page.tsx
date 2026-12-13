'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createClient, Session } from '@supabase/supabase-js';

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://x', process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'x');
type Tab = 'dash' | 'ask' | 'tasks' | 'plan' | 'reports' | 'team';

const esc = (s: any) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
/** Small, safe Markdown: headings, bold, lists, tables, paragraphs (text is escaped first). */
function md(src: string) {
  const L = esc(src).split('\n'); const out: string[] = []; let list = false, tbl: string[][] | null = null;
  const inl = (s: string) => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\W)_(.+?)_(?=\W|$)/g, '$1<i>$2</i>');
  const flush = () => { if (list) { out.push('</ul>'); list = false; } if (tbl) { out.push('<table>' + tbl.map((r, i) => '<tr>' + r.map((c) => (i ? '<td>' : '<th>') + inl(c) + (i ? '</td>' : '</th>')).join('') + '</tr>').join('') + '</table>'); tbl = null; } };
  for (const raw of L) {
    const l = raw.trimEnd();
    if (/^\s*\|.*\|\s*$/.test(l)) { if (/^\s*\|[\s:|-]+\|\s*$/.test(l)) continue; if (list) { out.push('</ul>'); list = false; } (tbl = tbl || []).push(l.trim().slice(1, -1).split('|').map((c) => c.trim())); continue; }
    if (tbl) flush();
    const h = l.match(/^(#{1,4})\s+(.*)/); if (h) { flush(); out.push(`<h3>${inl(h[2])}</h3>`); continue; }
    const li = l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)/); if (li) { if (!list) { out.push('<ul>'); list = true; } out.push('<li>' + inl(li[1]) + '</li>'); continue; }
    flush(); if (l.trim()) out.push('<p>' + inl(l) + '</p>');
  }
  flush(); return out.join('');
}
const fmtD = (d: string) => (d ? d.split('-').reverse().join('/') : '');
const isoDay = (t: number) => new Date(t + 5.5 * 3600000).toISOString().slice(0, 10);
const addDays = (d: string, n: number) => isoDay(Date.parse(d + 'T00:00:00+05:30') + n * 864e5 + 3600000);

export default function Page() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>('dash');
  const [me, setMe] = useState<any>(null);
  const [toast, setToastS] = useState('');
  const [snap, setSnap] = useState<any>(null);
  const [snapErr, setSnapErr] = useState('');
  const toastT = useRef<any>(null);
  const say = (t: string) => { setToastS(t); clearTimeout(toastT.current); toastT.current = setTimeout(() => setToastS(''), 4000); };

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!session) { setMe(null); return; }
    sb.from('ops_members').select('*').ilike('email', session.user.email || '').maybeSingle().then(({ data }) => setMe(data || false));
  }, [session]);

  const api = async (action: string, data: any = {}) => {
    const { data: s } = await sb.auth.getSession();
    const r = await fetch('/api/ai', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (s.session?.access_token || '') }, body: JSON.stringify({ action, ...data }) });
    const j = await r.json().catch(() => ({ ok: false, error: 'Server error ' + r.status }));
    if (!j.ok) throw new Error(j.error || 'Failed');
    return j;
  };
  const loadSnap = () => { setSnapErr(''); api('snapshot').then(setSnap).catch((e) => setSnapErr(e.message)); };
  useEffect(() => { if (me) loadSnap(); }, [me]);

  if (!ready) return null;
  if (!session) return <Login say={say} toast={toast} />;
  if (me === null) return <main className="muted">Loading…</main>;
  if (me === false) return (<main className="login"><div className="card"><h2>Almost there</h2><p>You are signed in as <b>{session.user.email}</b>, but this email is not on the team list yet. Ask the admin to add you in the <b>Team</b> tab.</p><button className="btn" onClick={() => sb.auth.signOut()}>Sign out</button></div></main>);

  const tabs: [Tab, string][] = [['dash', '📊 Dashboard'], ['ask', '🤖 Ask AI'], ['tasks', '✅ Tasks & tickets'], ['plan', '🗓 Engineer schedule'], ['reports', '📰 Daily reports'], ...(me.role === 'admin' ? [['team', '👥 Team'] as [Tab, string]] : [])];
  const ctx = { api, say, snap, me, setTab, loadSnap, snapErr };
  return (<>
    <header><h1>🤖 AI Operations Assistant <small>· Aditya Infonet</small></h1><small>{me.name || me.email}</small><button className="btn sm" onClick={() => sb.auth.signOut()}>Sign out</button></header>
    <nav>{tabs.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</nav>
    <main>
      {tab === 'dash' && <Dash {...ctx} />}
      {tab === 'ask' && <Ask {...ctx} />}
      {tab === 'tasks' && <Tasks {...ctx} />}
      {tab === 'plan' && <Plan {...ctx} />}
      {tab === 'reports' && <Reports {...ctx} />}
      {tab === 'team' && <Team {...ctx} />}
    </main>
    {toast && <div className="toast">{toast}</div>}
  </>);
}

function Login({ say, toast }: any) {
  const [mode, setMode] = useState<'in' | 'up' | 'reset'>('in');
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  const go = async (e: any) => {
    e.preventDefault(); setBusy(true); setMsg('');
    try {
      if (mode === 'in') { const { error } = await sb.auth.signInWithPassword({ email, password: pw }); if (error) throw error; }
      if (mode === 'up') { const { error } = await sb.auth.signUp({ email, password: pw, options: { emailRedirectTo: location.origin } }); if (error) throw error; setMsg('Check your email to confirm your account, then sign in.'); }
      if (mode === 'reset') { const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin, shouldCreateUser: false } }); if (error) throw error; setMsg('A sign-in link was sent to your email.'); }
    } catch (er: any) { setMsg(er.message || String(er)); }
    setBusy(false);
  };
  return (<main className="login"><form className="card" onSubmit={go}>
    <h2 style={{ marginTop: 0 }}>🤖 AI Operations Assistant</h2><p className="muted">Aditya Infonet · operations chat, tasks, engineer schedule and daily AI reports.</p>
    <label>Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
    {mode !== 'reset' && <label style={{ marginTop: 8 }}>Password<input type="password" required minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} /></label>}
    <p><button className="btn pri" disabled={busy} style={{ width: '100%' }}>{mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : 'Email me a sign-in link'}</button></p>
    {msg && <p className={/check|sent/i.test(msg) ? 'ok' : 'err'}>{msg}</p>}
    <p className="muted" style={{ fontSize: 13 }}>
      {mode !== 'in' && <a href="#" onClick={(e) => { e.preventDefault(); setMode('in'); }}>Sign in</a>}{mode !== 'in' && ' · '}
      {mode !== 'up' && <a href="#" onClick={(e) => { e.preventDefault(); setMode('up'); }}>First time? Create account</a>}{mode !== 'reset' && ' · '}
      {mode !== 'reset' && <a href="#" onClick={(e) => { e.preventDefault(); setMode('reset'); }}>Forgot password / email link</a>}
    </p>
  </form>{toast && <div className="toast">{toast}</div>}</main>);
}

function Dash({ snap, snapErr, loadSnap, setTab }: any) {
  const [tasks, setTasks] = useState<any[]>([]), [visits, setVisits] = useState<any[]>([]), [f, setF] = useState<string>('');
  useEffect(() => {
    sb.from('ops_tasks').select('*').neq('status', 'done').then(({ data }) => setTasks(data || []));
    sb.from('ops_visits').select('*').eq('visit_date', isoDay(Date.now())).then(({ data }) => setVisits(data || []));
  }, []);
  if (snapErr) return <div className="card err">Could not load site data: {snapErr} <button className="btn sm" onClick={loadSnap}>Retry</button></div>;
  if (!snap) return <div className="card muted">Loading live site data from the PPT platform…</div>;
  const T = snap.totals, S: any[] = snap.sites;
  const filt: Record<string, (s: any) => boolean> = { all: () => true, done: (s) => s.done, stuck: (s) => s.stuck, clr: (s) => s.clrOverdue, noppt: (s) => !s.ppt, open: (s) => !s.done };
  const list = f ? S.filter(filt[f]) : [];
  const zones = [...new Set(S.map((s) => s.zone || '—'))];
  const stageCount = (k: string, c: string) => S.filter((s) => s.stages?.[k] === c).length;
  return (<>
    <div className="grid">
      {[['all', 'Sites', T.sites], ['done', 'Completed', T.done], ['open', 'In progress', T.sites - T.done], ['stuck', 'Stuck', T.stuck], ['clr', 'Clearance overdue', T.clrOverdue], ['noppt', 'No PPT yet', T.noPpt]].map(([k, l, n]: any) =>
        <div key={k} className="kpi" onClick={() => setF(f === k ? '' : k)} style={f === k ? { borderColor: 'var(--g2)' } : {}}><b>{n}</b><span>{l} ›</span></div>)}
      <div className="kpi" onClick={() => setTab('tasks')}><b>{tasks.length}</b><span>Open tasks ({tasks.filter((t) => t.priority === 'P1').length} P1) ›</span></div>
      <div className="kpi" onClick={() => setTab('plan')}><b>{visits.length}</b><span>Visits today ›</span></div>
    </div>
    {f && <div className="card"><h3 style={{ marginTop: 0 }}>{list.length} site(s) <button className="btn sm" onClick={() => setF('')}>✕</button></h3><SiteTable list={list} /></div>}
    <div className="card"><h3 style={{ marginTop: 0 }}>📈 Charts</h3><div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))' }}>
      <div><b>Sites by zone</b>{zones.map((z) => { const zs = S.filter((s) => (s.zone || '—') === z), d = zs.filter((s) => s.done).length, st = zs.filter((s) => s.stuck && !s.done).length, n = Math.max(1, zs.length); return <div key={z} style={{ margin: '6px 0' }}><span style={{ fontSize: 13 }}>{z} ({zs.length})</span><div style={{ display: 'flex', height: 14, borderRadius: 4, overflow: 'hidden', background: '#ffca28' }}><i style={{ width: d / n * 100 + '%', background: '#66bb6a' }} /><i style={{ width: st / n * 100 + '%', background: '#ef5350' }} /></div></div>; })}<div className="muted" style={{ fontSize: 12 }}>🟩 completed · 🟨 in progress · 🟥 stuck</div></div>
      <div><b>Engineers – photos this week</b>{(snap.engineers || []).slice(0, 8).map((e: any) => { const m = Math.max(1, ...(snap.engineers || []).map((x: any) => x.thisWeek || 0)); return <div key={e.name} style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '4px 0' }}><span style={{ width: 110, fontSize: 13 }}>{e.name}</span><div style={{ flex: 1, background: '#eceff1', height: 12, borderRadius: 4 }}><div style={{ width: (e.thisWeek || 0) / m * 100 + '%', background: '#43a047', height: '100%', borderRadius: 4 }} /></div><b>{e.thisWeek || 0}</b></div>; })}</div>
    </div></div>
    <div className="card"><h3 style={{ marginTop: 0 }}>Stages</h3><table><thead><tr><th>Stage</th><th>Done</th><th>Partly</th><th>Not started</th></tr></thead><tbody>
      {[['photos', 'Photos'], ['ppt', 'PPT'], ['clearance', 'Clearance mails'], ['material', 'Material']].map(([k, l]) => <tr key={k}><td>{l}</td><td><span className="dot green" />{stageCount(k, 'green')}</td><td><span className="dot yellow" />{stageCount(k, 'yellow')}</td><td><span className="dot red" />{stageCount(k, 'red')}</td></tr>)}
    </tbody></table></div>
    <div className="card"><h3 style={{ marginTop: 0 }}>By zone</h3><table><thead><tr><th>Zone</th><th>Sites</th><th>Done</th><th>Stuck</th><th>Clearance overdue</th></tr></thead><tbody>
      {zones.map((z) => { const zs = S.filter((s) => (s.zone || '—') === z); return <tr key={z}><td>{z}</td><td>{zs.length}</td><td>{zs.filter((s) => s.done).length}</td><td>{zs.filter((s) => s.stuck).length}</td><td>{zs.filter((s) => s.clrOverdue).length}</td></tr>; })}
    </tbody></table></div>
    <div className="card"><h3 style={{ marginTop: 0 }}>Engineers this week</h3><table><thead><tr><th>Engineer</th><th>Photos this week</th><th>Total</th><th>Sites</th><th>Completed</th><th>Avg days to PPT</th></tr></thead><tbody>
      {(snap.engineers || []).slice(0, 20).map((e: any) => <tr key={e.name}><td>{e.name}</td><td>{e.thisWeek}</td><td>{e.total}</td><td>{e.sites}</td><td>{e.completed}</td><td>{e.avgDays ?? '—'}</td></tr>)}
    </tbody></table></div>
    <div className="card"><h3 style={{ marginTop: 0 }}>Last 24 hours</h3><pre style={{ whiteSpace: 'pre-wrap', font: 'inherit', margin: 0 }}>{(snap.summary || []).join('\n')}</pre></div>
  </>);
}

function SiteTable({ list }: { list: any[] }) {
  return (<div style={{ overflow: 'auto', maxHeight: 420 }}><table><thead><tr><th>Site</th><th>Zone / state</th><th>Engineer</th><th>Folders</th><th>Stages</th><th>Last upload</th><th>Clearance pending</th></tr></thead><tbody>
    {list.slice(0, 300).map((s) => <tr key={s.code + s.name}><td><b>{s.code}</b> {s.name}</td><td>{s.zone} · {s.state}</td><td>{s.engineers}</td><td>{s.filled}/{s.folders}</td>
      <td>{['photos', 'ppt', 'clearance', 'material'].map((k) => <span key={k} title={k} className={'dot ' + s.stages[k]} />)}</td><td>{fmtD(s.lastUpload)}</td><td className={s.clrOverdue ? 'err' : ''}>{s.clrPending.join(', ')}</td></tr>)}
  </tbody></table></div>);
}

function Ask({ api, me, say }: any) {
  const [msgs, setMsgs] = useState<any[]>([]), [q, setQ] = useState(''), [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { sb.from('ops_chats').select('role,content,at').eq('user_email', me.email).order('at', { ascending: false }).limit(40).then(({ data }) => setMsgs((data || []).reverse())); }, []);
  useEffect(() => { box.current?.scrollTo(0, 1e9); }, [msgs, busy]);
  const ask = async (text: string) => {
    if (!text.trim() || busy) return; setQ(''); setBusy(true); setMsgs((m) => [...m, { role: 'user', content: text }]);
    try { const r = await api('ask', { q: text }); setMsgs((m) => [...m, { role: 'assistant', content: r.answer }]); }
    catch (e: any) { setMsgs((m) => [...m, { role: 'assistant', content: '⚠ ' + e.message }]); }
    setBusy(false);
  };
  const ideas = ['Which sites are stuck and who is responsible?', 'List clearance mails overdue by zone', 'Which engineer uploaded the most photos this week?', 'What should we focus on today?', 'Sites in East zone with no PPT yet', 'Summarise open P1 tasks'];
  return (<div className="card">
    <div ref={box} style={{ height: '58vh', overflow: 'auto' }}>
      {!msgs.length && <p className="muted">Ask anything about your sites, engineers, clearances, materials, tasks and visits. Answers use live data from the PPT platform.</p>}
      {msgs.map((m, i) => <div key={i} className={'msg ' + (m.role === 'user' ? 'me' : '')}><div className="md" dangerouslySetInnerHTML={{ __html: m.role === 'user' ? esc(m.content) : md(m.content) }} /></div>)}
      {busy && <p className="muted">🤖 Thinking…</p>}
    </div>
    <div className="chips">{ideas.map((x) => <button key={x} className="btn sm" onClick={() => ask(x)}>{x}</button>)}</div>
    <form className="row" onSubmit={(e) => { e.preventDefault(); ask(q); }}><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type your question…" /><button className="btn pri" style={{ flex: '0 0 auto' }} disabled={busy}>Ask</button>
      <button type="button" className="btn" style={{ flex: '0 0 auto' }} onClick={async () => { await sb.from('ops_chats').delete().eq('user_email', me.email); setMsgs([]); say('Chat cleared'); }}>Clear</button></form>
  </div>);
}

const COLS: [string, string][] = [['open', '🆕 Open'], ['in_progress', '🔧 In progress'], ['done', '✅ Done']];
function Tasks({ api, say, snap, me }: any) {
  const [list, setList] = useState<any[]>([]), [busy, setBusy] = useState(false), [ai, setAi] = useState('');
  const [f, setF] = useState({ kind: 'task', title: '', site_code: '', details: '', priority: 'P3', assignee: '', due: '' });
  const [flt, setFlt] = useState({ q: '', who: '', kind: '' }), [open, setOpen] = useState<any>(null), [over, setOver] = useState('');
  const load = () => sb.from('ops_tasks').select('*').order('created_at', { ascending: false }).limit(1000).then(({ data }) => setList(data || []));
  useEffect(() => { load(); }, []);
  const engineers: string[] = useMemo(() => [...new Set<string>([...(snap?.engineers || []).map((e: any) => e.name), ...(snap?.sites || []).flatMap((s: any) => String(s.engineers || '').split(/[,/&]/).map((x: string) => x.trim()))].filter(Boolean))].sort(), [snap]);
  const site = (snap?.sites || []).find((s: any) => s.code.toUpperCase() === f.site_code.toUpperCase());
  const suggest = async () => {
    if (!f.title) return say('Write a title first'); setBusy(true); setAi('');
    try { const r = await api('triage', { task: { ...f, site } }); setF((x) => ({ ...x, priority: r.priority || x.priority, assignee: r.assignee || x.assignee, due: r.due || x.due })); setAi(r.reason || ''); }
    catch (e: any) { say(e.message); } setBusy(false);
  };
  const add = async (e: any) => {
    e.preventDefault(); if (!f.title) return;
    const { error } = await sb.from('ops_tasks').insert({ ...f, site_code: f.site_code.toUpperCase(), due: f.due || null, ai_note: ai, created_by: me.email });
    if (error) return say(error.message); setF({ kind: f.kind, title: '', site_code: '', details: '', priority: 'P3', assignee: '', due: '' }); setAi(''); load(); say('Saved');
  };
  const move = async (id: string, status: string) => { setList((l) => l.map((t) => (t.id === id ? { ...t, status } : t))); const { error } = await sb.from('ops_tasks').update({ status, updated_at: new Date().toISOString() }).eq('id', id); if (error) { say(error.message); load(); } };
  const shown = list.filter((t) => (!flt.kind || t.kind === flt.kind) && (!flt.who || t.assignee === flt.who) && (!flt.q || (t.title + ' ' + t.site_code + ' ' + t.details).toLowerCase().includes(flt.q.toLowerCase())));
  const today = isoDay(Date.now());
  return (<>
    <form className="card" onSubmit={add}><h3 style={{ marginTop: 0 }}>New task or ticket</h3>
      <div className="row">
        <label style={{ flex: '0 0 120px' }}>Type<select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="task">Task</option><option value="ticket">Ticket / complaint</option></select></label>
        <label style={{ flex: 3 }}>Title<input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. ATG probe not reading at ASF034" required /></label>
        <label>Site code<input list="sites" value={f.site_code} onChange={(e) => setF({ ...f, site_code: e.target.value })} placeholder="ASF034" /></label>
      </div>
      <datalist id="sites">{(snap?.sites || []).map((s: any) => <option key={s.code + s.name} value={s.code}>{s.name}</option>)}</datalist>
      <datalist id="engs">{engineers.map((n) => <option key={n} value={n} />)}</datalist>
      {site && <p className="muted" style={{ margin: '4px 0' }}>{site.name} · {site.zone} · {site.state} · engineer: {site.engineers || '—'}</p>}
      <label style={{ marginTop: 6 }}>Details<textarea rows={2} value={f.details} onChange={(e) => setF({ ...f, details: e.target.value })} /></label>
      <div className="row" style={{ marginTop: 6 }}>
        <label>Priority<select value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}>{['P1', 'P2', 'P3', 'P4'].map((p) => <option key={p}>{p}</option>)}</select></label>
        <label>Assign to<input list="engs" value={f.assignee} onChange={(e) => setF({ ...f, assignee: e.target.value })} /></label>
        <label>Due<input type="date" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} /></label>
        <button type="button" className="btn" disabled={busy} onClick={suggest}>{busy ? '🤖 …' : '🤖 AI suggest priority & owner'}</button>
        <button className="btn pri">Save</button>
      </div>
      {ai && <p className="ok" style={{ marginBottom: 0 }}>🤖 {ai}</p>}
    </form>
    <div className="row" style={{ marginBottom: 10 }}>
      <input placeholder="Search…" value={flt.q} onChange={(e) => setFlt({ ...flt, q: e.target.value })} />
      <select value={flt.who} onChange={(e) => setFlt({ ...flt, who: e.target.value })}><option value="">Everyone</option>{[...new Set(list.map((t) => t.assignee).filter(Boolean))].map((n) => <option key={n}>{n}</option>)}</select>
      <select value={flt.kind} onChange={(e) => setFlt({ ...flt, kind: e.target.value })}><option value="">Tasks and tickets</option><option value="task">Tasks</option><option value="ticket">Tickets</option></select>
    </div>
    <div className="kan">{COLS.map(([k, l]) => {
      const items = shown.filter((t) => t.status === k).sort((a, b) => a.priority.localeCompare(b.priority) || String(a.due || '9').localeCompare(String(b.due || '9')));
      return (<div key={k} className={'col' + (over === k ? ' over' : '')} onDragOver={(e) => { e.preventDefault(); setOver(k); }} onDragLeave={() => setOver('')} onDrop={(e) => { setOver(''); move(e.dataTransfer.getData('id'), k); }}>
        <h3>{l} ({items.length})</h3>
        {items.map((t) => <div key={t.id} className="tk" draggable onDragStart={(e) => e.dataTransfer.setData('id', t.id)} onClick={() => setOpen(t)}>
          <span className={'pill ' + t.priority}>{t.priority}</span> {t.kind === 'ticket' ? '🎫 ' : ''}<b>{t.title}</b>
          <div className="m">{t.site_code && <>📍 {t.site_code} · </>}{t.assignee && <>👷 {t.assignee} · </>}{t.due && <span className={t.status !== 'done' && t.due < today ? 'err' : ''}>📅 {fmtD(t.due)}</span>}</div>
          <div style={{ marginTop: 4 }} onClick={(e) => e.stopPropagation()}>{COLS.filter(([c]) => c !== k).map(([c, cl]) => <button key={c} className="btn sm" style={{ marginRight: 4 }} onClick={() => move(t.id, c)}>→ {cl.slice(2)}</button>)}</div>
        </div>)}
      </div>);
    })}</div>
    {open && <TaskDlg t={open} me={me} close={() => { setOpen(null); load(); }} say={say} />}
  </>);
}

function TaskDlg({ t, me, close, say }: any) {
  const [notes, setNotes] = useState<any[]>([]), [n, setN] = useState('');
  const load = () => sb.from('ops_task_notes').select('*').eq('task_id', t.id).order('at').then(({ data }) => setNotes(data || []));
  useEffect(() => { load(); }, []);
  return (<div style={{ position: 'fixed', inset: 0, background: '#0006', zIndex: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 }} onClick={close}>
    <div className="card" style={{ maxWidth: 620, width: '100%', maxHeight: '90vh', overflow: 'auto' }} onClick={(e) => e.stopPropagation()}>
      <h3 style={{ marginTop: 0 }}><span className={'pill ' + t.priority}>{t.priority}</span> {t.title}</h3>
      <p className="muted">{t.kind === 'ticket' ? 'Ticket' : 'Task'} · {t.site_code || 'no site'} · {t.assignee || 'unassigned'} · due {fmtD(t.due) || '—'} · by {t.created_by}</p>
      {t.details && <p>{t.details}</p>}{t.ai_note && <p className="ok">🤖 {t.ai_note}</p>}
      <h4>Notes</h4>{notes.map((x) => <p key={x.id} style={{ margin: '4px 0' }}><b>{x.by_email}</b> <span className="muted" style={{ fontSize: 12 }}>{new Date(x.at).toLocaleString('en-IN')}</span><br />{x.body}</p>)}
      <form className="row" onSubmit={async (e) => { e.preventDefault(); if (!n.trim()) return; const { error } = await sb.from('ops_task_notes').insert({ task_id: t.id, by_email: me.email, body: n }); if (error) say(error.message); setN(''); load(); }}>
        <input value={n} onChange={(e) => setN(e.target.value)} placeholder="Add an update…" /><button className="btn pri" style={{ flex: '0 0 auto' }}>Add</button></form>
      <p style={{ textAlign: 'right' }}>
        {me.role === 'admin' && <button className="btn" style={{ marginRight: 6, color: 'var(--r)' }} onClick={async () => { if (!confirm('Delete this task?')) return; await sb.from('ops_tasks').delete().eq('id', t.id); close(); }}>Delete</button>}
        <button className="btn" onClick={close}>Close</button></p>
    </div></div>);
}

function Plan({ api, say, snap, me }: any) {
  const monday = (() => { const d = new Date(Date.now() + 5.5 * 3600000); const w = (d.getUTCDay() + 6) % 7; return isoDay(Date.now() - w * 864e5); })();
  const [start, setStart] = useState(monday), [list, setList] = useState<any[]>([]), [sug, setSug] = useState<any[] | null>(null), [note, setNote] = useState(''), [busy, setBusy] = useState(false);
  const [f, setF] = useState({ engineer: '', site_code: '', visit_date: isoDay(Date.now()), slot: 'Full day', purpose: '' });
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i)), end = days[6], today = isoDay(Date.now());
  const load = () => sb.from('ops_visits').select('*').gte('visit_date', start).lte('visit_date', end).order('visit_date').then(({ data }) => setList(data || []));
  useEffect(() => { load(); }, [start]);
  const engineers: string[] = useMemo(() => [...new Set<string>((snap?.engineers || []).map((e: any) => e.name))].sort(), [snap]);
  const plan = async () => { setBusy(true); setSug(null); try { const r = await api('plan', { from: today > start ? today : start, to: end }); setSug(r.visits.map((v: any) => ({ ...v, pick: true }))); setNote(r.note); } catch (e: any) { say(e.message); } setBusy(false); };
  const saveSug = async () => {
    const rows = (sug || []).filter((v) => v.pick).map(({ pick, reason, ...v }) => ({ ...v, ai_reason: reason || '', created_by: me.email }));
    if (!rows.length) return; const { error } = await sb.from('ops_visits').insert(rows); if (error) return say(error.message); setSug(null); load(); say(rows.length + ' visits added');
  };
  const add = async (e: any) => {
    e.preventDefault(); const s = (snap?.sites || []).find((x: any) => x.code.toUpperCase() === f.site_code.toUpperCase());
    const { error } = await sb.from('ops_visits').insert({ ...f, site_code: f.site_code.toUpperCase(), site_name: s?.name || '', created_by: me.email }); if (error) return say(error.message); load(); say('Visit added');
  };
  const setStatus = async (v: any) => { const next = v.status === 'planned' ? 'done' : v.status === 'done' ? 'cancelled' : 'planned'; await sb.from('ops_visits').update({ status: next }).eq('id', v.id); load(); };
  return (<>
    <div className="card row" style={{ alignItems: 'center' }}>
      <button className="btn" style={{ flex: '0 0 auto' }} onClick={() => setStart(addDays(start, -7))}>‹ Prev</button>
      <b style={{ textAlign: 'center' }}>Week {fmtD(start)} – {fmtD(end)}</b>
      <button className="btn" style={{ flex: '0 0 auto' }} onClick={() => setStart(addDays(start, 7))}>Next ›</button>
      <button className="btn pri" style={{ flex: '0 0 auto' }} disabled={busy} onClick={plan}>{busy ? '🤖 Planning…' : '🤖 AI plan this week'}</button>
    </div>
    {sug && <div className="card"><h3 style={{ marginTop: 0 }}>🤖 Suggested visits</h3>{note && <p className="muted">{note}</p>}
      {!sug.length ? <p>No visits suggested.</p> : <table><thead><tr><th></th><th>Date</th><th>Engineer</th><th>Site</th><th>Slot</th><th>Purpose</th><th>Why</th></tr></thead><tbody>
        {sug.map((v, i) => <tr key={i}><td><input type="checkbox" style={{ width: 'auto' }} checked={v.pick} onChange={(e) => setSug(sug.map((x, j) => (j === i ? { ...x, pick: e.target.checked } : x)))} /></td><td>{fmtD(v.visit_date)}</td><td>{v.engineer}</td><td><b>{v.site_code}</b> {v.site_name}</td><td>{v.slot}</td><td>{v.purpose}</td><td className="muted">{v.reason}</td></tr>)}
      </tbody></table>}
      <p><button className="btn pri" onClick={saveSug}>Add ticked visits</button> <button className="btn" onClick={() => setSug(null)}>Discard</button></p></div>}
    <div className="week">{days.map((d) => <div key={d} className={'day' + (d === today ? ' today' : '')}>
      <h4>{new Date(d + 'T00:00:00+05:30').toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' })}</h4>
      {list.filter((v) => v.visit_date === d).map((v) => <div key={v.id} className={'vis ' + v.status} title={(v.purpose || '') + (v.ai_reason ? '\n🤖 ' + v.ai_reason : '') + '\nClick to change status'} onClick={() => setStatus(v)} style={{ cursor: 'pointer' }}>
        <b>{v.engineer}</b><br />{v.site_code} {v.site_name}<br /><span className="muted">{v.slot}{v.purpose ? ' · ' + v.purpose : ''}</span></div>)}
    </div>)}</div>
    <form className="card" onSubmit={add} style={{ marginTop: 12 }}><h3 style={{ marginTop: 0 }}>Add a visit</h3><div className="row">
      <label>Engineer<input list="engs2" required value={f.engineer} onChange={(e) => setF({ ...f, engineer: e.target.value })} /></label>
      <label>Site code<input list="sites2" value={f.site_code} onChange={(e) => setF({ ...f, site_code: e.target.value })} /></label>
      <label>Date<input type="date" required value={f.visit_date} onChange={(e) => setF({ ...f, visit_date: e.target.value })} /></label>
      <label>Slot<select value={f.slot} onChange={(e) => setF({ ...f, slot: e.target.value })}><option>Full day</option><option>Morning</option><option>Afternoon</option></select></label>
      <label style={{ flex: 2 }}>Purpose<input value={f.purpose} onChange={(e) => setF({ ...f, purpose: e.target.value })} placeholder="e.g. finish CCTV photos" /></label>
      <button className="btn pri" style={{ flex: '0 0 auto' }}>Add</button></div>
      <datalist id="engs2">{engineers.map((n) => <option key={n} value={n} />)}</datalist>
      <datalist id="sites2">{(snap?.sites || []).map((s: any) => <option key={s.code + s.name} value={s.code}>{s.name}</option>)}</datalist>
      <p className="muted" style={{ marginBottom: 0, fontSize: 13 }}>Click a visit in the calendar to mark it done → cancelled → planned.</p></form>
  </>);
}

function Reports({ api, say, me }: any) {
  const [list, setList] = useState<any[]>([]), [sel, setSel] = useState<any>(null), [busy, setBusy] = useState('');
  const load = () => sb.from('ops_reports').select('*').order('created_at', { ascending: false }).limit(60).then(({ data }) => { setList(data || []); if (!sel && data?.length) setSel(data[0]); });
  useEffect(() => { load(); }, []);
  const gen = async () => { setBusy('gen'); try { const r = await api('report'); setSel(r.report); load(); } catch (e: any) { say(e.message); } setBusy(''); };
  const mail = async (team: boolean) => {
    setBusy('mail'); try { let to: string[] | undefined; if (team) { const { data } = await sb.from('ops_members').select('email'); to = (data || []).map((x) => x.email); } const r = await api('mail', { id: sel.id, to }); say('Emailed to ' + r.sent + ' recipient(s)'); } catch (e: any) { say(e.message); } setBusy('');
  };
  return (<div className="row" style={{ alignItems: 'start' }}>
    <div className="card" style={{ flex: '0 0 260px' }}>
      <button className="btn pri" style={{ width: '100%' }} disabled={!!busy} onClick={gen}>{busy === 'gen' ? '🤖 Writing… (up to 1 min)' : '🤖 Generate report now'}</button>
      <p className="muted" style={{ fontSize: 13 }}>A daily report is created automatically at 7:45 AM IST and emailed to the team.</p>
      {list.map((r) => <div key={r.id} onClick={() => setSel(r)} style={{ padding: '6px 8px', borderRadius: 8, cursor: 'pointer', background: sel?.id === r.id ? '#e3f4ea' : '' }}><b style={{ fontSize: 13 }}>{r.title}</b><br /><span className="muted" style={{ fontSize: 12 }}>{new Date(r.created_at).toLocaleString('en-IN')} · {r.kind}</span></div>)}
      {!list.length && <p className="muted">No reports yet.</p>}
    </div>
    <div className="card" style={{ flex: 1 }}>{sel ? <>
      <div className="row" style={{ justifyContent: 'flex-end' }}><span style={{ flex: 1 }} />
        <button className="btn" style={{ flex: '0 0 auto' }} disabled={!!busy} onClick={() => mail(false)}>✉ Email me</button>
        <button className="btn" style={{ flex: '0 0 auto' }} disabled={!!busy} onClick={() => mail(true)}>✉ Email team</button>
        <button className="btn" style={{ flex: '0 0 auto' }} onClick={() => { const w = window.open(''); if (w) { w.document.write('<html><head><title>' + esc(sel.title) + '</title><style>body{font-family:Arial;max-width:800px;margin:30px auto}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:4px 8px}</style></head><body><h2>' + esc(sel.title) + '</h2>' + md(sel.body) + '</body></html>'); w.document.close(); w.print(); } }}>🖨 Print / PDF</button></div>
      <h2>{sel.title}</h2>{sel.stats && Object.keys(sel.stats).length > 0 && <div className="grid" style={{ marginBottom: 10 }}>{Object.entries(sel.stats).map(([k, v]: any) => <div key={k} className="kpi" style={{ cursor: 'default' }}><b>{v}</b><span>{k}</span></div>)}</div>}
      <div className="md" dangerouslySetInnerHTML={{ __html: md(sel.body) }} /></> : <p className="muted">Generate the first report.</p>}</div>
  </div>);
}

function Team({ say, me }: any) {
  const [list, setList] = useState<any[]>([]), [f, setF] = useState({ email: '', name: '', role: 'member' });
  const load = () => sb.from('ops_members').select('*').order('created_at').then(({ data }) => setList(data || []));
  useEffect(() => { load(); }, []);
  return (<div className="card"><h3 style={{ marginTop: 0 }}>Team members</h3>
    <p className="muted">Only people on this list can see data. They sign up on the login page with the same email.</p>
    <table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th /></tr></thead><tbody>{list.map((m) => <tr key={m.email}><td>{m.name}</td><td>{m.email}</td><td>{m.role}</td>
      <td>{m.email !== me.email && <button className="btn sm" onClick={async () => { if (!confirm('Remove ' + m.email + '?')) return; const { error } = await sb.from('ops_members').delete().eq('email', m.email); if (error) say(error.message); load(); }}>Remove</button>}</td></tr>)}</tbody></table>
    <form className="row" style={{ marginTop: 10 }} onSubmit={async (e) => { e.preventDefault(); const { error } = await sb.from('ops_members').insert({ ...f, email: f.email.trim().toLowerCase() }); if (error) return say(error.message); setF({ email: '', name: '', role: 'member' }); load(); say('Added'); }}>
      <label>Name<input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label>Email<input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
      <label style={{ flex: '0 0 130px' }}>Role<select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="member">Member</option><option value="admin">Admin</option></select></label>
      <button className="btn pri" style={{ flex: '0 0 auto' }}>Add</button></form>
  </div>);
}
