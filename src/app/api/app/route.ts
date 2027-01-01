import { checkCode, newSecret, otpUri } from '@/lib/totp';
import { NextRequest, NextResponse } from 'next/server';
import { geminiModels } from '@/lib/gemini';
import * as XLSX from 'xlsx';
import { AsyncLocalStorage } from 'node:async_hooks';
import { readyCheck, saveGeo } from '@/lib/plus3';
import { secLog } from '@/lib/security';
import { GATE_FROM, pendingFor, pendingXlsx } from '@/lib/pending';
import { channels as otpChannels, sendOtp, checkOtp, setContact } from '@/lib/otp';
import { audit, plans, samplePhoto, timeline } from '@/lib/plus5';
import { pushTo } from '@/lib/push';
import { withActivity } from '@/lib/activity';
import { applySiteExcel } from '@/lib/site-excel';
import {
  APP_COOKIE,
  SESSION_VERSION,
  adminPassword,
  hashPassword,
  passFields,
  encPass,
  loginKey,
  newPassword,
  nowMs,
  sb,
  signSession,
  verifyPassword,
  verifySession,
  zoneLabel,
} from '@/lib/core';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_UPLOAD = 20 * 1024 * 1024;
const BUCKET = 'photos';
/**
 * The same API serves NRO and PPT Projects. A request with scope "projects" (the /projects page) reads and writes
 * the project tables and bucket only, so the two never mix.
 */
const SCOPE = new AsyncLocalStorage<string>();
const isProjects = () => SCOPE.getStore() === 'projects';
const T = (name: 'sites' | 'photos') => (isProjects() ? 'prj_' + name : name);
const B = () => (isProjects() ? 'project-photos' : BUCKET);
const SESSION_MS = 1000 * 60 * 60 * 24 * 14;
const VISIT_GAP_MS = 1000 * 60 * 30; // one "opened the website" entry per user per half hour
const MAX_FAILED_LOGINS = 8; // per login ID in 15 minutes
const MAX_FAILED_PER_IP = 30; // per address in 15 minutes, any login ID (phones on one mobile network can share an address)

/** Roles: "ppt" = PPT team (own password, can create folders and generate the PPT); "uploader" = shared Admin login (photo upload only). */
type Role = 'ppt' | 'uploader' | 'viewer';
/** View-only logins (own password): may look at everything, change nothing. */
const VIEWER_ACTIONS = new Set(['list', 'pending', 'getPhoto', 'photoUrls', 'changePassword', 'siteTimeline', 'setContact', 'myContact', 'videoList', 'photoGate']);

function json(data: any, status = 200, cookie?: string) {
  const res = NextResponse.json(data, { status });
  if (cookie) {
    res.cookies.set(APP_COOKIE, cookie, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 14,
    });
  }
  return res;
}

function mapSite(row: any) {
  return {
    id: row.id,
    code: row.code || '',
    name: row.name || '',
    state: row.state || '',
    region: row.region || 'east',
    address: row.address || '',
    latlong: row.latlong || '',
    layout: row.layout || '',
    subfolders: row.subfolders || [],
    createdAt: row.created_at || 0,
    updatedAt: row.updated_at || 0,
    dprStart: row.dpr_start || '',
    workStatus: row.work_status || '',
    workBy: row.work_by || '',
    workAt: row.work_at || 0,
    ipScheme: row.ip_scheme || null,
    photoMarks: row.photo_marks || null,
    pptCreatedBy: row.ppt_created_by || '',
    pptCreatedAt: row.ppt_created_at || 0,
    pptUpdatedBy: row.ppt_updated_by || '',
    pptUpdatedAt: row.ppt_updated_at || 0,
    engineers: row.engineers || '',
  };
}

/** Engineer names assigned to a site (comma / new-line separated). Empty = open to every engineer. */
const engList = (v: unknown) => String(v || '').split(/[,;\n]+/).map((x) => loginKey(x)).filter(Boolean);
const siteOpenTo = (engineers: unknown, session: any) => {
  if (session.role === 'ppt') return true;
  const l = engList(engineers);
  return !l.length || l.includes(loginKey(session.name));
};
const NOT_YOURS = 'This site is not assigned to you. Ask the coordinator (PPT team) to add your name to the site.';
async function assertSiteAccess(siteId: string, session: any) {
  if (session.role === 'ppt') return;
  const { data } = await sb().from(T('sites')).select('engineers').eq('id', siteId).maybeSingle();
  if (!data) throw new Error('Site not found');
  if (!siteOpenTo(data.engineers, session)) throw new Error(NOT_YOURS);
}
/** Folders created from 31 Dec 2026 (IST) take photos only after Material Reconciliation and IP Scheme are saved. */
const PHOTO_GATE_FROM = 1798655400000; // 2026-12-31 00:00 IST
const roKey = (v: unknown) => String(v == null ? '' : v).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20);
async function photoGateRows(rows: any[]) {
  const fresh = rows.filter((r) => Number(r.created_at) >= PHOTO_GATE_FROM);
  if (!fresh.length) return [];
  const ros = Array.from(new Set(fresh.map((r) => roKey(r.code)).filter(Boolean)));
  const have = new Set<string>();
  if (ros.length) {
    const { data } = await sb().from('mat_sites').select('ro').in('ro', ros);
    (data || []).forEach((m: any) => have.add(roKey(m.ro)));
  }
  return fresh.map((r) => {
    const mat = have.has(roKey(r.code));
    const ip = !!(r.ip_scheme && Array.isArray(r.ip_scheme.rows) && r.ip_scheme.rows.length);
    return { id: r.id, code: r.code || '', name: r.name || '', mat, ip, locked: !mat || !ip };
  });
}
async function assertPhotoGate(siteId: string) {
  const { data } = await sb().from(T('sites')).select('id,code,name,created_at,ip_scheme').eq('id', siteId).maybeSingle();
  if (!data) return;
  const g = (await photoGateRows([data]))[0];
  if (!g || !g.locked) return;
  const miss = [!g.mat && 'Material Reconciliation', !g.ip && 'IP Scheme'].filter(Boolean).join(' and ');
  throw new Error('PHOTO LOCKED: ' + g.code + ' is a new folder. Fill and save the ' + miss + ' for this site first, then upload the photos.');
}
async function assertPhotoAccess(photoId: string, session: any) {
  if (session.role === 'ppt') return;
  const { data } = await sb().from(T('photos')).select('site_id').eq('id', photoId).maybeSingle();
  if (data) await assertSiteAccess(String(data.site_id), session);
}

function mapPhoto(row: any) {
  return {
    id: row.id,
    siteId: row.site_id,
    folderId: row.folder_id,
    fileId: row.file_id,
    fileName: row.file_name || '',
    sizeBytes: row.size_bytes || 0,
    uploadedAt: row.uploaded_at || 0,
    uploadedBy: row.uploaded_by || '',
    caption: row.caption || '',
    serial: row.serial || null,
  };
}

function version(sites: any[], photos: any[]) {
  let a = 0;
  let b = 0;
  for (const s of sites) a = Math.max(a, Number(s.createdAt) || 0, Number(s.updatedAt) || 0, Number(s.workAt) || 0);
  for (const p of photos) b = Math.max(b, Number(p.uploadedAt) || 0);
  return sites.length + '-' + photos.length + '-' + a + '-' + b;
}

/* ---------- access log ---------- */

function clientIp(req: NextRequest): string {
  const fwd = req.headers.get('x-forwarded-for') || '';
  return (fwd.split(',')[0] || req.headers.get('x-real-ip') || '').trim().slice(0, 60);
}

function device(req: NextRequest): string {
  const ua = req.headers.get('user-agent') || '';
  const os = /android/i.test(ua)
    ? 'Android'
    : /iphone|ipad|ios/i.test(ua)
      ? 'iPhone / iPad'
      : /windows/i.test(ua)
        ? 'Windows'
        : /mac os/i.test(ua)
          ? 'Mac'
          : /linux/i.test(ua)
            ? 'Linux'
            : 'Other';
  const browser = /edg\//i.test(ua)
    ? 'Edge'
    : /chrome|crios/i.test(ua)
      ? 'Chrome'
      : /firefox|fxios/i.test(ua)
        ? 'Firefox'
        : /safari/i.test(ua)
          ? 'Safari'
          : 'Browser';
  return os + ' · ' + browser;
}

/** Sign-in sessions for the activity monitor: start at sign-in, kept alive by the page's ping every 2 minutes, ended at sign-out. */
const SESSION_GAP_MS = 10 * 60 * 1000;
async function presence(req: NextRequest, login: string, role: string, mode: 'start' | 'ping' | 'end', page = '') {
  try {
    const db = sb(), key = loginKey(login), now = nowMs();
    const { data } = await db.from('user_sessions').select('id,last_at').eq('login_key', key).eq('ended', false).order('last_at', { ascending: false }).limit(1);
    const open = data && data[0] && now - Number(data[0].last_at) < SESSION_GAP_MS ? data[0] : null;
    if (mode === 'end') { if (open) await db.from('user_sessions').update({ last_at: now, ended: true }).eq('id', open.id); return; }
    if (open && mode === 'ping') { await db.from('user_sessions').update({ last_at: now, page: page.slice(0, 60) || undefined }).eq('id', open.id); return; }
    if (open && mode === 'start') await db.from('user_sessions').update({ ended: true }).eq('id', open.id);
    await db.from('user_sessions').insert({ login_id: String(login).slice(0, 80), login_key: key, role, start_at: now, last_at: now, ip: clientIp(req), device: device(req), page: page.slice(0, 60) });
  } catch {
    // the session record must never stop the user's work
  }
}

async function logAccess(req: NextRequest, login: string, role: string, action: string, detail = '') {
  if (action === 'login') await presence(req, login, role, 'start');
  if (action === 'logout') await presence(req, login, role, 'end');
  if (action === 'login_failed') {
    // 3 or more wrong sign-ins from one IP within 15 minutes ring the security bell
    try {
      const { count } = await sb().from('access_log').select('id', { count: 'exact', head: true }).eq('action', 'login_failed').eq('ip', clientIp(req)).gt('at', nowMs() - 900000);
      if ((count || 0) >= 2) await secLog(req, 'bad_logins', ((count || 0) + 1) + ' wrong sign-ins in 15 min · last tried as "' + String(login || '').slice(0, 60) + '"', String(login || ''), '');
    } catch { /* ignore */ }
  }
  try {
    await sb()
      .from('access_log')
      .insert({
        login_id: String(login || '').slice(0, 80),
        login_key: loginKey(login),
        role,
        action,
        detail: ((isProjects() ? '[PPT Projects] ' : '') + String(detail || '')).slice(0, 300),
        ip: clientIp(req),
        device: device(req),
        at: nowMs(),
      });
  } catch {
    // the log must never stop the user's action
  }
}

async function touchUser(login: string, role: Role) {
  try {
    if (role === 'ppt' || role === 'viewer') {
      await sb().from('app_users').update({ last_seen: nowMs() }).eq('login_id', login);
    } else {
      // a new name gets an engineer record; an existing record keeps its access level. Overwriting the role here
      // used to turn a person moved to the PPT team back into an engineer as soon as their old sign-in was used
      await sb()
        .from('app_users')
        .upsert(
          { login_id: login, display_name: login, role: 'uploader', last_seen: nowMs() },
          { onConflict: 'login_id', ignoreDuplicates: true },
        );
      await sb().from('app_users').update({ last_seen: nowMs() }).eq('login_id', login);
    }
  } catch {
    // convenience record only
  }
}

/** The PPT team member this login ID belongs to, or null. */
/* first sign-in with the right password since readable copies were added: keep a copy for the Login credentials page */
async function savePassCopy(login: string, password: string) {
  try { await sb().from('app_users').update({ pass_enc: encPass(password) }).eq('login_id', login).is('pass_enc', null); } catch { /* not needed for the sign-in */ }
}
async function findPptUser(id: string): Promise<any | null> {
  const key = loginKey(id);
  if (!key) return null;
  const { data, error } = await sb().from('app_users').select('*').in('role', ['ppt', 'viewer']);
  if (error) throw new Error('The user list could not be read. Please try again.');
  for (const u of data || []) {
    if (loginKey(u.login_id) === key) return u;
    if (Array.isArray(u.aliases) && u.aliases.some((a: string) => loginKey(a) === key)) return u;
  }
  return null;
}

/** An engineer (role uploader) who has a personal password, matched by login ID, alias or phone; or null. */
async function findEngineer(id: string): Promise<any | null> {
  const key = loginKey(id);
  if (!key) return null;
  const { data, error } = await sb().from('app_users').select('*').eq('role', 'uploader').not('pass_hash', 'is', null);
  if (error) throw new Error('The user list could not be read.');
  for (const u of data || []) {
    if (loginKey(u.login_id) === key || (u.phone && loginKey(u.phone) === key)) return u;
    if (Array.isArray(u.aliases) && u.aliases.some((a: string) => loginKey(a) === key)) return u;
  }
  return null;
}

/** Engineer row (any, with or without a personal password) matched by name, phone or alias, for e-mail code login. */
async function findEngineerByName(id: string): Promise<any | null> {
  const key = loginKey(id);
  if (!key) return null;
  const { data, error } = await sb().from('app_users').select('*').eq('role', 'uploader').not('email', 'is', null);
  if (error) throw new Error('The user list could not be read.');
  // a switched-off duplicate (same name, other spelling) must not shadow the person's working login
  for (const u of [...(data || [])].sort((x: any, y: any) => Number(x.active === false) - Number(y.active === false))) {
    if (loginKey(u.login_id) === key || (u.phone && loginKey(u.phone) === key)) return u;
    if (Array.isArray(u.aliases) && u.aliases.some((a: string) => loginKey(a) === key)) return u;
  }
  return null;
}

function makeSession(name: string, role: Role, owner: boolean) {
  return { uid: name, name, role, owner, v: SESSION_VERSION, exp: Date.now() + SESSION_MS };
}

/**
 * The sign-in cookie keeps the access level of the day it was made (14 days). When an Admin changes a person's access,
 * the next call follows the user list, so nobody has to sign out and in again. Admin (owner) rights are never added here.
 */
async function withCurrentRole(sess: any): Promise<{ sess: any; changed: boolean }> {
  try {
    const { data: u } = await sb().from('app_users').select('role,active').eq('login_id', String(sess.name || '')).maybeSingle();
    const role = u && (u as any).role;
    if (!u || (u as any).active === false || role === sess.role || !['ppt', 'uploader', 'viewer'].includes(role)) return { sess, changed: false };
    return { sess: makeSession(sess.name, role as Role, false), changed: true };
  } catch {
    return { sess, changed: false }; // the user list could not be read: keep the signed-in access
  }
}

/** Only Admins (is_owner) may create new logins. */
function canCreateUsers(sess: any) {
  return !!sess && sess.role === 'ppt' && !!sess.owner;
}

function userOut(sess: any) {
  return { id: sess.name, name: sess.name, role: sess.role === 'ppt' ? 'admin' : sess.role === 'viewer' ? 'viewer' : 'user', viewOnly: sess.role === 'viewer', owner: !!sess.owner, creator: canCreateUsers(sess) };
}

export async function GET(req: NextRequest) {
  const scope = req.nextUrl.searchParams.get('scope') === 'projects' ? 'projects' : 'nro';
  return SCOPE.run(scope, () => getHandler(req));
}

async function getHandler(req: NextRequest) {
  const url = req.nextUrl.searchParams;
  const file = url.get('f');
  if (file) {
    const { data, error } = await sb().storage.from(B()).createSignedUrl(file, 3600);
    if (error || !data) return json({ ok: false, error: 'That file could not be found' }, 404);
    // the signed link lives 1 hour: let the browser reuse this redirect (and so the downloaded photo) for 50 minutes,
    // instead of calling the server and downloading every thumbnail again each time a tab is drawn
    const res = NextResponse.redirect(data.signedUrl, 302);
    res.headers.set('Cache-Control', 'private, max-age=3000, immutable');
    return res;
  }

  if (url.get('export') === 'excel') {
    const token = url.get('token') || '';
    const mcpOk = !!process.env.MCP_TOKEN && token === process.env.MCP_TOKEN;
    if (!mcpOk && !verifySession(req.cookies.get(APP_COOKIE)?.value)) {
      return json({ ok: false, error: 'Please sign in again.' }, 401);
    }
    return exportExcel(url.get('region') || 'all');
  }

  return json({ ok: false, error: 'Not found' }, 404);
}

async function exportExcel(region: string) {
  const s = sb();
  const siteRes = await s.from(T('sites')).select('*').order('code', { ascending: true });
  const photoRes = await s.from(T('photos')).select('site_id, folder_id');
  const sites = (siteRes.data || []).map(mapSite);
  const photos = photoRes.data || [];

  const rows = sites
    .filter((site: any) => region === 'all' || site.region === region)
    .map((site: any) => {
      const done = new Set(
        photos.filter((p: any) => p.site_id === site.id).map((p: any) => p.folder_id),
      );
      const total = (site.subfolders || []).length;
      const filled = done.size;
      return {
        Zone: zoneLabel(site.region),
        'Site code': site.code,
        'Site name': site.name,
        State: site.state,
        Layout: site.layout,
        Folders: total,
        Uploaded: filled,
        Pending: Math.max(0, total - filled),
        'Progress %': total ? Math.round((filled / total) * 100) : 0,
      };
    });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(
    rows.length ? rows : [{ Zone: 'No sites yet', 'Site code': '', 'Site name': '' }],
  );
  XLSX.utils.book_append_sheet(wb, ws, 'Site progress');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'content-disposition': 'attachment; filename="site-progress-' + region + '.xlsx"',
    },
  });
}

async function login(req: NextRequest, payload: any) {
  const id = String(payload.id || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  const password = String(payload.password || '');
  if (!id) return json({ ok: false, error: 'Enter your login ID.' }, 400);

  // slow down password guessing on one login ID
  try {
    const { count } = await sb()
      .from('access_log')
      .select('id', { count: 'exact', head: true })
      .eq('action', 'login_failed')
      .eq('login_key', loginKey(id))
      .gt('at', nowMs() - 15 * 60 * 1000);
    if ((count || 0) >= MAX_FAILED_LOGINS) {
      return json({ ok: false, error: 'Too many wrong passwords. Please wait 15 minutes and try again.' }, 429);
    }
    const ip = clientIp(req);
    if (ip) {
      const { count: fromIp } = await sb()
        .from('access_log')
        .select('id', { count: 'exact', head: true })
        .eq('action', 'login_failed')
        .eq('ip', ip)
        .gt('at', nowMs() - 15 * 60 * 1000);
      if ((fromIp || 0) >= MAX_FAILED_PER_IP) {
        return json({ ok: false, error: 'Too many wrong passwords from this network. Please wait 15 minutes and try again.' }, 429);
      }
    }
  } catch {
    // if the count cannot be read the normal check still applies
  }

  let member: any = null;
  try {
    member = await findPptUser(id);
  } catch (e: any) {
    return json({ ok: false, error: e?.message || 'Sign in is not available right now.' }, 503);
  }

  if (member) {
    // PPT team: own login ID, own password
    if (member.active === false) {
      await logAccess(req, member.login_id, 'ppt', 'login_failed', 'Login is switched off');
      return json({ ok: false, error: 'This login is switched off. Ask Raju Bose.' }, 403);
    }
    // OTP login: once a person has an e-mail / WhatsApp number the server can send on, the code replaces the password
    const chs = otpChannels(member);
    if (chs.length) {
      if (payload.otpSend) {
        try { const c = await sendOtp(member, String(payload.otpSend)); return json({ ok: false, needOtp: true, sent: c, channels: chs, login: member.login_id }, 200); }
        catch (e: any) { return json({ ok: false, needOtp: true, channels: chs, login: member.login_id, error: e?.message || 'The code could not be sent.' }, 200); }
      }
      if (!payload.otpCode) return json({ ok: false, needOtp: true, channels: chs, login: member.login_id, error: 'This login uses a one-time code. Choose where to get it.' }, 200);
      let good = false;
      try { good = await checkOtp(member, String(payload.otpCode)); }
      catch (e: any) { return json({ ok: false, needOtp: true, channels: chs, login: member.login_id, error: e?.message }, 401); }
      if (!good) {
        await logAccess(req, member.login_id, 'ppt', 'login_failed', 'Wrong login code');
        return json({ ok: false, needOtp: true, channels: chs, login: member.login_id, error: 'That code is not right.' }, 401);
      }
    } else if (!verifyPassword(password, member.pass_hash)) {
      await logAccess(req, member.login_id, 'ppt', 'login_failed', 'Wrong password');
      return json(
        { ok: false, error: 'Wrong password for ' + member.login_id + '. PPT team members sign in with their own password.' },
        401,
      );
    }
    if (!chs.length && password && !member.pass_enc) await savePassCopy(member.login_id, password);
    // two-step login: once switched on for this login, the 6-digit authenticator code is also needed
    if (member.totp_secret && !chs.length) {
      if (!payload.otp) return json({ ok: false, need2fa: true, error: 'Enter the 6-digit code from your authenticator app.' }, 200);
      if (!checkCode(member.totp_secret, payload.otp)) {
        await logAccess(req, member.login_id, 'ppt', 'login_failed', 'Wrong two-step code');
        return json({ ok: false, need2fa: true, error: 'That code is not right. Use the current 6-digit code from your authenticator app.' }, 401);
      }
    }
    const role: Role = member.role === 'viewer' ? 'viewer' : 'ppt';
    const sess = makeSession(member.login_id, role, role === 'ppt' && !!member.is_owner);
    await touchUser(member.login_id, role);
    await logAccess(req, member.login_id, role, 'login', role === 'viewer' ? 'Signed in (view only)' : 'Signed in');
    return json({ ok: true, user: userOut(sess) }, 200, signSession(sess));
  }

  // everyone else (engineers): their own name with the shared password, so the history shows who it was
  if (/^(admin|administrator|user|test|engineer|guest)$/.test(loginKey(id)) || loginKey(id).length < 3) {
    return json({ ok: false, error: 'Enter your own name (for example “Suresh Patil”), not “' + id + '”. Use the engineer password from your team lead.' }, 400);
  }
  // an engineer with an e-mail saved (and mail set up): the one-time code replaces any password
  let otpEng: any = null;
  try { otpEng = await findEngineerByName(id); } catch { /* fall back to passwords */ }
  if (otpEng && otpChannels(otpEng).length) {
    if (otpEng.active === false) return json({ ok: false, error: 'This login is switched off. Ask Raju Bose.' }, 403);
    const chs = otpChannels(otpEng);
    if (payload.otpSend) {
      try { const c = await sendOtp(otpEng, String(payload.otpSend)); return json({ ok: false, needOtp: true, sent: c, channels: chs, login: otpEng.login_id }, 200); }
      catch (e: any) { return json({ ok: false, needOtp: true, channels: chs, login: otpEng.login_id, error: e?.message || 'The code could not be sent.' }, 200); }
    }
    if (!payload.otpCode) return json({ ok: false, needOtp: true, channels: chs, login: otpEng.login_id, error: 'This login uses a one-time code. Choose where to get it.' }, 200);
    let good = false;
    try { good = await checkOtp(otpEng, String(payload.otpCode)); }
    catch (e: any) { return json({ ok: false, needOtp: true, channels: chs, login: otpEng.login_id, error: e?.message }, 401); }
    if (!good) {
      await logAccess(req, otpEng.login_id, 'uploader', 'login_failed', 'Wrong login code');
      return json({ ok: false, needOtp: true, channels: chs, login: otpEng.login_id, error: 'That code is not right.' }, 401);
    }
    const os = makeSession(otpEng.login_id, 'uploader', false);
    await touchUser(otpEng.login_id, 'uploader');
    await logAccess(req, otpEng.login_id, 'uploader', 'login', 'Signed in (engineer, e-mail code)');
    return json({ ok: true, user: userOut(os) }, 200, signSession(os));
  }
  // an engineer with a personal password: that password only, engineer access only
  let eng: any = null;
  try { eng = await findEngineer(id); } catch { /* fall back to the shared password */ }
  if (eng) {
    if (eng.active === false) return json({ ok: false, error: 'This login is switched off. Ask Raju Bose.' }, 403);
    if (!verifyPassword(password, eng.pass_hash)) {
      await logAccess(req, eng.login_id, 'uploader', 'login_failed', 'Wrong password');
      return json({ ok: false, error: 'Wrong password for ' + eng.login_id + '.' }, 401);
    }
    if (!eng.pass_enc) await savePassCopy(eng.login_id, password);
    const es = makeSession(eng.login_id, 'uploader', false);
    await touchUser(eng.login_id, 'uploader');
    await logAccess(req, eng.login_id, 'uploader', 'login', 'Signed in (engineer, own password)');
    return json({ ok: true, user: userOut(es) }, 200, signSession(es));
  }
  // a name whose every engineer record is switched off cannot sign in with the shared password either
  try {
    const key = loginKey(id);
    const { data: rows } = await sb().from('app_users').select('login_id, active').eq('role', 'uploader');
    const same = (rows || []).filter((u: any) => loginKey(u.login_id) === key);
    if (same.length && same.every((u: any) => u.active === false)) {
      await logAccess(req, id, 'uploader', 'login_failed', 'Login is switched off');
      return json({ ok: false, error: 'This login is switched off. Ask Raju Bose.' }, 403);
    }
  } catch { /* the check is best effort */ }
  if (!adminPassword() || password !== adminPassword()) {
    await logAccess(req, id, 'uploader', 'login_failed', 'Wrong password');
    return json({ ok: false, error: 'Wrong access code or session expired. Please sign in again.' }, 401);
  }
  const sess = makeSession(id, 'uploader', false);
  await touchUser(id, 'uploader');
  await logAccess(req, id, 'uploader', 'login', 'Signed in (engineer)');
  return json({ ok: true, user: userOut(sess) }, 200, signSession(sess));
}

export async function POST(req: NextRequest) {
  let body: any = {};
  try {
    const raw = await req.text();
    body = raw ? JSON.parse(raw) : {};
  } catch {
    return json({ ok: false, error: 'Bad request' }, 400);
  }
  const scope = body.scope === 'projects' ? 'projects' : 'nro';
  return withActivity(req, scope, body, () => SCOPE.run(scope, () => postHandler(req, body)));
}

async function postHandler(req: NextRequest, body: any) {

  const action = String(body.action || '');
  const payload = body.payload && typeof body.payload === 'object' ? body.payload : body;
  const code = String(body.code || '');

  if (action === 'login') return login(req, payload);

  if (action === 'i18n' && !verifySession(req.cookies.get(APP_COOKIE)?.value)) {
    try { return json(await i18n(payload, false)); } catch (e: any) { return json({ ok: false, error: e?.message || 'Failed' }, 400); }
  }

  if (action === 'session') {
    const signedIn = verifySession(req.cookies.get(APP_COOKIE)?.value);
    if (!signedIn) return json({ ok: false });
    const { sess, changed } = await withCurrentRole(signedIn);
    // "opened the website" – at most one entry per user per half hour
    try {
      const { data } = await sb()
        .from('access_log')
        .select('at')
        .eq('login_key', loginKey(sess.name))
        .in('action', ['login', 'open'])
        .order('at', { ascending: false })
        .limit(1);
      const last = data && data[0] ? Number(data[0].at) : 0;
      if (nowMs() - last > VISIT_GAP_MS) await logAccess(req, sess.name, sess.role, 'open', 'Opened the website');
    } catch {
      // ignore
    }
    await touchUser(sess.name, sess.role);
    return json({ ok: true, user: userOut(sess) }, 200, changed ? signSession(sess) : undefined);
  }

  if (action === 'ping') {
    const sess = verifySession(req.cookies.get(APP_COOKIE)?.value);
    if (!sess) return json({ ok: false });
    await presence(req, sess.name, sess.role, 'ping', String(payload.page || ''));
    return json({ ok: true });
  }

  if (action === 'logout') {
    const sess = verifySession(req.cookies.get(APP_COOKIE)?.value);
    if (sess) await logAccess(req, sess.name, sess.role, 'logout', 'Signed out');
    const res = NextResponse.json({ ok: true });
    res.cookies.set(APP_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 });
    return res;
  }

  let session = verifySession(req.cookies.get(APP_COOKIE)?.value);
  let freshCookie: string | undefined;
  if (session) {
    const now = await withCurrentRole(session);
    if (now.changed) { session = now.sess; freshCookie = signSession(session); }
  }
  if (!session) {
    // a call with no sign-in cookie at all for a real backend action (not the sign-in page's own calls) is suspicious
    if (!req.cookies.get(APP_COOKIE)?.value && !['session', 'ping', 'i18n', 'list', 'logout', 'syncReq', 'myPlan', 'commentFeed', 'visits', 'history', 'getUi'].includes(action)) {
      await secLog(req, 'no_login', 'Action "' + action.slice(0, 40) + '" without signing in');
    }
    return json(
      { ok: false, error: 'Wrong access code or session expired. Please sign in again.' },
      401,
    );
  }

  const isPpt = session.role === 'ppt';
  if (session.role === 'viewer' && !VIEWER_ACTIONS.has(action)) {
    await secLog(req, 'view_only', 'Action "' + action.slice(0, 40) + '"', session.name, session.role);
    return json({ ok: false, error: 'This login is view only. You can look at the sites but not change, upload or generate anything.' }, 403);
  }
  const pptOnly = async (what: string) => {
    await secLog(req, 'not_allowed', 'Tried to ' + what + ' (action "' + action.slice(0, 40) + '")', session!.name, session!.role);
    return json({ ok: false, error: 'Only the PPT team can ' + what + '. Sign in with your PPT team login.' }, 403);
  };

  try {
    switch (action) {
      case 'list':
        return json(await list(payload, session), 200, freshCookie);
      case 'createSite': {
        // every signed-in user may create a site folder; generating the PPT stays with the PPT team
        const out = await createSite(payload);
        await logAccess(req, session.name, session.role, 'site_created', out.site.code + ' ' + out.site.name);
        return json(out, 200, freshCookie);
      }
      case 'updateSite':
        if (!isPpt) return pptOnly('edit site details');
        { const out = await updateSite(payload); await audit(isProjects() ? 'prj' : 'nro', String(payload.id || ''), 'updateSite', 'Site details changed: ' + Object.keys(payload.site || {}).join(', '), session.name); return json(out, 200, freshCookie); }
      case 'setWork': {
        await assertSiteAccess(String(payload.id), session);
        const st = String(payload.status || '');
        if (!['green', 'yellow', 'red', ''].includes(st)) throw new Error('Bad status');
        const { error } = await sb().from(T('sites')).update({ work_status: st, work_by: session.name, work_at: nowMs() }).eq('id', String(payload.id));
        if (error) throw new Error(error.message);
        return json({ ok: true, by: session.name, at: nowMs() }, 200, freshCookie);
      }
      case 'setMarks': {
        await assertSiteAccess(String(payload.id), session);
        const mk = payload.marks;
        if (!mk || typeof mk !== 'object' || Array.isArray(mk)) throw new Error('Bad marks');
        if (JSON.stringify(mk).length > 20000) throw new Error('Marks too large');
        const { error } = await sb().from(T('sites')).update({ photo_marks: mk, updated_at: nowMs() }).eq('id', String(payload.id));
        if (error) throw new Error(error.message);
        return json({ ok: true }, 200, freshCookie);
      }
      case 'setIpScheme': {
        await assertSiteAccess(String(payload.id), session);
        const sc = payload.scheme;
        if (!sc || typeof sc !== 'object' || !Array.isArray(sc.rows) || sc.rows.length > 2000) throw new Error('Bad IP scheme');
        if (JSON.stringify(sc).length > 400000) throw new Error('IP scheme too large');
        const val = { ...sc, by: session.name, at: nowMs() };
        const { error } = await sb().from(T('sites')).update({ ip_scheme: val, updated_at: nowMs() }).eq('id', String(payload.id));
        if (error) throw new Error(error.message);
        await logAccess(req, session.name, session.role, 'ip_scheme_saved', String(payload.id));
        return json({ ok: true, by: session.name, at: val.at }, 200, freshCookie);
      }
      case 'setCaption':
        await assertPhotoAccess(String(payload.id), session);
        return json(await setCaption(payload), 200, freshCookie);
      case 'setEngineers': {
        if (!isPpt) return pptOnly('assign engineers to a site');
        const names = String(payload.engineers || '').split(/[,;\n]+/).map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean).slice(0, 30);
        const val = Array.from(new Map(names.map((n) => [loginKey(n), n])).values()).join(', ');
        const { error } = await sb().from(T('sites')).update({ engineers: val, updated_at: nowMs() }).eq('id', String(payload.id));
        if (error) throw new Error(error.message);
        await logAccess(req, session.name, session.role, 'site_engineers', String(payload.id) + ': ' + (val || '(open to all)'));
        return json({ ok: true, engineers: val }, 200, freshCookie);
      }
      case 'setSubfolders':
        await assertSiteAccess(String(payload.id), session);
        { const out = await setSubfolders(payload, isPpt, session); await audit(isProjects() ? 'prj' : 'nro', String(payload.id || ''), 'setSubfolders', 'Photo folders changed (' + (Array.isArray(payload.subfolders) ? payload.subfolders.length : 0) + ' folders)', session.name); return json(out, 200, freshCookie); }
      case 'syncReq': {
        // the platform tells which folders each site's % counts (same rule as its folder card), so dashboards and reports match
        if (!isPpt) return json({ ok: true, saved: 0 }, 200, freshCookie);
        const items = (Array.isArray(payload.items) ? payload.items : []).slice(0, 300);
        let saved = 0;
        for (const it of items) {
          const id = String(it && it.id || ''), req = Array.isArray(it && it.req) ? it.req.map((x: any) => String(x).slice(0, 80)).slice(0, 400) : null;
          if (!id || !req) continue;
          const { error } = await sb().from(T('sites')).update({ ph_req: req }).eq('id', id);
          if (!error) saved++;
        }
        return json({ ok: true, saved }, 200, freshCookie);
      }
      case 'deleteSite': {
        {
          // Admins only (Raju Bose, Vinay Limaye, Avinash), read from the database so it holds for old sign-ins too
          const { data: me } = await sb().from('app_users').select('is_owner,active').eq('login_id', session.name).maybeSingle();
          if (!isPpt || !(me && (me as any).is_owner && (me as any).active !== false)) return json({ ok: false, error: 'Only an Admin (Raju Bose, Vinay Limaye, Avinash) can delete site folders.' }, 403);
        }
        const out = await deleteSite(payload);
        await logAccess(req, session.name, session.role, 'site_deleted', out.label);
        return json({ ok: true }, 200, freshCookie);
      }
      case 'photoGate': {
        const { data, error } = await sb().from(T('sites')).select('id,code,name,created_at,ip_scheme').gte('created_at', PHOTO_GATE_FROM);
        if (error) throw new Error(error.message);
        return json({ ok: true, sites: await photoGateRows(data || []) }, 200, freshCookie);
      }
      case 'videoList': {
        const siteId = String(payload.siteId || ''), folderId = String(payload.folderId || '');
        await assertSiteAccess(siteId, session);
        const scope = isProjects() ? 'prj' : 'nro';
        let q = sb().from('site_videos').select('*').eq('scope', scope).eq('site_id', siteId);
        if (folderId) q = q.eq('folder_id', folderId);
        const { data, error } = await q.order('uploaded_at', { ascending: false });
        if (error) throw new Error(error.message);
        const videos = await Promise.all((data || []).map(async (v: any) => {
          const { data: u } = await sb().storage.from('mat-videos').createSignedUrl(v.path, 3600);
          return { id: v.id, folderId: v.folder_id, name: v.name, note: v.note, size: Number(v.size), origSize: Number(v.orig_size), secs: v.secs, by: v.uploaded_by, at: Number(v.uploaded_at), url: u?.signedUrl || '' };
        }));
        return json({ ok: true, videos }, 200, freshCookie);
      }
      case 'videoUrl': {
        const siteId = String(payload.siteId || ''), folderId = String(payload.folderId || '');
        if (!siteId || !folderId) throw new Error('Site and folder are required');
        await assertSiteAccess(siteId, session);
        if (!(Number(payload.size) > 0) || Number(payload.size) > 50 * 1024 * 1024) throw new Error('The video is too large. The limit is 50 MB.');
        const mime = String(payload.mime || '');
        if (!/^video\/[a-z0-9.+-]+/i.test(mime)) throw new Error('Only video files can be uploaded here.');
        const ext = /mp4/i.test(mime) ? 'mp4' : /quicktime/i.test(mime) ? 'mov' : 'webm';
        const safe = (x: string) => x.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60) || 'x';
        const path = `site/${isProjects() ? 'prj' : 'nro'}/${safe(siteId)}/${safe(folderId)}/${nowMs()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { data, error } = await sb().storage.from('mat-videos').createSignedUploadUrl(path);
        if (error || !data) throw new Error(error?.message || 'Could not start the upload');
        return json({ ok: true, path, url: data.signedUrl }, 200, freshCookie);
      }
      case 'videoDone': {
        const siteId = String(payload.siteId || ''), folderId = String(payload.folderId || ''), path = String(payload.path || '');
        const scope = isProjects() ? 'prj' : 'nro';
        if (!siteId || !folderId || !path.startsWith(`site/${scope}/`) || path.includes('..')) throw new Error('Bad upload');
        await assertSiteAccess(siteId, session);
        const dir = path.slice(0, path.lastIndexOf('/')), file = path.slice(path.lastIndexOf('/') + 1);
        const { data: f } = await sb().storage.from('mat-videos').list(dir, { search: file });
        if (!f?.length) throw new Error('The upload did not reach storage. Please try again.');
        const row = { scope, site_id: siteId, folder_id: folderId, path, name: String(payload.name || 'video').slice(0, 120), note: String(payload.note || '').slice(0, 300), mime: String(payload.mime || '').slice(0, 60), size: Number(payload.size) || 0, orig_size: Number(payload.origSize) || 0, secs: Math.round(Number(payload.secs) || 0), uploaded_by: String(session.name || ''), uploaded_at: nowMs() };
        const { error } = await sb().from('site_videos').insert(row);
        if (error) throw new Error(error.message);
        await touchUser(session.name, session.role);
        return json({ ok: true }, 200, freshCookie);
      }
      case 'videoDel': {
        const id = String(payload.id || '');
        const { data: v } = await sb().from('site_videos').select('path,uploaded_by,site_id').eq('id', id).maybeSingle();
        if (!v) throw new Error('This video no longer exists.');
        await assertSiteAccess(String(v.site_id), session);
        if (!isPpt) return pptOnly('delete videos');
        await sb().storage.from('mat-videos').remove([v.path]);
        await sb().from('site_videos').delete().eq('id', id);
        return json({ ok: true }, 200, freshCookie);
      }
      case 'uploadUrl': {
        // big files (over ~3 MB) skip the 4.5 MB request limit of the server: the browser sends them straight to storage
        const siteId = String(payload.siteId || ''), folderId = String(payload.folderId || '');
        if (!siteId || !folderId) throw new Error('Site and folder are required');
        if (Number(payload.size) > MAX_UPLOAD) throw new Error('That file is too large. The limit is 20 MB.');
        await assertSiteAccess(siteId, session);
        await assertPhotoGate(siteId);
        const path = storagePath(siteId, folderId, String(payload.fileName || 'file'));
        const { data, error } = await sb().storage.from(B()).createSignedUploadUrl(path);
        if (error || !data) throw new Error(error?.message || 'Could not start the upload');
        return json({ ok: true, path, url: data.signedUrl }, 200, freshCookie);
      }
      case 'uploadDone': {
        const siteId = String(payload.siteId || ''), folderId = String(payload.folderId || ''), path = String(payload.path || '');
        if (!siteId || !folderId || !path.startsWith(siteId + '/' + folderId + '/') || path.includes('..')) throw new Error('Bad upload');
        await assertSiteAccess(siteId, session);
        await assertPhotoGate(siteId);
        const out = await recordPhoto(siteId, folderId, path, String(payload.fileName || 'file'), String(payload.type || 'application/octet-stream'), Number(payload.size) || 0, session, payload.phash);
        if (out.photo?.id && payload.geo) (out as any).geoDist = await saveGeo(isProjects(), out.photo.id, siteId, payload.geo, session.name);
        await touchUser(session.name, session.role);
        return json(out, 200, freshCookie);
      }
      case 'replaceUrl':
      case 'replaceDone': {
        // low-signal mode: a small copy is uploaded first; the full photo replaces it later on a good connection
        const id = String(payload.id || '');
        await assertPhotoAccess(id, session);
        const { data: ph } = await sb().from(T('photos')).select('file_id,uploaded_by,mime').eq('id', id).maybeSingle();
        if (!ph) throw new Error('This photo no longer exists.');
        if (!isPpt && String(ph.uploaded_by || '').toLowerCase() !== String(session.name || '').toLowerCase()) throw new Error('Only the person who took the photo can replace it.');
        if (!/^image\//.test(String(ph.mime || ''))) throw new Error('Only photos can be replaced.');
        if (action === 'replaceDone') {
          await sb().from(T('photos')).update({ size_bytes: Math.max(0, Number(payload.size) || 0) }).eq('id', id);
          return json({ ok: true }, 200, freshCookie);
        }
        if (Number(payload.size) > MAX_UPLOAD) throw new Error('That file is too large.');
        const { data, error } = await sb().storage.from(B()).createSignedUploadUrl(ph.file_id, { upsert: true });
        if (error || !data) throw new Error(error?.message || 'Could not prepare the upload');
        return json({ ok: true, url: data.signedUrl }, 200, freshCookie);
      }
      case 'reshoots': {
        const { data: sr } = await sb().from(T('sites')).select('id,engineers');
        const ids = new Set((sr || []).filter((r: any) => siteOpenTo(r.engineers, session)).map((r: any) => r.id));
        return json({ ok: true, reshoots: await openReshoots(ids) }, 200, freshCookie);
      }
      case 'requestReshoot': {
        if (!isPpt) return pptOnly('ask for a re-shoot');
        const siteId = String(payload.siteId || ''), folderId = String(payload.folderId || '');
        if (!siteId || !folderId) throw new Error('Site and folder are required');
        const reason = String(payload.reason || '').trim().slice(0, 200);
        if (!reason) throw new Error('Give a reason for the re-shoot.');
        const row = { scope: isProjects() ? 'prj' : 'nro', site_id: siteId, folder_id: folderId, photo_id: /^[0-9a-f-]{36}$/.test(String(payload.photoId || '')) ? String(payload.photoId) : null, reason, requested_by: session.name, requested_at: nowMs() };
        const { data, error } = await sb().from('reshoots').insert(row).select().single();
        if (error) throw new Error(error.message);
        await logAccess(req, session.name, session.role, 'reshoot', reason);
        try {
          const { data: st } = await sb().from(T('sites')).select('code,name,engineers').eq('id', siteId).maybeSingle();
          if (st) {
            const eng = (Array.isArray(st.engineers) ? st.engineers : String(st.engineers || '').split(/[,/&]/)).map((x: any) => String(x).trim()).filter(Boolean);
            await pushTo({ names: eng }, { title: '📷 Re-shoot requested', body: `${st.code} ${st.name}: ${reason}`, url: (isProjects() ? '/projects.html' : '/platform.html') + '#site=' + encodeURIComponent(st.code), tag: 'reshoot-' + siteId });
          }
        } catch {}
        return json({ ok: true, reshoot: mapReshoot(data) }, 200, freshCookie);
      }
      case 'readyCheck': {
        const siteId = String(payload.siteId || '');
        await assertSiteAccess(siteId, session);
        return json(await readyCheck(isProjects(), siteId), 200, freshCookie);
      }
      case 'resolveReshoot': {
        const id = String(payload.id || '');
        const { data: r0 } = await sb().from('reshoots').select('site_id').eq('id', id).maybeSingle();
        if (!r0) throw new Error('That re-shoot request is no longer there.');
        await assertSiteAccess(r0.site_id, session);
        const { error } = await sb().from('reshoots').update({ done_by: session.name, done_at: nowMs() }).eq('id', id);
        if (error) throw new Error(error.message);
        return json({ ok: true }, 200, freshCookie);
      }
      case 'photoCheck': {
        // Quick AI look at a just-uploaded photo: wrong device for this folder, blurred or too dark?
        const img = String(payload.image || '');
        const m = img.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
        if (!m || img.length > 1_500_000) throw new Error('Bad image');
        const folder = String(payload.folder || '').slice(0, 100);
        const o = await geminiJson([{ text: `A field engineer at an Indian fuel retail outlet (petrol pump) uploaded this photo into the PPT folder "${folder}".
Is it the right kind of photo for that folder, and usable (not blurred, not too dark, subject visible)? Be lenient: only flag clear problems.
Also read any retail outlet code printed or written in the photo (3 letters + 3-4 digits, e.g. JHF100), else "".
Reply ONLY with JSON: {"ok": true|false, "issue": "<if not ok: max 12 words, what is wrong>", "shows": "<max 6 words: what the photo shows>", "ro": "<code or empty>"}` }, { inline_data: { mime_type: m[1], data: m[2] } }]);
        return json({ ok: true, good: o.ok !== false, issue: String(o.issue || '').slice(0, 120), shows: String(o.shows || '').slice(0, 60), ro: (String(o.ro || '').toUpperCase().match(/[A-Z]{3}\d{3,4}/) || [''])[0] }, 200, freshCookie);
      }
      case 'transcribe': {
        // Voice caption: speech in English / Hindi / Odia / Bengali → short caption text
        const audio = String(payload.audio || ''), mime = String(payload.mime || 'audio/webm').split(';')[0];
        if (!audio || audio.length > 3_000_000 || !/^audio\/[\w.+-]+$/.test(mime)) throw new Error('Recording too long or not audio');
        const lang = ({ en: 'English', hi: 'Hindi (Devanagari script)', or: 'Odia (Odia script)', bn: 'Bengali (Bengali script)', tr: 'English (translate whatever language is spoken)' } as any)[String(payload.lang)] || 'the spoken language, in its own script';
        const o = await geminiJson([{ text: `Transcribe this short voice note from a field engineer. It is a photo caption for a site PPT (e.g. "TANK 1 (HSD)", "DU 2 nozzle", "CCTV camera 3"). Write it in ${lang}. Keep device names, numbers and codes as spoken. No extra words.
Reply ONLY with JSON: {"text": "<caption, max 120 characters>"}` }, { inline_data: { mime_type: mime, data: audio } }]);
        return json({ ok: true, text: String(o.text || '').trim().slice(0, 120) }, 200, freshCookie);
      }
      case 'readSerial': {
        // Read device name / make / model / serial from a label photo and copy it into the clearance + material sheets.
        const img = String(payload.image || '');
        const m = img.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
        if (!m || img.length > 2_500_000) throw new Error('Bad image');
        const siteId = String(payload.siteId || '');
        await assertSiteAccess(siteId, session);
        const { data: st } = await sb().from(T('sites')).select('code').eq('id', siteId).maybeSingle();
        const ro = String(st?.code || '').toUpperCase();
        const folder = String(payload.folder || '').slice(0, 100);
        const o = await geminiJson([{ text: `This photo was taken at an Indian fuel retail outlet, in the folder "${folder}". Read the equipment label / name plate.
Reply ONLY with JSON: {"device": "<what it is, e.g. ATG Probe, Tank Sump Sensor, NVR, Router, max 5 words>", "make": "<maker or empty>", "model": "<model number or empty>", "serial": "<serial number exactly as printed, or empty if not readable>"}` }, { inline_data: { mime_type: m[1], data: m[2] } }]);
        const r = { device: String(o.device || folder).trim().slice(0, 60), make: String(o.make || '').trim().slice(0, 60), model: String(o.model || '').trim().slice(0, 60), serial: String(o.serial || '').replace(/\s+/g, '').slice(0, 60) };
        const saved: string[] = [];
        if (r.serial && ro) {
          if (/^[0-9a-f-]{36}$/.test(String(payload.photoId || ''))) await sb().from(T('photos')).update({ serial: r }).eq('id', String(payload.photoId));
          // clearance: append "DEVICE | SERIAL" to the device table if that serial is not there yet
          const { data: c } = await sb().from('clr_sites').select('data').eq('ro', ro).maybeSingle();
          if (c?.data) {
            const d = c.data as any; d.notes = d.notes || {};
            const cur = String(d.devices || d.notes.devices || '');
            if (!cur.toUpperCase().includes(r.serial.toUpperCase())) {
              const line = r.device.toUpperCase() + ' | ' + r.serial;
              if (d.devices !== undefined || !d.notes.devices) d.devices = (cur ? cur.replace(/\s+$/, '') + '\n' : '') + line; else d.notes.devices = cur + '\n' + line;
              await sb().from('clr_sites').update({ data: d, updated_by: session.name, updated_at: Date.now() }).eq('ro', ro);
              saved.push('clearance');
            } else saved.push('clearance (already there)');
          }
          // material: fill the first empty serial of a matching unit (same model, or same device name)
          const { data: mt } = await sb().from('mat_sites').select('data').eq('ro', ro).maybeSingle();
          if (mt?.data && Array.isArray((mt.data as any).items)) {
            const d = mt.data as any, U = (x: any) => String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
            const all = d.items.flatMap((i: any) => (Array.isArray(i.units) ? i.units : []));
            if (all.some((u: any) => U(u.serial) === U(r.serial))) saved.push('material (already there)');
            else {
              const hit = all.find((u: any) => !u.serial && r.model && U(u.model) === U(r.model))
                || all.find((u: any) => !u.serial && U(u.dev) && (U(u.dev).includes(U(r.device)) || U(r.device).includes(U(u.dev))));
              if (hit) { hit.serial = r.serial; if (!hit.make && r.make) hit.make = r.make; await sb().from('mat_sites').update({ data: d, updated_by: session.name, updated_at: Date.now() }).eq('ro', ro); saved.push('material'); }
            }
          }
        }
        return json({ ok: true, ...r, ro, saved }, 200, freshCookie);
      }
      case 'comments': {
        // site chat: the PPT team and engineers talk about a site / folder (reshoots, questions)
        const siteId = String(payload.siteId || '');
        await assertSiteAccess(siteId, session);
        const { data, error } = await sb().from('site_comments').select('id,folder_id,by_name,role,body,photo_id,at').eq('scope', isProjects() ? 'prj' : 'nro').eq('site_id', siteId).order('at', { ascending: true }).limit(500);
        if (error) throw new Error(error.message);
        return json({ ok: true, comments: data || [] }, 200, freshCookie);
      }
      case 'comment': {
        if (session.role === 'viewer') return json({ ok: false, error: 'View-only logins cannot write in the chat.' }, 403);
        const siteId = String(payload.siteId || ''), text = String(payload.text || '').trim().slice(0, 2000);
        await assertSiteAccess(siteId, session);
        if (!text) throw new Error('Type a message.');
        const row = { scope: isProjects() ? 'prj' : 'nro', site_id: siteId, folder_id: payload.folderId ? String(payload.folderId).slice(0, 80) : null, by_name: session.name, role: session.role, body: text, photo_id: payload.photoId ? String(payload.photoId).slice(0, 80) : null, at: nowMs() };
        const { error } = await sb().from('site_comments').insert(row);
        if (error) throw new Error(error.message);
        return json({ ok: true, comment: row }, 200, freshCookie);
      }
      case 'commentFeed': {
        // newest chat messages on the sites this login can see (for the 🔔 badge)
        const since = Number(payload.since) || 0;
        const { data } = await sb().from('site_comments').select('site_id,by_name,body,at').eq('scope', isProjects() ? 'prj' : 'nro').gt('at', since).order('at', { ascending: false }).limit(50);
        const { data: st } = await sb().from(T('sites')).select('id,engineers');
        const open = new Set((st || []).filter((r: any) => siteOpenTo(r.engineers, session)).map((r: any) => String(r.id)));
        return json({ ok: true, feed: (data || []).filter((c: any) => open.has(String(c.site_id)) && c.by_name !== session.name) }, 200, freshCookie);
      }
      case 'siteAsk': {
        // AI chat about one site: answers only from this site's folders, photos, serials, clearance, material and IP scheme
        const siteId = String(payload.siteId || ''), q = String(payload.q || '').trim().slice(0, 400);
        await assertSiteAccess(siteId, session);
        if (!q) throw new Error('Type a question.');
        const { data: st } = await sb().from(T('sites')).select('*').eq('id', siteId).maybeSingle();
        if (!st) throw new Error('Site not found');
        const code = String(st.code || '').toUpperCase();
        const [ph, clr, mat] = await Promise.all([
          allRows(() => sb().from(T('photos')).select('folder_id,file_name,caption,serial,uploaded_by,uploaded_at').eq('site_id', siteId).order('uploaded_at', { ascending: true }).order('id', { ascending: true })),
          sb().from('clr_sites').select('data').eq('ro', code).maybeSingle(),
          sb().from('mat_sites').select('data').eq('ro', code).maybeSingle(),
        ]);
        const folders = (Array.isArray(st.subfolders) ? st.subfolders : []).map((f: any) => ({ id: String(f.id || f), name: String(f.name || f) })).filter((f: any) => !f.name.startsWith('~NR~'));
        const byF: Record<string, any[]> = {};
        for (const p of ph.data || []) (byF[p.folder_id] = byF[p.folder_id] || []).push(p);
        const d = (t: number) => (t ? new Date(Number(t) + 5.5 * 3600000).toISOString().slice(0, 16).replace('T', ' ') : '');
        const facts = {
          site: { code, name: st.name, state: st.state, address: st.address, latlong: st.latlong, engineers: st.engineers, pptMade: d(st.ppt_created_at || st.ppt_updated_at) || 'no' },
          folders: folders.map((f: any) => ({ name: f.name, photos: (byF[f.id] || []).length, last: d(Math.max(0, ...(byF[f.id] || []).map((p: any) => Number(p.uploaded_at) || 0))), by: [...new Set((byF[f.id] || []).map((p: any) => p.uploaded_by))].join(', '),
            captions: (byF[f.id] || []).map((p: any) => p.caption).filter(Boolean).slice(0, 5), serials: (byF[f.id] || []).map((p: any) => p.serial).filter(Boolean).slice(0, 10) })),
          ipScheme: (st.ip_scheme?.rows || []).filter((r: any) => r.ip).map((r: any) => r.name + ' ' + r.ip),
          clearance: clr.data?.data ? { sent: Object.keys(clr.data.data.sent || {}), devices: clr.data.data.devices || '', details: String(clr.data.data.details || '').slice(0, 1500) } : 'no clearance folder',
          material: mat.data?.data ? (mat.data.data.items || []).slice(0, 200).map((i: any) => [i.desc, 'req ' + i.req, 'act ' + (i.act ?? ''), i.serial || '', i.ip || ''].join(' | ')) : 'no material sheet',
        };
        const o = await geminiJson([{ text: `You help the team of a fuel retail outlet (petrol pump) installation project in India. Answer the question about ONE site using ONLY these facts (JSON). If the facts do not contain the answer, say so. Be short and exact (max 5 sentences, or a short list).
FACTS: ${JSON.stringify(facts).slice(0, 60000)}
QUESTION: "${q.replace(/"/g, "'")}"
Reply ONLY with JSON: {"answer":"<answer>"}` }]);
        return json({ ok: true, answer: String(o.answer || 'No answer.') }, 200, freshCookie);
      }
      case 'twoStep': {
        // switch the two-step login on / off for the signed-in PPT team member
        if (!isPpt && session.role !== 'viewer') return pptOnly('use two-step login');
        const u = await findPptUser(session.name);
        if (!u) throw new Error('Login not found');
        const op = String(payload.op || 'status');
        if (op === 'status') return json({ ok: true, on: !!u.totp_secret }, 200, freshCookie);
        if (op === 'start') {
          const secret = newSecret();
          await sb().from('app_users').update({ totp_pending: secret }).eq('id', u.id);
          return json({ ok: true, secret, uri: otpUri(secret, u.login_id) }, 200, freshCookie);
        }
        if (op === 'confirm') {
          if (!checkCode(u.totp_pending, payload.code)) throw new Error('That code is not right. Type the current 6-digit code shown in the app.');
          await sb().from('app_users').update({ totp_secret: u.totp_pending, totp_pending: null }).eq('id', u.id);
          await logAccess(req, u.login_id, session.role, 'user', 'Two-step login switched on');
          return json({ ok: true, on: true }, 200, freshCookie);
        }
        if (op === 'off') {
          if (!checkCode(u.totp_secret, payload.code)) throw new Error('That code is not right.');
          await sb().from('app_users').update({ totp_secret: null, totp_pending: null }).eq('id', u.id);
          await logAccess(req, u.login_id, session.role, 'user', 'Two-step login switched off');
          return json({ ok: true, on: false }, 200, freshCookie);
        }
        throw new Error('Unknown option');
      }
      case 'pptVersionUrl': {
        // every generated PPT is kept (bucket ppt-versions/<siteId>/<time>__<who>.pptx) so older ones can be opened again
        if (!isPpt) return pptOnly('save a PPT version');
        const siteId = String(payload.siteId || '').replace(/[^\w-]/g, '');
        if (!siteId) throw new Error('Site is required');
        const who = String(session.name || 'user').replace(/[^\w ]/g, '').trim().slice(0, 40).replace(/ /g, '_') || 'user';
        const ext = String(payload.ext || 'pptx') === 'pdf' ? 'pdf' : 'pptx';
        const path = `${siteId}/${Date.now()}__${who}.${ext}`;
        const { data, error } = await sb().storage.from('ppt-versions').createSignedUploadUrl(path);
        if (error || !data) throw new Error(error?.message || 'Could not save the version');
        return json({ ok: true, path, url: data.signedUrl }, 200, freshCookie);
      }
      case 'pptVersions': {
        if (!isPpt && session.role !== 'viewer') return pptOnly('see PPT versions');
        const siteId = String(payload.siteId || '').replace(/[^\w-]/g, '');
        if (!siteId) throw new Error('Site is required');
        const { data, error } = await sb().storage.from('ppt-versions').list(siteId, { limit: 100, sortBy: { column: 'name', order: 'desc' } });
        if (error) throw new Error(error.message);
        const files = (data || []).filter((f) => /\.(pptx|pdf)$/.test(f.name));
        const signed = files.length ? (await sb().storage.from('ppt-versions').createSignedUrls(files.map((f) => siteId + '/' + f.name), 3600)).data || [] : [];
        const byPath = new Map(signed.map((x: any) => [x.path, x.signedUrl]));
        const versions = files.map((f) => {
          const [t, w] = f.name.replace(/\.(pptx|pdf)$/, '').split('__');
          return { at: Number(t) || 0, by: String(w || '').replace(/_/g, ' '), size: Number((f.metadata as any)?.size) || 0, kind: f.name.endsWith('.pdf') ? 'pdf' : 'pptx', url: byPath.get(siteId + '/' + f.name) || '' };
        });
        return json({ ok: true, versions }, 200, freshCookie);
      }
      case 'checkIn':
      case 'checkOut': {
        const siteId = String(payload.siteId || '');
        await assertSiteAccess(siteId, session);
        const num = (v: any) => (Number.isFinite(Number(v)) ? Number(v) : null);
        const lat = num(payload.lat), lng = num(payload.lng), dist = num(payload.dist) === null ? null : Math.round(Number(payload.dist));
        const scope = isProjects() ? 'prj' : 'nro';
        const open = await sb().from('site_visits').select('id').eq('scope', scope).eq('site_id', siteId).eq('user_name', session.name).is('out_at', null).order('in_at', { ascending: false }).limit(1);
        if (action === 'checkIn') {
          if (open.data && open.data[0]) throw new Error('You are already checked in at this site.');
          const { error } = await sb().from('site_visits').insert({ scope, site_id: siteId, user_name: session.name, in_at: Date.now(), in_lat: lat, in_lng: lng, in_dist: dist });
          if (error) throw new Error(error.message);
        } else {
          if (!open.data || !open.data[0]) throw new Error('You are not checked in at this site.');
          const { error } = await sb().from('site_visits').update({ out_at: Date.now(), out_lat: lat, out_lng: lng, out_dist: dist }).eq('id', open.data[0].id);
          if (error) throw new Error(error.message);
        }
        await logAccess(req, session.name, session.role, action, siteId);
      }
      // falls through: return the updated visit list
      case 'visits': {
        const siteId = String(payload.siteId || '');
        await assertSiteAccess(siteId, session);
        const { data } = await sb().from('site_visits').select('*').eq('scope', isProjects() ? 'prj' : 'nro').eq('site_id', siteId).order('in_at', { ascending: false }).limit(20);
        return json({ ok: true, me: session.name, visits: (data || []).map((v: any) => ({ id: v.id, by: v.user_name, in: Number(v.in_at), out: v.out_at ? Number(v.out_at) : 0, inDist: v.in_dist, outDist: v.out_dist })) }, 200, freshCookie);
      }
      case 'i18n':
        return json(await i18n(payload, true), 200, freshCookie);
      case 'upload': {
        const out = await upload(payload, session);
        if ((out as any)?.photo?.id && payload.geo) (out as any).geoDist = await saveGeo(isProjects(), (out as any).photo.id, String(payload.siteId || ''), payload.geo, session.name);
        await touchUser(session.name, session.role);
        return json(out, 200, freshCookie);
      }
      case 'deletePhoto': {
        await assertPhotoAccess(String(payload.id), session);
        const { data: was } = await sb().from(T('photos')).select('site_id,file_name,uploaded_by,uploaded_at').eq('id', String(payload.id)).maybeSingle();
        // deleting is always a manual choice: admins delete any photo, an engineer deletes only photos they uploaded themselves
        if (!isPpt && !(was && String(was.uploaded_by || '').toLowerCase() === String(session.name || '').toLowerCase())) return pptOnly('delete photos taken by someone else');
        const out = await deletePhoto(payload);
        if (was) await audit(isProjects() ? 'prj' : 'nro', was.site_id, 'deletePhoto', `Deleted photo ${was.file_name}`, session.name);
        return json(out, 200, freshCookie);
      }
      case 'siteTimeline': {
        const siteId = String(payload.siteId || '');
        await assertSiteAccess(siteId, session);
        return json({ ok: true, events: await timeline(isProjects() ? 'prj' : 'nro', siteId) }, 200, freshCookie);
      }
      case 'samplePhoto': {
        const siteId = String(payload.siteId || '');
        await assertSiteAccess(siteId, session);
        return json({ ok: true, sample: await samplePhoto(isProjects() ? 'prj' : 'nro', siteId, String(payload.folder || '').slice(0, 120)).catch(() => null) }, 200, freshCookie);
      }
      case 'myPlan': {
        const who = isPpt && payload.name ? String(payload.name) : session.name;
        const m = await plans(who);
        return json({ ok: true, name: who, sites: [...m.values()][0] || [] }, 200, freshCookie);
      }
      case 'getPhoto':
        return json(await getPhoto(payload), 200, freshCookie);
      case 'photoUrls':
        return json(await photoUrls(payload), 200, freshCookie);
      case 'pptGenerated': {
        if (!isPpt) return pptOnly('generate the PPT');
        const out = await pptGenerated(payload, session);
        await touchUser(session.name, session.role);
        await logAccess(req, session.name, session.role, 'ppt', 'Generated the PPT for ' + out.label);
        return json({ ok: true, meta: out.meta }, 200, freshCookie);
      }
      case 'pending': {
        // pending PPT slides / serial numbers / clearances of one site (or all sites with all:true, optionally as Excel)
        if (isProjects()) return json({ ok: true, sites: [] }, 200, freshCookie);
        if (payload.siteId) await assertSiteAccess(String(payload.siteId), session);
        const list = await pendingFor(payload.all ? undefined : [String(payload.siteId || '')]);
        if (payload.xlsx) return json({ ok: true, file: await pendingXlsx(list), count: list.length }, 200, freshCookie);
        return json({ ok: true, sites: list, gateFrom: GATE_FROM }, 200, freshCookie);
      }
      case 'pptFailed': {
        // the browser reports a PPT that could not be built (error or no progress for minutes), so the cause can be seen later
        const siteId = String(payload.siteId || '');
        let ro = '', site = '';
        try { const { data } = await sb().from(T('sites')).select('code,name').eq('id', siteId).maybeSingle(); if (data) { ro = String(data.code || ''); site = String(data.name || ''); } } catch { /* ignore */ }
        const kind = String(payload.kind || 'error').slice(0, 20);
        const detail = JSON.stringify({ kind, error: String(payload.error || '').slice(0, 700), step: String(payload.step || '').slice(0, 200), secs: Number(payload.secs) || 0, photos: Number(payload.photos) || 0, mem: payload.mem ?? null, browser: String(payload.ua || '').slice(0, 220) }).slice(0, 1900);
        try {
          await sb().from('activity_log').insert({ at: nowMs(), name: String(session.name || '').slice(0, 80), role: session.role, tool: isProjects() ? 'projects' : 'nro', action: 'pptFailed', label: kind === 'stalled' ? 'PPT stopped (no progress)' : 'PPT failed', ro: ro.slice(0, 30), site: site.slice(0, 120), detail, ip: '', device: String(payload.ua || '').slice(0, 120) });
        } catch { /* the log must never stop the user's work */ }
        console.error('[app] ppt failed', ro, detail);
        return json({ ok: true }, 200, freshCookie);
      }
      case 'history':
        if (!isPpt) return pptOnly('see the access history');
        return json(await history(Number(payload.limit) || 500), 200, freshCookie);
      case 'createUser': {
        if (!isPpt || !canCreateUsers(session)) {
          return json({ ok: false, error: 'Only Raju Bose, Avinash, Mahadev, Mahesh Kshirsagar or Gaurao Thombre can create a login.' }, 403);
        }
        // Avinash / Mahadev create engineer logins (upload photos and files); only the owner can make PPT team or view-only logins
        const out = await createUser(session.owner ? payload : { ...payload, engineer: true, viewer: false });
        await logAccess(req, session.name, session.role, 'user', 'Created the ' + (out.engineer ? 'engineer' : out.viewer ? 'view-only' : 'PPT team') + ' login ' + out.login);
        return json({ ok: true, login: out.login, password: out.password }, 200, freshCookie);
      }
      case 'setUserActive': {
        if (!isPpt || !session.owner) {
          return json({ ok: false, error: 'Only Raju Bose can switch a login on or off.' }, 403);
        }
        const out = await setUserActive(payload, session);
        await logAccess(req, session.name, session.role, 'user', (out.active ? 'Switched on' : 'Switched off') + ' the login ' + out.login);
        return json({ ok: true }, 200, freshCookie);
      }
      case 'setContact': {
        // e-mail / WhatsApp for login codes: the owner for anyone, everyone else for themselves
        const who = isPpt && session.owner && payload.login ? String(payload.login) : session.name;
        if (!isPpt && session.role !== 'viewer') return pptOnly('save a login e-mail');
        const out = await setContact(who, payload.email, payload.phone);
        await logAccess(req, session.name, session.role, 'user', 'Saved login e-mail / WhatsApp for ' + who);
        return json({ ok: true, ...out }, 200, freshCookie);
      }
      case 'myContact': {
        const { data } = await sb().from('app_users').select('email,phone').eq('login_id', session.name).maybeSingle();
        return json({ ok: true, email: data?.email || '', phone: data?.phone || '' }, 200, freshCookie);
      }
      case 'changePassword': {
        if (!isPpt && session.role !== 'viewer') return pptOnly('change a password');
        await changePassword(payload, session);
        await logAccess(req, session.name, session.role, 'password', 'Changed own password');
        return json({ ok: true }, 200, freshCookie);
      }
      case 'resetPassword': {
        if (!isPpt || !session.owner) {
          return json({ ok: false, error: 'Only Raju Bose can reset a password.' }, 403);
        }
        const out = await resetPassword(payload);
        await logAccess(req, session.name, session.role, 'password', 'Reset the password of ' + out.login);
        return json({ ok: true, login: out.login, password: out.password }, 200, freshCookie);
      }
      default:
        return json({ ok: false, error: 'Unknown action: ' + action }, 400);
    }
  } catch (e: any) {
    return json({ ok: false, error: e?.message || 'Something went wrong' }, 500);
  }
}

// Hindi interface: translations of the app's own UI strings, cached in ui_i18n for everybody.
// Missing ones are translated once with Gemini (signed-in users only; the sign-in screen only reads the cache).
async function i18n(payload: any, allowAI: boolean) {
  const lang = String(payload.lang || '') === 'hi' ? 'hi' : '';
  if (!lang) throw new Error('Unknown language');
  const want: string[] = (Array.isArray(payload.texts) ? payload.texts : []).map((t: any) => String(t).slice(0, 300)).filter(Boolean).slice(0, 3000);
  const map: Record<string, string> = {};
  for (let i = 0; i < want.length; i += 500) {
    const { data } = await sb().from('ui_i18n').select('src,txt').eq('lang', lang).in('src', want.slice(i, i + 500));
    for (const r of data || []) map[r.src] = r.txt;
  }
  const miss = allowAI ? want.filter((t) => !(t in map)).slice(0, 40) : [];
  if (miss.length) {
    try {
      const o = await geminiJson([{ text: `Translate these user-interface texts of a photo-upload app for field engineers at petrol pumps into simple, everyday Hindi (Devanagari) that a site worker understands easily. Write place names, site names and person names in Devanagari script (transliterate, e.g. "Gissaigaon" -> "गिस्सैगांव", "NVR Rack" -> "NVR रैक"). Translate folder and subfolder names too. Keep emojis, site codes like "ASF034", "PPT", "ATG", "CCTV", "NVR", "DU", "RO", "GPS", "Excel", "PDF" and brand names as they are. Keep every {n} placeholder exactly as {n} (it stands for a number) and keep their count. Keep it short like app buttons.
Reply ONLY with JSON: {"t": [<translations, same order and count>]}
TEXTS: ${JSON.stringify(miss)}` }]);
      const t = Array.isArray(o.t) ? o.t : [];
      if (t.length === miss.length) {
        const rows = miss.map((src, i) => {
          let txt = String(t[i] || src).slice(0, 400);
          if ((src.match(/\{n\}/g) || []).length !== (txt.match(/\{n\}/g) || []).length) txt = src; // placeholder lost: keep English
          return { lang, src, txt };
        });
        await sb().from('ui_i18n').upsert(rows, { onConflict: 'lang,src' });
        for (const r of rows) map[r.src] = r.txt;
      }
    } catch (e) { /* try again next time */ }
  }
  return { ok: true, map, more: want.some((t) => !(t in map)), ai: allowAI };
}

/** Every row of a query: the database returns at most 1000 rows per request, so read page by page.
 *  (Reading only the first 1000 made the newest photos vanish from the folders after a refresh.) */
async function allRows(make: () => any, page = 1000): Promise<{ data: any[]; error: any }> {
  const out: any[] = [];
  for (let from = 0; from < 200000; from += page) {
    const { data, error } = await make().range(from, from + page - 1);
    if (error) return { data: out, error };
    out.push(...(data || []));
    if (!data || data.length < page) break;
  }
  return { data: out, error: null };
}

async function list(payload: any, session: any) {
  const s = sb();
  const [siteRes, photoRes] = await Promise.all([
    allRows(() => s.from(T('sites')).select('*').order('created_at', { ascending: true }).order('id', { ascending: true })),
    allRows(() => s.from(T('photos')).select('*').order('uploaded_at', { ascending: true }).order('id', { ascending: true })),
  ]);
  if (photoRes.error) throw new Error(photoRes.error.message);
  if (siteRes.error) throw new Error(siteRes.error.message);
  // engineers only see the sites assigned to them (and sites with nobody assigned yet)
  const sites = (siteRes.data || []).filter((r: any) => siteOpenTo(r.engineers, session)).map(mapSite);
  const ids = new Set(sites.map((x: any) => x.id));
  const photos = (photoRes.data || []).filter((r: any) => ids.has(r.site_id)).map(mapPhoto);
  const ver = version(sites, photos);
  const since = payload && payload.since ? String(payload.since) : '';
  const who = { role: session.role === 'ppt' ? 'admin' : session.role === 'viewer' ? 'viewer' : 'user', viewOnly: session.role === 'viewer', owner: !!session.owner, creator: canCreateUsers(session), me: session.name };
  if (since && since === ver) {
    return { ok: true, ver, same: true, sites: [], photos: [], reshoots: await openReshoots(ids), ...who };
  }
  return { ok: true, ver, same: false, sites, photos, reshoots: await openReshoots(ids), ...who };
}

async function createSite(payload: any) {
  const site = payload.site || payload;
  const code = String(site.code || '').trim();
  if (!code) throw new Error('Site code is required');
  const row = {
    code,
    name: String(site.name || code),
    state: String(site.state || ''),
    region: String(site.region || 'east'),
    address: String(site.address || ''),
    latlong: String(site.latlong || ''),
    layout: String(site.layout || ''),
    subfolders: Array.isArray(site.subfolders) ? site.subfolders : [],
    created_at: nowMs(),
    updated_at: nowMs(),
  };
  const { data, error } = await sb().from(T('sites')).insert(row).select().single();
  if (error) throw new Error(error.message);
  return { ok: true, site: mapSite(data) };
}

function cleanDate(v: unknown): string {
  const s = String(v || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z')) ? s : '';
}

async function updateSite(payload: any) {
  const site = payload.site || {};
  const patch: any = { updated_at: nowMs() };
  const fields = ['name', 'state', 'region', 'address', 'latlong', 'layout'];
  for (const key of fields) {
    if (site[key] !== undefined) patch[key] = String(site[key]);
  }
  if (site.dprStart !== undefined) patch.dpr_start = cleanDate(site.dprStart);
  if (Array.isArray(site.subfolders)) patch.subfolders = site.subfolders;
  // RO code change: must be unique; records kept by RO code elsewhere move with it
  let oldCode = '', newCode = '';
  if (site.code !== undefined) {
    newCode = String(site.code).trim().toUpperCase().replace(/\s+/g, '');
    if (!/^[A-Z0-9][A-Z0-9_-]{1,29}$/.test(newCode)) throw new Error('RO code: letters and numbers only.');
    const { data: cur } = await sb().from(T('sites')).select('code').eq('id', String(payload.id)).maybeSingle();
    oldCode = String(cur?.code || '');
    if (newCode !== oldCode) {
      const { data: clash } = await sb().from(T('sites')).select('id').ilike('code', newCode).neq('id', String(payload.id)).limit(1);
      if (clash && clash.length) throw new Error('RO code ' + newCode + ' is already used by another site folder.');
      patch.code = newCode;
    }
  }
  const { error } = await sb().from(T('sites')).update(patch).eq('id', String(payload.id));
  if (error) throw new Error(error.message);
  if (patch.code && oldCode) {
    for (const [t, c] of [['clr_sites', 'ro'], ['mat_sites', 'ro'], ['mat_videos', 'ro'], ['reco_sheets', 'ro'], ['site_signoffs', 'code'], ['client_feedback', 'code']]) {
      try { await sb().from(t).update({ [c]: newCode }).eq(c, oldCode); } catch { /* best effort */ }
    }
    try {
      const st = sb().storage.from('clearance');
      const { data: files } = await st.list(oldCode, { limit: 1000 });
      for (const f of files || []) {
        const { data: sub } = await st.list(`${oldCode}/${f.name}`, { limit: 1000 });
        for (const x of sub || []) await st.move(`${oldCode}/${f.name}/${x.name}`, `${newCode}/${f.name}/${x.name}`);
      }
    } catch { /* best effort */ }
  }
  return { ok: true };
}

async function setCaption(payload: any) {
  const { error } = await sb()
    .from(T('photos'))
    .update({ caption: String(payload.caption || '') })
    .eq('id', String(payload.id));
  if (error) throw new Error(error.message);
  return { ok: true };
}

async function setSubfolders(payload: any, isPpt: boolean, session?: any) {
  const next = Array.isArray(payload.subfolders) ? payload.subfolders : [];
  if (isPpt) {
    // PPT team may add or rename subfolders and delete photos, but only an Admin may delete a subfolder itself
    const { data } = await sb().from(T('sites')).select('subfolders').eq('id', String(payload.id)).maybeSingle();
    const cur: any[] = (data && data.subfolders) || [];
    const isMark = (f: any) => String((f && f.name) || '').startsWith('~NR~');
    const removed = cur.filter((f: any) => f && !isMark(f) && !next.some((n: any) => n && n.id === f.id));
    if (removed.length) {
      const { data: me } = await sb().from('app_users').select('is_owner,active').eq('login_id', String((session && session.name) || '')).maybeSingle();
      if (!(me && (me as any).is_owner && (me as any).active !== false)) throw new Error('Only an Admin (Raju Bose, Vinay Limaye, Avinash) can delete a subfolder. You can delete the photos inside it.');
    }
  }
  if (!isPpt) {
    // photo-upload logins may only add the missing PPT subfolders, never remove or rename one
    const { data } = await sb().from(T('sites')).select('subfolders').eq('id', String(payload.id)).maybeSingle();
    const cur: any[] = (data && data.subfolders) || [];
    const kept = cur.every((f: any) => next.some((n: any) => n && n.id === f.id && n.name === f.name));
    if (!kept) throw new Error('Only the PPT team can remove or rename subfolders.');
  }
  const { error } = await sb()
    .from(T('sites'))
    .update({ subfolders: next, updated_at: nowMs() })
    .eq('id', String(payload.id));
  if (error) throw new Error(error.message);
  return { ok: true };
}

async function deleteSite(payload: any) {
  const id = String(payload.id);
  const { data: site } = await sb().from(T('sites')).select('code, name').eq('id', id).maybeSingle();
  const { data: photos } = await sb().from(T('photos')).select('file_id').eq('site_id', id);
  const paths = (photos || []).map((p: any) => p.file_id).filter(Boolean);
  if (paths.length) await sb().storage.from(B()).remove(paths);
  const { error } = await sb().from(T('sites')).delete().eq('id', id);
  if (error) throw new Error(error.message);
  return { ok: true, label: site ? (site.code + ' ' + site.name).trim() : id };
}

async function upload(payload: any, session: any) {
  const siteId = String(payload.siteId || '');
  const folderId = String(payload.folderId || '');
  const fileName = String(payload.fileName || 'photo.jpg');
  const mime = String(payload.type || 'image/jpeg');
  if (!siteId || !folderId) throw new Error('Site and folder are required');
  await assertSiteAccess(siteId, session);
  await assertPhotoGate(siteId);
  const buf = Buffer.from(String(payload.data || ''), 'base64');
  if (buf.length > MAX_UPLOAD) throw new Error('That file is too large. The limit is 20 MB.');
  const path = storagePath(siteId, folderId, fileName);
  const up = await sb().storage.from(B()).upload(path, buf, { contentType: mime, upsert: true });
  if (up.error) throw new Error(up.error.message);
  return recordPhoto(siteId, folderId, path, fileName, mime, buf.length, session, payload.phash);
}

function storagePath(siteId: string, folderId: string, fileName: string) {
  const safe = fileName.replace(/[^A-Za-z0-9._-]/g, '_');
  return siteId + '/' + folderId + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '-' + safe;
}

async function recordPhoto(siteId: string, folderId: string, path: string, fileName: string, mime: string, size: number, session: any, phashIn?: any) {
  const phash = /^[0-9a-f]{16}$/.test(String(phashIn || '')) ? String(phashIn) : null;
  const dup = phash ? await findDuplicate(phash, siteId, folderId) : null;
  const row: any = {
    phash,
    site_id: siteId,
    folder_id: folderId,
    file_id: path,
    file_name: fileName,
    mime,
    size_bytes: size,
    uploaded_at: nowMs(),
    uploaded_by: String(session.name || 'Admin'),
    caption: '',
  };
  const { data, error } = await sb().from(T('photos')).insert(row).select().single();
  if (error) throw new Error(error.message);
  // a new photo in a folder with an open re-shoot request closes that request
  const { data: closed } = await sb().from('reshoots').update({ done_by: String(session.name || ''), done_at: nowMs() }).eq('scope', isProjects() ? 'prj' : 'nro').eq('site_id', siteId).eq('folder_id', folderId).is('done_at', null).select('id');
  // an Excel put in any subfolder fills serial no. / IP into the IP scheme and Material Reconciliation (empty boxes only)
  let excel: any = null;
  if (/\.xlsx?$/i.test(fileName)) {
    try {
      const { data: st } = await sb().from(T('sites')).select('code').eq('id', siteId).maybeSingle();
      if (st && (st as any).code) excel = await applySiteExcel(String((st as any).code), String(session.name || 'Admin'));
      console.log('[excel-fetch] upload', (st as any)?.code, JSON.stringify(excel && { ip: excel.ip, mat: excel.mat }));
    } catch (e) { console.error('[excel-fetch] upload failed', e); }
  }
  return { ok: true, photo: mapPhoto(data), dup, reshootDone: (closed || []).length, excel };
}

async function deletePhoto(payload: any) {
  const id = String(payload.id);
  const { data } = await sb().from(T('photos')).select('file_id').eq('id', id).maybeSingle();
  if (data && data.file_id) await sb().storage.from(B()).remove([data.file_id]);
  const { error } = await sb().from(T('photos')).delete().eq('id', id);
  if (error) throw new Error(error.message);
  return { ok: true };
}

/** Short-lived direct links for many files at once, so the browser can fetch them in parallel (ZIP download). */
async function photoUrls(payload: any) {
  const ids = (Array.isArray(payload.fileIds) ? payload.fileIds : [])
    .map((x: any) => String(x || ''))
    .filter(Boolean)
    .slice(0, 1000);
  const urls: Record<string, string> = {};
  if (!ids.length) return { ok: true, urls };
  const { data, error } = await sb().storage.from(B()).createSignedUrls(ids, 3600);
  if (error) throw new Error(error.message);
  for (const d of data || []) if (d.path && d.signedUrl) urls[d.path] = d.signedUrl;
  return { ok: true, urls };
}

async function getPhoto(payload: any) {
  const fileId = String(payload.fileId || '');
  const { data: row } = await sb().from(T('photos')).select('mime').eq('file_id', fileId).maybeSingle();
  const { data, error } = await sb().storage.from(B()).download(fileId);
  if (error || !data) throw new Error('That photo could not be found');
  const buf = Buffer.from(await data.arrayBuffer());
  return {
    ok: true,
    data: buf.toString('base64'),
    type: (row && row.mime) || 'image/jpeg',
  };
}

/**
 * Called each time a PPT team member generates the PPT. Keeps the page-2 history of the site:
 * who created the PPT first, and who generated it last and when.
 */
async function pptGenerated(payload: any, session: any) {
  const id = String(payload.id || '');
  const { data: site, error } = await sb().from(T('sites')).select('*').eq('id', id).maybeSingle();
  if (error || !site) throw new Error('That site could not be found');
  const now = nowMs();
  const patch: any = {
    ppt_updated_by: session.name,
    ppt_updated_at: now,
    updated_at: now,
  };
  if (!site.ppt_created_by) {
    patch.ppt_created_by = session.name;
    patch.ppt_created_at = now;
  }
  const dpr = cleanDate(payload.dprStart);
  if (dpr) patch.dpr_start = dpr;
  const { data: saved, error: e2 } = await sb().from(T('sites')).update(patch).eq('id', id).select().single();
  if (e2) throw new Error(e2.message);
  const m = mapSite(saved);
  if (!site.ppt_created_by) await pushTo({ roles: ['ppt', 'viewer'] }, { title: '✅ Site completed – PPT made', body: (m.code + ' ' + m.name).trim() + ' by ' + session.name, url: (isProjects() ? '/projects.html' : '/platform.html') + '#site=' + encodeURIComponent(m.code), tag: 'done-' + id });
  return {
    label: (m.code + ' ' + m.name).trim(),
    meta: {
      dprStart: m.dprStart,
      pptCreatedBy: m.pptCreatedBy,
      pptCreatedAt: m.pptCreatedAt,
      pptUpdatedBy: m.pptUpdatedBy,
      pptUpdatedAt: m.pptUpdatedAt,
      updatedAt: m.updatedAt,
    },
  };
}

async function createUser(payload: any) {
  const name = String(payload.name || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  if (name.length < 3) throw new Error('Enter the full name for the login (at least 3 letters).');
  if (loginKey(name) === 'admin') throw new Error('“Admin” is the shared photo-upload login. Choose the person’s own name.');
  if (await findPptUser(name)) throw new Error('A login with that name already exists.');
  const engineer = !!payload.engineer;
  const viewer = !engineer && !!payload.viewer;
  if (engineer && (await findEngineer(name))) throw new Error('An engineer login with that name already exists.');
  const password = newPassword();
  const { error } = await sb()
    .from('app_users')
    .upsert(
      { login_id: name, display_name: name, role: engineer ? 'uploader' : viewer ? 'viewer' : 'ppt', ...passFields(password), is_owner: false, active: true, last_seen: 0 },
      { onConflict: 'login_id' },
    );
  if (error) throw new Error(error.message);
  return { login: name, password, viewer, engineer };
}

async function setUserActive(payload: any, session: any) {
  const member = await findPptUser(String(payload.login || ''));
  if (!member) throw new Error('That PPT team login was not found.');
  if (member.login_id === session.name) throw new Error('You cannot switch off your own login.');
  const active = !!payload.active;
  const { error } = await sb().from('app_users').update({ active }).eq('login_id', member.login_id);
  if (error) throw new Error(error.message);
  return { login: member.login_id, active };
}

/**
 * Turn the IP addresses in the access log into an approximate location (city, country).
 * Results are cached in the `login_geo` table so each IP is only looked up once; new IPs are
 * resolved here (bounded per call) through a free geo-IP service. Location from an IP is
 * approximate and can be wrong on mobile networks or VPNs — it is never GPS.
 */
async function locationsFor(ips: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const clean = [...new Set(ips.map((x) => (x || '').trim()).filter(Boolean))];
  if (!clean.length) return out;
  const s = sb();
  const known = await s.from('login_geo').select('ip, city, country').in('ip', clean);
  const have = new Set<string>();
  for (const g of known.data || []) {
    have.add(g.ip);
    out[g.ip] = [g.city, g.country].filter(Boolean).join(', ');
  }
  const missing = clean.filter((ip) => !have.has(ip)).slice(0, 25); // bound the work per page load
  for (const ip of missing) {
    try {
      const r = await fetch(`http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,country,regionName,city,isp,mobile,query`);
      const j: any = await r.json();
      if (j && j.status === 'success') {
        await s.from('login_geo').upsert(
          { ip, city: j.city || null, region: j.regionName || null, country: j.country || null, isp: j.isp || null, mobile: !!j.mobile, resolved_at: new Date().toISOString() },
          { onConflict: 'ip' },
        );
        out[ip] = [j.city, j.country].filter(Boolean).join(', ');
      } else {
        out[ip] = '';
      }
    } catch {
      out[ip] = '';
    }
  }
  return out;
}

async function history(limit = 500) {
  const s = sb();
  const users = await s.from('app_users').select('login_id, role, is_owner, active, last_seen, email, phone').order('last_seen', { ascending: false });
  const log = await s
    .from('access_log')
    .select('login_id, role, action, detail, ip, device, at')
    .order('at', { ascending: false })
    .limit(Math.max(1, Math.min(500, limit)));
  if (log.error) throw new Error(log.error.message);
  const rows = log.data || [];
  let geo: Record<string, string> = {};
  try {
    geo = await locationsFor(rows.map((r: any) => r.ip || ''));
  } catch {
    geo = {}; // location is a nice-to-have; never let it break the history page
  }
  return {
    ok: true,
    users: (users.data || []).map((u: any) => ({
      login: u.login_id,
      role: u.role === 'ppt' ? 'PPT team' : u.role === 'viewer' ? 'View only' : 'Engineer',
      owner: !!u.is_owner,
      active: u.active !== false,
      lastSeen: Number(u.last_seen) || 0,
      email: u.email || '',
      phone: u.phone || '',
    })),
    log: rows.map((r: any) => ({
      login: r.login_id,
      role: r.role === 'ppt' ? 'PPT team' : r.role === 'viewer' ? 'View only' : 'Engineer',
      action: r.action,
      detail: r.detail || '',
      ip: r.ip || '',
      location: geo[(r.ip || '').trim()] || '',
      device: r.device || '',
      at: Number(r.at) || 0,
    })),
  };
}

async function changePassword(payload: any, session: any) {
  const current = String(payload.current || '');
  const next = String(payload.next || '');
  if (next.length < 8) throw new Error('The new password needs at least 8 characters.');
  if (next === adminPassword()) throw new Error('Choose a password different from the shared upload password.');
  const { data: user } = await sb().from('app_users').select('*').eq('login_id', session.name).maybeSingle();
  if (!user || !verifyPassword(current, user.pass_hash)) throw new Error('Your current password is not correct.');
  const { error } = await sb().from('app_users').update(passFields(next)).eq('login_id', session.name);
  if (error) throw new Error(error.message);
}

async function resetPassword(payload: any) {
  const member = await findPptUser(String(payload.login || ''));
  if (!member) throw new Error('That PPT team login was not found.');
  const password = newPassword();
  const { error } = await sb().from('app_users').update(passFields(password)).eq('login_id', member.login_id);
  if (error) throw new Error(error.message);
  return { login: member.login_id, password };
}


/** One Gemini call that answers JSON; tries each available flash model in turn. */
async function geminiJson(parts: any[]): Promise<any> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('AI is not configured (GEMINI_API_KEY missing).');
  let last = '';
  for (const gm of await geminiModels(key)) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${gm.trim()}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ parts }], generationConfig: { temperature: 0, responseMimeType: 'application/json' } }),
        signal: AbortSignal.timeout(25000),
      });
      const t = await r.text();
      if (!r.ok) { last += ' | ' + gm + ': ' + r.status; continue; }
      const txt = (JSON.parse(t)?.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || '').join('');
      const m = txt.match(/\{[\s\S]*\}/);
      return m ? JSON.parse(m[0]) : {};
    } catch (e: any) { last += ' | ' + gm + ': ' + (e?.message || e); }
  }
  console.error('[app] gemini failed', last);
  throw new Error('AI is busy, please try again.');
}


function mapReshoot(r: any) {
  return { id: r.id, siteId: r.site_id, folderId: r.folder_id, photoId: r.photo_id, reason: r.reason, by: r.requested_by, at: Number(r.requested_at) || 0 };
}

/** Open re-shoot requests for the sites this user can see. */
async function openReshoots(ids: Set<string>) {
  const { data } = await sb().from('reshoots').select('*').eq('scope', isProjects() ? 'prj' : 'nro').is('done_at', null).order('requested_at', { ascending: false }).limit(500);
  return (data || []).filter((r: any) => ids.has(r.site_id)).map(mapReshoot);
}

/** Same (or nearly the same) picture already uploaded? 64-bit difference hash, up to 4 bits apart. */
async function findDuplicate(phash: string, siteId: string, folderId: string) {
  const { data } = await allRows(() => sb().from(T('photos')).select('site_id,folder_id,file_name,phash,uploaded_by,uploaded_at').not('phash', 'is', null).order('uploaded_at', { ascending: true }).order('id', { ascending: true }));
  const a = BigInt('0x' + phash);
  let best: any = null, bestD = 99;
  for (const r of data || []) {
    let x = a ^ BigInt('0x' + r.phash), d = 0;
    while (x) { d += Number(x & BigInt(1)); x >>= BigInt(1); }
    if (d < bestD) { bestD = d; best = r; }
  }
  if (!best || bestD > 4) return null;
  const { data: site } = await sb().from(T('sites')).select('code,name,subfolders').eq('id', best.site_id).maybeSingle();
  const fold = ((site && site.subfolders) || []).find((f: any) => (typeof f === 'object' ? f.id : f) === best.folder_id);
  return {
    sameSite: best.site_id === siteId,
    sameFolder: best.site_id === siteId && best.folder_id === folderId,
    site: site ? (site.code + ' ' + site.name).trim() : '',
    folder: fold ? (typeof fold === 'object' ? fold.name : fold) : '',
    fileName: best.file_name,
    by: best.uploaded_by,
    at: Number(best.uploaded_at) || 0,
  };
}
