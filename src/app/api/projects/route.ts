import { NextRequest, NextResponse } from 'next/server';
import { APP_COOKIE, loginKey, nowMs, sb, verifySession } from '@/lib/core';

/**
 * PPT Projects (CBG, MDU, C-Store, CCTV Refresh and project types the PPT team adds).
 * Kept apart from NRO: own tables (prj_sites, prj_photos) and own private bucket (project-photos).
 * Signs in with the same login as the NRO platform.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BUCKET = 'project-photos';
const MAX_UPLOAD = 4 * 1024 * 1024; // Vercel request limit is 4.5 MB; photos are resized in the browser first
const BUILTIN = ['CBG', 'MDU', 'CSTORE', 'CCTV'];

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

  try {
    switch (String(body.action || '')) {
      case 'me':
        return json({ ok: true, user: { name: s.name, ppt: isPpt, owner: !!s.owner } });

      case 'list': {
        const sites = await db.from('prj_sites').select('*').order('code');
        if (sites.error) throw new Error(sites.error.message);
        const photos = await db.from('prj_photos').select('*').order('uploaded_at');
        if (photos.error) throw new Error(photos.error.message);
        const projects = await db.from('projects').select('*').eq('active', true).order('name');
        return json({
          ok: true,
          sites: (sites.data || []).map(mapSite),
          photos: (photos.data || []).map(mapPhoto),
          projects: (projects.data || []).map(mapProject),
        });
      }

      case 'createSite': {
        const project = str(body.project, 30);
        const code = str(body.code, 40).toUpperCase().replace(/[^A-Z0-9_-]+/g, '-');
        if (!project || !code) throw new Error('Choose the project and enter the site code.');
        const subs = (Array.isArray(body.subfolders) ? body.subfolders : [])
          .map((f: any) => ({ id: str(f && f.id, 40), name: str(f && f.name, 90) }))
          .filter((f: any) => f.id && f.name)
          .slice(0, 200);
        const row = {
          project,
          code,
          name: str(body.name, 120) || code,
          state: str(body.state, 60),
          region: body.region === 'north' ? 'north' : 'east',
          address: str(body.address, 600),
          subfolders: subs,
          created_by: s.name,
          created_at: nowMs(),
          updated_at: nowMs(),
        };
        const { data, error } = await db.from('prj_sites').insert(row).select().single();
        if (error) throw new Error(error.code === '23505' ? 'Site ' + code + ' already exists in this project.' : error.message);
        await log(req, s, 'site_created', project + ' ' + code + ' ' + row.name);
        return json({ ok: true, site: mapSite(data) });
      }

      case 'updateSite': {
        if (!isPpt) return pptOnly('edit sites');
        const patch: any = { updated_at: nowMs() };
        for (const k of ['name', 'state', 'address']) if (body[k] !== undefined) patch[k] = str(body[k], k === 'address' ? 600 : 120);
        if (body.region !== undefined) patch.region = body.region === 'north' ? 'north' : 'east';
        const { error } = await db.from('prj_sites').update(patch).eq('id', str(body.id, 60));
        if (error) throw new Error(error.message);
        return json({ ok: true });
      }

      case 'deleteSite': {
        if (!isPpt) return pptOnly('delete sites');
        const id = str(body.id, 60);
        const { data: ph } = await db.from('prj_photos').select('file_id').eq('site_id', id);
        const files = (ph || []).map((p: any) => p.file_id);
        for (let i = 0; i < files.length; i += 500) await db.storage.from(BUCKET).remove(files.slice(i, i + 500));
        const { data: site } = await db.from('prj_sites').select('project, code, name').eq('id', id).maybeSingle();
        const { error } = await db.from('prj_sites').delete().eq('id', id);
        if (error) throw new Error(error.message);
        if (site) await log(req, s, 'site_deleted', site.project + ' ' + site.code + ' ' + site.name);
        return json({ ok: true });
      }

      case 'upload': {
        const siteId = str(body.siteId, 60);
        const folderId = str(body.folderId, 40);
        const fileName = str(body.fileName, 160) || 'photo.jpg';
        const mime = str(body.type, 100) || 'image/jpeg';
        if (!siteId || !folderId) throw new Error('Site and folder are required.');
        const { data: site } = await db.from('prj_sites').select('project').eq('id', siteId).maybeSingle();
        if (!site) throw new Error('That site no longer exists.');
        const buf = Buffer.from(String(body.data || ''), 'base64');
        if (!buf.length) throw new Error('The file is empty.');
        if (buf.length > MAX_UPLOAD) throw new Error('That file is larger than 4 MB.');
        const path =
          site.project + '/' + siteId + '/' + folderId + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '-' +
          fileName.replace(/[^A-Za-z0-9._-]/g, '_');
        const up = await db.storage.from(BUCKET).upload(path, buf, { contentType: mime, upsert: true });
        if (up.error) throw new Error(up.error.message);
        const row = { site_id: siteId, folder_id: folderId, file_id: path, file_name: fileName, mime, size_bytes: buf.length, uploaded_at: nowMs(), uploaded_by: s.name };
        const { data, error } = await db.from('prj_photos').insert(row).select().single();
        if (error) throw new Error(error.message);
        await db.from('prj_sites').update({ updated_at: nowMs() }).eq('id', siteId);
        return json({ ok: true, photo: mapPhoto(data) });
      }

      case 'deletePhoto': {
        const id = str(body.id, 60);
        const { data } = await db.from('prj_photos').select('file_id, uploaded_by').eq('id', id).maybeSingle();
        if (!data) return json({ ok: true });
        if (!isPpt && data.uploaded_by !== s.name) return pptOnly('delete photos uploaded by someone else');
        await db.storage.from(BUCKET).remove([data.file_id]);
        const { error } = await db.from('prj_photos').delete().eq('id', id);
        if (error) throw new Error(error.message);
        return json({ ok: true });
      }

      case 'urls': {
        const ids = (Array.isArray(body.fileIds) ? body.fileIds : []).map((x: any) => str(x, 400)).filter(Boolean).slice(0, 1000);
        const urls: Record<string, string> = {};
        if (ids.length) {
          const { data, error } = await db.storage.from(BUCKET).createSignedUrls(ids, 900);
          if (error) throw new Error(error.message);
          for (const d of data || []) if (d.path && d.signedUrl) urls[d.path] = d.signedUrl;
        }
        return json({ ok: true, urls });
      }

      case 'pptGenerated': {
        if (!isPpt) return pptOnly('generate the PPT');
        const id = str(body.id, 60);
        await db.from('prj_sites').update({ ppt_updated_by: s.name, ppt_updated_at: nowMs() }).eq('id', id);
        const { data } = await db.from('prj_sites').select('project, code, name').eq('id', id).maybeSingle();
        if (data) await log(req, s, 'ppt_generated', data.project + ' ' + data.code + ' ' + data.name);
        return json({ ok: true });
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
