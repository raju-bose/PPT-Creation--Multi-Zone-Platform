import * as XLSX from 'xlsx';
import { sb } from '@/lib/core';

/**
 * Pending work of each NRO site folder: PPT slides (photo subfolders still empty), serial numbers missing in the
 * Material Reconciliation sheet, and the 9 clearance mails (17.1 – 17.9) not yet uploaded to "17 Clearance Mails".
 * New folders (created from GATE_FROM on) cannot generate the PPT until every clearance mail is uploaded and at
 * least one DPR entry has been saved on the platform.
 */
export const GATE_FROM = Date.parse('2026-12-30T00:00:00+05:30');

export const CLEARANCES: [string, RegExp][] = [
  ['17.1 ATG Clearance Mail', /\batg\b|tank\s*gaug/i],
  ['17.2 Automation (FCC & DU) Clearance Mail', /automation|\bfcc\b|\bdu\b|dispens/i],
  ['17.3 CCTV Clearance Mail', /cctv|camera|\bnvr\b/i],
  ['17.4 OPT Clearance Mail', /\bopt\b|payment terminal/i],
  ['17.5 EPS Clearance Mail', /\beps\b|price sign/i],
  ['17.6 AMS Clearance Mail', /\bams\b|activity monitor/i],
  ['17.7 MMS Clearance Mail', /\bmms\b|head\s*count|man\s*power/i],
  ['17.8 IPC Clearance Mail', /\bipc\b|industrial\s*pc/i],
  ['17.9 WANNOC Clearance Mail', /wan\s*-?\s*noc|\bnoc\b|\bwan\b/i],
];
const CLR_FOLDER = /^17\b/;
const DEVICE = /camera|\bcam\b|dome|bullet|varifocal|\bnvr\b|video recorder|router|isr1100|c11\d\d|switch|\bpoe\b|access point|wi-?fi|desktop|hp 280|\bpc\b|industrial pc|\bipc\b|fore ?court controller|\bfcc\b|\batg\b|tank gaug|\bopt\b|payment terminal|\bams\b|activity monitoring|head ?count|\bmms\b|price sign|\beps\b|hdd|hard dis|monitor(?!ing)/i;
const NOT_DEVICE = /junction|mounting|bracket|holder|multi(ple)?\s*-?\s*dimension|cable|lock|cap\b|cpl\b|coupler|sealent|sealant|rack|kit|probe|float|sensor|annunciator|hooter/i;
const BULK = /^(m|mt|mtr|mtrs|meter|meters|metre|metres|rmt|kg|kgs|ltr|litre|l|lot|roll|rolls|box|sqm|ft|feet|coil|bundle)\.?$/i;

export type Pending = { id: string; code: string; name: string; createdAt: number; slides: string[]; serial: string[]; clearance: string[]; dpr: number; gated: boolean; isNew: boolean };

export async function pendingFor(siteIds?: string[]): Promise<Pending[]> {
  const db = sb();
  let q = db.from('sites').select('id,code,name,created_at,subfolders').order('code');
  if (siteIds && siteIds.length) q = q.in('id', siteIds);
  const { data: sites, error } = await q.limit(2000);
  if (error) throw new Error(error.message);
  const ids = (sites || []).map((s: any) => s.id);
  if (!ids.length) return [];
  const photos: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error: e } = await db.from('photos').select('site_id,folder_id,file_name,caption').in('site_id', ids).range(from, from + 999);
    if (e) throw new Error(e.message);
    photos.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  const codes = (sites || []).map((s: any) => String(s.code || '').toUpperCase()).filter(Boolean);
  const [{ data: mats }, { data: dpr }] = await Promise.all([
    db.from('mat_sites').select('ro,data').in('ro', codes.length ? codes : ['-']),
    db.from('dpr_daily').select('site_id').in('site_id', ids).limit(20000),
  ]);
  const matBy = new Map((mats || []).map((m: any) => [String(m.ro).toUpperCase(), m.data]));
  const dprCount = new Map<string, number>();
  for (const d of dpr || []) dprCount.set(d.site_id, (dprCount.get(d.site_id) || 0) + 1);
  const bySite = new Map<string, any[]>();
  for (const p of photos) { const l = bySite.get(p.site_id) || []; l.push(p); bySite.set(p.site_id, l); }

  return (sites || []).map((s: any) => {
    const folders = (Array.isArray(s.subfolders) ? s.subfolders : [])
      .map((f: any) => ({ id: String(typeof f === 'object' ? f.id : f), name: String(typeof f === 'object' ? f.name || f.title || f.id : f) }))
      .filter((f: any) => !f.name.startsWith('~NR~'));
    const mine = bySite.get(s.id) || [];
    const have = new Set(mine.map((p: any) => p.folder_id));
    const slides = folders.filter((f: any) => !CLR_FOLDER.test(f.name) && !have.has(f.id)).map((f: any) => f.name);
    // clearances: files in the "17 Clearance Mails" folder, matched to a section by file name / caption; an unnamed file fills the next empty section
    const clrIds = new Set(folders.filter((f: any) => CLR_FOLDER.test(f.name)).map((f: any) => f.id));
    const files = mine.filter((p: any) => clrIds.has(p.folder_id));
    const got = new Set<string>(); let loose = 0;
    for (const p of files) {
      const t = String(p.file_name || '') + ' ' + String(p.caption || '');
      const m = t.match(/\b17\.(\d)\b/); const byNo = m ? CLEARANCES[+m[1] - 1] : null;
      const hit = byNo || CLEARANCES.find(([, re]) => re.test(t));
      if (hit) got.add(hit[0]); else loose++;
    }
    for (const [sec] of CLEARANCES) { if (loose <= 0) break; if (!got.has(sec)) { got.add(sec); loose--; } }
    const clearance = CLEARANCES.map(([sec]) => sec).filter((sec) => !got.has(sec));
    // serial numbers: device lines of the Material Reconciliation sheet whose units have no serial
    const md = matBy.get(String(s.code || '').toUpperCase());
    const serial: string[] = [];
    if (!md) serial.push('Material Reconciliation not uploaded');
    else for (const it of (Array.isArray(md.items) ? md.items : [])) {
      const desc = String(it.desc || '');
      if (!DEVICE.test(desc) || NOT_DEVICE.test(desc) || BULK.test(String(it.uom || '').trim())) continue;
      const units = Array.isArray(it.units) && it.units.length ? it.units : [{ serial: it.serial }];
      const n = Math.max(units.length, Math.round(Number(it.act) || Number(it.req) || 0) || units.length);
      for (let k = 0; k < n; k++) if (!String((units[k] || {}).serial || '').trim()) serial.push(desc + (n > 1 ? ' – unit ' + (k + 1) : ''));
    }
    const createdAt = Number(s.created_at) || 0, isNew = createdAt >= GATE_FROM, dprN = dprCount.get(s.id) || 0;
    return { id: s.id, code: s.code || '', name: s.name || '', createdAt, slides, serial, clearance, dpr: dprN, isNew, gated: isNew && (clearance.length > 0 || dprN === 0) };
  });
}

/** Excel with 4 sheets: Pivot (one row per site with the counts), Pending PPT Slides, Pending Serial No, Pending Clearance. */
export function pendingXlsx(list: Pending[]): string {
  const wb = XLSX.utils.book_new();
  const pivot = [['RO Code', 'RO Name', 'Pending PPT slides', 'Pending serial no.', 'Pending clearances', 'DPR entries', 'Generate PPT']];
  for (const p of list) pivot.push([p.code, p.name, p.slides.length, p.serial.length, p.clearance.length, p.dpr, p.gated ? 'Blocked – clearances / DPR' : 'Allowed'] as any);
  pivot.push(['TOTAL', list.length + ' sites', list.reduce((n, p) => n + p.slides.length, 0), list.reduce((n, p) => n + p.serial.length, 0), list.reduce((n, p) => n + p.clearance.length, 0), list.reduce((n, p) => n + p.dpr, 0), list.filter((p) => p.gated).length + ' blocked'] as any);
  const sheet = (rows: any[][], widths: number[]) => { const ws = XLSX.utils.aoa_to_sheet(rows); (ws as any)['!cols'] = widths.map((w) => ({ wch: w })); (ws as any)['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(0, rows.length - 1), c: rows[0].length - 1 } }) }; return ws; };
  XLSX.utils.book_append_sheet(wb, sheet(pivot, [12, 28, 18, 18, 18, 12, 26]), 'Pivot');
  XLSX.utils.book_append_sheet(wb, sheet([['RO Code', 'RO Name', 'Pending PPT slide (subfolder without photo)'], ...list.flatMap((p) => p.slides.map((x) => [p.code, p.name, x]))], [12, 28, 60]), 'Pending PPT Slides');
  XLSX.utils.book_append_sheet(wb, sheet([['RO Code', 'RO Name', 'Device without serial no.'], ...list.flatMap((p) => p.serial.map((x) => [p.code, p.name, x]))], [12, 28, 60]), 'Pending Serial No');
  XLSX.utils.book_append_sheet(wb, sheet([['RO Code', 'RO Name', 'Pending clearance mail'], ...list.flatMap((p) => p.clearance.map((x) => [p.code, p.name, x]))], [12, 28, 50]), 'Pending Clearance');
  return XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });
}
