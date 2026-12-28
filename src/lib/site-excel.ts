import * as XLSX from 'xlsx';
import { sb } from '@/lib/core';

/**
 * Serial numbers and IPs from the Excel files uploaded in any subfolder of a site (e.g. "14.1 Device Serial Numbers",
 * CCTV SR NO sheet, IP details). Used when the IP scheme / Material Reconciliation were not filled from the start.
 */
export type XRow = { name: string; make: string; model: string; sn: string; ip: string; gw: string; mask: string; net: 'main' | 'cctv' };
const IP = /\b(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})\b/;
const clean = (v: any) => String(v ?? '').replace(/\s+/g, ' ').trim().replace(/^[,'`]+\s*/, '');
const blank = (v: string) => !v || /^(-+|na|n\/a|nil|none|not applicable)$/i.test(v);
const val = (v: any) => { const c = clean(v); return blank(c) ? '' : c; };
const ipOf = (v: any) => (clean(v).match(IP) || [])[1] || '';

export function parseBook(buf: Buffer): { rows: XRow[]; gw: string; cctvGw: string } {
  const wb = XLSX.read(buf, { type: 'buffer' });
  const out: XRow[] = []; let gw = '', cctvGw = '';
  for (const sn of wb.SheetNames) {
    const rows: string[][] = (XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: false, defval: '' }) as any[]).map((r: any[]) => r.map(clean));
    let hi = -1;
    for (let i = 0; i < Math.min(rows.length, 25); i++) {
      const c = rows[i].map((x) => x.toLowerCase());
      const hasName = c.some((x) => /camera\s*name|^location|^material|device|equipment|^item|description/.test(x));
      const hasVal = c.some((x) => /serial|sr\.?\s*no|ip\s*add|^ip$|camera\s*ip/.test(x));
      if (hasName && hasVal && new Set(c.filter(Boolean)).size >= 3) { hi = i; break; }
    }
    if (hi < 0) continue;
    const cam = /cctv|camera/i.test(sn) || rows[hi].some((x) => /camera/i.test(x));
    rows.slice(0, hi).forEach((r) => r.forEach((c, ci) => {
      if (/^gateway/i.test(c)) { const g = ipOf(c) || r.slice(ci + 1).map(ipOf).find(Boolean) || ''; if (g) cam ? (cctvGw = cctvGw || g) : (gw = gw || g); }
    }));
    const H = rows[hi].map((x) => x.toLowerCase());
    const col = (...res: RegExp[]) => { for (const re of res) { const i = H.findIndex((x) => re.test(x)); if (i >= 0) return i; } return -1; };
    const cn = cam ? col(/camera\s*name/, /^location/, /device|equipment|^material|description/) : col(/^material|device\s*name|name of device|equipment|^item|description|device/);
    const ck = col(/^make/), cd = col(/^model/), cs0 = col(/serial/, /camera\s*sr/), cs1 = H.findIndex((x, i) => i > 0 && /sr\.?\s*no/.test(x)), cs = cs0 >= 0 ? cs0 : cs1,
      ci = col(/camera\s*ip/, /ip\s*add/, /^ip$/, /\bip\b/), cg = col(/gateway/), cb = col(/subnet|mask/);
    const g = (r: string[], i: number) => (i < 0 ? '' : val(r[i]));
    let k = 0;
    for (const r of rows.slice(hi + 1)) {
      let name = g(r, cn); const sn2 = g(r, cs), ip = ipOf(g(r, ci));
      if (!name && !sn2 && !ip) continue;
      if (/^(total|grand total)$/i.test(name)) continue;
      k++; if (!name) name = cam ? 'Camera ' + k : '';
      if (!name) continue;
      out.push({ name, make: g(r, ck), model: g(r, cd), sn: sn2, ip, gw: ipOf(g(r, cg)), mask: ipOf(g(r, cb)), net: cam ? 'cctv' : 'main' });
    }
  }
  return { rows: out, gw, cctvGw };
}

/** Rows from every Excel uploaded to the site's subfolders (newest file wins per device name). */
export async function siteExcel(code: string) {
  const db = sb();
  const res: XRow[] = []; const files: string[] = []; let gw = '', cctvGw = '';
  for (const [S, P, B] of [['sites', 'photos', 'photos'], ['prj_sites', 'prj_photos', 'project-photos']] as const) {
    const { data: st } = await db.from(S).select('id').ilike('code', code);
    for (const s of st || []) {
      const { data: ph } = await db.from(P).select('file_id,file_name,uploaded_at').eq('site_id', (s as any).id);
      const xl = (ph || []).filter((p: any) => /\.(xlsx|xlsm|xls)$/i.test(String(p.file_name || ''))).sort((a: any, b: any) => (Number(a.uploaded_at) || 0) - (Number(b.uploaded_at) || 0)).slice(-12);
      for (const p of xl) {
        try {
          const { data } = await db.storage.from(B).download((p as any).file_id);
          if (!data) continue;
          const r = parseBook(Buffer.from(await data.arrayBuffer()));
          if (!r.rows.length) continue;
          files.push(String((p as any).file_name));
          gw = r.gw || gw; cctvGw = r.cctvGw || cctvGw;
          for (const x of r.rows) { const i = res.findIndex((y) => y.net === x.net && y.name.toLowerCase() === x.name.toLowerCase()); if (i >= 0) res[i] = x; else res.push(x); }
        } catch { /* unreadable file: skip */ }
      }
    }
  }
  return { rows: res, files, gw, cctvGw };
}

/* ---------- device matching (same rules as the pages): type first, then number, then order ---------- */
const TYPES: [string, RegExp][] = [['fpl',/fill pipe/],['rpl',/riser/],['lock',/\block\b|padlock/],['poe', /poe/], ['l2', /\bl2\b|managed switch|lan switch|ms120-24(?!p)/], ['router', /router|c11\d\d/], ['wifi', /wi-?fi|access point|\bap\b/],
  ['nvr', /\bnvr\b|video recorder/], ['hdd', /\bhdd\s*-?\s*\d*\b|hard dis/], ['acc',/junction box|mounting|bracket|multi(?:ple)?\s*-?\s*dimension(?:al)?/],['camera', /camera|\bcam\b|cctv|dome|bullet|varifocal|ptz/], ['atg', /\batg\b|tank gaug|in-tank/],
  ['fcc', /\bfcc\b|fore ?court controller/], ['opt', /\bopt\b|payment terminal/], ['ipc', /\bipc\b|industrial pc/], ['ams', /\bams\b|activity monitoring/],
  ['eps', /\beps\b|price sign/], ['mms', /\bmms\b|head ?count|man ?power/], ['monitor', /monitor(?!ing)/], ['desktop', /desktop|bos ?pc|back ?office|\bpc\b|hp 280/],
  ['hooter', /hooter/], ['ack', /\back\b|acknowledg/], ['sensor', /sensor/]];
export const devKey = (n: string) => { const s = String(n || '').toLowerCase(); for (const [k, re] of TYPES) if (re.test(s)) return k; return ''; };
const devNo = (n: string) => { const t = String(n || ''); const m = t.match(/(\d+)\s*$/) || t.match(/(?:cctv|camera|cam|l2|hdd|opt|du)\s*[-#]?\s*(\d+)/i); return m ? +m[1] : 0; };
const nk = (v: any) => String(v || '').toLowerCase().replace(/[^a-z0-9]/g, '');
export function devPair<T>(X: XRow[], R: T[], nameOf: (r: T) => string): [XRow, T | null][] {
  const used = new Set<number>(), by: Record<string, number[]> = {}, out: [XRow, T | null][] = [];
  R.forEach((r, i) => { const k = devKey(nameOf(r)); if (k) (by[k] = by[k] || []).push(i); });
  for (const x of X) {
    let j = R.findIndex((r, i) => !used.has(i) && nk(nameOf(r)) === nk(x.name));
    if (j < 0) { const k = devKey(x.name) || ((x as any).net === 'cctv' ? 'camera' : ''), all = by[k] || [], L = all.filter((i) => !used.has(i)); if (L.length) { const no = devNo(x.name); j = no && all[no - 1] !== undefined && !used.has(all[no - 1]) ? all[no - 1] : L[0]; } }
    if (j >= 0) { used.add(j); out.push([x, R[j]]); } else out.push([x, null]);
  }
  return out;
}

/**
 * Fetch from subfolders: fills EMPTY serial no. / IP (and make / model) in the saved IP scheme and in Material
 * Reconciliation from the site's Excel. Nothing typed is overwritten. Devices of the Excel missing from the IP scheme are added.
 */
export async function applySiteExcel(code: string, by: string) {
  const db = sb(), now = Date.now();
  const xl = await siteExcel(code);
  const res = { files: xl.files, excelRows: xl.rows.length, ip: { filled: 0, added: 0, saved: false }, mat: { filled: 0, saved: false, found: false }, errors: [] as string[] };
  if (!xl.rows.length) return res;
  // IP scheme (NRO sites first, then other projects)
  for (const S of ['sites', 'prj_sites']) {
    const { data: st } = await db.from(S).select('id,ip_scheme').ilike('code', code);
    for (const s of st || []) {
      const sc: any = (s as any).ip_scheme && Array.isArray((s as any).ip_scheme.rows) ? (s as any).ip_scheme : { main: { gw: xl.gw, mask: '255.255.255.0' }, cctv: { gw: xl.cctvGw, mask: '255.255.255.0' }, rows: [] };
      let ch = false;
      for (const [x, r] of devPair(xl.rows, sc.rows as any[], (r: any) => r.name)) {
        if (r) { for (const [f, v] of [['ip', x.ip], ['sn', x.sn], ['make', x.make], ['model', x.model], ['gw', x.gw], ['mask', x.mask]] as const) if (!String((r as any)[f] || '').trim() && v) { (r as any)[f] = v; res.ip.filled++; ch = true; } }
        else if (x.ip || x.sn) { sc.rows.push({ name: x.name, net: x.net, ip: x.ip, gw: x.gw, mask: x.mask, port: '', make: x.make, model: x.model, sn: x.sn }); res.ip.added++; ch = true; }
      }
      if (ch) { const { error } = await db.from(S).update({ ip_scheme: { ...sc, by: by + ' (Excel fetch)', at: now }, updated_at: now }).eq('id', (s as any).id); if (!error) res.ip.saved = true; else res.errors.push('IP scheme: ' + error.message); }
    }
  }
  // Material Reconciliation (units of countable lines, as per the material list)
  const { data: ms, error: me } = await db.from('mat_sites').select('ro,data').ilike('ro', code);
  if (me) res.errors.push('Material list: ' + me.message);
  for (const m of ms || []) {
    res.mat.found = true;
    const d: any = (m as any).data || {}; const R: { name: string; i: any; u: any }[] = [];
    for (const i of d.items || []) {
      if (!devKey(i.desc)) continue;
      if (!Array.isArray(i.units) || !i.units.length) { const n = Math.min(200, Math.max(1, Math.round(+i.req) || 1)); i.units = Array.from({ length: n }, () => ({ make: i.make || '', model: i.model || '', dev: i.dev || '', serial: '', ip: '' })); }
      i.units.forEach((u: any, k: number) => R.push({ name: i.desc + (i.units.length > 1 ? ' ' + (k + 1) : ''), i, u }));
    }
    const touched = new Set<any>();
    for (const [x, r] of devPair(xl.rows, R, (r) => r.name)) {
      if (!r) continue;
      if (!String(r.u.serial || '').trim() && x.sn) { r.u.serial = x.sn; res.mat.filled++; touched.add(r.i); }
      if (!String(r.u.ip || '').trim() && x.ip) { r.u.ip = x.ip; res.mat.filled++; touched.add(r.i); }
    }
    for (const i of touched) { const U = i.units; i.serial = U.map((u: any) => String(u.serial || '').trim()).filter(Boolean).join(', '); i.ip = U.map((u: any) => String(u.ip || '').trim()).filter(Boolean).join(', '); }
    if (touched.size) { const { error } = await db.from('mat_sites').update({ data: d, updated_by: by + ' (Excel fetch)', updated_at: now }).eq('ro', (m as any).ro); if (!error) res.mat.saved = true; else res.errors.push('Material Reconciliation: ' + error.message); }
  }
  try { await db.from('activity_log').insert({ at: now, name: by, role: '', tool: 'materials', action: 'excelFetch', label: 'Fetched serial no. / IP from subfolder Excel', ro: code, site: '', detail: JSON.stringify({ files: res.files, rows: res.excelRows, ip: res.ip, mat: res.mat, errors: res.errors }).slice(0, 1900), ip: '', device: '' }); } catch { /* ignore */ }
  return res;
}

/** RO codes of every site with an Excel in a subfolder. */
export async function excelSiteCodes() {
  const db = sb(), codes = new Set<string>();
  for (const [S, P] of [['sites', 'photos'], ['prj_sites', 'prj_photos']]) {
    const { data: ph } = await db.from(P).select('site_id').or('file_name.ilike.%.xlsx,file_name.ilike.%.xls,file_name.ilike.%.xlsm');
    const ids = [...new Set((ph || []).map((p: any) => p.site_id))];
    for (let i = 0; i < ids.length; i += 200) {
      const { data: st } = await db.from(S).select('code').in('id', ids.slice(i, i + 200));
      for (const x of st || []) if ((x as any).code) codes.add(String((x as any).code).toUpperCase());
    }
  }
  return [...codes].sort();
}

/** Every site (North and East, NRO and projects) that has a serial no. / IP Excel in a subfolder: fill empty boxes. */
export async function fetchAllSites(by: string) {
  const db = sb(), codes = new Set<string>();
  for (const [S, P] of [['sites', 'photos'], ['prj_sites', 'prj_photos']]) {
    const { data: ph } = await db.from(P).select('site_id').or('file_name.ilike.%.xlsx,file_name.ilike.%.xls');
    const ids = [...new Set((ph || []).map((p: any) => p.site_id))];
    for (let i = 0; i < ids.length; i += 200) {
      const { data: st } = await db.from(S).select('code').in('id', ids.slice(i, i + 200));
      for (const s of st || []) if ((s as any).code) codes.add(String((s as any).code).toUpperCase());
    }
  }
  const sites: any[] = [], totals = { sites: 0, ipFilled: 0, ipAdded: 0, matFilled: 0 };
  for (const code of codes) {
    try {
      const r = await applySiteExcel(code, by);
      if (!r.excelRows) continue;
      totals.sites++; totals.ipFilled += r.ip.filled; totals.ipAdded += r.ip.added; totals.matFilled += r.mat.filled;
      sites.push({ code, ip: r.ip.filled + r.ip.added, mat: r.mat.filled });
    } catch (e: any) { sites.push({ code, error: e?.message || String(e) }); }
  }
  return { totals, sites };
}
