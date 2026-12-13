import { NextRequest, NextResponse } from 'next/server';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { APP_COOKIE, baseUrl, sb, sessionSecret, verifySession } from '@/lib/core';
import { pushTo } from '@/lib/push';

/**
 * Client sign-off (/signoff): the PPT team makes a link for one site; the client opens it without a login,
 * sees the latest certification document and approves it (or asks for changes) with name and date.
 * The link is signed with its own key, so it can never act as a login.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (d: any, s = 200) => NextResponse.json(d, { status: s });
const KEY = () => sessionSecret() + ':client-signoff';
const LINK_DAYS = 30;

function sign(d: Record<string, unknown>) {
  const p = Buffer.from(JSON.stringify(d)).toString('base64url');
  return p + '.' + createHmac('sha256', KEY()).update(p).digest('base64url');
}
function check(t: string): { k: string; s: string; exp: number } | null {
  const [p, g] = String(t || '').split('.');
  if (!p || !g) return null;
  const a = Buffer.from(g), b = Buffer.from(createHmac('sha256', KEY()).update(p).digest('base64url'));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try { const d = JSON.parse(Buffer.from(p, 'base64url').toString('utf8')); return d && d.k === 'signoff' && Date.now() < d.exp ? d : null; } catch { return null; }
}
async function site(id: string) {
  const { data } = await sb().from('sites').select('id,code,name,address').eq('id', id).maybeSingle();
  if (!data) throw new Error('This site no longer exists.');
  return data;
}
async function latest(id: string) {
  const { data } = await sb().storage.from('ppt-versions').list(id, { limit: 100, sortBy: { column: 'name', order: 'desc' } });
  const files = (data || []).filter((f) => /\.(pptx|pdf)$/.test(f.name));
  const f = files.find((x) => x.name.endsWith('.pdf')) || files[0];
  if (!f) return null;
  const { data: u } = await sb().storage.from('ppt-versions').createSignedUrl(id + '/' + f.name, 3600);
  return { at: Number(f.name.split('__')[0]) || 0, kind: f.name.endsWith('.pdf') ? 'pdf' : 'pptx', url: u?.signedUrl || '' };
}
/** The site's photos (by folder) so the client can mark the ones that need a re-shoot. */
async function sitePhotos(id: string) {
  const [{ data: st }, { data: ph }] = await Promise.all([
    sb().from('sites').select('subfolders').eq('id', id).maybeSingle(),
    sb().from('photos').select('id,folder_id,file_id,mime').eq('site_id', id).like('mime', 'image/%').order('uploaded_at', { ascending: true }).limit(150),
  ]);
  const names = new Map((Array.isArray(st?.subfolders) ? st!.subfolders : []).map((f: any) => [String(typeof f === 'object' ? f.id : f), String(typeof f === 'object' ? f.name || f.id : f)]));
  const list = (ph || []).filter((p: any) => !String(names.get(p.folder_id) || '').startsWith('~NR~'));
  if (!list.length) return [];
  const { data: urls } = await sb().storage.from('photos').createSignedUrls(list.map((p: any) => p.file_id), 3600);
  const u = new Map((urls || []).map((x: any) => [x.path, x.signedUrl]));
  return list.map((p: any) => ({ id: p.id, folder: names.get(p.folder_id) || 'Photos', url: u.get(p.file_id) || '' })).filter((p: any) => p.url);
}
const history = async (id: string) =>
  ((await sb().from('site_signoffs').select('client_name,designation,decision,comment,at,version_at').eq('site_id', id).order('at', { ascending: false }).limit(20)).data || []);

export async function POST(req: NextRequest) {
  let body: any = {};
  try { body = await req.json(); } catch { /* empty */ }
  try {
    switch (body.action) {
      case 'link': {
        const s = verifySession(req.cookies.get(APP_COOKIE)?.value);
        if (!s || s.role !== 'ppt') return json({ ok: false, error: 'Only the PPT team can make a sign-off link.' }, 403);
        const st = await site(String(body.siteId || ''));
        const t = sign({ k: 'signoff', s: st.id, exp: Date.now() + LINK_DAYS * 86400000 });
        return json({ ok: true, url: baseUrl(req) + '/signoff#t=' + t, days: LINK_DAYS, history: await history(st.id) });
      }
      case 'view': {
        const d = check(body.t);
        if (!d) return json({ ok: false, error: 'This sign-off link is not valid or has expired. Please ask for a new link.' }, 403);
        const st = await site(d.s);
        return json({ ok: true, code: st.code, name: st.name, address: st.address || '', doc: await latest(st.id), history: await history(st.id), photos: await sitePhotos(st.id).catch(() => []) });
      }
      case 'sign': {
        const d = check(body.t);
        if (!d) return json({ ok: false, error: 'This sign-off link is not valid or has expired.' }, 403);
        const name = String(body.name || '').trim().slice(0, 80), desg = String(body.designation || '').trim().slice(0, 80);
        const decision = body.decision === 'changes' ? 'changes' : 'approved', comment = String(body.comment || '').trim().slice(0, 2000);
        if (name.length < 2) throw new Error('Please type your full name.');
        if (decision === 'changes' && !comment) throw new Error('Please write what should be changed.');
        const st = await site(d.s), doc = await latest(st.id), at = Date.now();
        const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim().slice(0, 60);
        const { error } = await sb().from('site_signoffs').insert({ site_id: st.id, code: st.code, site_name: st.name, client_name: name, designation: desg, decision, comment, version_at: doc?.at || null, at, ip });
        if (error) throw new Error(error.message);
        // photos the client marked: each becomes a re-shoot request for the site's engineers
        let reshoots = 0;
        const flags = decision === 'changes' && Array.isArray(body.flags) ? body.flags.slice(0, 50) : [];
        if (flags.length) {
          const ids = flags.map((f: any) => String(f?.id || '')).filter((x: string) => /^[0-9a-f-]{36}$/.test(x));
          const { data: ph } = await sb().from('photos').select('id,folder_id').eq('site_id', st.id).in('id', ids);
          const fo = new Map((ph || []).map((p: any) => [p.id, p.folder_id]));
          const rows = flags.filter((f: any) => fo.has(String(f?.id))).map((f: any) => ({ scope: 'nro', site_id: st.id, folder_id: fo.get(String(f.id)), photo_id: String(f.id), reason: ('Client: ' + (String(f.note || '').trim() || comment)).slice(0, 200), requested_by: 'Client – ' + name, requested_at: at }));
          if (rows.length) {
            const { error: e2 } = await sb().from('reshoots').insert(rows);
            if (!e2) {
              reshoots = rows.length;
              try {
                const { data: s2 } = await sb().from('sites').select('engineers').eq('id', st.id).maybeSingle();
                const eng = String(s2?.engineers || '').split(/[,/&]/).map((x) => x.trim()).filter(Boolean);
                await pushTo({ names: eng, roles: ['ppt'] }, { title: `📷 Client asked for ${rows.length} re-shoot${rows.length === 1 ? '' : 's'}`, body: `${st.code} ${st.name}: ${rows[0].reason}`, url: '/platform.html#site=' + encodeURIComponent(st.code), tag: 'client-reshoot-' + st.id });
              } catch {}
            }
          }
        }
        return json({ ok: true, at, reshoots, history: await history(st.id) });
      }
      default: return json({ ok: false, error: 'Unknown action' }, 400);
    }
  } catch (e: any) {
    return json({ ok: false, error: e?.message || 'Server error' }, 400);
  }
}
