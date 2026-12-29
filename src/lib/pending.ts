import ExcelJS from 'exceljs';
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

/** Excel with 4 sheets: Pivot (formatted summary, one row per site), Pending PPT Slides, Pending Serial No, Pending Clearance. */
export async function pendingXlsx(list: Pending[]): Promise<string> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'PPT Platform'; wb.created = new Date();
  const GREEN = 'FF00A44F', DARK = 'FF0D2B45', RED = 'FFFFCDD2', OK = 'FFC8E6C9', ZEBRA = 'FFF4F8F6', AMBER = 'FFFFE0B2';
  const thin = { style: 'thin' as const, color: { argb: 'FFB0BEC5' } };
  const border = { top: thin, left: thin, bottom: thin, right: thin };
  const fill = (c: string) => ({ type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: c } });
  const today = new Date(Date.now() + 19800000).toISOString().slice(0, 10).split('-').reverse().join('-');
  const title = (ws: ExcelJS.Worksheet, text: string, cols: number) => {
    ws.mergeCells(1, 1, 1, cols); const c = ws.getCell(1, 1); c.value = text;
    c.font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } }; c.fill = fill(DARK); c.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    ws.getRow(1).height = 26;
    ws.mergeCells(2, 1, 2, cols); const d = ws.getCell(2, 1); d.value = 'As on ' + today + ' · ' + list.length + ' site folder' + (list.length === 1 ? '' : 's');
    d.font = { italic: true, size: 10, color: { argb: 'FF546E7A' } };
  };
  const header = (ws: ExcelJS.Worksheet, row: number, names: string[]) => {
    const r = ws.getRow(row); names.forEach((n, i) => { const c = r.getCell(i + 1); c.value = n; c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = fill(GREEN); c.border = border; c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }; });
    r.height = 32; ws.views = [{ state: 'frozen', ySplit: row }];
  };

  // 1. Pivot
  const PAGE = { orientation: 'landscape' as const, fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 };
  const pv = wb.addWorksheet('Pivot', { properties: { tabColor: { argb: GREEN } }, pageSetup: PAGE });
  const H = ['Sr', 'RO Code', 'RO Name', 'Pending PPT slides', 'Pending serial no.', 'Pending clearances', 'DPR entries', 'Total pending', 'Generate PPT'];
  title(pv, 'Pending summary – PPT slides · Serial numbers · Clearances', H.length); header(pv, 4, H);
  [6, 12, 30, 14, 14, 14, 11, 12, 26].forEach((w, i) => (pv.getColumn(i + 1).width = w));
  list.forEach((p, k) => {
    const tot = p.slides.length + p.serial.length + p.clearance.length;
    const r = pv.addRow([k + 1, p.code, p.name, p.slides.length, p.serial.length, p.clearance.length, p.dpr, tot, p.gated ? 'Blocked – clearances / DPR' : 'Allowed']);
    r.eachCell({ includeEmpty: true }, (c, col) => {
      c.border = border; c.alignment = { vertical: 'middle', horizontal: col >= 4 || col === 1 ? 'center' : 'left' };
      if (k % 2) c.fill = fill(ZEBRA);
      if (col >= 4 && col <= 6) c.fill = fill(Number(c.value) ? AMBER : OK);
      if (col === 7) c.fill = fill(Number(c.value) ? OK : RED);
      if (col === 8) c.font = { bold: true };
      if (col === 9) { c.fill = fill(p.gated ? RED : OK); c.font = { bold: true, color: { argb: p.gated ? 'FFB71C1C' : 'FF1B5E20' } }; }
    });
  });
  const sum = (f: (p: Pending) => number) => list.reduce((n, p) => n + f(p), 0);
  const t = pv.addRow(['', 'TOTAL', list.length + ' sites', sum((p) => p.slides.length), sum((p) => p.serial.length), sum((p) => p.clearance.length), sum((p) => p.dpr), sum((p) => p.slides.length + p.serial.length + p.clearance.length), list.filter((p) => p.gated).length + ' blocked']);
  t.eachCell({ includeEmpty: true }, (c, col) => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = fill(DARK); c.border = border; c.alignment = { horizontal: col >= 4 ? 'center' : 'left' }; });
  pv.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + list.length, column: H.length } };
  const leg = pv.addRow([]); void leg;
  const note = pv.addRow(['', 'Colours: amber = something pending · green = nothing pending · red = Generate PPT locked (new folder without all clearances or without a DPR entry).']);
  pv.mergeCells(note.number, 2, note.number, H.length); note.getCell(2).font = { italic: true, size: 9, color: { argb: 'FF546E7A' } };

  // 2–4. detail sheets
  const detail = (name: string, head: string, pick: (p: Pending) => string[], tab: string) => {
    const ws = wb.addWorksheet(name, { properties: { tabColor: { argb: tab } }, pageSetup: PAGE });
    title(ws, name, 4); header(ws, 4, ['Sr', 'RO Code', 'RO Name', head]);
    [6, 12, 30, 62].forEach((w, i) => (ws.getColumn(i + 1).width = w));
    let n = 0, g = 0;
    for (const p of list) { const items = pick(p); if (!items.length) continue; g++;
      for (const x of items) { const r = ws.addRow([++n, p.code, p.name, x]);
        r.eachCell({ includeEmpty: true }, (c, col) => { c.border = border; c.alignment = { vertical: 'middle', horizontal: col === 1 ? 'center' : 'left', wrapText: col === 4 }; if (g % 2 === 0) c.fill = fill(ZEBRA); }); } }
    if (!n) { const r = ws.addRow(['', '', '', '✅ Nothing pending']); r.getCell(4).font = { bold: true, color: { argb: 'FF2E7D32' } }; }
    ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + Math.max(n, 1), column: 4 } };
  };
  detail('Pending PPT Slides', 'Pending PPT slide (subfolder without photo)', (p) => p.slides, 'FFFB8C00');
  detail('Pending Serial No', 'Device without serial no.', (p) => p.serial, 'FFD81B60');
  detail('Pending Clearance', 'Pending clearance mail', (p) => p.clearance, 'FF5E35B1');
  return Buffer.from(await wb.xlsx.writeBuffer()).toString('base64');
}
