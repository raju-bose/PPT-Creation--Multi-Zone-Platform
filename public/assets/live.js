/* Live status: who is working where right now – NRO platform, PPT Projects, Clearance mail,
   Material Balance Sheet and Material Reconciliation. Loaded on every page by support.js.
   Each open page sends a beat every 30 s (with the RO folder that is open); the green chip shows
   who is online, and tapping it lists each person with the page and RO. */
(function () {
  if (window.__pptLive) return; window.__pptLive = 1;
  var P = location.pathname;
  var page = /^\/clearance/.test(P) ? 'clearance' : /^\/materials/.test(P) ? 'materials' : /^\/reco/.test(P) ? 'reco' : /projects/.test(P) ? 'projects' : 'nro';
  var LABEL = { nro: 'NRO platform', projects: 'PPT Projects', clearance: 'Clearance mail', materials: 'Material Balance Sheet', reco: 'Material Reconciliation' };
  var ICON = { nro: '📷', projects: '📊', clearance: '📨', materials: '🧾', reco: '📦' };
  var tab = (Math.random().toString(36).slice(2) + Date.now().toString(36)).slice(0, 20);
  var open = false, last = null, timer = null;
  var css = '#lv-chip{position:fixed;left:12px;top:50%;transform:translateY(-50%);z-index:9997;background:#0b6b3a;color:#fff;border:0;border-radius:0 10px 10px 0;margin-left:-12px;padding:10px 8px;writing-mode:vertical-rl;font:600 13px system-ui,sans-serif;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25)}' +
    '#lv-chip i{display:inline-block;width:8px;height:8px;border-radius:50%;background:#5dff9a;margin-bottom:6px;box-shadow:0 0 6px #5dff9a}' +
    '#lv-pan{position:fixed;left:0;top:50%;transform:translateY(-50%);z-index:9998;width:300px;max-width:88vw;max-height:70vh;overflow:auto;background:#fff;color:#1b2430;border-radius:0 12px 12px 0;box-shadow:0 6px 24px rgba(0,0,0,.3);font:13px system-ui,sans-serif}' +
    '#lv-pan h4{margin:0;padding:10px 12px;background:#0b6b3a;color:#fff;font-size:14px;display:flex;justify-content:space-between;align-items:center}' +
    '#lv-pan h4 button{background:none;border:0;color:#fff;font-size:16px;cursor:pointer}' +
    '#lv-pan .g{padding:6px 12px 2px;font-weight:700;color:#0b6b3a;border-top:1px solid #e6eaef}#lv-pan .u{padding:3px 12px 3px 22px}#lv-pan .u small{color:#6b7480}#lv-pan .e{padding:12px;color:#6b7480}';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function curRo() {
    try { if (typeof CUR !== 'undefined' && CUR) return String(CUR); } catch (e) {}
    var m = /site=([A-Za-z0-9_-]+)/.exec(location.hash || ''); return m ? m[1] : '';
  }
  function ago(ms) { var s = Math.max(0, Math.round(ms / 1000)); return s < 45 ? 'now' : Math.round(s / 60) + ' min ago'; }
  function when(t) { if (!t) return ''; var d = new Date(t), s = (Date.now() - t) / 1000;
    var rel = s < 3600 ? Math.max(1, Math.round(s / 60)) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' h ago' : Math.round(s / 86400) + ' d ago';
    return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) + ' (' + rel + ')'; }
  function people(j) {
    // one line per person and page (several tabs of the same page count once)
    var seen = {}, out = [];
    (j.users || []).forEach(function (u) { var k = u.name + '|' + u.page + '|' + (u.ro || ''); if (seen[k]) return; seen[k] = 1; out.push(u); });
    return out;
  }
  function draw() {
    var j = last; if (!j || !document.body) return;
    var list = people(j), names = {}; list.forEach(function (u) { names[u.name] = 1; });
    var n = Object.keys(names).length;
    var chip = document.getElementById('lv-chip');
    if (!chip) { chip = document.createElement('button'); chip.id = 'lv-chip'; chip.type = 'button'; chip.title = 'Who is online now'; chip.onclick = function () { open = !open; draw(); }; document.body.appendChild(chip); }
    chip.innerHTML = '<i></i>' + n + ' online';
    var pan = document.getElementById('lv-pan');
    if (!open) { if (pan) pan.remove(); chip.hidden = false; return; }
    chip.hidden = true;
    if (!pan) { pan = document.createElement('div'); pan.id = 'lv-pan'; document.body.appendChild(pan); }
    var html = '<h4><span>🟢 Online now · ' + n + '</span><button type="button" id="lv-x" title="Close">✕</button></h4>';
    var any = false;
    ['nro', 'projects', 'clearance', 'materials', 'reco'].forEach(function (pg) {
      var us = list.filter(function (u) { return u.page === pg; }); if (!us.length) return; any = true;
      html += '<div class="g">' + ICON[pg] + ' ' + LABEL[pg] + ' (' + us.length + ')</div>' + us.map(function (u) {
        return '<div class="u">' + esc(u.name) + (u.name === j.me ? ' <small>(you)</small>' : '') + (u.ro ? ' · <b>' + esc(u.ro) + '</b>' : '') + ' <small>' + ago(j.now - u.at) + '</small></div>';
      }).join('');
    });
    if (!any) html += '<div class="e">No one else is online right now.</div>';
    if (j.last) {
      html += '<h4 style="margin-top:4px"><span>🕒 Last worked on</span></h4>';
      ['nro', 'projects', 'clearance', 'materials', 'reco'].forEach(function (pg) {
        var ls = (j.last[pg] || []).filter(function (x) { return x.name; });
        html += '<div class="g">' + ICON[pg] + ' ' + LABEL[pg] + '</div>' + (ls.length ? ls.map(function (x) {
          return '<div class="u">' + esc(x.name) + (x.ro ? ' · <b>' + esc(x.ro) + '</b>' : '') + ' <small>' + when(x.at) + '</small></div>';
        }).join('') : '<div class="u"><small>No work yet</small></div>');
      });
    }
    if (j.admin) html += '<a href="/activity/" target="_blank" style="display:block;margin-top:8px;padding:7px;border-radius:6px;background:#1565c0;color:#fff;text-align:center;text-decoration:none;font-weight:600">📜 Full activity log</a>';
    pan.innerHTML = html;
    document.getElementById('lv-x').onclick = function () { open = false; draw(); };
  }
  function beat() {
    if (document.hidden) return;
    fetch('/api/live', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'beat', tab: tab, page: page, ro: curRo() }) })
      .then(function (r) { return r.json(); }).then(function (j) { if (j && j.ok) { last = j; draw(); } else if (j && j.error) { var c = document.getElementById('lv-chip'); if (c) c.remove(); } }).catch(function () {});
  }
  function leave() { try { navigator.sendBeacon('/api/live', new Blob([JSON.stringify({ action: 'leave', tab: tab })], { type: 'application/json' })); } catch (e) {} }
  function start() {
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    beat(); timer = setInterval(beat, 30000);
    var ro = curRo(); setInterval(function () { var r = curRo(); if (r !== ro) { ro = r; beat(); } }, 3000);   // a new RO folder opened: tell the others at once
    document.addEventListener('visibilitychange', function () { if (document.hidden) leave(); else beat(); });
    window.addEventListener('pagehide', leave);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
