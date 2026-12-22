/* Access history: asks each viewer's name once, logs every visit, and shows the history to uploaders. */
(function () {
  const API = 'https://vqbghwxzjxhdwgeykpua.supabase.co/functions/v1/visit-plan-north';
  const post = (fn, ...args) => fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ fn, args }) }).then(r => r.json()).catch(() => ({ ok: false, error: 'Cannot reach server.' }));
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const page = /data/.test(location.pathname) ? 'Excel Data' : 'Dashboard';
  const get = k => { try { return localStorage.getItem(k); } catch (x) { return null; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); } catch (x) {} };
  const st = document.createElement('style');
  st.textContent = `.axm{position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;z-index:40;padding:16px}
.axm .card{max-width:430px;width:100%;animation:pop .2s ease}.axm.wide .card{max-width:1000px}
.axm input{width:100%;padding:10px;border:1px solid var(--bd);border-radius:8px;margin:4px 0 10px;background:var(--card);color:var(--txt);font-size:14px}
.axs{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}.axs span{background:var(--bg);border:1px solid var(--bd);border-radius:10px;padding:6px 12px;font-size:12px}.axs b{color:var(--p);font-size:16px}
.axt{display:flex;gap:6px;margin:8px 0;flex-wrap:wrap;align-items:end}.axt input{width:auto;margin:0}.axt label{font-size:11px;color:var(--mut);display:block}
.axtab{display:flex;gap:6px;margin-top:8px}.axtab button{border:1px solid var(--p);background:transparent;color:var(--p);border-radius:16px;padding:5px 12px;cursor:pointer;font-weight:600}.axtab button.on{background:var(--p);color:#fff}
#axWho{font-size:11px;opacity:.85;cursor:pointer;text-decoration:underline}`;
  document.head.appendChild(st);
  /* ---- Neon Dark theme (default) ---- */
  const nt = document.createElement('style');
  nt.textContent = `body[data-t=neon]{--p:#22d3ee;--p2:#a855f7;--a:#f472b6;--ok:#34d399;--warn:#fbbf24;--bad:#fb7185;--bg:#070b14;--card:#0f1626;--txt:#e6f1ff;--mut:#8ea3c0;--bd:#1f2c44;--hd1:#0b1022;--hd2:#4c1d95;
  background:radial-gradient(1200px 600px at 10% -10%,#1e1b4b55,transparent),radial-gradient(900px 500px at 110% 10%,#0e749055,transparent),#070b14;background-attachment:fixed}
body[data-t=neon] header{background:linear-gradient(110deg,#0b1022,#312e81,#4c1d95,#0e7490);background-size:300% 300%;animation:nGrad 12s ease infinite;box-shadow:0 2px 20px #22d3ee33}
@keyframes nGrad{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}
body[data-t=neon] header h1{text-shadow:0 0 12px #22d3ee99}
body[data-t=neon] .card,body[data-t=neon] .kpi,body[data-t=neon] .filters{border-color:#1f2c44;box-shadow:0 0 0 1px #22d3ee14,0 8px 24px #0008;transition:box-shadow .25s,transform .25s,border-color .25s}
body[data-t=neon] .grid>.card:hover,body[data-t=neon] .kpi:hover{border-color:#22d3ee;box-shadow:0 0 18px #22d3ee55,0 0 40px #a855f733;transform:translateY(-3px)}
body[data-t=neon] .kpi b{text-shadow:0 0 14px currentColor}
body[data-t=neon] .btn{box-shadow:0 0 10px #22d3ee55;color:#051018}body[data-t=neon] .btn:hover{box-shadow:0 0 18px #22d3eeaa}
body[data-t=neon] .btn.ghost{color:var(--p);background:transparent}
body[data-t=neon] .hbtn button:hover,body[data-t=neon] .hbtn select:hover{background:#22d3ee33;box-shadow:0 0 12px #22d3ee88}
body[data-t=neon] th{background:linear-gradient(90deg,#0e7490,#6d28d9);color:#fff}
body[data-t=neon] tr:hover td{background:#22d3ee1a!important}
body[data-t=neon] .toc{background:#0b1220ee;backdrop-filter:blur(8px)}body[data-t=neon] .toc a:hover,body[data-t=neon] .toc a.hl{background:linear-gradient(90deg,#22d3ee,#a855f7);color:#051018;box-shadow:0 0 12px #22d3ee88}
body[data-t=neon] .insight{background:linear-gradient(110deg,#0e7490,#6d28d9,#be185d);box-shadow:0 0 24px #a855f744}
body[data-t=neon] .chip{background:linear-gradient(90deg,#22d3ee,#a855f7);color:#051018}
body[data-t=neon] #busy{background:#070b14cc;color:#22d3ee;text-shadow:0 0 10px #22d3ee}
body[data-t=neon] input,body[data-t=neon] select{color-scheme:dark}
body[data-t=neon] .filters input:focus,body[data-t=neon] .filters select:focus,body[data-t=neon] .axm input:focus{outline:none;border-color:#22d3ee;box-shadow:0 0 10px #22d3ee66}`;
  document.head.appendChild(nt);
  const ts = document.getElementById('theme');
  if (ts) { const o = document.createElement('option'); o.value = 'neon'; o.textContent = '✨ Neon Dark (best)'; ts.insertBefore(o, ts.firstChild);
    if (!get('vpTheme')) { ts.value = 'neon'; document.body.dataset.t = 'neon'; } else ts.value = get('vpTheme'); }
  const modal = (html, wide) => { const m = document.createElement('div'); m.className = 'axm' + (wide ? ' wide' : ''); m.innerHTML = `<div class="card">${html}</div>`; document.body.appendChild(m); return m; };
  const log = () => post('hit', get('vpName') || 'Guest', page);
  function askName(force) {
    const m = modal(`<h3 style="font-size:16px;color:var(--p);margin:0 0 6px;text-transform:none">👋 Welcome to the Daily Visit Plan</h3>
      <p style="margin:0 0 10px;color:var(--mut);font-size:13px">Please enter your name (asked only once on this device).</p>
      <input id="axName" placeholder="Your full name" maxlength="60" value="${e(get('vpName') || '')}">
      <button class="btn" id="axGo" style="width:100%">Continue</button>`);
    const inp = m.querySelector('#axName'); setTimeout(() => inp.focus(), 50);
    const go = () => { const v = inp.value.trim(); if (v.length < 2) { inp.style.borderColor = 'var(--bad)'; return; } set('vpName', v); m.remove(); who(); log(); };
    m.querySelector('#axGo').onclick = go; inp.onkeydown = k => { if (k.key === 'Enter') go(); };
    if (force) m.onclick = ev => ev.target === m && m.remove();
  }
  function who() { const sub = document.getElementById('sub'); let w = document.getElementById('axWho');
    if (!w && sub) { w = document.createElement('span'); w.id = 'axWho'; w.title = 'Change name'; w.onclick = () => askName(true); sub.after(w); }
    if (w) w.textContent = '👤 ' + (get('vpName') || 'Guest'); }
  const hb = document.querySelector('.hbtn');
  if (hb) { const b = document.createElement('button'); b.textContent = '👁 Access History'; b.onclick = openHist; hb.appendChild(b); }
  if (hb) { const b = document.createElement('button'); b.textContent = '⚙ Settings'; b.onclick = openSet; hb.appendChild(b); }
  function openSet() {
    const ts = document.getElementById('theme');
    const opts = ts ? ts.innerHTML : '';
    const inst = matchMedia('(display-mode: standalone)').matches;
    const m = modal(`<h3 style="font-size:15px;color:var(--p);text-transform:none;margin:0 0 10px">⚙ Settings</h3>
      <label style="font-size:12px">🎨 Theme colour</label><select id="sT" style="width:100%;padding:9px;border:1px solid var(--bd);border-radius:8px;margin:4px 0 12px;background:var(--card);color:var(--txt)">${opts}</select>
      <label style="font-size:12px">👤 Your name (shown in Access History)</label><input id="sN" maxlength="60" value="${e(get('vpName') || '')}">
      <div style="display:grid;gap:8px;margin-top:4px">
        <button class="btn" id="sI">📱 ${inst ? 'App already installed on this device' : 'Install as mobile / desktop app'}</button>
        <button class="btn ghost" id="sH">👁 Access History (admin)</button>
        <button class="btn ghost" id="sP">🔑 Change upload password</button>
      </div>
      <p id="sTip" style="font-size:12px;color:var(--mut);margin:10px 0 0"></p>
      <div style="display:flex;gap:8px;margin-top:12px"><button class="btn" id="sS">Save</button><button class="btn ghost" id="sX">Close</button></div>`);
    const sT = m.querySelector('#sT'); sT.value = document.body.dataset.t || 'ocean';
    sT.onchange = () => { document.body.dataset.t = sT.value; if (ts) ts.value = sT.value; set('vpTheme', sT.value); };
    m.querySelector('#sI').onclick = async () => {
      if (inst) return;
      if (typeof installApp === 'function' && typeof DEFER !== 'undefined' && DEFER) { await installApp(); return; }
      m.querySelector('#sTip').innerHTML = /iphone|ipad/i.test(navigator.userAgent) ? 'iPhone: tap <b>Share</b> → <b>Add to Home Screen</b>.' : 'Android / PC: open the browser menu (⋮) → <b>Install app</b> or <b>Add to Home screen</b>.';
    };
    m.querySelector('#sH').onclick = () => { m.remove(); openHist(); };
    m.querySelector('#sP').onclick = () => { m.remove(); changePw(); };
    m.querySelector('#sX').onclick = () => m.remove();
    m.querySelector('#sS').onclick = () => { const v = m.querySelector('#sN').value.trim(); if (v.length >= 2 && v !== get('vpName')) { set('vpName', v); who(); log(); } m.remove(); };
    m.onclick = ev => ev.target === m && m.remove();
  }
  let CRED = null, DATA = null, TAB = 'people';
  function openHist() {
    if (!CRED) {
      const m = modal(`<h3 style="font-size:15px;color:var(--p);text-transform:none">👁 Access History – admin login</h3>
        <input id="axU" placeholder="Login (mahesh or avinash)"><input id="axP" type="password" placeholder="Password">
        <div id="axE" style="color:var(--bad);font-size:12px"></div>
        <div style="display:flex;gap:8px"><button class="btn" id="axL">Open</button><button class="btn ghost" id="axC">Cancel</button><button class="btn ghost" id="axPw">🔑 Change password</button></div>`);
      m.querySelector('#axPw').onclick = () => { m.remove(); changePw(); };
      m.querySelector('#axC').onclick = () => m.remove();
      const go = async () => { const u = m.querySelector('#axU').value.trim(), p = m.querySelector('#axP').value; const today = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
        const r = await post('access', u, p, today, today); if (!r.ok) { m.querySelector('#axE').textContent = r.error; return; } CRED = [u, p]; m.remove(); show(r, today, today); };
      m.querySelector('#axL').onclick = go; m.querySelector('#axP').onkeydown = k => { if (k.key === 'Enter') go(); };
      return;
    }
    const today = new Date(Date.now() + 19800000).toISOString().slice(0, 10); post('access', ...CRED, today, today).then(r => r.ok && show(r, today, today));
  }
  function changePw() {
    const m = modal(`<h3 style="font-size:15px;color:var(--p);text-transform:none">🔑 Change password</h3>
      <input id="cU" placeholder="Login (mahesh or avinash)"><input id="cO" type="password" placeholder="Current password">
      <input id="cN" type="password" placeholder="New password (min 6 characters)"><input id="cN2" type="password" placeholder="Confirm new password">
      <div id="cE" style="font-size:12px;margin-bottom:8px"></div>
      <div style="display:flex;gap:8px"><button class="btn" id="cGo">Change</button><button class="btn ghost" id="cX">Close</button></div>`);
    const q = s => m.querySelector(s), msg = (t, ok) => { q('#cE').textContent = t; q('#cE').style.color = ok ? 'var(--ok)' : 'var(--bad)'; };
    q('#cX').onclick = () => m.remove();
    q('#cGo').onclick = async () => { const n = q('#cN').value;
      if (n.length < 6) return msg('New password must be at least 6 characters.');
      if (n !== q('#cN2').value) return msg('New passwords do not match.');
      const r = await post('changePw', q('#cU').value.trim(), q('#cO').value, n);
      if (!r.ok) return msg(r.error); CRED = null; msg('✅ Password changed. Use the new password from now on (also for Upload Excel).', true); };
  }
  function show(r, f, t) {
    DATA = r; document.querySelectorAll('.axm.wide').forEach(x => x.remove());
    const m = modal(`<div class="dhead" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><h3 style="font-size:15px;color:var(--p);margin:0;text-transform:none">👁 Dashboard Access History</h3>
      <div style="display:flex;gap:6px"><button class="btn ghost" id="axX">⬇ Excel</button><button class="btn ghost" id="axK">✕ Close</button></div></div>
      <div class="axt"><div><label>From</label><input type="date" id="axF" value="${f}"></div><div><label>To</label><input type="date" id="axT" value="${t}"></div>
      <button class="btn" id="axR">Show</button><button class="btn ghost" id="axTd">Today</button><button class="btn ghost" id="ax7">Last 7 days</button><button class="btn ghost" id="axAll">All</button></div>
      <div class="axs"><span>Total views <b>${r.rows.length}</b></span><span>Unique people <b>${r.people.length}</b></span><span>Dashboard <b>${r.rows.filter(x => x.page === 'Dashboard').length}</b></span><span>Excel Data page <b>${r.rows.filter(x => x.page !== 'Dashboard').length}</b></span></div>
      <div class="axtab"><button data-t="people">👥 Who viewed</button><button data-t="log">🕒 Full log (time-wise)</button></div>
      <div class="tblwrap" style="max-height:55vh;margin-top:8px" id="axB"></div>`, true);
    const q = s => m.querySelector(s), d0 = n => new Date(Date.now() + 19800000 - n * 864e5).toISOString().slice(0, 10);
    const reload = (a, b) => post('access', ...CRED, a, b).then(x => x.ok && show(x, a, b));
    q('#axK').onclick = () => m.remove(); m.onclick = ev => ev.target === m && m.remove();
    q('#axR').onclick = () => reload(q('#axF').value, q('#axT').value); q('#axTd').onclick = () => reload(d0(0), d0(0)); q('#ax7').onclick = () => reload(d0(6), d0(0)); q('#axAll').onclick = () => reload('2000-01-01', d0(0));
    const body = () => { m.querySelectorAll('.axtab button').forEach(b => b.classList.toggle('on', b.dataset.t === TAB));
      q('#axB').innerHTML = TAB === 'people'
        ? '<table><thead><tr><th>#</th><th>Name</th><th>Views</th><th>First view</th><th>Last view</th></tr></thead><tbody>' + (r.people.map((p, i) => `<tr><td>${i + 1}</td><td><b>${e(p.name)}</b></td><td>${p.views}</td><td>${e(p.first)}</td><td>${e(p.last)}</td></tr>`).join('') || '<tr><td colspan="5">No views in this period.</td></tr>') + '</tbody></table>'
        : '<table><thead><tr><th>Date</th><th>Time</th><th>Name</th><th>Page</th></tr></thead><tbody>' + (r.rows.map(x => `<tr><td>${e(x.d)}</td><td>${e(x.t)}</td><td><b>${e(x.name)}</b></td><td>${e(x.page)}</td></tr>`).join('') || '<tr><td colspan="4">No views in this period.</td></tr>') + '</tbody></table>'; };
    m.querySelectorAll('.axtab button').forEach(b => b.onclick = () => { TAB = b.dataset.t; body(); }); body();
    q('#axX').onclick = () => { if (!window.XLSX) return alert('Excel library not loaded.'); const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.people.map(p => ({ Name: p.name, Views: p.views, 'First view': p.first, 'Last view': p.last }))), 'Who viewed');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.rows.map(x => ({ Date: x.d, Time: x.t, Name: x.name, Page: x.page }))), 'Full log');
      XLSX.writeFile(wb, `Dashboard_Access_History_${q('#axF').value}_to_${q('#axT').value}.xlsx`); };
  }
  who();
  if (get('vpName')) log(); else askName(false);
})();
/* Refresh fix: when a newer day's plan arrives, or the chosen dates have no rows, jump to the latest day.
   A chart error no longer stops the table from showing. */
(function () {
  if (typeof apply !== 'function' || !document.getElementById('fFrom')) return;
  let LM = '';
  const oa = apply;
  apply = function (r) {
    try {
      if (r && r.ok && Array.isArray(r.rows) && r.rows.length) {
        const mx = r.rows.map(x => x.d).sort().pop(), f = document.getElementById('fFrom'), t = document.getElementById('fTo');
        if (!f.value || !t.value || t.value === LM || !r.rows.some(x => x.d >= f.value && x.d <= t.value)) { f.value = ''; t.value = ''; }
        LM = mx;
      }
    } catch (x) {}
    return oa(r);
  };
  ['charts', 'insights', 'animKpis'].forEach(n => { const o = window[n]; if (typeof o === 'function') window[n] = function () { try { return o.apply(this, arguments); } catch (x) { console.warn(n, x); } }; });
})();
