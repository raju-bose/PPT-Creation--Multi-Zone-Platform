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
