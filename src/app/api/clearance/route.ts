import { NextRequest, NextResponse } from 'next/server';
import { geminiModels } from '@/lib/gemini';
import { claudeVision, CLAUDE_MODEL } from '@/lib/claude';
import { APP_COOKIE, nowMs, sb, verifySession } from '@/lib/core';
import { withActivity } from '@/lib/activity';

/** Clearance Mails (/clearance): site folders (clr_sites) → clearance subfolders → photos (bucket "clearance") → .eml draft. */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const json = (data: any, status = 200) => NextResponse.json(data, { status });
const roOf = (v: unknown) => String(v == null ? '' : v).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20);
const keyOf = (v: unknown) => String(v == null ? '' : v).trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
const BUCKET = 'clearance';

export async function POST(req: NextRequest) {
  let b0: any = {};
  try { b0 = JSON.parse((await req.clone().text()) || '{}'); } catch {}
  return withActivity(req, 'clearance', b0, () => handle(req));
}

async function handle(req: NextRequest) {
  const s = verifySession(req.cookies.get(APP_COOKIE)?.value);
  if (!s) {
    console.error('[clearance] not signed in (no/expired session cookie)');
    return json({ ok: false, error: 'Please sign in again.' }, 401);
  }
  let body: any = {};
  try {
    body = JSON.parse((await req.text()) || '{}');
  } catch {
    return json({ ok: false, error: 'Bad request' }, 400);
  }
  const db = sb();
  // view-only logins may look but not change, upload, send or generate anything
  if (s.role === 'viewer' && !['list', 'workLive', 'photos', 'links', 'clientlog', 'pptPhotos'].includes(String(body.action || ''))) {
    return json({ ok: false, error: 'This login is view only. You can look at the clearances but not change, upload or send anything.' }, 403);
  }
  try {
    switch (String(body.action || '')) {
      case 'list': {
        const [{ data, error }, ra, rb] = await Promise.all([
          db.from('clr_sites').select('*').order('ro'),
          db.from('sites').select('code,region').limit(5000),
          db.from('prj_sites').select('code,region').limit(5000),
        ]);
        if (error) throw new Error(error.message);
        // zone of each RO code from the platform's site folders (north / east), used for zone-wise mail Cc
        const regions: Record<string, string> = {};
        for (const r of [...(rb.data || []), ...(ra.data || [])]) if (r.code && r.region) regions[String(r.code).trim().toUpperCase()] = String(r.region);
        return json({ ok: true, user: s.name, viewOnly: s.role === 'viewer', admin: s.role === 'ppt', regions, sites: (data || []).map((r: any) => ({ ...r.data, ro: r.ro, updatedBy: r.updated_by, updatedAt: Number(r.updated_at) || 0 })) });
      }
      case 'workLive': {
        // work status set on the platform's site folders (PPT zones and PPT Projects).
        // green = work going on; it shows as yellow (paused) after 30 minutes with no status change or photo upload.
        const out: any[] = [];
        for (const t of ['sites', 'prj_sites']) {
          const { data, error } = await db.from(t).select('id,code,name,work_status,work_by,work_at').in('work_status', ['green', 'yellow']);
          if (error) throw new Error(error.message);
          for (const r of data || []) {
            let at = Number(r.work_at) || 0;
            const { data: ph } = await db.from(t === 'sites' ? 'photos' : 'prj_photos').select('uploaded_at').eq('site_id', r.id).order('uploaded_at', { ascending: false }).limit(1);
            if (ph && ph[0]) at = Math.max(at, Number(ph[0].uploaded_at) || 0);
            const status = r.work_status === 'green' && nowMs() - at <= 30 * 60000 ? 'green' : 'yellow';
            out.push({ code: r.code, name: r.name, status, by: r.work_by || '', at });
          }
        }
        out.sort((a, b) => b.at - a.at);
        return json({ ok: true, sites: out });
      }
      case 'save': {
        const site = body.site || {};
        const ro = roOf(site.ro);
        if (!ro) throw new Error('RO code missing.');
        const data = { ...site, ro };
        if (JSON.stringify(data).length > 300000) throw new Error('Too much data for one site.');
        const { error } = await db.from('clr_sites').upsert({ ro, data, updated_by: s.name, updated_at: nowMs() }, { onConflict: 'ro' });
        if (error) throw new Error(error.message);
        return json({ ok: true, updatedBy: s.name, updatedAt: nowMs() });
      }
      case 'rename': {
        if (s.role !== 'ppt') return json({ ok: false, error: 'Only the PPT team (admin) can rename.' }, 403);
        const ro = roOf(body.ro), to = roOf(body.to), name = String(body.name || '').trim();
        if (!ro || !to) throw new Error('RO code missing.');
        const { data: row } = await db.from('clr_sites').select('*').eq('ro', ro).maybeSingle();
        if (!row) throw new Error('Folder ' + ro + ' not found.');
        if (to !== ro) {
          const { data: clash } = await db.from('clr_sites').select('ro').eq('ro', to).maybeSingle();
          if (clash) throw new Error('Folder ' + to + ' already exists.');
          const { data: files } = await db.storage.from(BUCKET).list(ro, { limit: 1000 });
          for (const f of files || []) {
            const { data: sub } = await db.storage.from(BUCKET).list(`${ro}/${f.name}`, { limit: 1000 });
            for (const x of sub || []) await db.storage.from(BUCKET).move(`${ro}/${f.name}/${x.name}`, `${to}/${f.name}/${x.name}`);
          }
        }
        const data = { ...(row.data || {}), ro: to, ...(name ? { name } : {}) };
        const { error } = await db.from('clr_sites').upsert({ ro: to, data, updated_by: s.name, updated_at: nowMs() }, { onConflict: 'ro' });
        if (error) throw new Error(error.message);
        if (to !== ro) await db.from('clr_sites').delete().eq('ro', ro);
        return json({ ok: true });
      }
      case 'delete': {
        if (s.role !== 'ppt') return json({ ok: false, error: 'Only the PPT team (admin) can delete.' }, 403);
        const ro = roOf(body.ro);
        const { data: files } = await db.storage.from(BUCKET).list(ro, { limit: 1000 });
        for (const f of files || []) {
          const { data: sub } = await db.storage.from(BUCKET).list(`${ro}/${f.name}`, { limit: 1000 });
          if (sub?.length) await db.storage.from(BUCKET).remove(sub.map((x) => `${ro}/${f.name}/${x.name}`));
        }
        const { error } = await db.from('clr_sites').delete().eq('ro', ro);
        if (error) throw new Error(error.message);
        return json({ ok: true });
      }
      case 'photos': {
        const ro = roOf(body.ro), k = keyOf(body.type);
        const { data, error } = await db.storage.from(BUCKET).list(`${ro}/${k}`, { limit: 200, sortBy: { column: 'name', order: 'asc' } });
        if (error) throw new Error(error.message);
        const names = (data || []).filter((f) => f.name && !f.name.startsWith('.')).map((f) => `${ro}/${k}/${f.name}`);
        if (!names.length) return json({ ok: true, photos: [] });
        const { data: signed, error: e2 } = await db.storage.from(BUCKET).createSignedUrls(names, 3600);
        if (e2) throw new Error(e2.message);
        const byPath = new Map((signed || []).map((x: any) => [x.path, x.signedUrl]));
        return json({ ok: true, photos: names.map((n) => ({ path: n, name: n.split('/').pop(), url: byPath.get(n) || '' })).filter((x) => x.url) });
      }
      case 'pptPhotos': {
        // Photos already uploaded for this RO in the PPT app (NRO "photos" bucket + PPT Projects), for AI sort into clearance folders.
        const ro = roOf(body.ro);
        if (!ro) throw new Error('No RO code.');
        const out: any[] = [];
        for (const [st, pt, bk] of [['sites', 'photos', 'photos'], ['prj_sites', 'prj_photos', 'project-photos']]) {
          const { data: sites } = await db.from(st).select('id,code,subfolders').ilike('code', ro);
          const ids = (sites || []).map((r: any) => r.id);
          const fname: Record<string, string> = {};
          for (const r of sites || []) for (const f of (Array.isArray((r as any).subfolders) ? (r as any).subfolders : [])) if (f && f.id) fname[f.id] = String(f.name || '');
          if (!ids.length) continue;
          // newest first: when there are several Device Status photos, the latest (taken after every device came online) wins
          const { data: ph } = await db.from(pt).select('file_id,file_name,mime,folder_id,uploaded_at').in('site_id', ids).order('uploaded_at', { ascending: false }).limit(300);
          const imgs = (ph || []).filter((p: any) => p.file_id && /^image\//.test(String(p.mime || 'image/')));
          if (!imgs.length) continue;
          const { data: signed } = await db.storage.from(bk).createSignedUrls(imgs.map((p: any) => p.file_id), 3600);
          // match each link to its photo by path: the storage service does not promise to return them in the order asked
          const byPath = new Map((signed || []).map((x: any) => [x.path, x.signedUrl]));
          imgs.forEach((p: any) => { const url = byPath.get(p.file_id); if (url) out.push({ name: p.file_name || p.file_id.split('/').pop(), folder: p.folder_id, folderName: fname[p.folder_id] || '', mime: p.mime || 'image/jpeg', url, at: Number(p.uploaded_at) || 0 }); });
        }
        return json({ ok: true, photos: out });
      }
      case 'upload': {
        const ro = roOf(body.ro), k = keyOf(body.type);
        const m = String(body.image || '').match(/^data:(image\/(?:jpeg|png|webp));base64,(.*)$/);
        if (!ro || !k || !m) throw new Error('Bad image.');
        const buf = Buffer.from(m[2], 'base64');
        if (buf.length > 5_000_000) throw new Error('Image too large.');
        const base = String(body.name || 'photo').replace(/\.[^.]*$/, '').replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 40) || 'photo';
        const ext = m[1] === 'image/png' ? 'png' : m[1] === 'image/webp' ? 'webp' : 'jpg';
        const path = `${ro}/${k}/${Date.now()}_${base}.${ext}`;
        const { error } = await db.storage.from(BUCKET).upload(path, buf, { contentType: m[1], upsert: false });
        if (error) throw new Error(error.message);
        return json({ ok: true, path });
      }
      case 'uploadurl': {
        // Direct browser upload for videos/PDFs (too large to pass through this function).
        const ro = roOf(body.ro), k = keyOf(body.type);
        let nm = String(body.name || 'file').replace(/[^A-Za-z0-9._-]+/g, '_').slice(-60) || 'file';
        const mt = String(body.mime || '').toLowerCase();
        // Phones often hand over gallery videos with no file extension; take it from the MIME type.
        if (!/\.[A-Za-z0-9]{2,5}$/.test(nm)) {
          const ext = mt === 'application/pdf' ? 'pdf' : mt === 'video/quicktime' ? 'mov' : mt === 'video/3gpp' ? '3gp' : mt.startsWith('video/') ? (mt.split('/')[1].replace(/[^a-z0-9]/g, '') || 'mp4') : '';
          if (ext) nm += '.' + ext;
        }
        if (!ro || !k || !(mt.startsWith('video/') || mt.startsWith('image/') || mt === 'application/pdf' || /\.(jpe?g|png|webp|heic|heif)$/i.test(nm) || /\.(mp4|m4v|mov|3gp|3gpp|webm|mkv|avi|pdf)$/i.test(nm))) throw new Error('Only videos or PDF can be uploaded this way.');
        const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(`${ro}/${k}/${Date.now()}_${nm}`);
        if (error || !data) throw new Error(error?.message || 'Could not prepare upload.');
        return json({ ok: true, url: data.signedUrl });
      }
      case 'links': {
        // 7-day download links for videos too large to attach (mail is kept under 10 MB).
        const paths = (Array.isArray(body.paths) ? body.paths : []).map(String).filter((p: string) => /^[A-Z0-9_-]+\/[A-Za-z0-9_-]+\/[^/]+$/.test(p)).slice(0, 20);
        if (!paths.length) return json({ ok: true, urls: [] });
        const { data, error } = await db.storage.from(BUCKET).createSignedUrls(paths, 7 * 24 * 3600);
        if (error) throw new Error(error.message);
        const byPath = new Map((data || []).map((x: any) => [x.path, x.signedUrl]));
        return json({ ok: true, urls: paths.map((p: string) => byPath.get(p) || '') });
      }
      case 'ask': {
        // "Ask AI": find the photos the user asks for among up to 8 thumbnails and say which folder each belongs in (Gemini).
        const q = String(body.q || '').slice(0, 400) || 'Find the right photo for every folder';
        const slots = (Array.isArray(body.slots) ? body.slots : []).map((x: any) => String(x).slice(0, 80)).slice(0, 40);
        const imgs = (Array.isArray(body.images) ? body.images : []).map(String).filter((x: string) => /^data:image\/(jpeg|png|webp);base64,/.test(x)).slice(0, 8);
        if (!slots.length || !imgs.length) throw new Error('Nothing to search.');
        if (imgs.reduce((n: number, x: string) => n + x.length, 0) > 4_000_000) throw new Error('Photos too large.');
        const gkey = process.env.GEMINI_API_KEY;
        if (!gkey) throw new Error('AI is not configured (GEMINI_API_KEY missing).');
        const type = String(body.type || '').slice(0, 60), ro = roOf(body.ro);
        const prompt = `You help prepare a "${type}" site-clearance mail for fuel retail outlet (petrol pump) ${ro} in India.
The user asks: "${q.replace(/"/g, "'")}"
Photo folders of this mail (index: name):
${slots.map((l: string, i: number) => i + ': ' + l).join('\n')}
You get ${imgs.length} photos, numbered 0 to ${imgs.length - 1} in order. Pick the photos that answer the user's request and the folder each belongs in.
Skip photos that fit no folder, are blurred, or show a device OFFLINE / not communicating on a status screen. At most one photo per folder (the clearest).
Reply ONLY with JSON: {"matches":[{"img":<photo number>,"slot":<folder index>,"conf":<0..1>,"why":"<max 8 words: what it shows>"}],"answer":"<one short sentence for the user>"}`;
        const parts: any[] = [{ text: prompt }];
        imgs.forEach((x: string, i: number) => { const [, mime, b64] = x.match(/^data:(image\/\w+);base64,(.*)$/) || []; parts.push({ text: 'Photo ' + i + ':' }, { inline_data: { mime_type: mime, data: b64 } }); });
        let last = '';
        for (const gm of await geminiModels(gkey)) {
          try {
            const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${gm.trim()}:generateContent`, {
              method: 'POST',
              headers: { 'content-type': 'application/json', 'x-goog-api-key': gkey },
              body: JSON.stringify({ contents: [{ parts }], generationConfig: { temperature: 0, responseMimeType: 'application/json' } }),
              signal: AbortSignal.timeout(40000),
            });
            const t = await r.text();
            if (!r.ok) { last += ' | ' + gm + ': ' + r.status + ' ' + t.slice(0, 200); continue; }
            const txt = (JSON.parse(t)?.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || '').join('');
            const m = txt.match(/\{[\s\S]*\}/);
            const o = m ? JSON.parse(m[0]) : {};
            const matches = (Array.isArray(o.matches) ? o.matches : [])
              .map((x: any) => ({ img: Number(x.img), slot: Number(x.slot), conf: Math.max(0, Math.min(1, Number(x.conf) || 0)), why: String(x.why || '').slice(0, 80) }))
              .filter((x: any) => Number.isInteger(x.img) && x.img >= 0 && x.img < imgs.length && Number.isInteger(x.slot) && x.slot >= 0 && x.slot < slots.length);
            return json({ ok: true, matches, answer: String(o.answer || '').slice(0, 200), model: gm });
          } catch (e: any) { last += ' | ' + gm + ': ' + (e?.message || e); }
        }
        console.error('[clearance] ask failed', last);
        throw new Error('AI search failed.');
      }
      case 'classify': {
        const img = String(body.image || '');
        if (!/^data:image\/(jpeg|png|webp);base64,/.test(img) || img.length > 3_000_000) throw new Error('Bad image.');
        const slots = (Array.isArray(body.slots) ? body.slots : []).map((x: any) => String(x).slice(0, 80)).slice(0, 40);
        if (!slots.length) throw new Error('No photo folders.');
        const gkey = process.env.GEMINI_API_KEY;
        if (!gkey && !process.env.ANTHROPIC_API_KEY) throw new Error('AI is not configured (ANTHROPIC_API_KEY missing).');
        const type = String(body.type || '').slice(0, 60), ro = roOf(body.ro);
        const prompt = `You sort site-clearance photos from fuel retail outlets (petrol pumps) in India for a "${type}" clearance of outlet ${ro}.
Pick the ONE photo folder this photo belongs to. Folders (index: name):
${slots.map((l: string, i: number) => i + ': ' + l).join('\n')}
If the photo fits none of them, use -1. Also read any retail outlet code printed or written in the photo (3 letters + 3-4 digits, e.g. JHF100), else "".
If the photo is a device status / online-offline screen (FCC, BOS or dashboard list of devices), say whether the device this "${type}" clearance is about is shown ONLINE ("online": true) or OFFLINE / not communicating ("online": false). For any other photo use "online": null.
Reply ONLY with JSON: {"slot": <index or -1>, "conf": <0..1 how sure>, "why": "<max 8 words: what the photo shows>", "ro": "<code or empty>", "online": <true|false|null>}`;
        const [, mime, b64] = img.match(/^data:(image\/\w+);base64,(.*)$/) || [];
        let last = '';
        const pick = (txt: string, model: string) => {
          const m = txt.match(/\{[\s\S]*\}/);
          const o = m ? JSON.parse(m[0]) : {};
          const slot = Number.isInteger(o.slot) && o.slot >= 0 && o.slot < slots.length ? o.slot : -1;
          const conf = Math.max(0, Math.min(1, Number(o.conf) || 0));
          return json({ ok: true, slot, conf, why: String(o.why || '').slice(0, 80), ro: roOf(o.ro), online: typeof o.online === 'boolean' ? o.online : null, model });
        };
        if (process.env.ANTHROPIC_API_KEY) {
          try { return pick(await claudeVision(prompt, mime, b64), CLAUDE_MODEL); }
          catch (e: any) { last += ' | claude: ' + (e?.message || e); }
        }
        for (const gm of (gkey ? await geminiModels(gkey) : [])) {
          try {
            const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${gm.trim()}:generateContent`, {
              method: 'POST',
              headers: { 'content-type': 'application/json', 'x-goog-api-key': gkey },
              body: JSON.stringify({ contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mime, data: b64 } }] }], generationConfig: { temperature: 0, responseMimeType: 'application/json' } }),
              signal: AbortSignal.timeout(25000),
            });
            const t = await r.text();
            if (!r.ok) { last += ' | ' + gm + ': ' + r.status + ' ' + t.slice(0, 200); continue; }
            const txt = (JSON.parse(t)?.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || '').join('');
            const m = txt.match(/\{[\s\S]*\}/);
            const o = m ? JSON.parse(m[0]) : {};
            const slot = Number.isInteger(o.slot) && o.slot >= 0 && o.slot < slots.length ? o.slot : -1;
            const conf = Math.max(0, Math.min(1, Number(o.conf) || 0));
            return json({ ok: true, slot, conf, why: String(o.why || '').slice(0, 80), ro: roOf(o.ro), online: typeof o.online === 'boolean' ? o.online : null, model: gm });
          } catch (e: any) { last += ' | ' + gm + ': ' + (e?.message || e); }
        }
        console.error('[clearance] classify failed', last);
        throw new Error('AI sorter failed.');
      }
      case 'clientlog': {
        console.error('[clearance client]', s.name, String(body.msg || '').slice(0, 500));
        return json({ ok: true });
      }
      case 'mailed': // only written to the activity log
        return json({ ok: true });
      case 'delphoto': {
        if (s.role !== 'ppt') return json({ ok: false, error: 'Only the PPT team (admin) can delete photos.' }, 403);
        const p = String(body.path || '');
        if (!/^[A-Z0-9_-]+\/[A-Za-z0-9_-]+\/[^/]+$/.test(p)) throw new Error('Bad path.');
        const { error } = await db.storage.from(BUCKET).remove([p]);
        if (error) throw new Error(error.message);
        return json({ ok: true });
      }
      case 'eml': {
        // Builds an Outlook-ready unsent draft (.eml, X-Unsent: 1) with the subfolder photos attached.
        const ro = roOf(body.ro), k = keyOf(body.type);
        const m = body.mail || {};
        const clean = (v: unknown) => String(v || '').replace(/[\r\n]+/g, ' ').trim();
        const enc = (t: string) => (/^[\x20-\x7e]*$/.test(t) ? t : `=?UTF-8?B?${Buffer.from(t).toString('base64')}?=`);
        const b64 = (b: Buffer) => b.toString('base64').replace(/.{76}/g, '$&\r\n');
        const { data: files } = await db.storage.from(BUCKET).list(`${ro}/${k}`, { limit: 200 });
        const boundary = 'clr_' + Math.random().toString(36).slice(2);
        const parts: string[] = [];
        parts.push(`--${boundary}\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64(Buffer.from(String(m.html || '')))}\r\n`);
        let total = 0;
        for (const f of (files || []).filter((f) => f.name && !f.name.startsWith('.'))) {
          const { data: blob } = await db.storage.from(BUCKET).download(`${ro}/${k}/${f.name}`);
          if (!blob) continue;
          const buf = Buffer.from(await blob.arrayBuffer());
          total += buf.length;
          if (total > 20_000_000) break;
          const nm = f.name.replace(/^\d+_/, '');
          parts.push(`--${boundary}\r\nContent-Type: ${blob.type || 'image/jpeg'}; name="${nm}"\r\nContent-Disposition: attachment; filename="${nm}"\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64(buf)}\r\n`);
        }
        const eml =
          `X-Unsent: 1\r\n` + (/^[^<>\r\n]*<[^@\s<>]+@[^\s<>]+>$/.test(clean(m.from)) ? `From: ${clean(m.from)}\r\n` : '') + `To: ${clean(m.to)}\r\n` + (clean(m.cc) ? `Cc: ${clean(m.cc)}\r\n` : '') +
          `Subject: ${enc(clean(m.subject))}\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary="${boundary}"\r\n\r\n` +
          parts.join('') + `--${boundary}--\r\n`;
        return new NextResponse(eml, { headers: { 'content-type': 'message/rfc822', 'content-disposition': `attachment; filename="${ro}_${k}_clearance.eml"` } });
      }
      default:
        throw new Error('Unknown action');
    }
  } catch (e: any) {
    console.error('[clearance]', String(body.action), e?.message || e);
    return json({ ok: false, error: e?.message || 'Error' }, 400);
  }
}
