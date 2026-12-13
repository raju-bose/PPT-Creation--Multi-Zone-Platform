import * as XLSX from 'xlsx';
import crypto from 'node:crypto';
import { sb } from '@/lib/core';
import { pushTo } from '@/lib/push';
import { geminiJSON } from '@/lib/gemini';

/** Spare-parts stock per engineer, billing sheet, attendance & travel log, AI review of a site, client feedback, Drive backup. */
const DAY = 86400000;
const IST = 5.5 * 3600000;
const istDate = (t: number) => new Date(t + IST).toISOString().slice(0, 10);
const istTime = (t: number) => new Date(t + IST).toISOString().slice(11, 16);
const norm = (s: any) => String(s || '').trim().replace(/\s+/g, ' ').toUpperCase();
export const LOW_STOCK = 2;

/** Month window in IST: 'YYYY-MM' or this month. */
export function monthRange(m?: string) {
  const d = new Date(Date.now() + IST);
  let y = d.getUTCFullYear(), mo = d.getUTCMonth();
  const k = /^(\d{4})-(\d{2})$/.exec(String(m || ''));
  if (k) { y = +k[1]; mo = +k[2] - 1; }
  const start = Date.UTC(y, mo, 1) - IST, end = Date.UTC(y, mo + 1, 1) - IST;
  return { start, end, label: new Date(start + IST).toLocaleString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }), key: `${y}-${String(mo + 1).padStart(2, '0')}` };
}
const xlsx = (sheets: [string, any[]][]) => {
  const wb = XLSX.utils.book_new();
  for (const [n, rows] of sheets) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ '': 'Nothing in this period' }]), n);
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
};

/* ---------------- 1. spare parts / inventory ---------------- */
/** Installed devices (photos with a read serial) deduct one unit from the uploader's stock, once per serial. */
export async function syncStock() {
  const db = sb();
  const { data: mv } = await db.from('stock_moves').select('name,item,at').gt('delta', 0).limit(20000);
  if (!mv?.length) return 0;
  const since = new Map<string, number>(); // engineer|item -> first time stock was added
  for (const m of mv) { const k = norm(m.name) + '|' + norm(m.item); since.set(k, Math.min(since.get(k) ?? Infinity, Number(m.at))); }
  const first = Math.min(...since.values());
  const [a, b, used] = await Promise.all([
    db.from('photos').select('site_id,serial,uploaded_by,uploaded_at').not('serial', 'is', null).gte('uploaded_at', first).limit(20000),
    db.from('prj_photos').select('site_id,serial,uploaded_by,uploaded_at').not('serial', 'is', null).gte('uploaded_at', first).limit(20000),
    db.from('stock_moves').select('serial').not('serial', 'is', null).limit(50000),
  ]);
  const done = new Set((used.data || []).map((x: any) => norm(x.serial)));
  const items = [...new Set(mv.map((m: any) => norm(m.item)))];
  const rows: any[] = [];
  for (const p of [...(a.data || []), ...(b.data || [])]) {
    const s = norm(p.serial?.serial); if (!s || done.has(s)) continue;
    const dev = norm(p.serial?.device), model = norm(p.serial?.model);
    const item = items.find((i) => i === model || i === dev) || items.find((i) => (model && (model.includes(i) || i.includes(model))) || (dev && (dev.includes(i) || i.includes(dev))));
    if (!item) continue;
    const k = norm(p.uploaded_by) + '|' + item;
    if (!since.has(k) || Number(p.uploaded_at) < since.get(k)!) continue;
    const who = mv.find((m: any) => norm(m.name) === norm(p.uploaded_by))!.name;
    const orig = mv.find((m: any) => norm(m.item) === item)!.item;
    done.add(s);
    rows.push({ name: who, item: orig, delta: -1, serial: s, site_id: p.site_id, reason: 'Installed (serial ' + s + ')', at: Number(p.uploaded_at), by_name: 'auto' });
  }
  if (rows.length) { const { error } = await db.from('stock_moves').insert(rows); if (error) console.error('[stock]', error.message); }
  return rows.length;
}
/** Current stock: engineer → item → qty, with the low-stock level. */
export async function stockList(only?: string) {
  await syncStock().catch((e) => console.error('[stock sync]', e?.message));
  let q = sb().from('stock_moves').select('name,item,delta,at,reason,serial,by_name').order('at', { ascending: false }).limit(20000);
  if (only) q = q.ilike('name', only);
  const { data } = await q;
  const { data: mins } = await sb().from('stock_min').select('item,min_qty');
  const minOf = new Map((mins || []).map((m: any) => [norm(m.item), Number(m.min_qty)]));
  const map = new Map<string, any>();
  for (const m of data || []) {
    const k = norm(m.name) + '|' + norm(m.item);
    const r = map.get(k) || { name: m.name, item: m.item, qty: 0, used30: 0, last: 0 };
    r.qty += Number(m.delta); if (Number(m.delta) < 0 && Number(m.at) > Date.now() - 30 * DAY) r.used30 -= Number(m.delta);
    r.last = Math.max(r.last, Number(m.at)); map.set(k, r);
  }
  const list = [...map.values()].map((r) => ({ ...r, min: minOf.get(norm(r.item)) ?? LOW_STOCK })).map((r) => ({ ...r, low: r.qty <= r.min }))
    .sort((x, y) => Number(y.low) - Number(x.low) || x.name.localeCompare(y.name) || x.item.localeCompare(y.item));
  return { list, moves: (data || []).slice(0, 60) };
}
export async function stockMove(name: string, item: string, delta: number, reason: string, by: string) {
  name = String(name || '').trim().slice(0, 80); item = String(item || '').trim().replace(/\s+/g, ' ').slice(0, 80);
  if (!name || !item) throw new Error('Engineer and item are needed.');
  if (!Number.isInteger(delta) || !delta || Math.abs(delta) > 500) throw new Error('Quantity must be a whole number (1–500).');
  const { error } = await sb().from('stock_moves').insert({ name, item, delta, reason: String(reason || (delta > 0 ? 'Received' : 'Taken out')).slice(0, 200), at: Date.now(), by_name: by });
  if (error) throw new Error(error.message);
}
export async function setMin(item: string, min: number) {
  const { error } = await sb().from('stock_min').upsert({ item: norm(item), min_qty: Math.max(0, Math.min(500, Math.round(min))) });
  if (error) throw new Error(error.message);
}
/** Daily: each engineer gets one phone alert for items at or below the low level. */
export async function stockAlerts() {
  try {
    const { list } = await stockList();
    const by = new Map<string, string[]>();
    for (const r of list.filter((x) => x.low)) { if (!by.has(r.name)) by.set(r.name, []); by.get(r.name)!.push(`${r.item}: ${r.qty}`); }
    for (const [n, l] of by) await pushTo({ names: [n] }, { title: `📦 Low stock: ${l.length} item${l.length > 1 ? 's' : ''}`, body: l.slice(0, 6).join(' · ') + ' — ask the store before your next site.', url: '/platform.html#stock', tag: 'stock' });
    if (by.size) await pushTo({ roles: ['ppt'] }, { title: `📦 ${by.size} engineer${by.size > 1 ? 's' : ''} low on spare parts`, body: [...by].slice(0, 5).map(([n, l]) => `${n}: ${l.join(', ')}`).join(' · '), url: '/platform.html', tag: 'stock-ppt' });
    return by.size;
  } catch (e: any) { console.error('[stock alerts]', e?.message); return 0; }
}
export async function stockXlsx() {
  const { list } = await stockList();
  const { data: mv } = await sb().from('stock_moves').select('name,item,delta,reason,at,by_name').order('at', { ascending: false }).limit(5000);
  return xlsx([
    ['Stock', list.map((r) => ({ Engineer: r.name, Item: r.item, 'In hand': r.qty, 'Low level': r.min, Low: r.low ? 'YES' : '', 'Used (30 days)': r.used30 }))],
    ['Moves', (mv || []).map((m: any) => ({ Date: istDate(Number(m.at)), Engineer: m.name, Item: m.item, Change: Number(m.delta), Reason: m.reason, By: m.by_name }))],
  ]);
}

/* ---------------- 2. billing sheet ---------------- */
export async function billing(month?: string) {
  const r = monthRange(month), db = sb();
  const { data: so } = await db.from('site_signoffs').select('site_id,code,site_name,client_name,designation,decision,at').eq('decision', 'approved').gte('at', r.start).lt('at', r.end).order('at').limit(5000);
  const seen = new Set<string>(); const sign = (so || []).filter((s: any) => !seen.has(s.site_id) && seen.add(s.site_id));
  const ids = sign.map((s: any) => s.site_id), codes = sign.map((s: any) => String(s.code || '').toUpperCase());
  const [st, ph, mats] = await Promise.all([
    ids.length ? db.from('sites').select('id,region,engineers,address').in('id', ids) : Promise.resolve({ data: [] as any[] }),
    ids.length ? db.from('photos').select('site_id,serial').in('site_id', ids).not('serial', 'is', null).limit(20000) : Promise.resolve({ data: [] as any[] }),
    db.from('mat_sites').select('ro,data').limit(5000),
  ]);
  const site = new Map((st.data || []).map((x: any) => [x.id, x]));
  const matOf = new Map((mats.data || []).filter((m: any) => codes.includes(String(m.ro).toUpperCase())).map((m: any) => [String(m.ro).toUpperCase(), m.data]));
  const devLines: any[] = [];
  const rows = sign.map((s: any, i: number) => {
    const x = site.get(s.site_id) || {}, md = matOf.get(String(s.code || '').toUpperCase());
    const items = (Array.isArray(md?.items) ? md.items : []);
    const dev = new Map<string, number>();
    for (const it of items) { const n = String(it.desc || it.dev || it.model || 'Item'); const q = Number(it.act) || Number(it.qty) || (Array.isArray(it.units) ? it.units.length : 0) || 1; dev.set(n, (dev.get(n) || 0) + q); }
    if (!dev.size) for (const p of (ph.data || []).filter((p: any) => p.site_id === s.site_id)) { const n = String(p.serial?.device || 'Device'); dev.set(n, (dev.get(n) || 0) + 1); }
    for (const [n, q] of dev) devLines.push({ Site: s.code, Device: n, Qty: q });
    return { 'S.No': i + 1, Site: s.code, Name: s.site_name, Zone: x.region || '', Address: x.address || '', Engineers: x.engineers || '', 'Signed off on': istDate(Number(s.at)), 'Signed by': s.client_name + (s.designation ? ` (${s.designation})` : ''), Devices: [...dev].map(([n, q]) => `${n} × ${q}`).join(', '), 'Device count': [...dev.values()].reduce((a, b) => a + b, 0), 'Serials photographed': (ph.data || []).filter((p: any) => p.site_id === s.site_id).length, Rate: '', Amount: '', 'Invoice no.': '' };
  });
  return { label: r.label, key: r.key, count: rows.length, buf: xlsx([['Billing', rows], ['Devices', devLines]]) };
}

/* ---------------- 3. attendance & travel ---------------- */
const km = (a: number, b: number, c: number, d: number) => { const R = 6371, t = Math.PI / 180, x = Math.sin(((c - a) * t) / 2) ** 2 + Math.cos(a * t) * Math.cos(c * t) * Math.sin(((d - b) * t) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
export async function attendance(start: number, end: number) {
  const db = sb();
  const [v, s1, s2] = await Promise.all([
    db.from('site_visits').select('scope,site_id,user_name,in_at,out_at,in_lat,in_lng,out_lat,out_lng').gte('in_at', start).lt('in_at', end).order('in_at').limit(20000),
    db.from('sites').select('id,code,name').limit(10000),
    db.from('prj_sites').select('id,code,name').limit(10000),
  ]);
  const code = new Map([...(s1.data || []), ...(s2.data || [])].map((s: any) => [s.id, s.code || s.name]));
  const days = new Map<string, any>();
  for (const x of v.data || []) {
    const k = x.user_name + '|' + istDate(Number(x.in_at));
    const d = days.get(k) || { name: x.user_name, date: istDate(Number(x.in_at)), sites: [] as string[], first: Infinity, last: 0, ms: 0, km: 0, pts: [] as number[][], open: 0 };
    const c = code.get(x.site_id) || x.site_id; if (!d.sites.includes(c)) d.sites.push(c);
    d.first = Math.min(d.first, Number(x.in_at));
    const out = x.out_at ? Number(x.out_at) : 0;
    if (out) { d.last = Math.max(d.last, out); d.ms += Math.max(0, out - Number(x.in_at)); } else d.open++;
    if (x.in_lat != null && x.in_lng != null) d.pts.push([Number(x.in_lat), Number(x.in_lng)]);
    if (x.out_lat != null && x.out_lng != null) d.pts.push([Number(x.out_lat), Number(x.out_lng)]);
    days.set(k, d);
  }
  const list = [...days.values()].map((d) => {
    let t = 0; for (let i = 1; i < d.pts.length; i++) t += km(d.pts[i - 1][0], d.pts[i - 1][1], d.pts[i][0], d.pts[i][1]);
    return { name: d.name, date: d.date, sites: d.sites, visits: d.sites.length, first: d.first, last: d.last, hours: Math.round((d.ms / 3600000) * 10) / 10, km: Math.round(t * 10) / 10, open: d.open };
  }).sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));
  return list;
}
export async function attendanceXlsx(month?: string) {
  const r = monthRange(month), list = await attendance(r.start, r.end);
  const sum = new Map<string, any>();
  for (const d of list) { const s = sum.get(d.name) || { Engineer: d.name, 'Days worked': 0, 'Site visits': 0, 'Hours on site': 0, 'Km (straight line)': 0 }; s['Days worked']++; s['Site visits'] += d.visits; s['Hours on site'] = Math.round((s['Hours on site'] + d.hours) * 10) / 10; s['Km (straight line)'] = Math.round((s['Km (straight line)'] + d.km) * 10) / 10; sum.set(d.name, s); }
  return { label: r.label, key: r.key, buf: xlsx([
    ['Summary', [...sum.values()].sort((a, b) => b['Days worked'] - a['Days worked'])],
    ['Daily', list.map((d) => ({ Date: d.date, Engineer: d.name, Sites: d.sites.join(', '), 'First check-in': istTime(d.first), 'Last check-out': d.last ? istTime(d.last) : '', 'Hours on site': d.hours, 'Km (straight line)': d.km, 'Not checked out': d.open || '' }))],
  ]) };
}

/* ---------------- 4. AI review of a site before the PPT goes out ---------------- */
export async function aiReview(scope: 'nro' | 'prj', siteId: string) {
  const db = sb(), P = scope === 'prj' ? 'prj_photos' : 'photos', S = scope === 'prj' ? 'prj_sites' : 'sites';
  const [{ data: st }, { data: ph }] = await Promise.all([
    db.from(S).select('code,name,subfolders').eq('id', siteId).maybeSingle(),
    db.from(P).select('folder_id,file_name,caption,serial,mime').eq('site_id', siteId).limit(600),
  ]);
  if (!st) throw new Error('Site not found');
  const folders = (Array.isArray(st.subfolders) ? st.subfolders : []).map((f: any) => ({ id: String(typeof f === 'object' ? f.id : f), name: String(typeof f === 'object' ? f.name || f.id : f) })).filter((f: any) => !f.name.startsWith('~NR~'));
  const by = new Map<string, any[]>(); for (const p of ph || []) { if (!by.has(p.folder_id)) by.set(p.folder_id, []); by.get(p.folder_id)!.push(p); }
  const slides = folders.map((f: any) => ({ slide: f.name, photos: (by.get(f.id) || []).length, captions: (by.get(f.id) || []).map((p: any) => p.caption).filter(Boolean).slice(0, 8), serials: (by.get(f.id) || []).filter((p: any) => p.serial?.serial).map((p: any) => `${p.serial.device || ''} ${p.serial.serial}`.trim()).slice(0, 8) }));
  const prompt = `You check a site installation PPT before it goes to the client. Site ${st.code} ${st.name}.
Each item is one slide: its heading, how many photos, the photo captions and the serial numbers read from label photos:
${JSON.stringify(slides)}
Find real problems only: empty slides, a caption that does not match its slide heading (e.g. a CCTV caption on a tank slide), a slide about a device label or serial that has no serial number, the same serial on two slides, spelling mistakes in captions, numbering gaps (e.g. TANK 1, TANK 3). Keep each point short and say which slide.
Reply ONLY with JSON: {"ok": <true if nothing important>, "issues": [{"level": "high"|"low", "slide": "<heading>", "text": "<what is wrong and what to do>"}]} with at most 15 issues.`;
  const o = await geminiJSON([{ text: prompt }]);
  const issues = (Array.isArray(o?.issues) ? o.issues : []).slice(0, 15).map((x: any) => ({ level: x.level === 'high' ? 'high' : 'low', slide: String(x.slide || '').slice(0, 80), text: String(x.text || '').slice(0, 300) })).filter((x: any) => x.text);
  return { code: st.code, slides: slides.length, empty: slides.filter((s: any) => !s.photos).length, issues };
}

/* ---------------- 5. client feedback ---------------- */
export async function saveFeedback(siteId: string, code: string, stars: number, comment: string, name: string) {
  stars = Math.round(Number(stars));
  if (!(stars >= 1 && stars <= 5)) throw new Error('Please choose 1 to 5 stars.');
  const { error } = await sb().from('client_feedback').upsert({ site_id: siteId, code, stars, comment: String(comment || '').trim().slice(0, 1000), client_name: String(name || '').trim().slice(0, 80), at: Date.now() }, { onConflict: 'site_id' });
  if (error) throw new Error(error.message);
  if (stars <= 2) { try { await pushTo({ roles: ['ppt'] }, { title: `⭐ Low client rating: ${stars}/5`, body: `${code}${comment ? ': ' + String(comment).slice(0, 120) : ''}`, url: '/platform.html#site=' + encodeURIComponent(code), tag: 'fb-' + siteId }); } catch {} }
}
export async function feedbackSummary() {
  const db = sb();
  const [{ data: fb }, { data: st }] = await Promise.all([db.from('client_feedback').select('site_id,code,stars,comment,client_name,at').order('at', { ascending: false }).limit(2000), db.from('sites').select('id,region,engineers').limit(10000)]);
  const s = new Map((st || []).map((x: any) => [x.id, x]));
  const agg = (key: (f: any) => string[]) => { const m = new Map<string, { n: number; sum: number }>(); for (const f of fb || []) for (const k of key(f)) { const a = m.get(k) || { n: 0, sum: 0 }; a.n++; a.sum += f.stars; m.set(k, a); } return [...m].map(([k, a]) => ({ k, n: a.n, avg: Math.round((a.sum / a.n) * 10) / 10 })).sort((x, y) => x.avg - y.avg); };
  const all = fb || [];
  return {
    count: all.length, avg: all.length ? Math.round((all.reduce((a, f: any) => a + f.stars, 0) / all.length) * 10) / 10 : null,
    zones: agg((f) => [String(s.get(f.site_id)?.region || '—')]),
    engineers: agg((f) => String(s.get(f.site_id)?.engineers || '').split(/[,/&]/).map((x) => x.trim()).filter(Boolean)),
    recent: all.slice(0, 15).map((f: any) => ({ code: f.code, stars: f.stars, comment: f.comment, by: f.client_name, at: Number(f.at) })),
  };
}

/* ---------------- 6. Google Drive backup (needs GDRIVE_SA_JSON + GDRIVE_FOLDER_ID) ---------------- */
export const driveReady = () => !!(process.env.GDRIVE_SA_JSON && process.env.GDRIVE_FOLDER_ID);
async function driveToken() {
  const sa = JSON.parse(process.env.GDRIVE_SA_JSON || '{}');
  if (!sa.client_email || !sa.private_key) throw new Error('GDRIVE_SA_JSON is not a service account key.');
  const now = Math.floor(Date.now() / 1000), b64 = (o: any) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/drive', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 });
  const sig = crypto.createSign('RSA-SHA256').update(head).sign(sa.private_key, 'base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + sig }) });
  const j = await r.json(); if (!j.access_token) throw new Error('Google sign-in failed: ' + (j.error_description || j.error || r.status));
  return j.access_token as string;
}
async function driveFolder(tok: string, name: string, parent: string) {
  const q = encodeURIComponent(`name='${name.replace(/'/g, "\\'")}' and '${parent}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`);
  const f = await (await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&supportsAllDrives=true&includeItemsFromAllDrives=true`, { headers: { authorization: 'Bearer ' + tok } })).json();
  if (f.files?.[0]) return f.files[0].id as string;
  const c = await (await fetch('https://www.googleapis.com/drive/v3/files?supportsAllDrives=true', { method: 'POST', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, body: JSON.stringify({ name, parents: [parent], mimeType: 'application/vnd.google-apps.folder' }) })).json();
  if (!c.id) throw new Error('Could not make the Drive folder: ' + JSON.stringify(c.error || c).slice(0, 200));
  return c.id as string;
}
async function driveUpload(tok: string, parent: string, name: string, mime: string, data: Buffer) {
  const bd = 'b' + crypto.randomBytes(8).toString('hex');
  const body = Buffer.concat([Buffer.from(`--${bd}\r\ncontent-type: application/json\r\n\r\n${JSON.stringify({ name, parents: [parent] })}\r\n--${bd}\r\ncontent-type: ${mime}\r\n\r\n`), data, Buffer.from(`\r\n--${bd}--`)]);
  const r = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true', { method: 'POST', headers: { authorization: 'Bearer ' + tok, 'content-type': 'multipart/related; boundary=' + bd }, body });
  if (!r.ok) throw new Error('Drive upload failed: ' + r.status + ' ' + (await r.text()).slice(0, 200));
}
/** Weekly: PPTs / PDFs saved in the last 8 days and a site list go into a dated folder. Capped so it fits one function run. */
export async function driveBackup(max = 40) {
  if (!driveReady()) return { skipped: 'Google Drive is not connected (GDRIVE_SA_JSON / GDRIVE_FOLDER_ID).' };
  const t0 = Date.now(), tok = await driveToken(), db = sb();
  const dir = await driveFolder(tok, 'Backup ' + istDate(t0), process.env.GDRIVE_FOLDER_ID!);
  const [s1, s2] = await Promise.all([db.from('sites').select('id,code,name,region,engineers,created_at').limit(10000), db.from('prj_sites').select('id,code,name,region,engineers,created_at').limit(10000)]);
  const sites = [...(s1.data || []).map((x: any) => ({ ...x, t: 'NRO' })), ...(s2.data || []).map((x: any) => ({ ...x, t: 'Project' }))];
  await driveUpload(tok, dir, `Sites_${istDate(t0)}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xlsx([['Sites', sites.map((x) => ({ Type: x.t, Code: x.code, Name: x.name, Zone: x.region, Engineers: x.engineers }))]]));
  let files = 1, skipped = 0;
  const since = t0 - 8 * DAY;
  for (const s of sites) {
    if (Date.now() - t0 > 240000 || files >= max) { skipped++; continue; }
    const { data } = await db.storage.from('ppt-versions').list(s.id, { limit: 20, sortBy: { column: 'name', order: 'desc' } });
    for (const f of (data || []).filter((x) => /\.(pptx|pdf)$/.test(x.name) && Number(x.name.split('__')[0]) >= since).slice(0, 2)) {
      const { data: blob } = await db.storage.from('ppt-versions').download(s.id + '/' + f.name);
      if (!blob) continue;
      await driveUpload(tok, dir, `${s.code || s.id}_${f.name}`, f.name.endsWith('.pdf') ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.presentationml.presentation', Buffer.from(await blob.arrayBuffer()));
      files++;
    }
  }
  await db.from('drive_backups').insert({ at: Date.now(), files, detail: skipped ? `${skipped} sites left for the next run` : 'complete' }).then(() => 0, () => 0);
  return { files, skipped };
}
