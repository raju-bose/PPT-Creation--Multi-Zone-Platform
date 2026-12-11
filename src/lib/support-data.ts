import { nowMs, sb, zoneLabel } from '@/lib/core';

/**
 * Read-only platform data for PPT Support. Every signed-in user can already see all of this in the app
 * (the site list is not filtered by zone or role), so the assistant reads the same data, never writes.
 */

const fmt = (ms: any) => (ms ? new Date(Number(ms)).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '');
const clip = (v: any, n = 3000) => {
  const s = typeof v === 'string' ? v : JSON.stringify(v ?? null);
  return s.length > n ? s.slice(0, n) + '…(cut)' : s;
};
const workOf = (r: any) => {
  const k = r.work_status || '';
  if (k === 'green') return nowMs() - Number(r.work_at || 0) > 30 * 60000 ? 'yellow (paused)' : 'green (work going on)';
  if (k === 'yellow') return 'yellow (paused)';
  return 'red (not working)';
};

function brief(r: any, kind: 'NRO' | 'Project') {
  return {
    code: r.code,
    name: r.name,
    kind: kind === 'NRO' ? 'NRO site' : 'PPT Project site (' + r.project + ')',
    state: r.state,
    zone: zoneLabel(r.region),
    layout: r.layout || undefined,
    workStatus: r.work_status !== undefined ? workOf(r) : undefined,
    workBy: r.work_by || undefined,
    pptCreated: r.ppt_created_by ? r.ppt_created_by + ' at ' + fmt(r.ppt_created_at) : undefined,
    pptUpdated: r.ppt_updated_by ? r.ppt_updated_by + ' at ' + fmt(r.ppt_updated_at) : undefined,
    hasIpScheme: r.ip_scheme ? true : undefined,
    updated: fmt(r.updated_at),
  };
}

async function allSites() {
  const db = sb();
  const [a, b] = await Promise.all([db.from('sites').select('*').limit(5000), db.from('prj_sites').select('*').limit(5000)]);
  if (a.error) throw new Error(a.error.message);
  return [...(a.data || []).map((r: any) => ({ r, kind: 'NRO' as const })), ...(b.data || []).map((r: any) => ({ r, kind: 'Project' as const }))];
}

const norm = (s: any) => String(s || '').toLowerCase();

async function findSites(args: any) {
  const q = norm(args?.query).trim();
  const zone = norm(args?.zone), state = norm(args?.state), status = norm(args?.work_status), project = norm(args?.project);
  let rows = await allSites();
  if (q) rows = rows.filter(({ r }) => [r.code, r.name, r.address, r.state, r.project].some((v) => norm(v).includes(q)));
  if (zone) rows = rows.filter(({ r }) => norm(r.region) === zone || norm(zoneLabel(r.region)).includes(zone));
  if (state) rows = rows.filter(({ r }) => norm(r.state).includes(state));
  if (project) rows = rows.filter(({ r, kind }) => (project === 'nro' ? kind === 'NRO' : norm(r.project).includes(project)));
  if (status) rows = rows.filter(({ r }) => norm(workOf(r)).startsWith(status));
  return { total: rows.length, sites: rows.slice(0, 40).map(({ r, kind }) => brief(r, kind)), note: rows.length > 40 ? 'Only the first 40 are listed.' : undefined };
}

async function siteDetails(args: any) {
  const code = String(args?.code || '').trim();
  if (!code) return { error: 'Give a site code.' };
  const db = sb();
  const hits = (await allSites()).filter(({ r }) => norm(r.code) === norm(code));
  if (!hits.length) return { error: 'No site with code ' + code + '. Try find_sites.' };
  const out: any[] = [];
  for (const { r, kind } of hits.slice(0, 3)) {
    const ph = await db.from(kind === 'NRO' ? 'photos' : 'prj_photos').select('folder_id,uploaded_at,uploaded_by').eq('site_id', r.id).limit(5000);
    const counts: Record<string, number> = {};
    let lastUp: any = null;
    for (const p of ph.data || []) {
      counts[p.folder_id] = (counts[p.folder_id] || 0) + 1;
      if (!lastUp || p.uploaded_at > lastUp.uploaded_at) lastUp = p;
    }
    const folders = (Array.isArray(r.subfolders) ? r.subfolders : []).map((f: any) => {
      const id = typeof f === 'object' ? f.id : f;
      const name = typeof f === 'object' ? f.name || f.title || f.id : f;
      return { folder: name, photos: counts[id] || 0 };
    });
    out.push({
      ...brief(r, kind),
      address: r.address || undefined,
      latlong: r.latlong || undefined,
      dprStart: r.dpr_start || undefined,
      created: fmt(r.created_at),
      totalPhotos: (ph.data || []).length,
      lastPhoto: lastUp ? lastUp.uploaded_by + ' at ' + fmt(lastUp.uploaded_at) : undefined,
      foldersWithoutPhotos: folders.filter((f: any) => !f.photos).map((f: any) => f.folder),
      folders,
      ipScheme: r.ip_scheme ? clip(r.ip_scheme, 2500) : undefined,
    });
  }
  const ro = code.toUpperCase();
  const [m, c] = await Promise.all([db.from('mat_sites').select('*').eq('ro', ro).maybeSingle(), db.from('clr_sites').select('*').eq('ro', ro).maybeSingle()]);
  return {
    sites: out,
    materials: m.data ? { updatedBy: m.data.updated_by, updated: fmt(m.data.updated_at), data: clip(m.data.data, 3000) } : 'none saved',
    clearance: c.data ? { updatedBy: c.data.updated_by, updated: fmt(c.data.updated_at), data: clip(c.data.data, 2000) } : 'none saved',
  };
}

async function platformSummary() {
  const rows = await allSites();
  const by = (f: (x: any) => string) => rows.reduce((a: Record<string, number>, x) => ((a[f(x)] = (a[f(x)] || 0) + 1), a), {});
  const recent = rows
    .filter(({ r }) => r.ppt_created_at || r.ppt_updated_at)
    .sort((a, b) => Math.max(b.r.ppt_created_at || 0, b.r.ppt_updated_at || 0) - Math.max(a.r.ppt_created_at || 0, a.r.ppt_updated_at || 0))
    .slice(0, 10)
    .map(({ r, kind }) => brief(r, kind));
  const prj = await sb().from('projects').select('key,name,active').limit(200);
  return {
    totalSites: rows.length,
    byKind: by(({ kind, r }) => (kind === 'NRO' ? 'NRO' : 'Project: ' + r.project)),
    byZone: by(({ r }) => zoneLabel(r.region)),
    byState: by(({ r }) => r.state || 'unknown'),
    byWorkStatus: by(({ r }) => (r.work_status === undefined ? 'no work status (project site)' : workOf(r))),
    pptProjects: (prj.data || []).map((p: any) => p.name + (p.active ? '' : ' (inactive)')),
    recentPpts: recent,
    now: fmt(nowMs()),
  };
}

export const SUPPORT_TOOLS = [
  {
    name: 'platform_summary',
    description: 'Overall counts of sites on the platform: by NRO/project, zone, state and work status, list of PPT Projects, and the most recently generated PPTs.',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'find_sites',
    description: 'Search sites (retail outlets) on the platform. All filters are optional; returns up to 40 sites with code, name, state, zone, project, work status and PPT info.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: { type: 'STRING', description: 'Text found in the site code (RO code), name, address, state or project.' },
        zone: { type: 'STRING', description: 'east or north' },
        state: { type: 'STRING', description: 'State name, e.g. Odisha' },
        project: { type: 'STRING', description: '"nro" for NRO sites, or a PPT Project name such as CBG, MDU, C-Store, CCTV' },
        work_status: { type: 'STRING', description: 'green (work going on), yellow (paused) or red (not working)' },
      },
    },
  },
  {
    name: 'site_details',
    description: 'Everything about one site by its code (RO code): folders and photo counts, empty folders, last upload, IP scheme, saved material reconciliation and clearance data.',
    parameters: { type: 'OBJECT', properties: { code: { type: 'STRING', description: 'Site / RO code, e.g. JHF100' } }, required: ['code'] },
  },
];

export async function runSupportTool(name: string, args: any) {
  try {
    if (name === 'platform_summary') return await platformSummary();
    if (name === 'find_sites') return await findSites(args);
    if (name === 'site_details') return await siteDetails(args);
    return { error: 'Unknown tool ' + name };
  } catch (e: any) {
    return { error: String(e?.message || e) };
  }
}
