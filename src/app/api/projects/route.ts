import { withActivity } from '@/lib/activity';
import { NextRequest, NextResponse } from 'next/server';
import { APP_COOKIE, loginKey, nowMs, sb, verifySession } from '@/lib/core';

/**
 * Project types of PPT Projects: the list of types the PPT team added, adding one, and their template files.
 * Sites and photos of PPT Projects go through /api/app with scope "projects" (tables prj_sites / prj_photos,
 * bucket project-photos), so the /projects page is the same app as NRO with its own data.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BUCKET = 'project-photos';
const MAX_UPLOAD = 4 * 1024 * 1024; // Vercel request limit is 4.5 MB; photos are resized in the browser first
const BUILTIN = ['CBG', 'MDU', 'CSTORE', 'CCTV', 'AUG'];

const json = (data: any, status = 200) => NextResponse.json(data, { status });
const str = (v: unknown, max = 200) => String(v == null ? '' : v).trim().slice(0, max);

function mapSite(r: any) {
  return {
    id: r.id,
    project: r.project,
    code: r.code,
    name: r.name || '',
    state: r.state || '',
    region: r.region || 'east',
    address: r.address || '',
    subfolders: Array.isArray(r.subfolders) ? r.subfolders : [],
    createdBy: r.created_by || '',
    createdAt: Number(r.created_at) || 0,
    updatedAt: Number(r.updated_at) || 0,
    pptBy: r.ppt_updated_by || '',
    pptAt: Number(r.ppt_updated_at) || 0,
  };
}
function mapPhoto(r: any) {
  return {
    id: r.id,
    siteId: r.site_id,
    folderId: r.folder_id,
    fileId: r.file_id,
    fileName: r.file_name || '',
    mime: r.mime || '',
    size: Number(r.size_bytes) || 0,
    at: Number(r.uploaded_at) || 0,
    by: r.uploaded_by || '',
  };
}
function mapProject(r: any) {
  return { key: r.key, name: r.name, fileId: r.file_id, rules: Array.isArray(r.rules) ? r.rules : [] };
}

async function log(req: NextRequest, s: any, action: string, detail: string) {
  try {
    await sb()
      .from('access_log')
      .insert({
        login_id: s.name,
        login_key: loginKey(s.name),
        role: s.role,
        action,
        detail: ('[Projects] ' + detail).slice(0, 300),
        ip: (req.headers.get('x-forwarded-for') || '').split(',')[0].trim().slice(0, 60),
        device: '',
        at: nowMs(),
      });
  } catch {
    // the log never stops the action
  }
}

function session(req: NextRequest) {
  return verifySession(req.cookies.get(APP_COOKIE)?.value);
}

export async function GET(req: NextRequest) {
  const s = session(req);
  if (!s) return json({ ok: false, error: 'Please sign in again.' }, 401);
  const f = req.nextUrl.searchParams.get('f') || '';
  if (!f) return json({ ok: false, error: 'Not found' }, 404);
  const { data, error } = await sb().storage.from(BUCKET).createSignedUrl(f, 3600);
  if (error || !data) return json({ ok: false, error: 'That file could not be found' }, 404);
  return NextResponse.redirect(data.signedUrl);
}

export async function POST(req: NextRequest) {
  let b0: any = {};
  try { b0 = JSON.parse((await req.clone().text()) || '{}'); } catch {}
  return withActivity(req, 'prjsetup', b0, () => handle(req));
}

async function handle(req: NextRequest) {
  let body: any = {};
  try {
    body = JSON.parse((await req.text()) || '{}');
  } catch {
    return json({ ok: false, error: 'Bad request' }, 400);
  }
  const s = session(req);
  if (!s) return json({ ok: false, error: 'Please sign in again.' }, 401);
  const isPpt = s.role === 'ppt';
  const pptOnly = (what: string) => json({ ok: false, error: 'Only the PPT team can ' + what + '.' }, 403);
  const db = sb();
  if (s.role === 'viewer' && !['me', 'projects', 'reqs'].includes(String(body.action || ''))) {
    return json({ ok: false, error: 'This login is view only.' }, 403);
  }

  try {
    switch (String(body.action || '')) {
      case 'me':
        return json({ ok: true, user: { name: s.name, ppt: isPpt, viewOnly: s.role === 'viewer', owner: !!s.owner } });

      case 'projects': {
        const { data } = await db.from('projects').select('*').eq('active', true).order('name');
        return json({ ok: true, projects: (data || []).map(mapProject) });
      }

      case 'reqs': {
        const { data } = await db.from('prj_reqs').select('*');
        const reqs: Record<string, any> = {};
        (data || []).forEach((r: any) => (reqs[r.key] = { req: Array.isArray(r.req) ? r.req : [], by: r.updated_by || '', at: Number(r.updated_at) || 0 }));
        return json({ ok: true, reqs });
      }

      case 'saveReq': {
        if (!isPpt) return pptOnly('change a requirement');
        const key = str(body.key, 30);
        if (!/^[A-Z0-9_]+$/.test(key) || key === 'NRO') throw new Error('Unknown project.');
        if (body.reset) {
          await db.from('prj_reqs').delete().eq('key', key);
          await log(req, s, 'requirement_reset', key);
          return json({ ok: true });
        }
        const rows = (Array.isArray(body.req) ? body.req : [])
          .map((r: any) => ({
            slide: Math.max(1, Math.min(200, Math.round(Number(r && r.slide) || 0))),
            name: str(r && r.name, 60).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim(),
            photos: Math.max(1, Math.min(12, Math.round(Number(r && r.photos) || 1))),
          }))
          .filter((r: any) => r.slide >= 1 && r.name.length >= 2)
          .slice(0, 120);
        if (!rows.length) throw new Error('Add at least one requirement row.');
        const { error } = await db
          .from('prj_reqs')
          .upsert({ key, req: rows, updated_by: s.name, updated_at: nowMs() }, { onConflict: 'key' });
        if (error) throw new Error(error.message);
        await log(req, s, 'requirement_saved', key + ' (' + rows.length + ' rows)');
        return json({ ok: true, req: rows });
      }

      case 'saveProject': {
        if (!isPpt) return pptOnly('add a project type');
        const name = str(body.name, 60).replace(/\s+/g, ' ');
        if (name.length < 2) throw new Error('Enter the project name.');
        let key = name.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30);
        if (key === 'CCTV_REFRESH') key = 'CCTV';
        if (!key || key === 'NRO' || (BUILTIN.includes(key) && key !== 'CCTV')) throw new Error('That project name is already used. Choose another name.');
        const buf = Buffer.from(String(body.data || ''), 'base64');
        if (buf.length < 1000) throw new Error('Choose the PPT template file (.pptx).');
        if (buf.length > MAX_UPLOAD) throw new Error('The template is larger than 4 MB after the photos are removed.');
        const rules = (Array.isArray(body.rules) ? body.rules : [])
          .map((r: any) => [str(r && r[0], 300), str(r && r[1], 300)])
          .filter((r: string[]) => r[0].length >= 3)
          .slice(0, 10);
        const path = 'templates/' + key + '-' + Date.now() + '.pptx';
        const up = await db.storage.from(BUCKET).upload(path, buf, {
          contentType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          upsert: true,
        });
        if (up.error) throw new Error(up.error.message);
        const { data, error } = await db
          .from('projects')
          .upsert({ key, name, file_id: path, rules, active: true, created_by: s.name, created_at: nowMs() }, { onConflict: 'key' })
          .select()
          .single();
        if (error) throw new Error(error.message);
        await log(req, s, 'project_added', name);
        return json({ ok: true, project: mapProject(data) });
      }

      default:
        return json({ ok: false, error: 'Unknown action' }, 400);
    }
  } catch (e: any) {
    return json({ ok: false, error: e && e.message ? e.message : String(e) }, 500);
  }
}
