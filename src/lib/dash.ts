import { sb } from '@/lib/core';
import { overview, engineerStats } from '@/lib/coord';
import { ageDays, farPhotos, AGE_WARN_DAYS, AGE_ESC_DAYS } from '@/lib/plus3';
import { getTargets, scorecard, targetState } from '@/lib/plus4';

const DAY = 86400000;
const IST = 5.5 * 3600000;
const istDay = (t: number) => new Date(t + IST).toISOString().slice(0, 10);
const startOfIstDay = (t: number) => { const d = new Date(t + IST); d.setUTCHours(0, 0, 0, 0); return d.getTime() - IST; };

export type DashFilter = { zone?: string; kind?: string };

/**
 * One dashboard for every platform page: site counts (completed / pending / blocked), photos and progress,
 * engineers (active today, check-ins, live work status) and chart series. Filters: zone (region id) and
 * project type (NRO, or the project key of the Projects platform, e.g. AUG / MDU).
 */
export async function dashboard(f: DashFilter = {}) {
  const db = sb();
  const now = Date.now(), today0 = startOfIstDay(now);
  const [{ rows: allRows, photos: allPhotos }, rs, vis, wa, wb, farAll, tg] = await Promise.all([
    overview(),
    db.from('reshoots').select('scope,site_id,done_at').is('done_at', null).limit(5000),
    db.from('site_visits').select('scope,site_id,user_name,in_at,out_at,in_dist').gte('in_at', today0 - 6 * DAY).order('in_at', { ascending: false }).limit(500),
    db.from('sites').select('id,work_status,work_by,work_at').limit(5000),
    db.from('prj_sites').select('id,work_status,work_by,work_at').limit(5000),
    farPhotos().catch(() => [] as any[]),
    getTargets().catch(() => new Map<string, number>()),
  ]);
  const zones = [...new Set(allRows.map((r) => r.region).filter(Boolean))].sort();
  const kinds = [...new Set(allRows.map((r) => r.kind))].sort();
  const rows = allRows.filter((r) => (!f.zone || f.zone === 'all' || r.region === f.zone) && (!f.kind || f.kind === 'all' || r.kind === f.kind || (f.kind === 'PRJ' && r.scope === 'prj')));
  const keys = new Set(rows.map((r) => r.key));
  const photos = allPhotos.filter((p: any) => keys.has(p.scope + ':' + p.site_id));
  const open = new Set((rs.data || []).map((r: any) => (r.scope === 'prj' ? 'prj' : 'nro') + ':' + r.site_id));
  const work: Record<string, any> = {};
  for (const w of wa.data || []) work['nro:' + w.id] = w;
  for (const w of wb.data || []) work['prj:' + w.id] = w;

  const { data: ua } = await sb().from('site_unblocks').select('site_key,requested_by,requested_at,reason,approved_at').not('requested_at', 'is', null).limit(5000);
  const asks = new Map((ua || []).filter((u: any) => !u.approved_at || Number(u.requested_at) > Number(u.approved_at)).map((u: any) => [u.site_key, { by: u.requested_by, at: Number(u.requested_at), reason: u.reason || '' }]));
  const status = (r: any) => (r.done ? 'completed' : open.has(r.key) || r.stuck ? 'blocked' : 'pending');
  const count = (list: any[]) => {
    const c = { total: list.length, completed: 0, pending: 0, blocked: 0 };
    for (const r of list) (c as any)[status(r)]++;
    return c;
  };
  const tiles = {
    ...count(rows),
    pptDone: rows.filter((r) => r.pptAt).length,
    reshoots: rows.filter((r) => open.has(r.key)).length,
    stuck: rows.filter((r) => r.stuck).length,
    clrOverdue: rows.filter((r) => r.clrOverdue).length,
  };

  // photos: today, this week, total, per day (last 14 days)
  const daily: { d: string; n: number }[] = [];
  for (let i = 13; i >= 0; i--) daily.push({ d: istDay(today0 - i * DAY), n: 0 });
  const idx = new Map(daily.map((x, i) => [x.d, i]));
  let todayN = 0, weekN = 0;
  for (const p of photos) {
    const t = Number(p.uploaded_at) || 0;
    if (t >= today0) todayN++;
    if (t >= today0 - 6 * DAY) weekN++;
    const i = idx.get(istDay(t)); if (i !== undefined) daily[i].n++;
  }

  const siteOf = new Map(rows.map((r) => [r.key, r]));
  const progress = rows.map((r) => ({
    key: r.key, code: r.code, name: r.name, kind: r.kind, zone: r.zone, status: status(r), why: r.done ? '' : open.has(r.key) ? 'reshoot' : r.stuck ? 'idle' : '', ask: asks.get(r.key) || null,
    pct: r.folders ? Math.round((r.filled / r.folders) * 100) : 0, filled: r.filled, folders: r.folders, photos: r.photos,
    ppt: !!r.pptAt, last: r.lastUpload, engineers: r.engineers,
    age: ageDays(r, now),
    work: work[r.key] ? String(work[r.key].work_status || '') : '', workBy: work[r.key] ? String(work[r.key].work_by || '') : '',
  })).sort((a, b) => (b.last || 0) - (a.last || 0));

  // engineers
  const st = engineerStats(rows, photos);
  const activeToday = [...new Set(photos.filter((p: any) => Number(p.uploaded_at) >= today0).map((p: any) => String(p.uploaded_by || '').trim()).filter(Boolean))];
  const checkins = (vis.data || []).filter((v: any) => keys.has((v.scope === 'prj' ? 'prj' : 'nro') + ':' + v.site_id) && Number(v.in_at) >= today0).map((v: any) => {
    const s = siteOf.get((v.scope === 'prj' ? 'prj' : 'nro') + ':' + v.site_id);
    return { name: v.user_name, site: s ? s.code + ' ' + s.name : '', in: Number(v.in_at), out: v.out_at ? Number(v.out_at) : 0, dist: v.in_dist };
  });
  for (const c of checkins) if (c.name && !activeToday.includes(c.name)) activeToday.push(c.name);
  const live = progress.filter((p) => p.work === 'green' || p.work === 'yellow').map((p) => ({ code: p.code, name: p.name, status: p.work, by: p.workBy }));

  const group = (by: (r: any) => string) => {
    const m = new Map<string, any[]>();
    for (const r of rows) { const k = by(r) || '—'; if (!m.has(k)) m.set(k, []); m.get(k)!.push(r); }
    return [...m.entries()].map(([name, list]) => ({ name, ...count(list), photos: list.reduce((s, r) => s + r.photos, 0) })).sort((a, b) => b.total - a.total);
  };

  // planned vs actual
  const tlist = rows.filter((r) => tg.has(r.key)).map((r) => {
    const pct = r.folders ? Math.round((r.filled / r.folders) * 100) : 0, target = tg.get(r.key)!;
    return { key: r.key, code: r.code, name: r.name, zone: r.zone, target, pct, done: !!r.done, doneAt: r.done ? Number(r.pptAt) || 0 : 0, state: targetState(target, !!r.done, pct, now) };
  });
  const tcount = { set: tlist.length, done: 0, ok: 0, risk: 0, late: 0, onTime: 0, noTarget: rows.filter((r) => !r.done && !tg.has(r.key)).length };
  for (const t of tlist) { (tcount as any)[t.state]++; if (t.done && t.doneAt && t.doneAt <= t.target + DAY) tcount.onTime++; }
  const order: any = { late: 0, risk: 1, ok: 2, done: 3 };
  tlist.sort((a, b) => order[a.state] - order[b.state] || a.target - b.target);
  const noTarget = rows.filter((r) => !r.done && !tg.has(r.key)).slice(0, 200).map((r) => ({ key: r.key, code: r.code, name: r.name, zone: r.zone, pct: r.folders ? Math.round((r.filled / r.folders) * 100) : 0 }));
  const score = await scorecard(rows, photos, now).catch(() => []);

  return {
    clearance: rows.filter((r) => r.clrPending.length && r.stages.photos !== 'red').sort((a, b) => Number(b.clrOverdue) - Number(a.clrOverdue) || a.clrDueAt - b.clrDueAt).slice(0, 80).map((r) => ({ code: r.code, name: r.name, zone: r.zone, pending: r.clrPending, sent: r.clrSent, due: r.clrDueAt, overdue: r.clrOverdue, engineers: r.engineers })),
    targets: { count: tcount, list: tlist.slice(0, 200), noTarget },
    scorecard: score.slice(0, 60),
    ok: true, at: now, filter: { zone: f.zone || 'all', kind: f.kind || 'all' }, zones, kinds,
    tiles, photos: { today: todayN, week: weekN, total: photos.length, daily },
    progress: progress.slice(0, 300),
    engineers: { activeToday, checkins: checkins.slice(0, 60), live, top: st.engineers.slice(0, 15).map((e: any) => ({ name: e.name, thisWeek: e.thisWeek, total: e.total, sites: e.sites, completed: e.completed })) },
    weeks: { labels: st.weeks, total: st.weeks.map((_: any, i: number) => st.engineers.reduce((s: number, e: any) => s + e.weeks[i], 0)) },
    byZone: group((r) => r.zone), byKind: group((r) => r.kind),
    map: rows.filter((r) => r.lat != null && r.lng != null).map((r) => ({ key: r.key, code: r.code, name: r.name, lat: r.lat, lng: r.lng, status: status(r), pct: r.folders ? Math.round((r.filled / r.folders) * 100) : 0, age: ageDays(r, now) })),
    aging: { warn: AGE_WARN_DAYS, esc: AGE_ESC_DAYS, list: progress.filter((p) => p.status !== 'completed' && p.age >= AGE_WARN_DAYS).sort((a, b) => b.age - a.age).slice(0, 50) },
    far: (farAll as any[]).filter((p) => keys.has(p.scope + ':' + p.site_id)).slice(0, 50).map((p) => { const s = siteOf.get(p.scope + ':' + p.site_id); return { code: s?.code || '', name: s?.name || '', file: p.file_name, by: p.uploaded_by, at: Number(p.uploaded_at), dist: Number(p.geo_dist) }; }),
  };
}
