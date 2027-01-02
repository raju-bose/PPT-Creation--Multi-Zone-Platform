/* Site Certification, built into the PPT platform. Uses the platform sign-in; /api/sc-app lets only the PPT team and admins in. */
(function () {
'use strict';
const STATUS = ['Fully Executed', 'Partially Executed', 'In Progress', 'Not Started'];
const CLEAR = ['', 'Pending', 'Cleared', 'Not applicable'];
const NETWORK = ['', 'Private', 'Jio', 'Airtel'];
const REGIONS = ['East', 'North'];
const BUSINESS = ['', 'Highway', 'Fill and Fly', 'Rural Model'];
const WIDTHS = [14, 25, 16, 23, 13, 19, 17, 19];
const HEIGHTS = { 2: 22, 3: 10, 4: 30, 5: 34, 6: 40, 7: 24, 8: 14, 9: 14, 10: 14, 11: 34 };
const FILL = { label: 'E2EFDA', exec: 'DCE6F1', head: 'E4A6A5', title: 'FFFFFF', value: 'FFFFFF' };
const $ = s => document.querySelector(s), app = $('#app'), dlg = $('#dlg');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmtDate = d => { if (!d) return ''; const [y, m, dd] = String(d).slice(0, 10).split('-').map(Number); return `${String(dd).padStart(2, '0')}-${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][m - 1]}-${y}`; };
const nil = v => String(v ?? '').trim() || 'Nil';
const isOpen = v => !['', 'nil', 'na', 'n/a', 'no', 'none', '0', '-'].includes(String(v ?? '').trim().toLowerCase());
const S = { user: null, rows: [], engineers: [], dprs: null, view: 'dashboard', region: 'All', q: '', status: '' };

async function rpc(fn, args = {}) {
  let res;
  try { res = await fetch('/api/sc-app', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ fn, args }) }); }
  catch { throw new Error('No connection. Check the internet and try again.'); }
  const d = await res.json().catch(() => null);
  if (res.status === 401) { location.href = '/'; throw new Error('Please sign in to the PPT platform.'); }
  if (!res.ok) throw new Error(d?.code === 'P0001' ? d.message : 'Could not complete this. Check the details and try again.');
  return d;
}
let tt; const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3500); };
async function busy(btn, fn) {
  btn.disabled = true;
  try { return await fn(); }
  catch (e) { const er = btn.closest('form,dialog')?.querySelector('.err'); if (er) { er.textContent = e.message; er.scrollIntoView({ block: 'nearest' }); } else toast(e.message); }
  finally { btn.disabled = false; }
}
const inRegion = () => S.rows.filter(r => S.region === 'All' || r.region === S.region);
const openCase = r => isOpen(r.missing) || isOpen(r.faulty) || isOpen(r.pending);
const sum = (a, k) => a.reduce((s, r) => s + Number(r[k]), 0);
const stTag = s => `<span class="st"><i style="background:var(--s${STATUS.indexOf(s)})"></i>${esc(s)}</span>`;
const opts = (a, v) => a.map(o => `<option value="${esc(o)}" ${o === v ? 'selected' : ''}>${esc(o || 'Not entered')}</option>`).join('');
const dprsOf = r => (S.dprs ?? []).filter(d => d.cert_id === r.id);
function setDprs(d) { S.dprs = d; S.rows.forEach(r => { r.dpr_date = dprsOf(r)[0]?.dpr_date ?? null; }); }
const byId = id => S.rows.find(r => r.id === id);

/* the Project Charter Summary layout (screen, Excel and PDF) */
function cells(e) {
  const list = [['A2:H2', 'PROJECT CHARTER SUMMARY', 'title'], ...'ABCDEFGH'.split('').map(c => [`${c}3`, '', 'value']),
    ['A4', 'Site Code', 'label'], ['B4', e.site_code, 'value'], ['C4:C5', 'Site Engineer', 'label'], ['D4:D5', e.site_engineer, 'value'], ['E4:E5', '', 'value'], ['F4', 'Last date of CAI visit', 'label'], ['G4:H4', e.cai_visit, 'value', 'date'],
    ['A5', 'Site Name', 'label'], ['B5', e.site_name, 'value'], ['F5', '', 'value'], ['G5:H5', '', 'value'],
    ['A6', 'Business Type', 'label'], ['B6', e.business_type, 'value'], ['C6:C7', 'Network connectivity', 'label'], ['D6:D7', e.network, 'value'], ['E6:E7', '', 'value'], ['F6:F7', 'IT Automation Clearance', 'label'], ['G6:H7', e.it_clearance, 'value'],
    ['A7', 'Scope', 'label'], ['B7', e.scope, 'value'], ['A8:A11', 'Execution summary', 'exec'],
    ['B8:B10', 'Execution status', 'head'], ['C8:C10', 'Material missing case', 'head'], ['D8:D10', 'Material faulty case', 'head'], ['E8:E10', 'Pending Material', 'head'], ['F8:F10', 'No of Visits', 'head'], ['G8:G10', 'Total Man Days', 'head'], ['H8:H10', 'Extra - Man-days', 'head'],
    ['B11', `${e.scope} - ${e.status}`, 'value'], ['C11', nil(e.missing), 'value'], ['D11', nil(e.faulty), 'value'], ['E11', nil(e.pending), 'value'], ['F11', Number(e.visits), 'value'], ['G11', Number(e.man_days), 'value'], ['H11', Number(e.extra_man_days), 'value']];
  return list.map(([range, v, style, kind]) => {
    const [a, b = a] = range.split(':'), p = x => [x.charCodeAt(0) - 65, Number(x.slice(1))], [c1, r1] = p(a), [c2, r2] = p(b);
    return { range, a, c1, r1, c2, r2, v: v ?? '', text: kind === 'date' ? fmtDate(v) : String(v ?? ''), style, kind, bold: style === 'title' || style === 'exec' };
  });
}
const REG_COLS = [['S.No', 6, (r, i) => i + 1], ['Region', 9, r => r.region], ['Site Code', 11, r => r.site_code], ['Site Name', 28, r => r.site_name], ['Business Type', 13, r => r.business_type], ['Scope', 10, r => r.scope], ['Site Engineer', 20, r => r.site_engineer], ['Network connectivity', 14, r => r.network], ['Last date of CAI visit', 14, r => r.cai_visit, 'date'], ['Last DPR date', 14, r => r.dpr_date, 'date'], ['IT Automation Clearance', 14, r => r.it_clearance], ['Execution status', 18, r => r.status], ['Material missing case', 16, r => nil(r.missing)], ['Material faulty case', 16, r => nil(r.faulty)], ['Pending Material', 16, r => nil(r.pending)], ['No of Visits', 8, r => Number(r.visits), 'sum'], ['Total Man Days', 9, r => Number(r.man_days), 'sum'], ['Extra - Man-days', 10, r => Number(r.extra_man_days), 'sum']];

/* ---------- screens ---------- */
function regionSel() { return `<div class="seg" role="group" aria-label="Region">${['All', ...REGIONS].map(r => `<button data-a="region" data-v="${r}" aria-pressed="${S.region === r}">${r}</button>`).join('')}</div>`; }
const dlBtns = n => `<button data-a="regx" ${n ? '' : 'disabled'}>Download Excel</button><button data-a="regp" ${n ? '' : 'disabled'}>Download PDF</button>`;
const newBtn = () => '<button class="p" data-a="new">New certification</button>';
function render() {
  app.innerHTML = `<header><div class="in"><a href="/">← Home</a><b>🏅 Site Certification</b><nav>${[['dashboard', 'Dashboard'], ['list', 'Certifications'], ['eng', 'Site engineers']].map(([v, t]) => `<button data-a="go" data-v="${v}" ${S.view === v ? 'aria-current="page"' : ''}>${t}</button>`).join('')}</nav><span>${esc(S.user.name)}</span></div></header><main>${({ dashboard, list, eng: engView })[S.view]()}</main>`;
}
function dashboard() {
  const rows = inRegion(), regs = S.region === 'All' ? REGIONS : [S.region], of = g => rows.filter(r => r.region === g), full = rows.filter(r => r.status === STATUS[0]).length;
  const tile = (a, b, c = '') => `<div class="tile"><span>${a}</span><strong>${b}</strong><span>${c}</span></div>`;
  const max = Math.max(1, ...regs.map(g => of(g).length)), M = [['missing', 'Material missing'], ['faulty', 'Material faulty'], ['pending', 'Material pending']];
  const cnt = (g, k) => of(g).filter(r => isOpen(r[k])).length, mmax = Math.max(1, ...regs.flatMap(g => M.map(([k]) => cnt(g, k))));
  const points = r => [r.status !== STATUS[0] && r.status, r.it_clearance === 'Pending' && 'IT clearance pending', ...M.map(([k, l]) => isOpen(r[k]) && `${l}: ${r[k]}`)].filter(Boolean);
  const att = rows.filter(r => points(r).length);
  return `<div class="bar"><h1>Dashboard</h1>${regionSel()}${dlBtns(rows.length)}${newBtn()}</div>
  <div class="tiles">${tile('Certifications', rows.length)}${tile('Fully executed', full, rows.length ? Math.round(full / rows.length * 100) + '% of total' : '')}${tile('IT clearance pending', rows.filter(r => r.it_clearance === 'Pending').length)}${tile('Open material cases', rows.filter(openCase).length, 'sites')}${tile('Visits', sum(rows, 'visits'))}${tile('Man days', sum(rows, 'man_days'), sum(rows, 'extra_man_days') + ' extra')}</div>
  <div class="two"><section class="card"><h2>Execution status by region</h2><div class="legend">${STATUS.map((s, i) => `<span><i style="background:var(--s${i})"></i>${s}</span>`).join('')}</div>
  ${regs.map(g => `<div class="row"><span>${g}</span><div class="track">${STATUS.map((s, i) => { const n = of(g).filter(r => r.status === s).length; return n ? `<div title="${g}, ${s}: ${n}" style="width:${n / max * 100}%;background:var(--s${i})"></div>` : ''; }).join('')}</div><em>${of(g).length}</em></div>`).join('')}
  <div class="scroll"><table class="t"><thead><tr><th>Region</th>${STATUS.map(s => `<th class="n">${s}</th>`).join('')}<th class="n">Man days</th><th class="n">Extra</th></tr></thead><tbody>${regs.map(g => `<tr><td>${g}</td>${STATUS.map(s => `<td class="n">${of(g).filter(r => r.status === s).length}</td>`).join('')}<td class="n">${sum(of(g), 'man_days')}</td><td class="n">${sum(of(g), 'extra_man_days')}</td></tr>`).join('')}</tbody></table></div></section>
  <section class="card"><h2>Sites with open material cases</h2>${regs.length > 1 ? `<div class="legend">${regs.map(g => `<span><i style="background:var(--${g.toLowerCase()})"></i>${g}</span>`).join('')}</div>` : ''}
  ${M.map(([k, l]) => `<div class="grp"><p>${l}</p>${regs.map(g => { const n = cnt(g, k); return `<div class="row"><span>${g}</span><div class="track">${n ? `<div style="width:${n / mmax * 100}%;background:var(--${g.toLowerCase()})"></div>` : ''}</div><em>${n}</em></div>`; }).join('')}</div>`).join('')}</section></div>
  <section class="card"><h2>Needs attention (${att.length})</h2>${att.length ? `<table class="t m"><thead><tr><th>Site</th><th>Region</th><th>Site engineer</th><th>Open points</th><th></th></tr></thead><tbody>${att.map(r => `<tr><td data-l="Site"><span><b>${esc(r.site_code)}</b><small>${esc(r.site_name)}</small></span></td><td data-l="Region">${r.region}</td><td data-l="Engineer">${esc(r.site_engineer)}</td><td data-l="Open points">${esc(points(r).join(', '))}</td><td><button data-a="view" data-v="${r.id}">View</button></td></tr>`).join('')}</tbody></table>` : `<p class="empty">${rows.length ? 'Every site is fully executed with no open points.' : 'No certifications yet for this region.'}</p>`}</section>`;
}
const filtered = () => { const q = S.q.toLowerCase(); return inRegion().filter(r => (!S.status || r.status === S.status) && (!q || [r.site_code, r.site_name, r.site_engineer, r.scope, r.business_type].join(' ').toLowerCase().includes(q))); };
function list() {
  return `<div class="bar"><h1>Certifications</h1>${regionSel()}<span id="dl">${dlBtns(filtered().length)}</span>${newBtn()}</div>
  <div class="bar"><input type="search" id="q" placeholder="Search site, name or engineer" aria-label="Search" value="${esc(S.q)}"><select id="fs" aria-label="Execution status"><option value="">All statuses</option>${opts(STATUS, S.status)}</select></div>
  <section class="card" id="lt">${table()}</section>`;
}
function table() {
  const rows = filtered();
  return rows.length ? `<div class="scroll"><table class="t m"><thead><tr><th>Site</th><th>Region</th><th>Scope</th><th>Site engineer</th><th>Last CAI visit</th><th>Last DPR</th><th>Execution status</th><th class="n">Man days</th><th></th></tr></thead><tbody>${rows.map(r => `<tr>
  <td data-l="Site"><span><b>${esc(r.site_code)}</b><small>${esc(r.site_name)}</small></span></td><td data-l="Region">${r.region}</td><td data-l="Scope">${esc(r.scope)}</td><td data-l="Engineer">${esc(r.site_engineer)}</td><td data-l="Last CAI visit">${fmtDate(r.cai_visit)}</td><td data-l="Last DPR">${fmtDate(r.dpr_date)}</td><td data-l="Status">${stTag(r.status)}</td><td data-l="Man days" class="n">${Number(r.man_days)}</td>
  <td><button data-a="view" data-v="${r.id}">View</button> <button data-a="x" data-v="${r.id}">Excel</button> <button data-a="p" data-v="${r.id}">PDF</button> <button data-a="edit" data-v="${r.id}">Edit</button></td></tr>`).join('')}</tbody></table></div>` : `<p class="empty">${S.rows.length ? 'No certification matches these filters.' : 'No certifications yet.'}</p>`;
}
function engView() {
  return `<div class="bar"><h1>Site engineers (${S.engineers.length})</h1><button class="p" data-a="eng">Edit list</button></div><section class="card">${esc(S.engineers.join(', ')) || 'No engineers yet.'}</section>`;
}

/* ---------- dialogs ---------- */
let dirty = false;
function modal(title, body, small) { dirty = false; dlg.className = small ? 'sm' : ''; dlg.innerHTML = `<div class="dh"><h2>${esc(title)}</h2><button data-a="close">Close</button></div>${body}`; if (!dlg.open) dlg.showModal(); }
const closeDlg = () => { if (dirty) { dirty = false; toast('You have unsaved changes. Press Close again to discard them.'); } else dlg.close(); };
dlg.addEventListener('cancel', e => { e.preventDefault(); closeDlg(); });
dlg.addEventListener('input', () => { dirty = true; });

function view(r) {
  const c = cells(r), tot = WIDTHS.reduce((a, b) => a + b, 0);
  let h = `<colgroup>${WIDTHS.map(w => `<col style="width:${w / tot * 100}%">`).join('')}</colgroup>`;
  for (let i = 2; i <= 11; i++) h += `<tr style="height:${i === 3 ? 12 : i > 7 && i < 11 ? 18 : 34}px">${c.filter(x => x.r1 === i).sort((a, b) => a.c1 - b.c1).map(x => `<td rowspan="${x.r2 - x.r1 + 1}" colspan="${x.c2 - x.c1 + 1}" style="background:#${FILL[x.style]};${x.bold ? 'font-weight:700' : ''}">${esc(x.text)}</td>`).join('')}</tr>`;
  const ds = dprsOf(r), n = new Date(), today = new Date(n - n.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const dp = S.dprs ? `<h2 style="margin-top:20px">Daily progress reports (${ds.length})</h2>${ds.length ? `<table class="t m"><thead><tr><th>DPR date</th><th>File</th><th>Added by</th><th></th></tr></thead><tbody>${ds.map(d => `<tr><td data-l="DPR date">${fmtDate(d.dpr_date)}</td><td data-l="File" style="overflow-wrap:anywhere">${esc(d.file_name)}</td><td data-l="Added by">${esc(d.uploaded_by)}</td><td><button data-a="dprget" data-v="${d.id}">Download</button> <button class="d" data-a="dprdel" data-v="${d.id}">Delete</button></td></tr>`).join('')}</tbody></table>` : ''}
  <form style="margin-top:14px"><p class="err" role="alert"></p><div class="grid" style="align-items:end"><label>DPR date<input name="date" type="date" max="${today}" required></label><label>DPR file (up to 5 MB)<input name="file" type="file" accept=".pdf,.xlsx,.xls,.docx,.doc,.csv,.jpg,.jpeg,.png" required></label><button data-a="dpradd" data-v="${r.id}" type="button">Attach DPR</button></div></form>` : '';
  modal(`${r.site_code}, ${r.region}`, `<div class="db"><div class="scroll"><table class="fmt">${h}</table></div><p style="color:var(--mut);font-size:13px">Last updated by ${esc(r.updated_by)} on ${new Date(r.updated_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</p>${dp}</div>
  <div class="df"><button class="d" data-a="del" data-v="${r.id}">Delete</button><button data-a="edit" data-v="${r.id}">Edit</button><button data-a="x" data-v="${r.id}">Download Excel</button><button class="p" data-a="p" data-v="${r.id}">Download PDF</button></div>`);
}
function edit(e) {
  const isNew = !e;
  e ??= { region: S.region === 'All' ? '' : S.region, missing: 'Nil', faulty: 'Nil', pending: 'Nil', visits: 0, man_days: 0, extra_man_days: 0, status: '' };
  const inp = (k, l, x = '') => `<label>${l}<input name="${k}" value="${esc(e[k])}" ${x}></label>`;
  const nm = (k, l, st) => `<label>${l}<input name="${k}" type="number" inputmode="decimal" min="0" max="9999" step="${st}" value="${Number(e[k])}" required></label>`;
  const ta = (k, l) => `<label>${l}<textarea name="${k}" rows="2" maxlength="1000">${esc(e[k])}</textarea></label>`;
  const keep = (a, v) => a.includes(v ?? '') ? a : [...a, v];
  const scopes = [...new Set(['NRO', ...S.rows.map(r => r.scope)])].filter(Boolean);
  modal(isNew ? 'New certification' : `Edit ${e.site_code}`, `<form><div class="db"><p class="err" role="alert"></p>
  <fieldset><legend>Site details</legend><div class="grid"><label>Region<select name="region" required><option value="">Select</option>${opts(REGIONS, e.region)}</select></label>
  ${inp('site_code', 'Site code', 'required maxlength="40" autocapitalize="characters"')}${inp('scope', 'Scope', 'required maxlength="80" list="l-scope"')}
  <label class="w">Site name<input name="site_name" value="${esc(e.site_name)}" required maxlength="200"></label><label>Business type<select name="business_type">${opts(keep(BUSINESS, e.business_type), e.business_type ?? '')}</select></label>
  <label>Site engineer<select data-pick aria-label="Add engineer from list"><option value="">Choose engineer (${S.engineers.length})</option>${opts(S.engineers)}</select><input name="site_engineer" aria-label="Site engineer" placeholder="Chosen names appear here" value="${esc(e.site_engineer)}" maxlength="200"></label>
  <label>Network connectivity<select name="network">${opts(keep(NETWORK, e.network), e.network ?? '')}</select></label>
  <label>Last date of CAI visit<input name="cai_visit" type="date" value="${esc(e.cai_visit)}"></label><label>IT Automation Clearance<select name="it_clearance">${opts(keep(CLEAR, e.it_clearance), e.it_clearance ?? '')}</select></label></div></fieldset>
  <fieldset><legend>Execution summary</legend><div class="grid"><label>Execution status<select name="status" required><option value="">Select</option>${opts(STATUS, e.status)}</select></label>
  ${nm('visits', 'No of visits', 1)}${nm('man_days', 'Total man days', .5)}${nm('extra_man_days', 'Extra man days', .5)}</div></fieldset>
  <fieldset><legend>Material cases</legend><div class="grid">${ta('missing', 'Material missing case')}${ta('faulty', 'Material faulty case')}${ta('pending', 'Pending material')}</div></fieldset>
  <datalist id="l-scope">${scopes.map(s => `<option value="${esc(s)}">`).join('')}</datalist></div>
  <div class="df"><button class="p">Save certification</button></div></form>`);
  const f = dlg.querySelector('form'), pick = f.querySelector('[data-pick]');
  pick.onchange = () => { const cur = f.site_engineer.value.split(',').map(s => s.trim()).filter(Boolean); if (pick.value && !cur.includes(pick.value)) f.site_engineer.value = [...cur, pick.value].join(', ').slice(0, 200); pick.value = ''; };
  f.onsubmit = ev => { ev.preventDefault(); busy(f.querySelector('button.p'), async () => {
    const p = Object.fromEntries(new FormData(f)); for (const k in p) p[k] = p[k].trim();
    if (!p.site_code || !p.site_name || !p.scope) throw new Error('Enter the site code, site name and scope.');
    const row = await rpc('sc_save', { p: { ...p, cai_visit: p.cai_visit || null, id: e.id ?? '', updated_at: e.updated_at ?? null } });
    S.rows = [row, ...S.rows.filter(r => r.id !== row.id)]; setDprs(S.dprs); render(); view(row); toast('Certification saved.');
  }); };
}
const readB64 = file => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => no(new Error('Could not read the file.')); r.readAsDataURL(file); });

/* ---------- Excel and PDF ---------- */
const libs = {};
const load = src => libs[src] ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete libs[src]; no(new Error('Could not load the export tool. Check the internet.')); }; document.head.append(s); });
const exceljs = () => load('https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js');
const jspdf = async () => { await load('https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js'); await load('https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.4/dist/jspdf.plugin.autotable.min.js'); return window.jspdf.jsPDF; };
const clean = s => String(s).replace(/[^A-Za-z0-9._-]+/g, '_');
const siteFile = r => clean(`Site_Certification_${r.region}_${r.site_code}_${r.scope}`);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const regFile = g => `Site_Certification_Register_${g === 'All' ? 'East_North' : g}_${today()}`;
const saveBlob = (blob, name) => { const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); };
const thin = { style: 'thin', color: { argb: 'FF000000' } }, BORDER = { top: thin, left: thin, bottom: thin, right: thin };
const solid = rgb => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + rgb } });
const CENTER = { horizontal: 'center', vertical: 'middle', wrapText: true };
const xDate = d => new Date(String(d).slice(0, 10) + 'T00:00:00Z');
async function siteExcel(r) {
  await exceljs(); const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Site Certification', { pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  WIDTHS.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  for (const [k, h] of Object.entries(HEIGHTS)) ws.getRow(Number(k)).height = h;
  for (const c of cells(r)) {
    if (c.range.includes(':')) ws.mergeCells(c.range);
    const cell = ws.getCell(c.a);
    cell.value = c.kind === 'date' ? (c.v ? xDate(c.v) : '') : c.v; if (c.kind === 'date') cell.numFmt = 'dd-mmm-yyyy';
    for (let rr = c.r1; rr <= c.r2; rr++) for (let cc = c.c1; cc <= c.c2; cc++) { const x = ws.getRow(rr).getCell(cc + 1); x.border = BORDER; x.fill = solid(FILL[c.style]); x.alignment = CENTER; x.font = { name: 'Calibri', size: 11, bold: c.bold }; }
  }
  saveBlob(new Blob([await wb.xlsx.writeBuffer()]), siteFile(r) + '.xlsx');
}
async function sitePdf(r) {
  const jsPDF = await jspdf(), doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth() - 60, tot = WIDTHS.reduce((a, b) => a + b, 0), c = cells(r);
  const body = []; for (let i = 2; i <= 11; i++) body.push(c.filter(x => x.r1 === i).sort((a, b) => a.c1 - b.c1).map(x => ({ content: x.text, rowSpan: x.r2 - x.r1 + 1, colSpan: x.c2 - x.c1 + 1, styles: { fillColor: '#' + FILL[x.style], fontStyle: x.bold ? 'bold' : 'normal', minCellHeight: i === 3 ? 8 : 20 } })));
  doc.autoTable({ body, startY: 30, margin: { left: 30, right: 30 }, theme: 'grid', styles: { halign: 'center', valign: 'middle', lineColor: 0, lineWidth: .6, textColor: 0, fontSize: 10 }, columnStyles: Object.fromEntries(WIDTHS.map((w, i) => [i, { cellWidth: w / tot * W }])) });
  doc.save(siteFile(r) + '.pdf');
}
async function registerExcel(rows, g) {
  await exceljs(); const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Register', { views: [{ state: 'frozen', ySplit: 2 }], pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  ws.mergeCells(1, 1, 1, REG_COLS.length); const t = ws.getCell(1, 1); t.value = `Site Certification Register - ${g === 'All' ? 'East and North' : g} - ${fmtDate(today())}`; t.font = { bold: true, size: 13 }; t.alignment = CENTER; ws.getRow(1).height = 24;
  REG_COLS.forEach(([h, w], i) => { ws.getColumn(i + 1).width = w; const c = ws.getRow(2).getCell(i + 1); c.value = h; c.font = { bold: true }; c.fill = solid(FILL.head); c.alignment = CENTER; c.border = BORDER; });
  rows.forEach((r, i) => { const row = ws.getRow(i + 3); REG_COLS.forEach(([, , f, k], j) => { const c = row.getCell(j + 1), v = f(r, i); c.value = k === 'date' ? (v ? xDate(v) : '') : v; if (k === 'date') c.numFmt = 'dd-mmm-yyyy'; c.alignment = { vertical: 'middle', wrapText: true }; c.border = BORDER; }); });
  const tr = ws.getRow(rows.length + 3); tr.getCell(1).value = 'Total'; REG_COLS.forEach(([, , f, k], j) => { const c = tr.getCell(j + 1); if (k === 'sum') c.value = rows.reduce((s, r, i) => s + f(r, i), 0); c.font = { bold: true }; c.fill = solid(FILL.label); c.border = BORDER; });
  saveBlob(new Blob([await wb.xlsx.writeBuffer()]), regFile(g) + '.xlsx');
}
async function registerPdf(rows, g) {
  const jsPDF = await jspdf(), doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a3' });
  doc.setFontSize(13); doc.text(`Site Certification Register - ${g === 'All' ? 'East and North' : g} - ${fmtDate(today())}`, 30, 28);
  const body = rows.map((r, i) => REG_COLS.map(([, , f, k]) => { const v = f(r, i); return k === 'date' ? fmtDate(v) : String(v ?? ''); }));
  body.push(REG_COLS.map(([, , f, k], j) => j === 0 ? 'Total' : k === 'sum' ? String(rows.reduce((s, r, i) => s + f(r, i), 0)) : ''));
  doc.autoTable({ head: [REG_COLS.map(c => c[0])], body, startY: 40, margin: { left: 20, right: 20 }, theme: 'grid', styles: { fontSize: 7.5, lineColor: 0, lineWidth: .4, textColor: 0, valign: 'middle' }, headStyles: { fillColor: '#' + FILL.head, textColor: 0, fontStyle: 'bold' }, didParseCell: d => { if (d.section === 'body' && d.row.index === body.length - 1) { d.cell.styles.fontStyle = 'bold'; d.cell.styles.fillColor = '#' + FILL.label; } } });
  doc.save(regFile(g) + '.pdf');
}
const exp = (btn, fn, ...a) => busy(btn, async () => { toast('Preparing the file…'); await fn(...a); toast('Download ready.'); });
const expRows = () => S.view === 'list' ? filtered() : inRegion();

/* ---------- actions ---------- */
const act = {
  go: v => { S.view = v; render(); }, region: v => { S.region = v; render(); }, close: closeDlg,
  new: () => edit(), edit: id => edit(byId(id)), view: id => view(byId(id)),
  x: (id, b) => exp(b, siteExcel, byId(id)), p: (id, b) => exp(b, sitePdf, byId(id)),
  regx: (v, b) => exp(b, registerExcel, expRows(), S.region), regp: (v, b) => exp(b, registerPdf, expRows(), S.region),
  dpradd: (id, b) => { const f = b.closest('form'); if (!f.reportValidity()) return; busy(b, async () => { const file = f.file.files[0]; if (file.size > 5242880) throw new Error('The file must be 5 MB or smaller.'); toast('Uploading the DPR…'); await rpc('sc_dpr_add', { p_cert: id, p_date: f.date.value, p_name: file.name, p_data: await readB64(file) }); setDprs(await rpc('sc_dprs')); render(); view(byId(id)); toast('DPR attached.'); }); },
  dprget: (id, b) => busy(b, async () => { const d = await rpc('sc_dpr_get', { p_id: id }), bin = atob(d.data.replace(/\s/g, '')); saveBlob(new Blob([Uint8Array.from(bin, c => c.charCodeAt(0))]), d.file_name); }),
  dprdel: id => { const d = S.dprs.find(x => x.id === id); modal('Delete DPR', `<div class="db"><p class="err" role="alert"></p>Delete ${esc(d.file_name)} (${fmtDate(d.dpr_date)})?</div><div class="df"><button data-a="view" data-v="${d.cert_id}">Keep it</button><button class="d" style="margin:0" data-a="dpryes" data-v="${id}">Delete</button></div>`, true); },
  dpryes: (id, b) => busy(b, async () => { const cid = S.dprs.find(x => x.id === id).cert_id; await rpc('sc_dpr_delete', { p_id: id }); setDprs(S.dprs.filter(x => x.id !== id)); render(); view(byId(cid)); toast('DPR deleted.'); }),
  del: id => { const r = byId(id); modal('Delete certification', `<div class="db"><p class="err" role="alert"></p>Delete ${esc(r.site_code)} (${esc(r.scope)}, ${r.region})?</div><div class="df"><button data-a="view" data-v="${id}">Keep it</button><button class="d" style="margin:0" data-a="delyes" data-v="${id}">Delete</button></div>`, true); },
  delyes: (id, b) => busy(b, async () => { await rpc('sc_delete', { p_id: id }); S.rows = S.rows.filter(r => r.id !== id); dlg.close(); render(); toast('Certification deleted.'); }),
  eng: () => { modal('Site engineers', `<form><div class="db"><p class="err" role="alert"></p><label>One name on each line<textarea name="n" rows="16">${esc(S.engineers.join('\n'))}</textarea></label></div><div class="df"><button class="p">Save list</button></div></form>`, true);
    const f = dlg.querySelector('form'); f.onsubmit = e => { e.preventDefault(); busy(f.querySelector('button.p'), async () => { S.engineers = await rpc('sc_engineers_save', { p: f.n.value.split('\n') }); dlg.close(); render(); toast('Engineer list saved.'); }); }; },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && act[b.dataset.a]) act[b.dataset.a](b.dataset.v, b); });
const refilter = () => { $('#lt').innerHTML = table(); $('#dl').innerHTML = dlBtns(filtered().length); };
app.addEventListener('input', e => { if (e.target.id === 'q') { S.q = e.target.value.trim(); refilter(); } if (e.target.id === 'fs') { S.status = e.target.value; refilter(); } });

(async () => {
  try {
    S.user = await rpc('sc_me');
    const [rows, eng, dprs] = await Promise.all([rpc('sc_list'), rpc('sc_engineers').catch(() => []), rpc('sc_dprs').catch(() => null)]);
    S.rows = rows; S.engineers = eng; setDprs(dprs); render();
  } catch (e) { app.innerHTML = `<div class="msg card"><h1>Site Certification</h1><p class="err">${esc(e.message)}</p><a href="/">← Back to the PPT platform</a></div>`; }
})();
})();
