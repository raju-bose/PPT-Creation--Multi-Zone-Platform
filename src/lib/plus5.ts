import * as XLSX from 'xlsx';
import { sb } from '@/lib/core';
import { overview, SiteRow } from '@/lib/coord';
import { pushTo } from '@/lib/push';
import { getTargets, mailer, scorecard, targetState } from '@/lib/plus4';
import { ageDays } from '@/lib/plus3';
import { COORDINATORS, CC } from '@/lib/zones';

/** Daily plan per engineer, monthly management report, client portal, site audit trail, example photos. */
const DAY = 86400000;
const IST = 5.5 * 3600000;
const istDate = (t: number) => new Date(t + IST).toISOString().slice(0, 10);
const names = (s: string) => String(s || '').split(/[,/&]/).map((x) => x.trim()).filter(Boolean);
const folderList = (r: any) => (Array.isArray(r.subfolders) ? r.subfolders : []).map((f: any) => ({ id: String(typeof f === 'object' ? f.id : f), name: String(typeof f === 'object' ? f.name || f.id : f) }));

/* ---------------- audit trail ---------------- */
export async function audit(scope: 'nro' | 'prj', siteId: string, action: string, detail: string, by: string) {
  try { if (siteId) await sb().from('site_events').insert({ scope, site_id: siteId, action: action.slice(0, 60), detail: detail.slice(0, 400), by_name: by.slice(0, 80), at: Date.now() }); }
  catch (e: any) { console.error('[audit]', e?.message); }
}
/** One timeline from every source: uploads, recorded changes, PPT versions, re-shoots, client e-mails and sign-offs. */
export async function timeline(scope: 'nro' | 'prj', siteId: string) {
  const db = sb(), P = scope === 'prj' ? 'prj_photos' : 'photos', S = scope === 'prj' ? 'prj_sites' : 'sites';
  const [st, ph, ev, rs, so, cs, ver] = await Promise.all([
    db.from(S).select('subfolders,created_at').eq('id', siteId).maybeSingle(),
    db.from(P).select('file_name,folder_id,uploaded_at,uploaded_by,geo_dist').eq('site_id', siteId).order('uploaded_at', { ascending: false }).limit(400),
    db.from('site_events').select('action,detail,by_name,at').eq('site_id', siteId).order('at', { ascending: false }).limit(300),
    db.from('reshoots').select('folder_id,reason,requested_by,requested_at,done_at').eq('site_id', siteId).limit(200),
    scope === 'nro' ? db.from('site_signoffs').select('client_name,designation,decision,comment,at').eq('site_id', siteId).limit(50) : Promise.resolve({ data: [] as any[] }),
    scope === 'nro' ? db.from('client_sends').select('to_email,sent_by,sent_at,reminders').eq('site_id', siteId).limit(50) : Promise.resolve({ data: [] as any[] }),
    db.storage.from('ppt-versions').list(siteId, { limit: 100 }),
  ]);
  const fname = new Map(folderList(st.data).map((f: any) => [f.id, f.name]));
  const out: { at: number; icon: string; what: string; by: string }[] = [];
  if (st.data?.created_at) out.push({ at: Number(st.data.created_at), icon: '🆕', what: 'Site folder created', by: '' });
  for (const p of ph.data || []) out.push({ at: Number(p.uploaded_at), icon: '📷', what: `Uploaded ${p.file_name} to “${fname.get(p.folder_id) || p.folder_id}”` + (Number(p.geo_dist) > 500 ? ` (taken ${Math.round(Number(p.geo_dist))} m from the site)` : ''), by: p.uploaded_by || '' });
  for (const e of ev.data || []) out.push({ at: Number(e.at), icon: e.action === 'deletePhoto' ? '🗑' : '✏️', what: e.detail || e.action, by: e.by_name || '' });
  for (const r of rs.data || []) {
    out.push({ at: Number(r.requested_at), icon: '🔁', what: `Re-shoot asked for “${fname.get(r.folder_id) || r.folder_id}”: ${r.reason || ''}`, by: r.requested_by || '' });
    if (r.done_at) out.push({ at: Number(r.done_at), icon: '✅', what: `Re-shoot done for “${fname.get(r.folder_id) || r.folder_id}”`, by: '' });
  }
  for (const f of ver.data || []) { const at = Number(String(f.name).split('__')[0]); if (at) out.push({ at, icon: '📑', what: `PPT version saved (${String(f.name).split('.').pop()?.toUpperCase()})`, by: String(String(f.name).split('__')[1] || '').replace(/\.\w+$/, '').replace(/_/g, ' ') }); }
  for (const c of cs.data || []) out.push({ at: Number(c.sent_at), icon: '📧', what: `Sign-off link e-mailed to ${c.to_email}` + (c.reminders ? ` (${c.reminders} reminder${c.reminders > 1 ? 's' : ''} since)` : ''), by: c.sent_by || '' });
  for (const s of so.data || []) out.push({ at: Number(s.at), icon: s.decision === 'approved' ? '✍️' : '✎', what: (s.decision === 'approved' ? 'Client approved' : 'Client asked for changes') + (s.comment ? `: ${s.comment}` : ''), by: s.client_name + (s.designation ? ` (${s.designation})` : '') });
  return out.filter((x) => x.at).sort((a, b) => b.at - a.at).slice(0, 600);
}

/* ---------------- example photo for the camera ---------------- */
const sampleCache = new Map<string, { t: number; url: string; code: string }>();
export async function samplePhoto(scope: 'nro' | 'prj', siteId: string, folder: string) {
  const key = scope + '|' + folder.trim().toLowerCase();
  const hit = sampleCache.get(key);
  if (hit && Date.now() - hit.t < 30 * 60000) return hit;
  const db = sb(), S = scope === 'prj' ? 'prj_sites' : 'sites', P = scope === 'prj' ? 'prj_photos' : 'photos', BUCKET = scope === 'prj' ? 'project-photos' : 'photos';
  const { data: sites } = await db.from(S).select('id,code,subfolders,ppt_created_at').neq('id', siteId).limit(5000);
  const pairs: { site: string; folder: string; code: string; ppt: boolean }[] = [];
  for (const s of sites || []) for (const f of folderList(s)) if (f.name.trim().toLowerCase() === folder.trim().toLowerCase()) pairs.push({ site: s.id, folder: f.id, code: s.code, ppt: !!s.ppt_created_at });
  pairs.sort((a, b) => Number(b.ppt) - Number(a.ppt)); // sites whose PPT went out first: their photos were accepted
  const { data: bad } = await db.from('reshoots').select('photo_id').limit(5000);
  const rejected = new Set((bad || []).map((r: any) => r.photo_id));
  for (const p of pairs.slice(0, 15)) {
    const { data: ph } = await db.from(P).select('id,file_id,mime').eq('site_id', p.site).eq('folder_id', p.folder).like('mime', 'image/%').order('uploaded_at', { ascending: false }).limit(5);
    const good = (ph || []).find((x: any) => !rejected.has(x.id));
    if (!good) continue;
    const { data: u } = await db.storage.from(BUCKET).createSignedUrl(good.file_id, 3600);
    if (!u?.signedUrl) continue;
    const out = { t: Date.now(), url: u.signedUrl, code: p.code };
    sampleCache.set(key, out);
    return out;
  }
  return null;
}

/* ---------------- daily plan ---------------- */
export async function plans(only?: string) {
  const [ov, tg, rs] = await Promise.all([overview(), getTargets(), sb().from('reshoots').select('scope,site_id').is('done_at', null).limit(5000)]);
  const reshoot = new Map<string, number>();
  for (const r of rs.data || []) { const k = (r.scope === 'prj' ? 'prj' : 'nro') + ':' + r.site_id; reshoot.set(k, (reshoot.get(k) || 0) + 1); }
  const now = Date.now(), by = new Map<string, any[]>();
  for (const r of ov.rows) {
    if (r.done) continue;
    const t = tg.get(r.key) || 0, pct = r.folders ? Math.round((r.filled / r.folders) * 100) : 0;
    const item = { key: r.key, code: r.code, name: r.name, zone: r.zone, pct, empty: r.missing.length, emptyList: r.missing.slice(0, 12), reshoots: reshoot.get(r.key) || 0, target: t, state: t ? targetState(t, false, pct, now) : '', age: ageDays(r, now) };
    for (const n of names(r.engineers)) {
      if (only && n.toLowerCase() !== only.toLowerCase()) continue;
      if (!by.has(n)) by.set(n, []);
      by.get(n)!.push(item);
    }
  }
  const rank = (x: any) => (x.state === 'late' ? 0 : x.state === 'risk' ? 1 : x.reshoots ? 2 : x.target ? 3 : 4);
  for (const l of by.values()) l.sort((a, b) => rank(a) - rank(b) || (a.target || 9e15) - (b.target || 9e15) || b.age - a.age);
  return by;
}
/** Morning push to each engineer: their sites for today, most urgent first. Never throws. */
export async function sendPlans() {
  let n = 0;
  try {
    for (const [name, list] of await plans()) {
      if (!list.length) continue;
      const body = list.slice(0, 5).map((x) => `${x.state === 'late' ? '🔴 ' : x.state === 'risk' ? '🟠 ' : ''}${x.code}: ${x.reshoots ? x.reshoots + ' re-shoot' + (x.reshoots > 1 ? 's' : '') + ', ' : ''}${x.empty} empty`).join(' · ') + (list.length > 5 ? ` · +${list.length - 5} more` : '');
      n += await pushTo({ names: [name] }, { title: `📋 Today: ${list.length} site${list.length > 1 ? 's' : ''} to finish`, body, url: '/platform.html#plan', tag: 'plan' });
    }
  } catch (e: any) { console.error('[plans]', e?.message); }
  return n;
}

/* ---------------- monthly report ---------------- */
export async function monthlyReport(send: boolean) {
  const now = Date.now(), d = new Date(now + IST);
  const end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - IST, startD = new Date(end + IST - DAY);
  const start = Date.UTC(startD.getUTCFullYear(), startD.getUTCMonth(), 1) - IST;
  const label = new Date(start + IST).toLocaleString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const [ov, tg] = await Promise.all([overview(), getTargets()]);
  const rows = ov.rows as SiteRow[];
  const doneIn = rows.filter((r) => r.done && r.pptAt >= start && r.pptAt < end);
  const days = doneIn.map((r) => (r.pptAt - (r.createdAt || r.firstUpload || r.pptAt)) / DAY);
  const withT = doneIn.filter((r) => tg.has(r.key)), onTime = withT.filter((r) => r.pptAt <= tg.get(r.key)! + DAY).length;
  const dueIn = rows.filter((r) => tg.has(r.key) && tg.get(r.key)! >= start && tg.get(r.key)! < end);
  const { data: rs } = await sb().from('reshoots').select('id').gte('requested_at', start).lt('requested_at', end).limit(5000);
  const photosIn = ov.photos.filter((p: any) => Number(p.uploaded_at) >= start && Number(p.uploaded_at) < end).length;
  const zones = new Map<string, any>();
  for (const r of rows) {
    const z = zones.get(r.zone) || { Zone: r.zone, 'Sites done': 0, 'Avg days per site': 0, _d: [] as number[], 'Due this month': 0, 'Done on time': 0, 'Still open': 0 };
    if (doneIn.includes(r)) { z['Sites done']++; z._d.push((r.pptAt - (r.createdAt || r.firstUpload || r.pptAt)) / DAY); if (tg.has(r.key) && r.pptAt <= tg.get(r.key)! + DAY) z['Done on time']++; }
    if (dueIn.includes(r)) z['Due this month']++;
    if (!r.done) z['Still open']++;
    zones.set(r.zone, z);
  }
  const zl = [...zones.values()].map((z) => { const { _d, ...o } = z; o['Avg days per site'] = _d.length ? Math.round((_d.reduce((a: number, b: number) => a + b, 0) / _d.length) * 10) / 10 : ''; return o; }).sort((a, b) => b['Sites done'] - a['Sites done']);
  const sc = (await scorecard(rows, ov.photos, end).catch(() => [])).map((e: any) => ({ Engineer: e.name, 'Sites done': e.done, 'Avg days / site': e.avgDays ?? '', Photos: e.photos, 'Re-shoots': e.reshoots, 'Re-shoot %': e.reshootPct, 'Far photos': e.far }));
  const avg = days.length ? Math.round((days.reduce((a, b) => a + b, 0) / days.length) * 10) / 10 : 0;
  const reshootPct = photosIn ? Math.round(((rs || []).length / photosIn) * 1000) / 10 : 0;
  const best = zl.filter((z) => z['Sites done']).slice(0, 1).map((z) => z.Zone)[0] || '—';
  const worst = [...zl].sort((a, b) => b['Still open'] - a['Still open'])[0]?.Zone || '—';
  const lines = [
    `Sites completed: ${doneIn.length}`,
    `Average days per site: ${avg || '—'}`,
    `Targets due this month: ${dueIn.length} · finished on time: ${onTime} of ${withT.length} with a target`,
    `Photos uploaded: ${photosIn} · re-shoots asked: ${(rs || []).length} (${reshootPct}%)`,
    `Most sites done: ${best} · most sites still open: ${worst}`,
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(lines.map((l) => ({ [label]: l }))), 'Summary');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(zl.length ? zl : [{ Zone: 'No sites' }]), 'Zones');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(doneIn.length ? doneIn.map((r) => ({ Site: r.code, Name: r.name, Zone: r.zone, Type: r.kind, 'PPT made': istDate(r.pptAt), 'Days taken': Math.round((r.pptAt - (r.createdAt || r.firstUpload || r.pptAt)) / DAY), Target: tg.has(r.key) ? istDate(tg.get(r.key)!) : '', Engineers: r.engineers })) : [{ Site: 'None this month' }]), 'Sites done');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sc.length ? sc : [{ Engineer: 'No activity' }]), 'Engineers');
  const buf: Buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  const out = { label, lines, buf, sent: [] as string[] };
  if (!send) return out;
  const { data: cs } = await sb().from('coordinator_contacts').select('name,email');
  const mail = (cs || []).filter((c: any) => c.email && [...CC, ...COORDINATORS].includes(c.name));
  const to = mail.filter((c: any) => CC.includes(c.name)).map((c: any) => c.email), cc = mail.filter((c: any) => !CC.includes(c.name)).map((c: any) => c.email);
  if (!to.length && !cc.length) throw new Error('No management e-mail saved yet (Pending page → e-mails).');
  const m = mailer();
  await m.tx.sendMail({ from: m.from, to: to.length ? to : cc, cc: to.length && cc.length ? cc : undefined, subject: `Monthly report · ${label}`, text: `Monthly report for ${label}:\n\n${lines.map((l) => '• ' + l).join('\n')}\n\nThe attached Excel has the Summary, Zones, Sites done and Engineers.\n\nDashboard: https://ppt-creation-multi-zone-platform.vercel.app/platform.html\n`, attachments: [{ filename: `Monthly_report_${label.replace(/\s+/g, '_')}.xlsx`, content: buf }] });
  out.sent = [...to, ...cc];
  return out;
}

/* ---------------- client portal ---------------- */
export async function portalView(id: string) {
  const { data: p } = await sb().from('client_portals').select('*').eq('id', id).maybeSingle();
  if (!p || !p.active) return null;
  const ids: string[] = p.site_ids || [];
  const [ov, so, tg] = await Promise.all([overview(), sb().from('site_signoffs').select('site_id,decision,client_name,at').in('site_id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000']).order('at', { ascending: false }).limit(2000), getTargets()]);
  const last = new Map<string, any>(); for (const s of so.data || []) if (!last.has(s.site_id)) last.set(s.site_id, s);
  const rows = ov.rows.filter((r) => r.scope === 'nro' && ids.includes(r.id));
  const sites = await Promise.all(rows.map(async (r) => {
    let doc: any = null;
    if (r.pptAt) {
      const { data } = await sb().storage.from('ppt-versions').list(r.id, { limit: 100, sortBy: { column: 'name', order: 'desc' } });
      const files = (data || []).filter((f) => /\.(pptx|pdf)$/.test(f.name)), f = files.find((x) => x.name.endsWith('.pdf')) || files[0];
      if (f) { const { data: u } = await sb().storage.from('ppt-versions').createSignedUrl(r.id + '/' + f.name, 3600); doc = { url: u?.signedUrl || '', kind: f.name.endsWith('.pdf') ? 'PDF' : 'PPT', at: Number(f.name.split('__')[0]) || 0 }; }
    }
    const s = last.get(r.id);
    return { id: r.id, code: r.code, name: r.name, state: r.state, zone: r.zone, pct: r.folders ? Math.round((r.filled / r.folders) * 100) : 0, done: r.done, lastUpload: r.lastUpload, target: tg.get(r.key) || 0, doc, signoff: s ? { decision: s.decision, by: s.client_name, at: Number(s.at) } : null };
  }));
  return { name: p.name, sites: sites.sort((a, b) => a.code.localeCompare(b.code)) };
}
