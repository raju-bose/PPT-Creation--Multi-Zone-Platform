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
    '#pss form button{background:#0b6b3a;color:#fff;border:0;border-radius:8px;padding:0 14px;font-weight:600;cursor:pointer}#pss form button:disabled{opacity:.5}' +
    '#pss .pss-at{background:#eef3f0!important;color:#0b6b3a!important;border:1px solid #bcd!important;font-size:18px;padding:0 10px!important}' +
    '#pss-files{display:flex;flex-wrap:wrap;gap:6px;padding:0 10px}#pss-files:not(:empty){padding-top:8px;border-top:1px solid #dde3e0}' +
    '.pss-chip{background:#eef3f0;border:1px solid #cdd;border-radius:14px;padding:3px 8px;font-size:12px;display:flex;gap:6px;align-items:center;max-width:100%}' +
    '.pss-chip span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:240px}.pss-chip button{border:0;background:none;cursor:pointer;color:#900;font-size:14px;padding:0}' +
    '.pss-f{display:block;font-size:12px;opacity:.9;margin-top:4px}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  var tab = document.createElement('button'); tab.id = 'pss-tab'; tab.type = 'button'; tab.textContent = '💬 PPT Support'; tab.title = 'Ask AI';
  var p = document.createElement('div'); p.id = 'pss'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'PPT Support');
  p.innerHTML = '<header><span>💬 PPT Support</span><span><button type="button" data-x="clr" title="New chat">⟲</button> <button type="button" data-x="close" title="Close">✕</button></span></header>' +
    '<div id="pss-log"></div><div id="pss-files"></div><form><button type="button" class="pss-at" title="Attach PDF, Word, Excel, PowerPoint or image" aria-label="Attach file">📎</button><input type="file" hidden multiple accept=".pdf,.docx,.xlsx,.xls,.xlsm,.csv,.pptx,.txt,image/*"><textarea placeholder="Ask any question… (📎 to attach a file)" aria-label="Your question"></textarea><button type="submit">Send</button></form>';
  document.body.appendChild(tab); document.body.appendChild(p);
  var log = p.querySelector('#pss-log'), ta = p.querySelector('textarea'), btn = p.querySelector('form button[type=submit]'), msgs = [];
  var fin = p.querySelector('input[type=file]'), fbox = p.querySelector('#pss-files'), pend = [], MAXB = 3 * 1024 * 1024;
  p.querySelector('.pss-at').onclick = function () { fin.click(); };
  function chips() {
    fbox.innerHTML = '';
    pend.forEach(function (f, i) { var c = document.createElement('div'); c.className = 'pss-chip'; c.innerHTML = '<span></span><button type="button" title="Remove">✕</button>'; c.firstChild.textContent = '📄 ' + f.name; c.lastChild.onclick = function () { pend.splice(i, 1); chips(); }; fbox.appendChild(c); });
  }
  function b64(blob) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(String(r.result).split(',')[1] || ''); }; r.onerror = no; r.readAsDataURL(blob); }); }
  function shrink(file) {
    return new Promise(function (ok) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () { var k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(function (b) { ok(b || file); }, 'image/jpeg', 0.82); };
      im.onerror = function () { URL.revokeObjectURL(u); ok(file); };
      im.src = u;
    });
  }
  fin.onchange = function () {
    var list = Array.prototype.slice.call(fin.files || []); fin.value = '';
    list.forEach(function (file) {
      if (pend.length >= 3) { add('pss-e', 'You can attach up to 3 files at a time.'); return; }
      var img = /^image\//.test(file.type), ext = (file.name.split('.').pop() || '').toLowerCase();
      if (!img && ['pdf', 'docx', 'xlsx', 'xls', 'xlsm', 'csv', 'pptx', 'txt'].indexOf(ext) < 0) { add('pss-e', '"' + file.name + '": use PDF, Word (.docx), Excel, PowerPoint (.pptx) or an image.'); return; }
      (img ? shrink(file) : Promise.resolve(file)).then(function (b) {
        if (b.size > MAXB) { add('pss-e', '"' + file.name + '" is larger than 3 MB. Please send a smaller file.'); return; }
        return b64(b).then(function (d) { pend.push({ name: img ? file.name.replace(/\.[^.]+$/, '') + '.jpg' : file.name, type: img ? 'image/jpeg' : file.type, data: d, size: b.size }); chips(); });
      });
    });
  };
  function add(cls, t) { var d = document.createElement('div'); d.className = 'pss-m ' + cls; d.textContent = t; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; }
  function hello() { log.innerHTML = ''; msgs = []; add('pss-a', 'Hi! I am PPT Support. Ask me anything about the platform, IP scheme, PPT, site work or networking.'); }
  hello();
  tab.onclick = function () { p.classList.add('open'); tab.style.display = 'none'; ta.focus(); };
  p.querySelector('[data-x=close]').onclick = function () { p.classList.remove('open'); tab.style.display = ''; };
  p.querySelector('[data-x=clr]').onclick = hello;
  ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); p.querySelector('form').requestSubmit(); } });
  p.querySelector('form').onsubmit = function (e) {
    e.preventDefault(); var q = ta.value.trim(); if ((!q && !pend.length) || btn.disabled) return;
    var tot = pend.reduce(function (a, f) { return a + f.size; }, 0);
    if (tot > MAXB) { add('pss-e', 'Attachments together must be under 3 MB.'); return; }
    var files = pend; pend = []; chips();
    ta.value = ''; var um = add('pss-u', q || '(file attached)');
    files.forEach(function (f) { var s2 = document.createElement('span'); s2.className = 'pss-f'; s2.textContent = '📎 ' + f.name; um.appendChild(s2); });
    if (files.length) msgs.forEach(function (m) { if (m.files) { m.text = (m.text || '') + ' [attached earlier: ' + m.files.map(function (f) { return f.name; }).join(', ') + ']'; delete m.files; } });
    var um2 = { role: 'user', text: q }; if (files.length) um2.files = files.map(function (f) { return { name: f.name, type: f.type, data: f.data }; }); msgs.push(um2);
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
/* live status (who is online on which page) */
(function () { if (document.querySelector('script[src^="/assets/live.js"]')) return; var s = document.createElement('script'); s.src = '/assets/live.js'; s.defer = true; document.head.appendChild(s); })();

/* Auto clean-up of old data kept on the device (runs once a day): expired site lists, the old file cache, leftover shared files. */
(function(){try{var D=864e5,now=Date.now(),last=+localStorage.getItem('ppt-clean-at')||0;if(now-last<D)return;localStorage.setItem('ppt-clean-at',now);
Object.keys(localStorage).forEach(function(k){if(k.indexOf('ppt-list-cache:')===0){try{var c=JSON.parse(localStorage.getItem(k));if(!c||now-c.t>3*D)localStorage.removeItem(k)}catch(e){localStorage.removeItem(k)}}});
if(window.caches)caches.keys().then(function(ks){ks.forEach(function(k){if(k==='ppt-shell-v1'||(k==='clr-share'&&location.pathname.indexOf('/clearance')!==0))caches.delete(k)})});}catch(e){}})();

/* Activity monitor: tell the server every 2 minutes that this signed-in page is open, so the sign-in time can be measured. */
(function(){
  if (window.__pingOn) return; window.__pingOn = 1;
  var last = 0;
  function ping(){
    if (document.hidden || Date.now() - last < 100000) return; last = Date.now();
    try { fetch('/api/app', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'ping', page: location.pathname }), keepalive: true }).catch(function(){}); } catch (e) {}
  }
  setInterval(ping, 120000);
  document.addEventListener('visibilitychange', function(){ if (!document.hidden) ping(); });
  setTimeout(ping, 5000);
})();
