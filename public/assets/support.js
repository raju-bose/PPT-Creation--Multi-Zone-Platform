/* PPT Support: side chat panel that asks Gemini via /api/support. */
(function () {
  if (window.__pptSupport) return; window.__pptSupport = 1;
  var css = '#pss-tab{position:fixed;right:0;top:50%;transform:translateY(-50%);z-index:9998;background:#0b6b3a;color:#fff;border:0;border-radius:10px 0 0 10px;padding:12px 8px;writing-mode:vertical-rl;font:600 14px system-ui,sans-serif;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25)}' +
    '#pss{position:fixed;top:0;right:0;height:100%;width:380px;max-width:100vw;z-index:9999;background:#fff;color:#111;display:none;flex-direction:column;box-shadow:-4px 0 16px rgba(0,0,0,.25);font:14px system-ui,sans-serif}' +
    '#pss.open{display:flex}#pss header{display:flex;align-items:center;justify-content:space-between;padding:12px 14px;background:#0b6b3a;color:#fff;font-weight:600;font-size:16px}' +
    '#pss header button{background:transparent;border:0;color:#fff;font-size:20px;cursor:pointer}#pss-log{flex:1;overflow:auto;padding:12px;background:#f5f7f6}' +
    '.pss-m{margin:0 0 10px;padding:9px 11px;border-radius:10px;max-width:88%;white-space:pre-wrap;word-wrap:break-word;line-height:1.4}' +
    '.pss-u{background:#0b6b3a;color:#fff;margin-left:auto}.pss-a{background:#fff;border:1px solid #dde3e0}.pss-e{background:#fde8e8;color:#900}' +
    '#pss form{display:flex;gap:6px;padding:10px;border-top:1px solid #dde3e0}#pss textarea{flex:1;resize:none;height:44px;padding:8px;border:1px solid #bbb;border-radius:8px;font:inherit}' +
    '#pss form button{background:#0b6b3a;color:#fff;border:0;border-radius:8px;padding:0 14px;font-weight:600;cursor:pointer}#pss form button:disabled{opacity:.5}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  var tab = document.createElement('button'); tab.id = 'pss-tab'; tab.type = 'button'; tab.textContent = '💬 PPT Support'; tab.title = 'Ask AI';
  var p = document.createElement('div'); p.id = 'pss'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'PPT Support');
  p.innerHTML = '<header><span>💬 PPT Support</span><span><button type="button" data-x="clr" title="New chat">⟲</button> <button type="button" data-x="close" title="Close">✕</button></span></header>' +
    '<div id="pss-log"></div><form><textarea placeholder="Ask any question…" aria-label="Your question"></textarea><button type="submit">Send</button></form>';
  document.body.appendChild(tab); document.body.appendChild(p);
  var log = p.querySelector('#pss-log'), ta = p.querySelector('textarea'), btn = p.querySelector('form button'), msgs = [];
  function add(cls, t) { var d = document.createElement('div'); d.className = 'pss-m ' + cls; d.textContent = t; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; }
  function hello() { log.innerHTML = ''; msgs = []; add('pss-a', 'Hi! I am PPT Support. Ask me anything about the platform, IP scheme, PPT, site work or networking.'); }
  hello();
  tab.onclick = function () { p.classList.add('open'); tab.style.display = 'none'; ta.focus(); };
  p.querySelector('[data-x=close]').onclick = function () { p.classList.remove('open'); tab.style.display = ''; };
  p.querySelector('[data-x=clr]').onclick = hello;
  ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); p.querySelector('form').requestSubmit(); } });
  p.querySelector('form').onsubmit = function (e) {
    e.preventDefault(); var q = ta.value.trim(); if (!q || btn.disabled) return;
    ta.value = ''; add('pss-u', q); msgs.push({ role: 'user', text: q });
    var w = add('pss-a', 'Thinking…'); btn.disabled = true;
    fetch('/api/support', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: msgs }) })
      .then(function (r) { return r.json().catch(function () { return { ok: false, error: 'Server error (' + r.status + ')' }; }); })
      .then(function (j) {
        if (j.ok) { w.textContent = j.answer.replace(/\*\*(.+?)\*\*/g, '$1'); msgs.push({ role: 'model', text: j.answer }); }
        else { w.className = 'pss-m pss-e'; w.textContent = j.error || 'Failed'; msgs.pop(); }
      })
      .catch(function () { w.className = 'pss-m pss-e'; w.textContent = 'Network error. Please try again.'; msgs.pop(); })
      .then(function () { btn.disabled = false; log.scrollTop = log.scrollHeight; });
  };
})();
