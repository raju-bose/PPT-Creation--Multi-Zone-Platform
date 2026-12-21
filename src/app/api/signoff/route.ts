import { withActivity } from '@/lib/activity';
import { NextRequest, NextResponse } from 'next/server';
import { APP_COOKIE, baseUrl, sb, verifySession } from '@/lib/core';
import { LINK_DAYS, checkToken as check, signoffUrl } from '@/lib/signlink';
import { clientMail, mailer, okEmail } from '@/lib/plus4';
import { COORDINATORS, CC, covers } from '@/lib/zones';
import { pushTo } from '@/lib/push';
import { saveFeedback } from '@/lib/plus7';

/**
 * Client sign-off (/signoff): the PPT team makes a link for one site; the client opens it without a login,
 * sees the latest certification document and approves it (or asks for changes) with name and date.
 * The link is signed with its own key, so it can never act as a login.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (d: any, s = 200) => NextResponse.json(d, { status: s });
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
const sends = async (id: string) =>
  ((await sb().from('client_sends').select('to_email,cc,sent_by,sent_at,reminders,done').eq('site_id', id).order('sent_at', { ascending: false }).limit(10)).data || []);
const history = async (id: string) =>
  ((await sb().from('site_signoffs').select('client_name,designation,decision,comment,at,version_at').eq('site_id', id).order('at', { ascending: false }).limit(20)).data || []);

async function handlePOST(req: NextRequest) {
  let body: any = {};
  try { body = await req.json(); } catch { /* empty */ }
  try {
    switch (body.action) {
      case 'link': {
        const s = verifySession(req.cookies.get(APP_COOKIE)?.value);
        if (!s || s.role !== 'ppt') return json({ ok: false, error: 'Only the PPT team can make a sign-off link.' }, 403);
        const st = await site(String(body.siteId || ''));
        return json({ ok: true, url: signoffUrl(st.id, baseUrl(req)), days: LINK_DAYS, history: await history(st.id), sends: await sends(st.id) });
      }
      case 'send': {
        // e-mail the link to the client, copy the zone's coordinators; reminders follow every 3 days until signed
        const s = verifySession(req.cookies.get(APP_COOKIE)?.value);
        if (!s || s.role !== 'ppt') return json({ ok: false, error: 'Only the PPT team can send to the client.' }, 403);
        const st = await site(String(body.siteId || ''));
        const to = String(body.to || '').trim();
        if (!okEmail(to)) throw new Error('Please type the client e-mail address.');
        const extra = String(body.cc || '').split(/[,;\s]+/).map((x) => x.trim()).filter(okEmail);
        const { data: reg } = await sb().from('sites').select('region').eq('id', st.id).maybeSingle();
        const { data: cs } = await sb().from('coordinator_contacts').select('name,email');
        const coord = (cs || []).filter((c: any) => c.email && (CC.includes(c.name) || (COORDINATORS.includes(c.name) && covers(c.name, String(reg?.region || ''))))).map((c: any) => c.email);
        const cc = [...new Set([...extra, ...coord])].filter((e) => e.toLowerCase() !== to.toLowerCase());
        const m = mailer();
        const { subject, text } = clientMail(st, signoffUrl(st.id, baseUrl(req)), 0);
        await m.tx.sendMail({ from: m.from, to, cc: cc.length ? cc : undefined, subject, text });
        const now = Date.now();
        await sb().from('client_sends').update({ done: true }).eq('site_id', st.id).eq('done', false);
        const { error } = await sb().from('client_sends').insert({ site_id: st.id, to_email: to, cc: cc.join(','), sent_by: s.name, sent_at: now, last_at: now });
        if (error) throw new Error(error.message);
        return json({ ok: true, to, cc, sends: await sends(st.id) });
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
        await sb().from('client_sends').update({ done: true }).eq('site_id', st.id).eq('done', false);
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
      case 'feedback': {
        const d = check(body.t);
        if (!d) return json({ ok: false, error: 'This sign-off link is not valid or has expired.' }, 403);
        const st = await site(d.s);
        await saveFeedback(st.id, st.code, Number(body.stars), String(body.comment || ''), String(body.name || ''));
        return json({ ok: true });
      }
      default: return json({ ok: false, error: 'Unknown action' }, 400);
    }
  } catch (e: any) {
    return json({ ok: false, error: e?.message || 'Server error' }, 400);
  }
}

/** Every change made here is written to the activity log (see /activity). */
export async function POST(req: NextRequest) {
  let body: any = {};
  try { body = JSON.parse((await req.clone().text()) || '{}'); } catch {}
  return withActivity(req, 'signoff', body, () => handlePOST(req));
}
