import { sb, zoneLabel } from '@/lib/core';

/**
 * Coordinator view of every site (NRO + PPT Projects): stage of photos → PPT → clearance mails → material,
 * last upload, engineers, and per-engineer upload counts. Used by /coord and the daily /pending alert.
 */
export const CLR_TYPES = ['JIO_AIRFIBER', 'ATG', 'AUTOMATION', 'CCTV', 'OEM_AMS', 'OEM_EPS', 'OEM_IPC', 'OEM_MMS', 'OEM_OPT'];
const CLR_CORE = ['JIO_AIRFIBER', 'ATG', 'AUTOMATION', 'CCTV'];
const CLR_LABEL: Record<string, string> = { JIO_AIRFIBER: 'Jio Air-Fiber', ATG: 'ATG', AUTOMATION: 'Automation', CCTV: 'CCTV', OEM_AMS: 'AMS', OEM_EPS: 'EPS', OEM_IPC: 'IPC', OEM_MMS: 'MMS', OEM_OPT: 'OPT' };
const DAY = 86400000;
export const STUCK_DAYS = 30;
/** A site folder stays open for VALID_DAYS (6 months) from its DPR start date (or created date); the PPT team can extend it. */
export const VALID_DAYS = 182;
export function validityOf(r: any): { base: number; until: number; extended: boolean } {
  const ds = /^\d{4}-\d{2}-\d{2}$/.test(String(r?.dpr_start || '')) ? Date.parse(String(r.dpr_start) + 'T00:00:00+05:30') : 0;
  const base = ds || Number(r?.created_at) || Date.now();
  let until = base + VALID_DAYS * DAY, extended = false;
  const set = Number(r?.valid_until) || 0;
  if (set) { until = set; extended = set !== base + VALID_DAYS * DAY; }
  return { base, until, extended };
}
export const CLR_DUE_DAYS = 7;
/** "Lat 24.646445° Long 84.953309°" or "24.64, 84.95" -> numbers */
function latLng(v: any): { lat: number | null; lng: number | null } {
  const n = String(v || '').match(/-?\d+(?:\.\d+)?/g);
  if (!n || n.length < 2) return { lat: null, lng: null };
  let lat = Number(n[0]), lng = Number(n[1]);
  // India: latitude 6–37, longitude 68–98. Swap if entered the other way round.
  if (lat >= 68 && lat <= 98 && lng >= 6 && lng <= 37) [lat, lng] = [lng, lat];
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng) ? { lat, lng } : { lat: null, lng: null };
}

export type Stage = 'green' | 'yellow' | 'red';
export type SiteRow = {
  key: string; id: string; scope: 'nro' | 'prj'; kind: string; code: string; name: string; state: string; region: string; zone: string;
  engineers: string; folders: number; filled: number; missing: string[]; photos: number;
  firstUpload: number; lastUpload: number; createdAt: number; pptAt: number;
  clrSent: string[]; clrPending: string[]; material: 'sheet' | 'reco' | '';
  stages: { photos: Stage; ppt: Stage; clearance: Stage; material: Stage };
  stuck: boolean; validUntil?: number; done: boolean; uploaders: string[];
  lat: number | null; lng: number | null; clrDueAt: number; clrOverdue: boolean;
};

const folderList = (r: any) => (Array.isArray(r.subfolders) ? r.subfolders : [])
  .map((f: any) => ({ id: String(typeof f === 'object' ? f.id : f), name: String(typeof f === 'object' ? f.name || f.title || f.id : f) }))
  .filter((f: any) => !f.name.startsWith('~NR~'));

// Same rule as the site page: these folders are optional (records only) and count only when they have photos.
const normF = (n: string) => String(n || '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/(^|\.)0+(\d)/g, '$1$2');
const OPTIONAL = new Set(['14.1 Device Serial Numbers', '16.1 Annexure Documents', '15.1 CCTV IP Details',
  '1 List of Equipment', '5 IT Rack Device Details', '10 Login Credentials', '11 CCTV Inventory Summary', '12 IP Scheme', '13 CCTV IP Scheme',
  '14 Consolidated Make Model & Serial No', '16 Annexure 1 - Port Details', '17 Clearance Dates', '18 Project Execution Dates & Resources', '19 Technical Support'].map(normF));
const isOptional = (name: string) => { const n = normF(name); return OPTIONAL.has(n) || /^5 it rack [23]$/.test(n); };
/** The folders that count for a site's %, the same as on its folder card: the list the platform saved for the site
 *  (ph_req, folders this site's PPT needs), plus any folder that has photos. Older sites without it use the optional-folder rule. */
export function countedFolders(r: any, hasPhoto: (id: string) => boolean) {
  const all = folderList(r);
  if (Array.isArray(r.ph_req)) { const req = new Set(r.ph_req.map(String)); return all.filter((f: any) => req.has(f.id) || hasPhoto(f.id)); }
  return all.filter((f: any) => !isOptional(f.name) || hasPhoto(f.id));
}

export async function overview() {
  const db = sb();
  const [a, b, pa, pb, clr, reco, mat, ub] = await Promise.all([
    db.from('sites').select('*').limit(5000),
    db.from('prj_sites').select('*').limit(5000),
    db.from('photos').select('site_id,folder_id,uploaded_at,uploaded_by').limit(100000),
    db.from('prj_photos').select('site_id,folder_id,uploaded_at,uploaded_by').limit(100000),
    db.from('clr_sites').select('ro,data').limit(5000),
    db.from('reco_sheets').select('ro').limit(5000),
    db.from('mat_sites').select('ro').limit(5000),
    db.from('site_unblocks').select('site_key,approved_at').not('approved_at', 'is', null).limit(5000),
  ]);
  if (a.error) throw new Error(a.error.message);
  const sent: Record<string, string[]> = {};
  for (const r of clr.data || []) {
    const keys = Object.keys((r.data && r.data.sent) || {});
    sent[String(r.ro).toUpperCase()] = CLR_TYPES.filter((t) => keys.some((k) => k === t || k.startsWith(t + '_') || k.startsWith(t + '#') || k.startsWith(t + ':')));
  }
  const recoSet = new Set((reco.data || []).map((r: any) => String(r.ro).toUpperCase()));
  const matSet = new Set((mat.data || []).map((r: any) => String(r.ro).toUpperCase()));
  const unblocked = new Map((ub.data || []).map((u: any) => [String(u.site_key), Number(u.approved_at)]));
  const now = Date.now();
  const allPhotos = [...(pa.data || []).map((p: any) => ({ ...p, scope: 'nro' })), ...(pb.data || []).map((p: any) => ({ ...p, scope: 'prj' }))];
  const bySite = new Map<string, any[]>();
  for (const p of allPhotos) { const k = p.scope + ':' + p.site_id; if (!bySite.has(k)) bySite.set(k, []); bySite.get(k)!.push(p); }
  const rows: SiteRow[] = [...(a.data || []).map((r: any) => ({ r, scope: 'nro' as const })), ...(b.data || []).map((r: any) => ({ r, scope: 'prj' as const }))].map(({ r, scope }) => {
    const key = scope + ':' + r.id, ph = bySite.get(key) || [], have = new Set(ph.map((p) => String(p.folder_id)));
    const folders = countedFolders(r, (id) => have.has(id)), missing = folders.filter((f: any) => !have.has(f.id)).map((f: any) => f.name);
    const filled = folders.length - missing.length;
    const times = ph.map((p) => Number(p.uploaded_at) || 0).filter(Boolean);
    const code = String(r.code || '').toUpperCase();
    const clrSent = sent[code] || [];
    const clrPending = CLR_CORE.filter((t) => !clrSent.includes(t)).map((t) => CLR_LABEL[t]);
    const pptAt = Number(r.ppt_created_at || r.ppt_updated_at) || 0;
    const material = recoSet.has(code) ? 'sheet' : matSet.has(code) ? 'reco' : '';
    const stages = {
      photos: (folders.length && (folders.length - missing.length) * 100 >= folders.length * 98 ? 'green' : filled ? 'yellow' : 'red') as Stage,
      ppt: (pptAt ? 'green' : folders.length && (folders.length - missing.length) * 100 >= folders.length * 98 ? 'yellow' : 'red') as Stage,
      clearance: (clrPending.length === 0 ? 'green' : clrSent.length ? 'yellow' : 'red') as Stage,
      material: (material === 'sheet' ? 'green' : material ? 'yellow' : 'red') as Stage,
    };
    const lastUpload = times.length ? Math.max(...times) : 0;
    const done = stages.photos === 'green' && !!pptAt;
    const val = validityOf(r);
    return {
      key, id: r.id, scope, kind: scope === 'nro' ? 'NRO' : String(r.project || 'Project'), code: r.code || '', name: r.name || '', state: r.state || '',
      region: r.region || '', zone: zoneLabel(r.region), engineers: String(r.engineers || ''), folders: folders.length, filled, missing, photos: ph.length,
      firstUpload: times.length ? Math.min(...times) : 0, lastUpload, createdAt: Number(r.created_at) || 0, pptAt, clrSent: clrSent.map((t) => CLR_LABEL[t]), clrPending, material, stages,
      // blocked only when the folder's validity (6 months from DPR start, or as extended by the PPT team) is over
      stuck: !done && now > val.until && !((unblocked.get(key) || 0) > val.until), validUntil: val.until, done, uploaders: [...new Set(ph.map((p) => String(p.uploaded_by || '')).filter(Boolean))],
      ...latLng(r.latlong),
      // clearance mails are due CLR_DUE_DAYS after the first photo upload (or site creation)
      clrDueAt: ((times.length ? Math.min(...times) : 0) || Number(r.created_at) || now) + CLR_DUE_DAYS * DAY,
      clrOverdue: clrPending.length > 0 && now > ((times.length ? Math.min(...times) : 0) || Number(r.created_at) || now) + CLR_DUE_DAYS * DAY,
    };
  });
  return { rows, photos: allPhotos };
}

const weekStart = (t: number) => { const d = new Date(t + 5.5 * 3600000); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.getTime() - 5.5 * 3600000; };

/** Per engineer: photos per week (last 6 weeks), sites worked on, sites completed, average days from first photo to PPT. */
export function engineerStats(rows: SiteRow[], photos: any[]) {
  const weeks: number[] = []; let w = weekStart(Date.now());
  for (let i = 0; i < 6; i++) { weeks.unshift(w); w -= 7 * DAY; }
  const siteOf = new Map(rows.map((r) => [r.key, r]));
  const by: Record<string, any> = {};
  for (const p of photos) {
    const n = String(p.uploaded_by || '').trim() || 'Unknown';
    const e = (by[n] = by[n] || { name: n, total: 0, weeks: weeks.map(() => 0), sites: new Set<string>(), last: 0 });
    e.total++;
    const t = Number(p.uploaded_at) || 0;
    const i = weeks.findIndex((x, j) => t >= x && (j === weeks.length - 1 || t < weeks[j + 1]));
    if (i >= 0) e.weeks[i]++;
    e.sites.add(p.scope + ':' + p.site_id);
    if (t > e.last) e.last = t;
  }
  return {
    weeks: weeks.map((x) => new Date(x + 5.5 * 3600000).toISOString().slice(5, 10)),
    engineers: Object.values(by).map((e: any) => {
      const ss = [...e.sites].map((k) => siteOf.get(k)).filter(Boolean) as SiteRow[];
      const done = ss.filter((s) => s.done);
      const tt = done.filter((s) => s.firstUpload && s.pptAt > s.firstUpload).map((s) => (s.pptAt - s.firstUpload) / DAY);
      return { name: e.name, total: e.total, weeks: e.weeks, thisWeek: e.weeks[e.weeks.length - 1], sites: ss.length, completed: done.length, avgDays: tt.length ? Math.round((tt.reduce((x, y) => x + y, 0) / tt.length) * 10) / 10 : null, last: e.last };
    }).sort((x: any, y: any) => y.thisWeek - x.thisWeek || y.total - x.total),
  };
}

const fmt = (t: number) => new Date(t + 5.5 * 3600000).toISOString().slice(0, 10).split('-').reverse().join('/');

/** The daily summary text: photos uploaded in the last 24 h, stuck sites, clearance mails pending. */
export function summaryLines(rows: SiteRow[], photos: any[]) {
  const since = Date.now() - DAY;
  const keyOf = new Map(rows.map((r) => [r.key, r]));
  const today = new Map<string, number>();
  for (const p of photos) if ((Number(p.uploaded_at) || 0) >= since) { const k = p.scope + ':' + p.site_id; today.set(k, (today.get(k) || 0) + 1); }
  const up = [...today.entries()].map(([k, n]) => ({ s: keyOf.get(k), n })).filter((x) => x.s).sort((x, y) => y.n - x.n);
  const stuck = rows.filter((r) => r.stuck).sort((x, y) => (x.lastUpload || x.createdAt) - (y.lastUpload || y.createdAt));
  const clr = rows.filter((r) => r.stages.photos !== 'red' && r.clrPending.length > 0);
  const L: string[] = [];
  const zones = new Map<string, { n: number; done: number; stuck: number }>();
  for (const r of rows) { const z = zones.get(r.zone) || { n: 0, done: 0, stuck: 0 }; z.n++; if (r.done) z.done++; else if (r.stuck) z.stuck++; zones.set(r.zone, z); }
  L.push('📊 Progress by zone:');
  [...zones.entries()].sort((a, b) => b[1].n - a[1].n).forEach(([z, v]) => L.push(`  • ${z}: ${v.done}/${v.n} completed (${v.n ? Math.round((v.done / v.n) * 100) : 0}%), ${v.n - v.done - v.stuck} in progress, ${v.stuck} stuck`));
  L.push(`📷 Photos in the last 24 h: ${up.length} site${up.length === 1 ? '' : 's'}`);
  up.slice(0, 25).forEach((x) => L.push(`  • ${x.s!.code} ${x.s!.name}: ${x.n} photo${x.n > 1 ? 's' : ''} (${x.s!.filled}/${x.s!.folders} folders)`));
  L.push(`⏸ Blocked (6-month folder validity over, not finished): ${stuck.length}`);
  stuck.slice(0, 25).forEach((s) => L.push(`  • ${s.code} ${s.name}: last upload ${s.lastUpload ? fmt(s.lastUpload) : 'never'}, ${s.missing.length} folder${s.missing.length === 1 ? '' : 's'} empty${s.engineers ? ' – ' + s.engineers : ''}`));
  L.push(`✉ Clearance mails pending: ${clr.length} site${clr.length === 1 ? '' : 's'}`);
  clr.sort((x, y) => x.clrDueAt - y.clrDueAt).slice(0, 25).forEach((s) => L.push(`  • ${s.clrOverdue ? '🔴 OVERDUE ' : ''}${s.code} ${s.name}: ${s.clrPending.join(', ')} (due ${fmt(s.clrDueAt)})`));
  return L;
}
