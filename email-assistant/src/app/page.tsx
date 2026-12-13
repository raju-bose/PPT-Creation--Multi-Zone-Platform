'use client';
import { useEffect, useRef, useState } from 'react';
import { createClient, Session } from '@supabase/supabase-js';

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://x', process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'x');
const TONES = ['Formal', 'Polite request', 'Friendly', 'Firm / escalation', 'Apology', 'Thank you'];
const LANGS = ['English', 'Hindi', 'Hinglish', 'Marathi', 'Bengali'];
const LENGTHS = ['Short', 'Medium', 'Detailed'];
const IDEAS = [
  'Request clearance mail for site ASF034 – ATG and CCTV work completed on 12/12, photos attached',
  'Ask engineer to visit site tomorrow to finish pending photos and PPT',
  'Remind accounts team: claim for November travel is pending for 15 days',
  'Inform client that material delivery is delayed by 2 days due to transport issue',
];

export default function Page() {
  const [session, setSession] = useState<Session | null>(null), [ready, setReady] = useState(false), [me, setMe] = useState<any>(null);
  const [toast, setToastS] = useState(''); const tt = useRef<any>(null);
  const say = (t: string) => { setToastS(t); clearTimeout(tt.current); tt.current = setTimeout(() => setToastS(''), 3500); };
  useEffect(() => {
    sb.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s)); return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => { if (!session) { setMe(null); return; } sb.from('em_members').select('*').ilike('email', session.user.email || '').maybeSingle().then(({ data }) => setMe(data || false)); }, [session]);
  if (!ready) return null;
  if (!session) return <Login />;
  if (me === null) return <main className="muted">Loading…</main>;
  if (me === false) return (<main className="login"><div className="card"><h2>Almost there</h2><p>You are signed in as <b>{session.user.email}</b>, but this email is not on the team list yet. Ask the admin to add you.</p><button className="btn" onClick={() => sb.auth.signOut()}>Sign out</button></div></main>);
  return (<>
    <header><h1>✉️ AI Email Assistant <small>· Aditya Infonet</small></h1><small>{me.name || me.email}</small><button className="btn sm" onClick={() => sb.auth.signOut()}>Sign out</button></header>
    <EmDash me={me} />
    <Writer me={me} setMe={setMe} say={say} />
    {toast && <div className="toast">{toast}</div>}
  </>);
}

function Login() {
  const [mode, setMode] = useState<'in' | 'up' | 'link'>('in'), [email, setEmail] = useState(''), [pw, setPw] = useState(''), [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  const go = async (e: any) => {
    e.preventDefault(); setBusy(true); setMsg('');
    try {
      if (mode === 'in') { const { error } = await sb.auth.signInWithPassword({ email, password: pw }); if (error) throw error; }
      if (mode === 'up') { const { error } = await sb.auth.signUp({ email, password: pw, options: { emailRedirectTo: location.origin } }); if (error) throw error; setMsg('Check your email to confirm your account, then sign in.'); }
      if (mode === 'link') { const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin, shouldCreateUser: false } }); if (error) throw error; setMsg('A sign-in link was sent to your email.'); }
    } catch (er: any) { setMsg(er.message || String(er)); }
    setBusy(false);
  };
  const L = (m: typeof mode, t: string) => <a href="#" onClick={(e) => { e.preventDefault(); setMode(m); setMsg(''); }}>{t}</a>;
  return (<main className="login"><form className="card" onSubmit={go}>
    <h2 style={{ marginTop: 0 }}>✉️ AI Email Assistant</h2><p className="muted">Type a few points – AI writes the professional email.</p>
    <label>Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
    {mode !== 'link' && <label style={{ marginTop: 8 }}>Password<input type="password" required minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} /></label>}
    <p><button className="btn pri" disabled={busy} style={{ width: '100%' }}>{mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : 'Email me a sign-in link'}</button></p>
    {msg && <p className={/check|sent/i.test(msg) ? 'ok' : 'err'}>{msg}</p>}
    <p className="muted" style={{ fontSize: 13 }}>{mode !== 'in' && <>{L('in', 'Sign in')} · </>}{mode !== 'up' && <>{L('up', 'First time? Create account')} · </>}{mode !== 'link' && L('link', 'Forgot password / email link')}</p>
  </form></main>);
}

function Seg({ list, v, set }: { list: string[]; v: string; set: (x: string) => void }) {
  return <div className="seg">{list.map((x) => <button type="button" key={x} className={x === v ? 'on' : ''} onClick={() => set(x)}>{x}</button>)}</div>;
}

function Writer({ me, setMe, say }: any) {
  const [kind, setKind] = useState('new'), [points, setPoints] = useState(''), [original, setOriginal] = useState(''), [recipient, setRecipient] = useState('');
  const [tone, setTone] = useState('Formal'), [lang, setLang] = useState('English'), [length, setLength] = useState('Medium');
  const [subject, setSubject] = useState(''), [body, setBody] = useState(''), [alts, setAlts] = useState<string[]>([]), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const [hist, setHist] = useState<any[]>([]), [q, setQ] = useState(''), [sig, setSig] = useState(me.signature || ''), [showSig, setShowSig] = useState(false);
  const [listening, setListening] = useState(false);
  const load = () => sb.from('em_drafts').select('*').eq('user_email', me.email).order('created_at', { ascending: false }).limit(100).then(({ data }) => setHist(data || []));
  useEffect(() => { load(); }, []);
  const write = async () => {
    setBusy(true); setErr('');
    try {
      const { data: s } = await sb.auth.getSession();
      const r = await fetch('/api/write', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (s.session?.access_token || '') }, body: JSON.stringify({ kind, points, original, recipient, tone, lang, length }) });
      const j = await r.json().catch(() => ({ ok: false, error: 'Server error ' + r.status }));
      if (!j.ok) throw new Error(j.error); setSubject(j.subject); setBody(j.body); setAlts(j.alternatives || []); load();
    } catch (e: any) { setErr(e.message); }
    setBusy(false);
  };
  const copy = async (t: string, what: string) => { try { await navigator.clipboard.writeText(t); say(what + ' copied'); } catch { say('Copy failed – select and copy manually'); } };
  const mic = () => {
    const SR: any = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition; if (!SR) return say('Voice typing needs Chrome');
    const r = new SR(); r.lang = lang === 'Hindi' ? 'hi-IN' : lang === 'Marathi' ? 'mr-IN' : lang === 'Bengali' ? 'bn-IN' : 'en-IN'; r.interimResults = false;
    r.onresult = (e: any) => setPoints((p) => (p ? p + '\n' : '') + e.results[0][0].transcript); r.onend = () => setListening(false); r.onerror = () => setListening(false);
    setListening(true); r.start();
  };
  const mailto = 'mailto:' + encodeURIComponent(recipient.match(/[^\s<>]+@[^\s<>]+/)?.[0] || '') + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
  const gmail = 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(recipient.match(/[^\s<>]+@[^\s<>]+/)?.[0] || '') + '&su=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
  const shown = hist.filter((h) => !q || (h.subject + ' ' + h.body + ' ' + h.points).toLowerCase().includes(q.toLowerCase()));
  return (<main><div className="row" style={{ alignItems: 'start' }}>
    <div style={{ flex: 3, minWidth: 300 }}>
      <div className="card">
        <Seg list={['✍️ New email', '↩️ Reply to an email', '✨ Improve my draft']} v={{ new: '✍️ New email', reply: '↩️ Reply to an email', improve: '✨ Improve my draft' }[kind]!} set={(x) => setKind(x.includes('Reply') ? 'reply' : x.includes('Improve') ? 'improve' : 'new')} />
        {kind !== 'new' && <label style={{ marginTop: 10 }}>{kind === 'reply' ? 'Paste the email you received' : 'Paste your draft'}<textarea rows={6} value={original} onChange={(e) => setOriginal(e.target.value)} /></label>}
        <label style={{ marginTop: 10 }}>{kind === 'new' ? 'What should the email say? (a few points)' : 'What should the reply say / extra instructions (optional)'}
          <textarea rows={4} value={points} onChange={(e) => setPoints(e.target.value)} placeholder="e.g. ATG work done at ASF034 on 12/12, request clearance mail, photos attached" /></label>
        <div className="row" style={{ marginTop: 6 }}>
          <button type="button" className="btn" style={{ flex: '0 0 auto' }} onClick={mic}>{listening ? '🎙 Listening…' : '🎤 Speak points'}</button>
          <label style={{ flex: 2 }}>To (name / role / email, optional)<input value={recipient} onChange={(e) => setRecipient(e.target.value)} placeholder="e.g. Mr. Sharma, Territory Manager <sharma@…>" /></label>
        </div>
        {kind === 'new' && !points && <div className="chips">{IDEAS.map((x) => <button key={x} className="btn sm" onClick={() => setPoints(x)}>{x.slice(0, 48)}…</button>)}</div>}
        <p style={{ margin: '10px 0 4px' }} className="muted">Tone</p><Seg list={TONES} v={tone} set={setTone} />
        <div className="row" style={{ marginTop: 8 }}>
          <div><p style={{ margin: '0 0 4px' }} className="muted">Language</p><Seg list={LANGS} v={lang} set={setLang} /></div>
          <div><p style={{ margin: '0 0 4px' }} className="muted">Length</p><Seg list={LENGTHS} v={length} set={setLength} /></div>
        </div>
        <p style={{ marginBottom: 0 }}><button className="btn pri" disabled={busy} onClick={write} style={{ padding: '10px 22px' }}>{busy ? '🤖 Writing…' : body ? '🔄 Write again' : '🤖 Write email'}</button>
          <button className="btn" style={{ marginLeft: 8 }} onClick={() => setShowSig(!showSig)}>✒️ My signature</button></p>
        {showSig && <div style={{ marginTop: 8 }}><textarea rows={4} value={sig} onChange={(e) => setSig(e.target.value)} placeholder={'Regards,\n' + (me.name || 'Your name') + '\nAditya Infonet'} />
          <button className="btn sm" style={{ marginTop: 4 }} onClick={async () => { const { error } = await sb.from('em_members').update({ signature: sig }).ilike('email', me.email); if (error) return say(error.message); setMe({ ...me, signature: sig }); say('Signature saved – added to every email'); }}>Save signature</button></div>}
        {err && <p className="err">{err}</p>}
      </div>
      {body && <div className="card">
        <label>Subject<input value={subject} onChange={(e) => setSubject(e.target.value)} /></label>
        {alts.length > 0 && <div className="chips">{alts.map((a) => <button key={a} className="btn sm" onClick={() => setSubject(a)}>{a}</button>)}</div>}
        <label style={{ marginTop: 8 }}>Email (you can edit)</label>
        <textarea className="out" rows={14} value={body} onChange={(e) => setBody(e.target.value)} />
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn pri" onClick={() => copy(body, 'Email')}>📋 Copy email</button>
          <button className="btn" onClick={() => copy(subject, 'Subject')}>📋 Copy subject</button>
          <a className="btn" href={gmail} target="_blank" rel="noreferrer" style={{ textAlign: 'center', textDecoration: 'none' }}>📨 Open in Gmail</a>
          <a className="btn" href={mailto} style={{ textAlign: 'center', textDecoration: 'none' }}>✉️ Mail app</a>
          <a className="btn" href={'https://wa.me/?text=' + encodeURIComponent(subject + '\n\n' + body)} target="_blank" rel="noreferrer" style={{ textAlign: 'center', textDecoration: 'none' }}>💬 WhatsApp</a>
        </div>
      </div>}
    </div>
    <div className="card" style={{ flex: 1, minWidth: 240, maxHeight: '85vh', overflow: 'auto' }}>
      <h3 style={{ marginTop: 0 }}>🕘 My emails</h3><input placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
      {shown.map((h) => <div key={h.id} className="hist" onClick={() => { setKind(h.kind); setPoints(h.points); setOriginal(h.original); setRecipient(h.recipient); setTone(h.tone); setLang(h.lang); setSubject(h.subject); setBody(h.body); setAlts([]); window.scrollTo(0, 0); }}>
        <b style={{ fontSize: 13 }}>{h.starred ? '⭐ ' : ''}{h.subject || '(no subject)'}</b><br /><span className="muted" style={{ fontSize: 12 }}>{new Date(h.created_at).toLocaleString('en-IN')} · {h.tone} · {h.lang}</span>
        <div style={{ fontSize: 12 }} onClick={(e) => e.stopPropagation()}>
          <a href="#" onClick={async (e) => { e.preventDefault(); await sb.from('em_drafts').update({ starred: !h.starred }).eq('id', h.id); load(); }}>{h.starred ? 'Unstar' : 'Star'}</a> · <a href="#" onClick={async (e) => { e.preventDefault(); await sb.from('em_drafts').delete().eq('id', h.id); load(); }}>Delete</a></div>
      </div>)}
      {!shown.length && <p className="muted">Emails you write appear here.</p>}
    </div>
  </div>{me.role === 'admin' && <Team say={say} me={me} />}</main>);
}

function Team({ say, me }: any) {
  const [list, setList] = useState<any[]>([]), [f, setF] = useState({ email: '', name: '', role: 'member' }), [open, setOpen] = useState(false);
  const load = () => sb.from('em_members').select('email,name,role').order('created_at').then(({ data }) => setList(data || []));
  useEffect(() => { if (open) load(); }, [open]);
  return (<div className="card"><a href="#" onClick={(e) => { e.preventDefault(); setOpen(!open); }}><b>👥 Team members (admin)</b></a>
    {open && <><p className="muted">Only people on this list can use the assistant. They create an account with the same email.</p>
      <table><tbody>{list.map((m) => <tr key={m.email}><td>{m.name}</td><td>{m.email}</td><td>{m.role}</td><td>{m.email !== me.email && <button className="btn sm" onClick={async () => { if (!confirm('Remove ' + m.email + '?')) return; await sb.from('em_members').delete().eq('email', m.email); load(); }}>Remove</button>}</td></tr>)}</tbody></table>
      <form className="row" style={{ marginTop: 8 }} onSubmit={async (e) => { e.preventDefault(); const { error } = await sb.from('em_members').insert({ ...f, email: f.email.trim().toLowerCase() }); if (error) return say(error.message); setF({ email: '', name: '', role: 'member' }); load(); say('Added'); }}>
        <label>Name<input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label>Email<input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
        <label style={{ flex: '0 0 120px' }}>Role<select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="member">Member</option><option value="admin">Admin</option></select></label>
        <button className="btn pri" style={{ flex: '0 0 auto' }}>Add</button></form></>}
  </div>);
}

/** Opening dashboard: how many emails were written, by type, tone, language and day. */
function EmDash({ me }: any) {
  const [rows, setRows] = useState<any[] | null>(null), [open, setOpen] = useState(true), [f, setF] = useState('');
  useEffect(() => { sb.from('em_drafts').select('id,kind,tone,lang,starred,created_at').eq('user_email', me.email).order('created_at', { ascending: false }).limit(1000).then(({ data }) => setRows(data || [])); }, [me.email]);
  if (!rows) return <div className="card muted">Loading dashboard…</div>;
  const day = (t: string) => new Date(t).toISOString().slice(0, 10), today = day(new Date().toISOString());
  const wk = Date.now() - 7 * 864e5;
  const count = (k: string) => Object.entries(rows.reduce((a: any, r) => { const v = r[k] || '—'; a[v] = (a[v] || 0) + 1; return a; }, {})).sort((a: any, b: any) => b[1] - a[1]) as [string, number][];
  const days = [...Array(14)].map((_, i) => day(new Date(Date.now() - (13 - i) * 864e5).toISOString()));
  const perDay = days.map((d) => rows.filter((r) => day(r.created_at) === d).length), max = Math.max(1, ...perDay);
  const kinds: Record<string, string> = { new: 'New email', reply: 'Reply', improve: 'Improve' };
  const tiles: [string, string, number][] = [['all', 'Emails written', rows.length], ['today', 'Today', rows.filter((r) => day(r.created_at) === today).length], ['week', 'Last 7 days', rows.filter((r) => +new Date(r.created_at) > wk).length], ['star', 'Starred', rows.filter((r) => r.starred).length]];
  const list = f === 'today' ? rows.filter((r) => day(r.created_at) === today) : f === 'week' ? rows.filter((r) => +new Date(r.created_at) > wk) : f === 'star' ? rows.filter((r) => r.starred) : [];
  const Bars = ({ data, label }: { data: [string, number][], label: (k: string) => string }) => { const m = Math.max(1, ...data.map((d) => d[1])); return <>{data.slice(0, 6).map(([k, n]) => <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '4px 0' }}><span style={{ width: 110, fontSize: 13 }}>{label(k)}</span><div style={{ flex: 1, background: '#eceff1', borderRadius: 4, height: 12 }}><div style={{ width: (n / m * 100) + '%', background: '#1976d2', height: '100%', borderRadius: 4 }} /></div><b style={{ width: 30, textAlign: 'right' }}>{n}</b></div>)}{!data.length && <span className="muted">Nothing yet.</span>}</>; };
  return (<div className="card"><h3 style={{ marginTop: 0, display: 'flex', justifyContent: 'space-between' }}>📊 Dashboard <button className="btn sm" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show'}</button></h3>
    {open && <>
      <div className="grid">{tiles.map(([k, l, n]) => <div key={k} className="kpi" onClick={() => setF(f === k ? '' : k)} style={f === k ? { borderColor: '#1976d2' } : {}}><b>{n}</b><span>{l} ›</span></div>)}</div>
      {f && f !== 'all' && <div style={{ marginTop: 8 }}><b>{list.length} email(s)</b>{list.slice(0, 20).map((r) => <div key={r.id} className="muted" style={{ fontSize: 13 }}>{new Date(r.created_at).toLocaleString('en-IN')} · {kinds[r.kind] || r.kind} · {r.tone} · {r.lang}</div>)}</div>}
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', marginTop: 12 }}>
        <div><b>Emails per day – last 14 days</b><div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 110, marginTop: 8 }}>{perDay.map((n, i) => <div key={i} title={days[i] + ': ' + n} style={{ flex: 1, background: '#7e57c2', borderRadius: '3px 3px 0 0', height: Math.max(2, n / max * 100) + '%' }} />)}</div><div className="muted" style={{ fontSize: 11, display: 'flex', justifyContent: 'space-between' }}><span>{days[0].slice(5)}</span><span>today</span></div></div>
        <div><b>By type</b><Bars data={count('kind')} label={(k) => kinds[k] || k} /></div>
        <div><b>By tone</b><Bars data={count('tone')} label={(k) => k} /></div>
        <div><b>By language</b><Bars data={count('lang')} label={(k) => k} /></div>
      </div></>}
  </div>);
}
