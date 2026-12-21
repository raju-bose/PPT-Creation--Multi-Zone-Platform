/*
 * Smart cable estimate (PPT platform add-on to the Material Evaluation app)
 *
 * Works on the cable runs that cable-rules.js lists (signal 3-core, CAT6 braided, CAT6 4-pair).
 *
 * Decision tree, for every cable run:
 *   1. Is the route distance known (entered, Site Information Sheet, or measured on the drawing)?
 *        yes -> use that distance
 *   2. No: are the building length and width entered?
 *        yes -> linear regression: distance = a + b x (length + width)   (a, b per run type)
 *   3. No  -> the default distance of the cable rule (marked "estimated")
 *   DU looping and indoor dome runs keep their fixed lengths.
 * Line total = sum of (distance + allowance per run) x (1 + extra %), rounded up.  Extra = 20 % by default.
 *
 * The regression numbers and the extra % are fixed settings (no learning), editable in the panel and
 * saved in this browser. Building size is saved per RO code.
 */
(function (root) {
  'use strict';
  const CODES = { signal: '2002045250', braided: '2002386516', cat6: '2002237023' };
  const NAMES = { signal: 'Signal 3-core (ATG / sensors)', braided: 'CAT6 braided (DU)', cat6: 'CAT6 4-pair (looping, CCTV, totem)' };
  const DEF = { extra: 20, roundTo: 5, tankA: 10, tankB: 1.0, duA: 5, duB: 0.8, camA: 8, camB: 1.0, totemA: 10, totemB: 1.2 };
  const KEY = 'pp-ml-cable-rule', BKEY = 'pp-ml-building:';
  const $ = id => document.getElementById(id);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clean = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  const load = (k, d) => { try { return Object.assign({}, d, JSON.parse(localStorage.getItem(k) || '{}')); } catch (e) { return Object.assign({}, d); } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* blocked */ } };
  const ro = () => clean(($('roCode') || {}).value).toUpperCase() || 'SITE';
  const rule = () => load(KEY, DEF);
  const building = () => load(BKEY + ro(), { len: '', wid: '' });

  // Which regression applies to a run, from its label.
  function kind(label) {
    const l = String(label);
    if (/looping/i.test(l)) return 'loop';
    if (/indoor\s+dome/i.test(l)) return 'fixed';
    if (/^totem/i.test(l)) return 'totem';
    if (/^CAM-/i.test(l)) return 'cam';
    if (/^TK-/i.test(l)) return 'tank';
    if (/^DU-/i.test(l)) return 'du';
    return 'du';
  }

  function regression(k, size, R) {
    const a = Number(R[k + 'A']), b = Number(R[k + 'B']);
    return Math.round((a + b * size) * 10) / 10;
  }

  // The decision tree for one run.
  function decide(run, size, R, allowance) {
    const k = kind(run.label);
    if (k === 'loop' || k === 'fixed') return { dist: run.dist, allow: run.allow || 0, how: 'fixed length', node: 'fixed' };
    if (!run.est) return { dist: run.dist, allow: allowance, how: 'measured / given', node: 'known' };
    if (size > 0) return { dist: regression(k, size, R), allow: allowance, how: 'regression: ' + R[k + 'A'] + ' + ' + R[k + 'B'] + ' x ' + size + ' m', node: 'regression' };
    return { dist: run.dist, allow: allowance, how: 'default (no building size)', node: 'default' };
  }

  function compute() {
    if (!root.cableRules) return null;
    const base = root.cableRules.compute(root), R = rule(), B = building();
    const size = (Number(B.len) || 0) + (Number(B.wid) || 0);
    const allowance = Number(base.settings && base.settings.allowance) || 0;
    const keys = (base.routes || []).map(r => String(r.key));
    const indoor = ((base.lines[CODES.cat6] || {}).runs || []).filter(r => /indoor\s+dome/i.test(r.label)).length;
    const x = { size, tanks: keys.filter(k => /^TK-/.test(k)).length, dus: keys.filter(k => /^DU-/.test(k)).length, cams: (base.cameras || []).length, indoor, totem: keys.includes('TOTEM') ? 1 : 0 };
    const out = { size, R, x, lines: {} };
    Object.entries(CODES).forEach(([name, code]) => {
      const L = base.lines[code] || { runs: [] };
      const runs = L.runs.map(r => Object.assign({ label: r.label, was: r.len }, decide(r, size, R, r.allow === 0 && kind(r.label) !== 'loop' && kind(r.label) !== 'fixed' ? 0 : allowance)));
      runs.forEach(r => { r.len = r.dist + r.allow; });
      const sum = runs.reduce((a, r) => a + r.len, 0);
      const step = Math.max(1, Number(R.roundTo) || 5);
      const qty = runs.length ? Math.ceil(sum * (1 + (Number(R.extra) || 0) / 100) / step) * step : NaN;
      out.lines[name] = { code, runs, sum, qty, ruleQty: L.qty };
    });
    return out;
  }

  function apply(res) {
    const rows = root.materials || [];
    let n = 0;
    Object.values(res.lines).forEach(L => {
      const i = rows.findIndex(r => clean(r[0]) === L.code);
      if (i < 0 || !Number.isFinite(L.qty)) return;
      rows[i][2] = String(L.qty); n++;
    });
    if (root.drawRows) root.drawRows();
    if (root.executed && root.executed.materials) root.executed.materials = rows.map(r => r.slice());
    return n;
  }

  /* ---------- panel ---------- */
  let panel;
  function ensure() {
    if (panel) return panel;
    const css = document.createElement('style');
    css.textContent = '.mlc{background:#fff;border:1px solid #d8e2e8;border-radius:16px;margin:0 0 16px;overflow:hidden}.mlc header{padding:16px 18px;border-bottom:1px solid #e3e8ef;background:linear-gradient(90deg,#eef4ff,#fff)}.mlc h2{margin:0;font-size:17px}.mlc header p{margin:4px 0 0;font-size:12px;color:#5b6b7b}' +
      '.mlcRow{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;padding:14px 18px;border-bottom:1px solid #eef2f6}.mlcRow label{font-size:11px;font-weight:600;color:#5b6b7b}.mlcRow input{display:block;width:100%;margin-top:4px;padding:7px 9px;border:1px solid #d8e2e8;border-radius:8px;font:inherit;font-size:13px}' +
      '.mlcTree{padding:12px 18px;font-size:12px;color:#33475b;background:#f8fafc;border-bottom:1px solid #eef2f6;line-height:1.7}.mlcTree b{color:#1f3a68}' +
      '.mlcGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px;padding:14px 18px}.mlcBox{border:1px solid #e3e8ef;border-radius:12px;overflow:hidden}.mlcBox h3{margin:0;padding:10px 12px;font-size:13px;background:#f8fafc;display:flex;justify-content:space-between;gap:8px}.mlcBox h3 small{font-weight:400;color:#5b6b7b}' +
      '.mlcBox table{width:100%;border-collapse:collapse;font-size:12px}.mlcBox td{padding:5px 10px;border-top:1px solid #eef2f6}.mlcBox td.n{text-align:right;white-space:nowrap;font-family:monospace}.mlcBox tr.regression td{background:#eef4ff}.mlcBox tr.default td{background:#fff4dc}' +
      '.mlcBtns{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:0 18px 16px}.mlcBtns button{border:1px solid #1f3a68;background:#1f3a68;color:#fff;border-radius:10px;padding:8px 14px;font:600 12px inherit;cursor:pointer}.mlcBtns button.alt{background:#fff;color:#1f3a68}.mlcMsg{font-size:12px;color:#14804a}';
    document.head.appendChild(css);
    panel = document.createElement('section'); panel.className = 'mlc'; panel.id = 'mlCablePanel';
    const after = $('cablePanel');
    if (after && after.parentNode) after.insertAdjacentElement('afterend', panel);
    else (($('evaluationPage')) || document.body).appendChild(panel);
    return panel;
  }

  function render(msg) {
    const res = compute(); if (!res) return;
    const p = ensure(), R = res.R, B = building();
    const num = (k, label, step, val) => '<label>' + label + '<input type="number" step="' + step + '" data-k="' + k + '" value="' + esc(val) + '"></label>';
    const box = name => {
      const L = res.lines[name];
      return '<div class="mlcBox"><h3><span>' + NAMES[name] + '</span><span><b>' + (Number.isFinite(L.qty) ? L.qty + ' m' : '—') + '</b> <small>(rule: ' + (Number.isFinite(L.ruleQty) ? L.ruleQty + ' m' : '—') + ')</small></span></h3><table><tbody>' +
        L.runs.map(r => '<tr class="' + r.node + '"><td>' + esc(r.label) + '<br><small>' + esc(r.how) + '</small></td><td class="n">' + r.dist + (r.allow ? ' + ' + r.allow : '') + '</td><td class="n">' + Math.round(r.len) + ' m</td></tr>').join('') +
        '</tbody><tfoot><tr><td>Sum ' + Math.round(L.sum) + ' m + ' + R.extra + '% extra, rounded up</td><td></td><td class="n"><b>' + (Number.isFinite(L.qty) ? L.qty + ' m' : '—') + '</b></td></tr></tfoot></table></div>';
    };
    const bsq = root.tankDuRules && root.tankDuRules.readBuildingSqm ? root.tankDuRules.readBuildingSqm(root) : null;
    p.innerHTML = '<header><h2>🧠 Smart cable estimate — decision tree + linear regression</h2><p>Each cable run goes through the decision tree; a run with no known distance is estimated from the building size by linear regression, then ' + esc(R.extra) + '% extra is added to every line.' + (bsq ? ' Drawings show a ' + bsq.sqm + ' sqm sales building (' + esc(bsq.source) + ').' : '') + '</p></header>' +
      '<div class="mlcRow">' + num('len', 'Building length (m) — ' + esc(ro()), '0.5', B.len) + num('wid', 'Building width (m)', '0.5', B.wid) +
      '<label>Length + width<input disabled value="' + (res.size ? res.size + ' m' : '—') + '"></label>' + num('extra', 'Extra cable (%)', '1', R.extra) + num('roundTo', 'Round up to (m)', '1', R.roundTo) + '</div>' +
      '<div class="mlcRow">' + num('tankA', 'Tank run: a (m)', '0.5', R.tankA) + num('tankB', 'Tank run: b (× L+W)', '0.05', R.tankB) + num('duA', 'DU run: a (m)', '0.5', R.duA) + num('duB', 'DU run: b (× L+W)', '0.05', R.duB) +
      num('camA', 'Camera run: a (m)', '0.5', R.camA) + num('camB', 'Camera run: b (× L+W)', '0.05', R.camB) + num('totemA', 'Totem run: a (m)', '0.5', R.totemA) + num('totemB', 'Totem run: b (× L+W)', '0.05', R.totemB) + '</div>' +
      '<div class="mlcTree"><b>Decision tree</b> for each run: ① distance known (entered / site sheet / drawing)? → use it &nbsp;·&nbsp; ② else building length + width entered? → <b>linear regression</b> distance = a + b × (L + W) &nbsp;·&nbsp; ③ else → default distance. Looping and indoor-dome runs keep their fixed length. Then line = Σ(distance + allowance) × (1 + ' + esc(R.extra) + '%). <span style="background:#eef4ff;padding:1px 6px;border-radius:4px">blue = regression</span> <span style="background:#fff4dc;padding:1px 6px;border-radius:4px">amber = default</span></div>' +
      '<div class="mlcGrid">' + box('signal') + box('braided') + box('cat6') + '</div>' +
      '<div id="mlSk" class="mlcTree" style="background:#fff">Loading the scikit-learn models…</div>' +
      '<div class="mlcBtns"><button type="button" data-ml-recalc class="alt">Recalculate</button><button type="button" data-ml-apply>Use these quantities in the material sheet</button><span class="mlcMsg">' + esc(msg || '') + '</span></div>';
    sk(res);
    p.querySelector('[data-ml-recalc]').onclick = () => { read(); render('Recalculated.'); };
    p.querySelector('[data-ml-apply]').onclick = () => { read(); const r = compute(); const n = r ? apply(r) : 0; render(n ? n + ' cable line(s) updated in the material sheet.' : 'No cable lines found in the material sheet.'); if (root.say) root.say('Smart cable estimate applied to ' + n + ' line(s).'); };
  }

  function read() {
    if (!panel) return;
    const R = rule(), B = building();
    panel.querySelectorAll('[data-k]').forEach(el => {
      const k = el.dataset.k, v = el.value.trim();
      if (k === 'len' || k === 'wid') B[k] = v === '' ? '' : Math.max(0, Number(v) || 0);
      else if (v !== '' && Number.isFinite(Number(v))) R[k] = Number(v);
    });
    R.extra = Math.min(100, Math.max(0, R.extra)); R.roundTo = Math.max(1, R.roundTo);
    save(KEY, R); save(BKEY + ro(), B);
  }

  /* ---------- scikit-learn (learns from confirmed sites) ---------- */
  const MNAME = { linear: 'Linear Regression', tree: 'Decision Tree', forest: 'Random Forest', boost: 'Gradient Boosting' };
  const post = (u, b) => fetch(u, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
  let skLast = null;
  async function sk(res, note) {
    const box = $('mlSk'); if (!box) return;
    const R = res.R, step = Math.max(1, Number(R.roundTo) || 5), up = v => Math.ceil(v * (1 + (Number(R.extra) || 0) / 100) / step) * step;
    let d, list;
    try {
      list = await post('/api/mlcable', { action: 'list' });
      if (!list.ok) throw new Error(list.error);
      d = await post('/api/sk', { samples: list.samples, x: res.x });
      if (!d.ok) throw new Error(d.error);
    } catch (e) { box.innerHTML = '<b>scikit-learn</b>: could not run (' + esc(e && e.message || e) + '). The decision tree + regression above still works.'; return; }
    skLast = { d, res };
    const mine = (list.samples || []).find(s => s.ro === ro()) || {};
    const head = '<b>🤖 scikit-learn models</b> — trained on confirmed sites (actual cable used). Features: L+W ' + res.x.size + ' m, ' + res.x.tanks + ' tanks, ' + res.x.dus + ' DUs, ' + res.x.cams + ' outdoor cameras, ' + res.x.indoor + ' indoor domes, totem ' + (res.x.totem ? 'yes' : 'no') + '. Prediction + ' + esc(R.extra) + '% extra, rounded up to ' + step + ' m. Error = cross-validated mean absolute error (m); ★ = best model.<br>';
    const rows = Object.keys(MNAME).map(m => '<tr><td>' + MNAME[m] + '</td>' + Object.keys(NAMES).map(l => { const L = d.lines[l]; const M = L && L.ready && L.models[m]; return '<td class="n">' + (M ? (L.best === m ? '★ ' : '') + up(M.pred) + ' m <small>(±' + (M.mae == null ? '?' : M.mae) + ')</small>' : '—') + '</td>'; }).join('') + '</tr>').join('');
    const counts = Object.keys(NAMES).map(l => NAMES[l].split(' (')[0] + ': ' + d.lines[l].n + ' site(s)').join(' · ');
    const ready = Object.values(d.lines).some(L => L.ready);
    const lin = d.lines.signal && d.lines.signal.ready ? d.lines.signal.models.linear : null;
    const tree = d.lines.cat6 && d.lines.cat6.ready ? d.lines.cat6.models.tree : null;
    box.innerHTML = head + (ready ? '' : '<span style="color:#a15c00">The models start once ' + d.min + ' sites are confirmed for a line. </span>') + '<small>' + counts + '</small>' +
      '<div class="mlcBox" style="margin-top:8px"><table><thead><tr><td><b>Model</b></td>' + Object.values(NAMES).map(n => '<td class="n"><b>' + esc(n.split(' (')[0]) + '</b></td>').join('') + '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
      (lin ? '<details><summary>Linear Regression formula (signal)</summary><code>' + lin.intercept + ' + ' + Object.entries(lin.coef).map(([k, v]) => v + '·' + k).join(' + ') + '</code></details>' : '') +
      (tree ? '<details><summary>Decision Tree rules (CAT6 4-pair)</summary><pre style="font-size:11px">' + esc(tree.rules) + '</pre></details>' : '') +
      '<div style="margin-top:8px"><b>Teach the models</b> — after the site is done, enter the actual cable used (m) for ' + esc(ro()) + ':' +
      ['signal', 'braided', 'cat6'].map(l => ' <label style="font-size:11px">' + esc(NAMES[l].split(' (')[0]) + ' <input type="number" min="0" step="1" data-act="' + l + '" style="width:80px" value="' + (mine[l + '_m'] == null ? '' : mine[l + '_m']) + '"></label>').join('') +
      ' <button type="button" data-sk-save style="border:1px solid #1f3a68;background:#fff;color:#1f3a68;border-radius:8px;padding:5px 10px;cursor:pointer">Save actual &amp; retrain</button>' +
      (ready ? ' <button type="button" data-sk-use style="border:1px solid #1f3a68;background:#1f3a68;color:#fff;border-radius:8px;padding:5px 10px;cursor:pointer">Use best ML model in material sheet</button>' : '') +
      ' <span class="mlcMsg">' + esc(note || '') + '</span></div>';
    box.querySelector('[data-sk-save]').onclick = async () => {
      const y = {}; box.querySelectorAll('[data-act]').forEach(el => { if (el.value.trim() !== '') y[el.dataset.act] = Number(el.value); });
      const r = await post('/api/mlcable', { action: 'save', ro: ro(), x: res.x, y }).catch(e => ({ ok: false, error: String(e) }));
      sk(res, r.ok ? 'Saved for ' + ro() + ' and the models were retrained.' : r.error);
    };
    const use = box.querySelector('[data-sk-use]');
    if (use) use.onclick = () => {
      const rowsM = root.materials || []; let n = 0;
      Object.entries(CODES).forEach(([l, code]) => { const L = d.lines[l]; if (!L || !L.ready) return; const i = rowsM.findIndex(r => clean(r[0]) === code); if (i < 0) return; rowsM[i][2] = String(up(L.models[L.best].pred)); n++; });
      if (root.drawRows) root.drawRows();
      if (root.executed && root.executed.materials) root.executed.materials = rowsM.map(r => r.slice());
      sk(res, n + ' cable line(s) set from the best scikit-learn model.');
    };
  }

  // Show the panel after each evaluation run, once the cable rules have run.
  function hook() {
    if (typeof root.scanEverySourceFile !== 'function' || root.scanEverySourceFile.mlCable) return;
    const prior = root.scanEverySourceFile;
    root.scanEverySourceFile = async function () {
      const errors = await prior.apply(this, arguments);
      setTimeout(() => { try { render(); } catch (e) { /* the evaluation still stands */ } }, 900);
      return errors;
    };
    root.scanEverySourceFile.mlCable = true;
  }
  function start() { hook(); try { if (root.cableRuleResults) render(); } catch (e) { /* not ready */ } }
  root.addEventListener('ez-addons-ready', start);
  if (root.cableRules) start();
  root.mlCable = { sk, compute, decide, regression, apply, render, DEF };
})(window);
