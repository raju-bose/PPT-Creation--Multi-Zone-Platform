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
  plus7: { stockMove: 'Stock moved', stockMin: 'Stock minimum level set', backupNow: 'Backup started', feedback: 'Feedback sent' },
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
async function siteOf(tool: string, body: any): Promise<{ ro: string; site: string; extra: string }> {
  const p = body.payload && typeof body.payload === 'object' ? body.payload : body;
  const out = { ro: '', site: '', extra: '' };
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
      if (siteId) {
        const { data } = await sb().from(pre + 'sites').select('code,name').eq('id', siteId).maybeSingle();
        if (data) { out.ro = data.code || ''; out.site = data.name || ''; }
      }
      if (!out.ro && p.site && p.site.code) { out.ro = String(p.site.code); out.site = String(p.site.name || ''); }
      if (!out.ro && p.code) { out.ro = String(p.code); out.site = String(p.name || ''); }
      if (body.action === 'createUser' || body.action === 'setUserActive' || body.action === 'resetPassword') out.extra = String(p.id || p.name || p.login || '');
    } else if ((tool === 'dpr' || tool === 'signoff') && body.siteId) {
      const { data } = await sb().from('sites').select('code,name').eq('id', String(body.siteId)).maybeSingle();
      if (data) { out.ro = data.code || ''; out.site = data.name || ''; }
      out.extra = String(body.date || body.text || body.to || '').slice(0, 200);
    } else if (tool === 'portal' || tool === 'pending' || tool === 'plus7') {
      out.extra = String(body.name || body.login || body.email || body.item || body.code || '').slice(0, 200);
    } else if (tool === 'prjsetup') {
      out.extra = String(body.key || body.name || '');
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

/** Runs the real handler, then writes one log row if the change worked. */
export async function withActivity(req: NextRequest, tool: string, body: any, run: () => Promise<Response>): Promise<Response> {
  const action = String(body.action || '');
  const label = (LABELS[tool] || {})[action];
  if (!label) return run();
  const s = verifySession(req.cookies.get(APP_COOKIE)?.value);
  const where = s ? await siteOf(tool, body) : null;
  const res = await run();
  if (s && where && res.status === 200) {
    try {
      await sb().from('activity_log').insert({
        at: nowMs(), name: String(s.name || '').slice(0, 80), role: s.role, tool, action, label,
        ro: where.ro.slice(0, 30), site: where.site.slice(0, 120), detail: where.extra.slice(0, 200), ip: ip(req), device: device(req),
      });
    } catch {
      // the log must never stop the user's work
    }
  }
  return res;
}
