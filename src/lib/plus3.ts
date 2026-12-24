import * as XLSX from 'xlsx';
import { sb } from '@/lib/core';
import { overview, engineerStats, type SiteRow } from '@/lib/coord';

/**
 * Photo location check, ready-to-send check, site ageing and the weekly Excel report.
 */
const DAY = 86400000;
export const FAR_M = 500; // a photo taken further than this from the site is flagged
export const AGE_WARN_DAYS = 7; // open this long: alert the engineers
export const AGE_ESC_DAYS = 14; // open this long: alert the PPT team / managers

export function latLng(v: any): { lat: number; lng: number } | null {
  const n = String(v || '').match(/-?\d+(?:\.\d+)?/g);
  if (!n || n.length < 2) return null;
  let lat = Number(n[0]), lng = Number(n[1]);
  // India: latitude 6–37, longitude 68–98. Swap if entered the other way round.
  if (lat >= 68 && lat <= 98 && lng >= 6 && lng <= 37) [lat, lng] = [lng, lat];
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng) ? { lat, lng } : null;
}
export function distM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000, r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

/** Stores where a photo was taken (from the in-app camera) and how far that is from the site. Never throws. */
export async function saveGeo(prj: boolean, photoId: string, siteId: string, geo: any, by?: string) {
  try {
    if (!photoId || !geo) return null;
    const lat = Number(geo.lat), lng = Number(geo.lng), acc = Math.round(Number(geo.acc) || 0);
    if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (!lat && !lng)) return null;
    const { data: st } = await sb().from(prj ? 'prj_sites' : 'sites').select('latlong').eq('id', siteId).maybeSingle();
    const site = latLng(st?.latlong);
    const dist = site ? distM(site, { lat, lng }) : null;
    // an Admin can pause one login's distance check for a few days (app_users.geo_pause_until): the real location
    // is still saved, but no distance is stored, so the photo is neither warned nor flagged as far from the site
    if (by) {
      const { data: u } = await sb().from('app_users').select('geo_pause_until').eq('login_id', by).maybeSingle();
      const until = Number((u as any)?.geo_pause_until) || 0;
      if (until > Date.now()) {
        const d = new Date(until + 19800000).toISOString().slice(0, 10);
        await sb().from(prj ? 'prj_photos' : 'photos').update({ geo: { lat, lng, acc, at: Date.now(), dist, paused: 'location check off (Admin, until ' + d + ')' }, geo_dist: null }).eq('id', photoId);
        return null;
      }
    }
    await sb().from(prj ? 'prj_photos' : 'photos').update({ geo: { lat, lng, acc, at: Date.now() }, geo_dist: dist }).eq('id', photoId);
    return dist;
  } catch {
    return null;
  }
}

/** Ready-to-send check before a PPT is made: empty photo places, duplicate photos, photos far from the site, open re-shoots. */
export async function readyCheck(prj: boolean, siteId: string) {
  const db = sb();
  const [{ data: site }, { data: photos }, { data: rs }] = await Promise.all([
    db.from(prj ? 'prj_sites' : 'sites').select('id,code,name,subfolders').eq('id', siteId).maybeSingle(),
    db.from(prj ? 'prj_photos' : 'photos').select('id,folder_id,file_name,phash,geo_dist').eq('site_id', siteId).limit(3000),
    db.from('reshoots').select('folder_id,reason').eq('site_id', siteId).is('done_at', null).limit(100),
  ]);
  if (!site) throw new Error('This site no longer exists.');
  const folders = (Array.isArray(site.subfolders) ? site.subfolders : [])
    .map((f: any) => ({ id: String(typeof f === 'object' ? f.id : f), name: String(typeof f === 'object' ? f.name || f.title || f.id : f) }))
    .filter((f: any) => !f.name.startsWith('~NR~'));
  const fname = new Map(folders.map((f: any) => [f.id, f.name]));
  const have = new Set((photos || []).map((p: any) => p.folder_id));
  const empty = folders.filter((f: any) => !have.has(f.id)).map((f: any) => f.name);
  const seen = new Map<string, any>(), dups: string[] = [];
  for (const p of photos || []) {
    if (!p.phash) continue;
    const o = seen.get(p.phash);
    if (o) dups.push(`${fname.get(p.folder_id) || 'folder'}: ${p.file_name} = ${fname.get(o.folder_id) || 'folder'}: ${o.file_name}`);
    else seen.set(p.phash, p);
  }
  const far = (photos || []).filter((p: any) => Number(p.geo_dist) > FAR_M)
    .map((p: any) => ({ folder: fname.get(p.folder_id) || 'folder', file: p.file_name, dist: Number(p.geo_dist) }));
  const reshoots = (rs || []).map((r: any) => `${fname.get(r.folder_id) || 'folder'}: ${r.reason}`);
  const serial = prj ? [] : await serialCheck(site.id, String(site.code || '')).catch(() => [] as string[]);
  return { ok: true, code: site.code, empty, dups, far, reshoots, serial, clean: !empty.length && !dups.length && !far.length && !reshoots.length && !serial.length };
}

/** Days a site has been open (not completed), counted from when it was created. */
export const ageDays = (r: SiteRow, now = Date.now()) => (r.done ? 0 : Math.floor((now - (r.createdAt || now)) / DAY));

export async function farPhotos() {
  const db = sb();
  const [a, b] = await Promise.all([
    db.from('photos').select('site_id,folder_id,file_name,uploaded_by,uploaded_at,geo_dist').gt('geo_dist', FAR_M).order('uploaded_at', { ascending: false }).limit(200),
    db.from('prj_photos').select('site_id,folder_id,file_name,uploaded_by,uploaded_at,geo_dist').gt('geo_dist', FAR_M).order('uploaded_at', { ascending: false }).limit(200),
  ]);
  return [...(a.data || []).map((p: any) => ({ ...p, scope: 'nro' })), ...(b.data || []).map((p: any) => ({ ...p, scope: 'prj' }))];
}

/** Weekly progress report as an Excel file (zones, open sites by age, engineers). */
export async function weeklyXlsx(filter?: (r: SiteRow) => boolean) {
  const ov = await overview();
  const rows = filter ? ov.rows.filter(filter) : ov.rows;
  const keys = new Set(rows.map((r) => r.key));
  const photos = ov.photos.filter((p: any) => keys.has(p.scope + ':' + p.site_id));
  const now = Date.now(), weekAgo = now - 7 * DAY;
  const zones = new Map<string, any>();
  for (const r of rows) {
    const z = zones.get(r.zone) || { Zone: r.zone, Sites: 0, Completed: 0, 'In progress': 0, Stuck: 0, 'PPT made': 0, 'Photos this week': 0 };
    z.Sites++; if (r.done) z.Completed++; else if (r.stuck) z.Stuck++; else z['In progress']++;
    if (r.pptAt) z['PPT made']++;
    zones.set(r.zone, z);
  }
  const zoneOf = new Map(rows.map((r) => [r.key, r.zone]));
  for (const p of photos) if (Number(p.uploaded_at) >= weekAgo) { const z = zones.get(zoneOf.get(p.scope + ':' + p.site_id) || ''); if (z) z['Photos this week']++; }
  const open = rows.filter((r) => !r.done).sort((a, b) => ageDays(b, now) - ageDays(a, now)).map((r) => ({
    Site: r.code, Name: r.name, Type: r.kind, Zone: r.zone, 'Days open': ageDays(r, now),
    'Folders filled': `${r.filled}/${r.folders}`, 'Last photo': r.lastUpload ? new Date(r.lastUpload).toISOString().slice(0, 10) : '', Stuck: r.stuck ? 'Yes' : '', Engineers: r.engineers,
  }));
  const eng = engineerStats(rows, photos).engineers.map((e: any) => ({ Engineer: e.name, 'Photos this week': e.thisWeek, 'Photos total': e.total, Sites: e.sites, 'Sites completed': e.completed }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([...zones.values()]), 'Zones');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(open.length ? open : [{ Site: 'No open sites' }]), 'Open sites');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(eng.length ? eng : [{ Engineer: 'No uploads' }]), 'Engineers');
  const buf: Buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  const t = rows.length, done = rows.filter((r) => r.done).length, stuck = rows.filter((r) => r.stuck).length;
  return { buf, summary: `${t} sites · ${done} completed · ${t - done - stuck} in progress · ${stuck} stuck · ${photos.filter((p: any) => Number(p.uploaded_at) >= weekAgo).length} photos this week` };
}

/**
 * Serial numbers: what the label photos say (read by AI) against the material sheet.
 * Flags: a serial used at another site, a label photo serial missing from the sheet, a sheet serial with no label photo
 * (only once at least one label of the site has been read), and the same serial twice in the sheet.
 */
const U = (x: any) => String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export async function serialCheck(siteId: string, code: string) {
  const db = sb();
  const [{ data: ph }, { data: mats }] = await Promise.all([
    db.from('photos').select('site_id,serial').not('serial', 'is', null).limit(20000),
    db.from('mat_sites').select('ro,data').limit(5000),
  ]);
  const unitsOf = (d: any) => (Array.isArray(d?.items) ? d.items : []).flatMap((i: any) => (Array.isArray(i.units) ? i.units : [])).filter((u: any) => U(u.serial));
  const mine = (mats || []).find((m: any) => String(m.ro).toUpperCase() === code.toUpperCase());
  const sheet = unitsOf(mine?.data).map((u: any) => ({ s: U(u.serial), raw: String(u.serial), dev: String(u.dev || u.model || 'device') }));
  const photo = (ph || []).filter((p: any) => p.site_id === siteId && U(p.serial?.serial)).map((p: any) => ({ s: U(p.serial.serial), raw: String(p.serial.serial), dev: String(p.serial.device || 'device') }));
  const elsewhere = new Map<string, string>();
  for (const p of ph || []) if (p.site_id !== siteId && U(p.serial?.serial)) elsewhere.set(U(p.serial.serial), 'a photo of another site');
  for (const m of mats || []) if (String(m.ro).toUpperCase() !== code.toUpperCase()) for (const u of unitsOf(m.data)) elsewhere.set(U(u.serial), 'the material sheet of ' + m.ro);
  const out: string[] = [], seen = new Set<string>();
  for (const x of [...photo, ...sheet]) if (elsewhere.has(x.s) && !seen.has(x.s)) { seen.add(x.s); out.push(`${x.dev} ${x.raw} is also in ${elsewhere.get(x.s)}`); }
  const inSheet = new Set(sheet.map((x: any) => x.s)), inPhoto = new Set(photo.map((x: any) => x.s));
  for (const x of photo) if (sheet.length && !inSheet.has(x.s)) out.push(`${x.dev} ${x.raw} (from the label photo) is not in the material sheet`);
  if (photo.length) for (const x of sheet) if (!inPhoto.has(x.s)) out.push(`${x.dev} ${x.raw} (material sheet) has no label photo`);
  const cnt = new Map<string, number>(); for (const x of sheet) cnt.set(x.s, (cnt.get(x.s) || 0) + 1);
  for (const [k, n] of cnt) if (n > 1) out.push(`Serial ${k} is in the material sheet ${n} times`);
  return out.slice(0, 40);
}
