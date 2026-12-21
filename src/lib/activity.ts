import { NextRequest } from 'next/server';
import { APP_COOKIE, nowMs, sb, verifySession } from '@/lib/core';

/** Activity log: one row for every change made on the platform (who, which tool, what, which site, when, from which device). */
const NRO: Record<string, string> = {
  createSite: 'Site folder created', updateSite: 'Site details changed', deleteSite: 'Site folder deleted',
  setSubfolders: 'Photo folders changed', setWork: 'Work status changed', setIpScheme: 'IP scheme saved', setMarks: 'Device arrows marked', setCaption: 'Photo caption changed',
  setEngineers: 'Engineers assigned', upload: 'Photo uploaded', uploadDone: 'Photo uploaded', replaceDone: 'Photo replaced (full size)',
  deletePhoto: 'Photo deleted', videoDone: 'Video uploaded', videoDel: 'Video deleted', requestReshoot: 'Re-shoot requested',
  resolveReshoot: 'Re-shoot resolved', comment: 'Comment added', pptGenerated: 'PPT generated', checkIn: 'Checked in at site',
  checkOut: 'Checked out of site', createUser: 'User created', setUserActive: 'User switched on/off', resetPassword: 'Password reset',
  changePassword: 'Own password changed', setContact: 'Login e-mail / WhatsApp saved', twoStep: 'Two-step login changed', pptVersionUrl: 'Old PPT version downloaded',
};
export const LABELS: Record<string, Record<string, string>> = {
  nro: NRO,
  projects: NRO,
  prjsetup: { saveReq: 'Requirement changed', saveProject: 'Project type added' },
  clearance: {
    save: 'Clearance details saved', delete: 'Clearance site deleted', rename: 'Clearance folder renamed', upload: 'Clearance photo uploaded', uploadurl: 'Clearance photo uploaded',
    delphoto: 'Clearance photo deleted', eml: 'Clearance mail draft created', mailed: 'Clearance mail prepared',
  },
  dpr: {
    saveDaily: 'DPR daily report saved', delDaily: 'DPR daily report deleted', saveActivity: 'DPR activity saved', setStart: 'DPR start date set',
    addIssue: 'DPR issue added', clearIssue: 'DPR issue cleared', delIssue: 'DPR issue deleted',
  },
  signoff: { link: 'Client sign-off link made', send: 'Client sign-off mail sent' },
  portal: { save: 'Client portal login saved', active: 'Client portal login switched on/off' },
  pending: { setEmail: 'Pending-photo mail address saved', sendNow: 'Pending-photo mail sent', weeklyNow: 'Weekly report mail sent', monthlyNow: 'Monthly report mail sent' },
  plus7: { stockMove: 'Stock moved', stockMin: 'Stock minimum level set', backupNow: 'Backup started' },
  materials: {
    save: 'Material balance sheet saved', delete: 'Material site deleted', rename: 'Material folder renamed', recoRename: 'Reconciliation sheet renamed', videoDone: 'Material video uploaded', videoDel: 'Material video deleted',
    recoSave: 'Material reconciliation saved', recoDelete: 'Material reconciliation deleted',
  },
};
export const TOOL_NAMES: Record<string, string> = {
  nro: 'NRO platform', projects: 'PPT Projects', prjsetup: 'PPT Projects setup', clearance: 'Clearance mail', materials: 'Material evaluation',
  dpr: 'DPR', signoff: 'Client sign-off', portal: 'Client portal', pending: 'Pending-photo mails', plus7: 'Stock / backup',
};

function ip(req: NextRequest) {
  return (req.headers.get('x-forwarded-for') || '').split(',')[0].trim().slice(0, 60);
}
function device(req: NextRequest) {
  const ua = req.headers.get('user-agent') || '';
  const os = /android/i.test(ua) ? 'Android' : /iphone|ipad/i.test(ua) ? 'iPhone' : /windows/i.test(ua) ? 'Windows' : /mac os/i.test(ua) ? 'Mac' : 'Other';
  return os + (/mobile/i.test(ua) ? ' phone' : '');
}

/** The site a call is about, read before the change (a deleted site or photo cannot be looked up afterwards). */
async function siteOf(tool: string, body: any): Promise<{ ro: string; site: string; extra: string; siteId?: string }> {
  const p = body.payload && typeof body.payload === 'object' ? body.payload : body;
  const out: { ro: string; site: string; extra: string; siteId?: string } = { ro: '', site: '', extra: '' };
  try {
    if (tool === 'nro' || tool === 'projects') {
      const pre = tool === 'projects' ? 'prj_' : '';
      let siteId = String(p.siteId || '');
      if (!siteId && p.site && p.site.id) siteId = String(p.site.id);
      if (/Photo|Caption|replace/.test(String(body.action)) && p.id) {
        const { data } = await sb().from(pre + 'photos').select('site_id,file_name').eq('id', String(p.id)).maybeSingle();
        if (data) { siteId = data.site_id; out.extra = data.file_name || ''; }
      }
      if (!siteId && p.id) siteId = String(p.id);
      if (p.fileName) out.extra = String(p.fileName);
      out.siteId = siteId;
      if (siteId) {
        const { data } = await sb().from(pre + 'sites').select('code,name').eq('id', siteId).maybeSingle();
        if (data) { out.ro = data.code || ''; out.site = data.name || ''; }
      }
      if (!out.ro && p.site && p.site.code) { out.ro = String(p.site.code); out.site = String(p.site.name || ''); }
      if (!out.ro && p.code) { out.ro = String(p.code); out.site = String(p.name || ''); }
      if (body.action === 'createUser' || body.action === 'setUserActive' || body.action === 'resetPassword') out.extra = String(p.id || p.name || p.login || '');
    } else if ((tool === 'dpr' || tool === 'signoff') && body.siteId) {
      out.siteId = String(body.siteId);
      const { data } = await sb().from('sites').select('code,name').eq('id', String(body.siteId)).maybeSingle();
      if (data) { out.ro = data.code || ''; out.site = data.name || ''; }
      if (tool === 'signoff') out.extra = String(body.to || '').slice(0, 200);
    } else if (tool === 'portal' || tool === 'pending' || tool === 'plus7') {
      out.extra = String(body.name || body.login || body.email || body.item || body.code || '').slice(0, 200);
    } else if (tool === 'prjsetup') {
      out.extra = String(body.key || body.name || '');
    } else if (tool === 'materials' && body.site && body.site.ro) {
      out.ro = String(body.site.ro).toUpperCase().trim().slice(0, 20);
      out.site = String(body.site.name || body.site.site || '').slice(0, 120);
    } else {
      out.ro = String(body.ro || '').toUpperCase().slice(0, 20);
      if (body.path) out.extra = String(body.path).split('/').slice(1).join('/');
      else if (body.name) out.extra = String(body.name);
    }
  } catch {
    // a missing name must never stop the change
  }
  return out;
}


/* ---------- what exactly changed: compare the saved record before the change with what is being saved ---------- */
const NICE: Record<string, string> = { act: 'actual qty', req: 'required qty', rem: 'remarks', sn: 'serial', done_dates: 'done on', gw: 'gateway', mask: 'subnet' };
const T = (v: unknown, n = 60) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
function join(parts: string[], max = 5): string {
  const p = parts.filter(Boolean);
  return p.slice(0, max).join('; ') + (p.length > max ? '; +' + (p.length - max) + ' more' : '');
}
/** Rows of a list compared by key: "added X; removed Y; Z: field a → b". */
function diffRows(before: any[], after: any[], key: (r: any) => string, fields: string[], show: (k: string) => string = (k) => k): string {
  const B = new Map<string, any>(), A = new Map<string, any>();
  for (const r of before || []) if (key(r)) B.set(key(r), r);
  for (const r of after || []) if (key(r)) A.set(key(r), r);
  const out: string[] = [];
  for (const [k, r] of A) {
    const o = B.get(k);
    if (!o) { out.push('added ' + show(k)); continue; }
    const ch = fields.filter((f) => T(o[f], 200) !== T(r[f], 200)).map((f) => (NICE[f] || f) + ' ' + (T(o[f], 30) || '–') + ' → ' + (T(r[f], 30) || '–'));
    if (ch.length) out.push(show(k) + ': ' + ch.join(', '));
  }
  for (const k of B.keys()) if (!A.has(k)) out.push('removed ' + show(k));
  return out.length ? join(out) : 'no change';
}
const folderName = (subs: any, id: unknown) => { const f = (Array.isArray(subs) ? subs : []).find((x: any) => x && String(x.id) === String(id)); return f ? T(f.name, 60) : ''; };

async function whatChanged(tool: string, body: any, siteId: string): Promise<string> {
  const p = body.payload && typeof body.payload === 'object' ? body.payload : body;
  const a = String(body.action || '');
  const db = sb();
  if (tool === 'nro' || tool === 'projects') {
    const pre = tool === 'projects' ? 'prj_' : '';
    const site = async (cols: string) => (siteId ? (await db.from(pre + 'sites').select(cols).eq('id', siteId).maybeSingle()).data as any : null);
    if (a === 'upload' || a === 'uploadDone' || a === 'videoDone') {
      const st = await site('subfolders');
      const fn = folderName(st && st.subfolders, p.folderId);
      return fn ? 'folder ' + fn : '';
    }
    if (a === 'deletePhoto' || a === 'setCaption' || a === 'replaceDone') {
      const { data: ph } = await db.from(pre + 'photos').select('folder_id,file_name,caption').eq('id', String(p.id || '')).maybeSingle();
      const st = await site('subfolders');
      return join([ph && st ? 'folder ' + folderName(st.subfolders, ph.folder_id) : '', a === 'setCaption' ? 'caption "' + T(ph && ph.caption, 40) + '" → "' + T(p.caption ?? p.text, 60) + '"' : '']);
    }
    if (a === 'setSubfolders') {
      const st = await site('subfolders');
      return diffRows(st && st.subfolders, p.subfolders, (r) => T(r && r.name, 80), []);
    }
    if (a === 'setIpScheme') {
      const st = await site('ip_scheme');
      const rows = (x: any) => (x && Array.isArray(x.rows) ? x.rows : []);
      return diffRows(rows(st && st.ip_scheme), rows(p.scheme), (r) => T(r && ((r.net || '') + '|' + (r.name || '')), 80), ['ip', 'make', 'model', 'sn', 'port', 'gw', 'mask'], (k) => k.split('|')[1] || k);
    }
    if (a === 'setWork') { const st = await site('work_status'); return 'work status ' + (T(st && st.work_status) || '–') + ' → ' + T(p.status); }
    if (a === 'setEngineers') { const st = await site('engineers'); const n = (x: any) => (Array.isArray(x) ? x.map((e: any) => T(e && (e.name || e), 30)).join(', ') : T(x)); return 'engineers ' + (n(st && st.engineers) || '–') + ' → ' + (n(p.engineers) || '–'); }
    if (a === 'updateSite') {
      const st = await site('code,name,state,address,latlong,layout,region');
      const nw = p.site && typeof p.site === 'object' ? p.site : p;
      return st ? diffRows([{ k: 1, ...st }], [{ k: 1, ...st, ...nw }], () => 'site', ['code', 'name', 'state', 'address', 'latlong', 'layout', 'region'], () => 'details') : '';
    }
    if (a === 'comment') return T(p.text, 160);
    if (a === 'requestReshoot' || a === 'resolveReshoot') return T(p.note || p.text || p.reason, 160);
    return '';
  }
  if (tool === 'dpr') {
    if (a === 'saveActivity' && siteId) {
      const { data } = await db.from('dpr_activity').select('item,pct,na,remarks,done_dates').eq('site_id', siteId);
      const after = (Array.isArray(body.rows) ? body.rows : []).map((r: any) => ({ item: r.item, pct: r.na ? 'N/A' : r.pct === '' || r.pct == null ? '' : r.pct + '%', remarks: r.remarks, done_dates: r.doneDates }));
      const before = (data || []).map((r: any) => ({ ...r, pct: r.na ? 'N/A' : r.pct == null ? '' : r.pct + '%' }));
      return diffRows(before, after, (r) => T(r && r.item, 80), ['pct', 'remarks', 'done_dates']).replace(/: pct /g, ': ');
    }
    if (a === 'saveDaily') return join(['date ' + T(body.day, 12), body.visitNo ? 'visit ' + T(body.visitNo, 4) : '', body.inTime || body.outTime ? T(body.inTime, 8) + '–' + T(body.outTime, 8) : '', body.employees ? 'team ' + T(body.employees, 60) : '', T(body.work, 120)]);
    if (a === 'addIssue') return join([T(body.kind, 30), T(body.device, 40), T(body.query || body.remarks, 120)]);
    if (a === 'setStart') return 'start date ' + T(body.start, 12);
    return T(body.remarks || body.day, 120);
  }
  if (tool === 'materials' && a === 'save') {
    const st = body.site || {};
    const { data } = await db.from('mat_sites').select('data').eq('ro', String(st.ro || '').toUpperCase().trim()).maybeSingle();
    const old = (data && (data as any).data) || {};
    const key = (r: any) => T(r && (r.code || r.desc || r.dev), 80);
    const items = diffRows(old.items, st.items, key, ['act', 'req', 'serial', 'make', 'model', 'ip', 'rem'], (k) => {
      const r = (st.items || []).find((x: any) => key(x) === k) || (old.items || []).find((x: any) => key(x) === k);
      return T(r && (r.dev || r.desc || k), 40);
    });
    const kit = diffRows(old.kit, st.kit, (r) => T(r && r.desc, 60), ['act', 'rem']);
    return join([items !== 'no change' ? items : '', kit !== 'no change' ? 'kit: ' + kit : '']) || 'no change';
  }
  return '';
}

/** Runs the real handler, then writes one log row if the change worked. */
export async function withActivity(req: NextRequest, tool: string, body: any, run: () => Promise<Response>): Promise<Response> {
  const action = String(body.action || '');
  const label = (LABELS[tool] || {})[action];
  if (!label) return run();
  const s = verifySession(req.cookies.get(APP_COOKIE)?.value);
  const where = s ? await siteOf(tool, body) : null;
  if (where) {
    try {
      const sid = String(where.siteId || '');
      const what = await whatChanged(tool, body, sid);
      if (what) where.extra = join([where.extra, what], 9);
    } catch {
      // the details are extra; the change itself always goes ahead
    }
  }
  const res = await run();
  if (s && where && res.status === 200) {
    try {
      await sb().from('activity_log').insert({
        at: nowMs(), name: String(s.name || '').slice(0, 80), role: s.role, tool, action, label,
        ro: where.ro.slice(0, 30), site: where.site.slice(0, 120), detail: where.extra.slice(0, 600), ip: ip(req), device: device(req),
      });
    } catch {
      // the log must never stop the user's work
    }
  }
  return res;
}
