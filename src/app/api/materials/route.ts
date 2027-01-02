import { NextRequest, NextResponse } from 'next/server';
import { geminiModels } from '@/lib/gemini';
import { claudeVision, CLAUDE_MODEL } from '@/lib/claude';
import { APP_COOKIE, nowMs, sb, verifySession } from '@/lib/core';
import { withActivity } from '@/lib/activity';

/** Material Reconciliation (/materials): site folders in table mat_sites, shared by everyone signed in. */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const json = (data: any, status = 200) => NextResponse.json(data, { status });
const roOf = (v: unknown) => String(v == null ? '' : v).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20);

export async function POST(req: NextRequest) {
  let b0: any = {};
  try { b0 = JSON.parse((await req.clone().text()) || '{}'); } catch {}
  return withActivity(req, 'materials', b0, () => handle(req));
}

async function handle(req: NextRequest) {
  const s = verifySession(req.cookies.get(APP_COOKIE)?.value);
  if (!s) return json({ ok: false, error: 'Please sign in again.' }, 401);
  let body: any = {};
  try {
    body = JSON.parse((await req.text()) || '{}');
  } catch {
    return json({ ok: false, error: 'Bad request' }, 400);
  }
  const db = sb();
  if (s.role === 'viewer' && !['list', 'recoList', 'videoList', 'matSite'].includes(String(body.action || ''))) {
    return json({ ok: false, error: 'This login is view only. You can look at the material reconciliation but not change anything.' }, 403);
  }
  try {
    switch (String(body.action || '')) {
      case 'list': {
        const { data, error } = await db.from('mat_sites').select('*').order('ro');
        if (error) throw new Error(error.message);
        // How many site videos each folder has, so the folder list can show a 🎥 mark.
        const vc: Record<string, number> = {};
        { const { data: vv } = await db.from('mat_videos').select('ro'); (vv || []).forEach((v: any) => { vc[v.ro] = (vc[v.ro] || 0) + 1; }); }
        return json({ ok: true, user: s.name, viewOnly: s.role === 'viewer', admin: s.role === 'ppt', sites: (data || []).map((r: any) => ({ ...r.data, ro: r.ro, updatedBy: r.updated_by, updatedAt: Number(r.updated_at) || 0, videos: vc[r.ro] || 0 })) });
      }
      case 'save': {
        const site = body.site || {};
        const ro = roOf(site.ro);
        if (!ro) throw new Error('RO code missing.');
        const items = Array.isArray(site.items) ? site.items.slice(0, 500) : [];
        const data = { ...site, ro, items };
        if (JSON.stringify(data).length > 500000) throw new Error('This site sheet is too large.');
        // A page opened before someone else's save must not overwrite it: the page sends back the updatedAt it last saw.
        const { data: cur, error: ce } = await db.from('mat_sites').select('updated_by,updated_at').eq('ro', ro).maybeSingle();
        if (ce) throw new Error(ce.message);
        const seen = Number(site.updatedAt) || 0;
        if (seen && cur && cur.updated_by !== s.name && Number(cur.updated_at) > seen + 2000) {
          return json({ ok: false, stale: true, error: `NOT SAVED: ${cur.updated_by || 'someone else'} changed this folder after you opened it. Refresh the page, then make your change again.` }, 409);
        }
        const at = nowMs();
        const { error } = await db.from('mat_sites').upsert({ ro, data: { ...data, updatedAt: at, updatedBy: s.name }, updated_by: s.name, updated_at: at }, { onConflict: 'ro' });
        if (error) throw new Error(error.message);
        return json({ ok: true, updatedBy: s.name, updatedAt: at });
      }
      case 'ocr': {
        const img = String(body.image || '');
        if (!/^data:image\/(jpeg|png|webp);base64,/.test(img) || img.length > 6_000_000) throw new Error('Bad image.');
        const hint = String(body.hint || '').slice(0, 200);
        const prompt = `This photo shows an equipment label${hint ? ' (' + hint + ')' : ''}. Read the SERIAL NUMBER exactly as printed (usually after "S/N", "SN", "Serial No" or "Sr. No"). Copy every character, do not shorten or guess; keep dashes/slashes. If several serial-like codes are visible, list the most likely serial first. Reply ONLY with JSON: {"serials":["..."],"cut":true|false} where cut=true if the serial runs off the edge of the photo or is partly hidden.`;
        const parse = (txt: string) => {
          const m = txt.match(/\{[\s\S]*\}/);
          const o = m ? JSON.parse(m[0]) : {};
          const serials = (Array.isArray(o.serials) ? o.serials : []).map((x: any) => String(x).trim().toUpperCase().replace(/\s+/g, '')).filter((x: string) => x.length >= 3).slice(0, 6);
          return { serials, cut: !!o.cut };
        };
        let last = '';
        if (process.env.ANTHROPIC_API_KEY) {
          const [, cm, cb] = img.match(/^data:(image\/\w+);base64,(.*)$/) || [];
          try { return json({ ok: true, ...parse(await claudeVision(prompt, cm, cb, 300)), model: CLAUDE_MODEL }); }
          catch (e: any) { last += ' | claude: ' + (e?.message || e); }
        }
        const gkey = process.env.GEMINI_API_KEY;
        if (gkey) {
          const [, mime, b64] = img.match(/^data:(image\/\w+);base64,(.*)$/) || [];
          for (const gm of (await geminiModels(gkey))) {
            try {
              const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${gm.trim()}:generateContent`, {
                method: 'POST',
                headers: { 'content-type': 'application/json', 'x-goog-api-key': gkey },
                body: JSON.stringify({ contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mime, data: b64 } }] }], generationConfig: { temperature: 0, responseMimeType: 'application/json' } }),
                signal: AbortSignal.timeout(25000),
              });
              const t = await r.text();
              if (!r.ok) { last += ' | ' + gm + ': ' + r.status + ' ' + t.slice(0, 300); continue; }
              const txt = (JSON.parse(t)?.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || '').join('');
              return json({ ok: true, ...parse(txt), model: gm });
            } catch (e: any) { last += ' | ' + gm + ': ' + (e?.message || e); }
          }
        }
        const token = process.env.AI_GATEWAY_API_KEY || req.headers.get('x-vercel-oidc-token') || process.env.VERCEL_OIDC_TOKEN;
        if (!gkey && !token && !process.env.ANTHROPIC_API_KEY) throw new Error('AI reader is not configured.');
        const models = (process.env.OCR_MODELS || 'google/gemini-2.5-flash,anthropic/claude-sonnet-4.5,openai/gpt-4.1-mini').split(',');
        for (const model of (token && !gkey ? models : [])) {
          try {
            const r = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
              method: 'POST',
              headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
              body: JSON.stringify({ model: model.trim(), temperature: 0, max_tokens: 300, messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: img } }] }] }),
              signal: AbortSignal.timeout(25000),
            });
            const t = await r.text();
            if (!r.ok) { last = model + ': ' + r.status + ' ' + t.slice(0, 200); continue; }
            const txt = String(JSON.parse(t)?.choices?.[0]?.message?.content || '');
            return json({ ok: true, ...parse(txt), model });
          } catch (e: any) { last = model + ': ' + (e?.message || e); }
        }
        console.error('materials ocr failed', last);
        throw new Error('AI reader failed.');
      }
      case 'deliveredQty': {
        // Read delivered quantities from a delivery challan / dispatch PDF or photo, matched to this site's material codes.
        const data = String(body.data || ''), mime = String(body.mime || '');
        if (!/^(application\/pdf|image\/(jpeg|png|webp))$/.test(mime) || !data || data.length > 4_300_000) throw new Error('Send a PDF or photo under 3 MB.');
        const items = (Array.isArray(body.items) ? body.items : []).slice(0, 300).map((x: any) => ({ code: String(x?.code || '').slice(0, 40), desc: String(x?.desc || '').slice(0, 120) }));
        if (!items.length) throw new Error('This site has no materials.');
        const gkey = process.env.GEMINI_API_KEY;
        if (!gkey) throw new Error('AI reader is not configured (GEMINI_API_KEY missing).');
        const prompt = `This document is a delivery challan / dispatch note / material receipt for a fuel retail outlet site in India.
Find the quantity actually DELIVERED / dispatched / received for each of these materials (match by material code first, otherwise by description):
${items.map((x: any, i: number) => i + ': ' + x.code + ' | ' + x.desc).join('\n')}
Use the delivered / dispatched / issued / received quantity column, NOT the requested/ordered quantity, rate or amount. If the same material appears on several lines, add them up. Skip materials not in the document.
Reply ONLY with JSON: {"rows": [{"i": <index>, "qty": <number>, "found": "<short text of the matching line>"}]}`;
        let last = '';
        for (const gm of (await geminiModels(gkey))) {
          try {
            const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${gm.trim()}:generateContent`, {
              method: 'POST',
              headers: { 'content-type': 'application/json', 'x-goog-api-key': gkey },
              body: JSON.stringify({ contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mime, data } }] }], generationConfig: { temperature: 0, responseMimeType: 'application/json' } }),
              signal: AbortSignal.timeout(50000),
            });
            const t = await r.text();
            if (!r.ok) { last += ' | ' + gm + ': ' + r.status + ' ' + t.slice(0, 200); continue; }
            const txt = (JSON.parse(t)?.candidates?.[0]?.content?.parts || []).map((p: any) => (p.thought ? '' : p.text || '')).join('');
            const m = txt.match(/\{[\s\S]*\}/);
            const o = m ? JSON.parse(m[0]) : {};
            const rows = (Array.isArray(o.rows) ? o.rows : [])
              .filter((x: any) => Number.isInteger(x?.i) && x.i >= 0 && x.i < items.length && isFinite(Number(x.qty)) && Number(x.qty) >= 0)
              .map((x: any) => ({ code: items[x.i].code, qty: Number(x.qty), found: String(x.found || '').slice(0, 120) }));
            return json({ ok: true, rows, model: gm });
          } catch (e: any) { last += ' | ' + gm + ': ' + (e?.message || e); }
        }
        console.error('materials deliveredQty failed', last);
        throw new Error('AI could not read the document. Please try again or use the Excel file.');
      }
      case 'videoList': {
        const ro = roOf(body.ro);
        const { data, error } = await db.from('mat_videos').select('*').eq('ro', ro).order('uploaded_at', { ascending: false });
        if (error) throw new Error(error.message);
        const vids = await Promise.all((data || []).map(async (v: any) => {
          const { data: u } = await db.storage.from('mat-videos').createSignedUrl(v.path, 3600);
          // Separate link that makes the browser save the file (PC browsers ignore <a download> on other sites).
          const ext = (String(v.path).match(/\.[a-z0-9]+$/i) || [''])[0];
          const fname = (String(v.name || 'video').replace(/\.[a-z0-9]+$/i, '').replace(/[^\w\- ]+/g, '_') || 'video') + ext;
          const { data: d } = await db.storage.from('mat-videos').createSignedUrl(v.path, 3600, { download: `${ro}_${fname}` });
          return { dl: d?.signedUrl || u?.signedUrl || '', id: v.id, name: v.name, note: v.note, size: Number(v.size), origSize: Number(v.orig_size), secs: v.secs, by: v.uploaded_by, at: Number(v.uploaded_at), url: u?.signedUrl || '' };
        }));
        return json({ ok: true, videos: vids });
      }
      case 'videoUrl': {
        const ro = roOf(body.ro);
        if (!ro) throw new Error('RO code missing.');
        const { data: site } = await db.from('mat_sites').select('ro').eq('ro', ro).maybeSingle();
        if (!site) throw new Error('Create the site folder first.');
        if (!(Number(body.size) > 0) || Number(body.size) > 50 * 1024 * 1024) throw new Error('The video is too large. The limit is 50 MB.');
        const mime = String(body.mime || '');
        if (!/^video\/[a-z0-9.+-]+/i.test(mime)) throw new Error('Only video files can be uploaded here.');
        const ext = /mp4/i.test(mime) ? 'mp4' : /quicktime/i.test(mime) ? 'mov' : 'webm';
        const path = `${ro}/${nowMs()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { data, error } = await db.storage.from('mat-videos').createSignedUploadUrl(path);
        if (error || !data) throw new Error(error?.message || 'Could not start the upload');
        return json({ ok: true, path, url: data.signedUrl });
      }
      case 'videoDone': {
        const ro = roOf(body.ro), path = String(body.path || '');
        if (!ro || !path.startsWith(ro + '/') || path.includes('..')) throw new Error('Bad upload');
        const { data: f } = await db.storage.from('mat-videos').list(ro, { search: path.slice(ro.length + 1) });
        if (!f?.length) throw new Error('The upload did not reach storage. Please try again.');
        const row = { ro, path, name: String(body.name || 'video').slice(0, 120), note: String(body.note || '').slice(0, 300), mime: String(body.mime || '').slice(0, 60), size: Number(body.size) || 0, orig_size: Number(body.origSize) || 0, secs: Math.round(Number(body.secs) || 0), uploaded_by: s.name, uploaded_at: nowMs() };
        const { error } = await db.from('mat_videos').insert(row);
        if (error) throw new Error(error.message);
        return json({ ok: true });
      }
      case 'videoDel': {
        const id = String(body.id || '');
        const { data: v } = await db.from('mat_videos').select('path,uploaded_by').eq('id', id).maybeSingle();
        if (!v) throw new Error('This video no longer exists.');
        if (s.role !== 'ppt') return json({ ok: false, error: 'Only the PPT team (admin) can delete videos.' }, 403);
        await db.storage.from('mat-videos').remove([v.path]);
        await db.from('mat_videos').delete().eq('id', id);
        return json({ ok: true });
      }
      case 'matSite': {
        const ro = roOf(body.ro);
        if (!ro) return json({ ok: true, items: [] });
        const { data, error } = await db.from('mat_sites').select('data').eq('ro', ro).maybeSingle();
        if (error) throw new Error(error.message);
        const items = ((data as any)?.data?.items || []).map((i: any) => ({ code: String(i.code || ''), desc: String(i.desc || ''), serial: [String(i.serial || ''), ...((i.units || []) as any[]).map((u: any) => String(u.serial || ''))].join(',') }));
        // Fallback source: device + serial read from label photos in the site's PPT subfolders (📷 serial scan)
        const photos: { device: string; model: string; serial: string }[] = [];
        for (const [S, P] of [['sites', 'photos'], ['prj_sites', 'prj_photos']] as const) {
          const { data: st } = await db.from(S).select('id').ilike('code', ro);
          for (const x of st || []) {
            const { data: ph } = await db.from(P).select('serial,uploaded_at').eq('site_id', (x as any).id).not('serial', 'is', null).order('uploaded_at', { ascending: true });
            for (const p of ph || []) { const r: any = (p as any).serial || {}; if (r.serial) photos.push({ device: String(r.device || ''), model: String(r.model || ''), serial: String(r.serial) }); }
          }
        }
        return json({ ok: true, items, photos });
      }
      case 'recoList': {
        const { data, error } = await db.from('reco_sheets').select('*').order('ro');
        if (error) throw new Error(error.message);
        return json({ ok: true, user: s.name, viewOnly: s.role === 'viewer', admin: s.role === 'ppt', sheets: (data || []).map((r: any) => ({ ...r.data, ro: r.ro, updatedBy: r.updated_by, updatedAt: Number(r.updated_at) || 0 })) });
      }
      case 'recoSave': {
        const sh = body.sheet || {};
        const ro = roOf(sh.ro);
        if (!ro) throw new Error('RO code missing.');
        const rows = Array.isArray(sh.rows) ? sh.rows : [];
        if (rows.length > 300) throw new Error('A sheet can have at most 300 items.');
        const data = { ...sh, ro, rows };
        if (JSON.stringify(data).length > 300000) throw new Error('This sheet is too large.');
        const { error } = await db.from('reco_sheets').upsert({ ro, data, updated_by: s.name, updated_at: nowMs() }, { onConflict: 'ro' });
        if (error) throw new Error(error.message);
        return json({ ok: true, updatedBy: s.name, updatedAt: nowMs() });
      }
      case 'rename':
      case 'recoRename': {
        if (s.role !== 'ppt') return json({ ok: false, error: 'Only the PPT team (admin) can rename.' }, 403);
        const t = body.action === 'rename' ? 'mat_sites' : 'reco_sheets';
        const ro = roOf(body.ro), to = roOf(body.to), name = String(body.name || '').trim();
        if (!ro || !to) throw new Error('RO code missing.');
        const { data: row } = await db.from(t).select('*').eq('ro', ro).maybeSingle();
        if (!row) throw new Error('Folder ' + ro + ' not found.');
        if (to !== ro) {
          const { data: clash } = await db.from(t).select('ro').eq('ro', to).maybeSingle();
          if (clash) throw new Error('Folder ' + to + ' already exists.');
        }
        const data = { ...(row.data || {}), ro: to, ...(name ? { name } : {}) };
        const { error } = await db.from(t).upsert({ ro: to, data, updated_by: s.name, updated_at: nowMs() }, { onConflict: 'ro' });
        if (error) throw new Error(error.message);
        if (to !== ro) {
          await db.from(t).delete().eq('ro', ro);
          if (t === 'mat_sites') await db.from('mat_videos').update({ ro: to }).eq('ro', ro);
        }
        return json({ ok: true });
      }
      case 'recoDelete': {
        if (s.role !== 'ppt') return json({ ok: false, error: 'Only the PPT team (admin) can delete.' }, 403);
        const { error } = await db.from('reco_sheets').delete().eq('ro', roOf(body.ro));
        if (error) throw new Error(error.message);
        return json({ ok: true });
      }
      case 'delete': {
        if (s.role !== 'ppt') return json({ ok: false, error: 'Only the PPT team (admin) can delete.' }, 403);
        const ro = roOf(body.ro);
        const { error } = await db.from('mat_sites').delete().eq('ro', ro);
        if (error) throw new Error(error.message);
        return json({ ok: true });
      }
      default:
        return json({ ok: false, error: 'Unknown action' }, 400);
    }
  } catch (e: any) {
    return json({ ok: false, error: e?.message || 'Error' }, 500);
  }
}
