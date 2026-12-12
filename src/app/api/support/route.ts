import { NextRequest, NextResponse } from 'next/server';
import { geminiModels } from '@/lib/gemini';
import { SUPPORT_TOOLS, runSupportTool } from '@/lib/support-data';
import { APP_COOKIE, verifySession } from '@/lib/core';
import { fileParts } from '@/lib/support-files';

/** PPT Support chat (/api/support): answers questions with Gemini. Any signed-in user (viewers too) may ask. */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const json = (data: any, status = 200) => NextResponse.json(data, { status });

const SYSTEM = `You are "PPT Support", the help assistant of the Aditya Infonet PPT Creation Multi-Zone Platform used by field engineers who automate fuel retail outlets (petrol pumps) in India.
The platform has: PPT zones and PPT Projects with site folders and photo subfolders; PPT (PowerPoint) generation from site photos; material requirement sheet upload to remove unneeded subfolders; IP Scheme per site (main network + separate CCTV network: enter start IP, gateway and subnet mask, load devices from Material Evaluation or a material callout / Device & CCTV Sr No sheet, Generate IPs, choose port location, Save, export Excel or PDF; the IP scheme also appears on the PPT pages); work status; Clearance Mails with AI photo sorting; Materials; Site Certificate; view-only logins.
Also answer general technical questions about networking (IP addressing, subnets, gateways, switches, PoE, NVR/CCTV, routers), site automation equipment (FCC, ATG, OPT, EPS, MMS, AMS, VSAT), Excel and PowerPoint.
Answer briefly and clearly, in the language the user writes in, using short steps or bullet points where helpful. If you do not know something specific to this platform or a site, say so and suggest contacting the program manager. Never ask for or reveal passwords or API keys.
You can read live platform data with your tools (platform_summary, find_sites, site_details). Use them whenever a question is about sites, RO codes, projects, zones, photos, work status, PPTs, IP schemes, materials or clearance, instead of guessing. Times are in IST. Never invent site data; if a tool finds nothing, say so.
Users may attach files (PDF, Word, Excel, PowerPoint, images such as photos or screenshots). Read the attachment carefully and answer the question using it; quote the relevant figures or text. If an image is unclear, say what you can and cannot see.`;

export async function POST(req: NextRequest) {
  const s = verifySession(req.cookies.get(APP_COOKIE)?.value);
  if (!s) return json({ ok: false, error: 'Please sign in again.' }, 401);
  let body: any = {};
  try { body = JSON.parse((await req.text()) || '{}'); } catch { return json({ ok: false, error: 'Bad request' }, 400); }
  const gkey = process.env.GEMINI_API_KEY;
  if (!gkey) return json({ ok: false, error: 'PPT Support is not configured (GEMINI_API_KEY missing).' }, 500);
  let hist: any[];
  try {
    hist = (Array.isArray(body.messages) ? body.messages : []).slice(-12).map((m: any) => {
      const role = m?.role === 'model' ? 'model' : 'user';
      const parts: any[] = [];
      if (role === 'user') for (const f of (Array.isArray(m?.files) ? m.files : []).slice(0, 3)) parts.push(...fileParts(f));
      const t = String(m?.text || '').slice(0, 4000).trim();
      if (t) parts.push({ text: t });
      else if (parts.length) parts.push({ text: 'Please review the attached file and summarise it.' });
      return { role, parts };
    }).filter((m: any) => m.parts.length);
  } catch (e: any) { return json({ ok: false, error: String(e?.message || e) }, 400); }
  if (!hist.length || hist[hist.length - 1].role !== 'user') return json({ ok: false, error: 'Please type a question.' }, 400);
  let last = '';
  const t00 = Date.now();
  const deadline = t00 + 54000;
  const steps: string[] = [];
  const sys = { parts: [{ text: SYSTEM + `\nThe user is ${s.name}.` }] };
  const tools = [{ functionDeclarations: SUPPORT_TOOLS }];

  // One Gemini call. Returns the reply parts or throws.
  const ask = async (gm: string, contents: any[], signal: AbortSignal) => {
    const t0 = Date.now();
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${gm}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': gkey },
      body: JSON.stringify({ systemInstruction: sys, contents, tools, generationConfig: { temperature: 0.3, maxOutputTokens: 4000, ...(/gemini-[3-9]/.test(gm) ? { thinkingConfig: { thinkingLevel: /lite/.test(gm) ? 'MINIMAL' : 'LOW' } } : {}) } }),
      signal,
    });
    const t = await r.text();
    steps.push(gm + ' ' + (Date.now() - t0) + 'ms' + (r.ok ? '' : ' ' + r.status));
    if (!r.ok) throw new Error(gm + ': ' + r.status + ' ' + t.slice(0, 200));
    return (JSON.parse(t)?.candidates?.[0]?.content?.parts || []) as any[];
  };

  // Race models (flash-lite and flash) at the same time and keep going with whichever answers first:
  // the newest flash models can take 25s+ on a busy day, the lite one usually answers in a few seconds.
  const models = (await geminiModels(gkey)).map((m) => m.trim());
  let pool = models.slice(0, 3);
  const contents: any[] = [...hist];
  try {
    for (let step = 0; step < 5; step++) {
      const left = deadline - Date.now();
      if (left < 3000) throw new Error('out of time');
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), left);
      let won: { gm: string; parts: any[] };
      try {
        won = await Promise.any(pool.map((gm) => ask(gm, contents, ctl.signal).then((parts) => ({ gm, parts }))));
      } catch (e: any) {
        const errs = (e?.errors || [e]).map((x: any) => x?.message || String(x));
        throw new Error(errs.join(' | '));
      } finally {
        clearTimeout(timer);
        ctl.abort();
      }
      pool = [won.gm];
      const calls = won.parts.filter((p) => p.functionCall);
      if (calls.length) {
        contents.push({ role: 'model', parts: won.parts });
        const tt = Date.now();
        const results = await Promise.all(calls.map((p) => runSupportTool(p.functionCall.name, p.functionCall.args || {})));
        steps.push('tools ' + calls.map((p) => p.functionCall.name).join('+') + ' ' + (Date.now() - tt) + 'ms');
        contents.push({ role: 'user', parts: calls.map((p) => p.functionCall).map((fc, i) => ({ functionResponse: { ...(fc.id ? { id: fc.id } : {}), name: fc.name, response: { result: results[i] } } })) });
        continue;
      }
      const txt = won.parts.map((p: any) => (p.thought ? '' : p.text || '')).join('').trim();
      if (!txt) throw new Error(won.gm + ': empty');
      console.log('[support] ok in ' + (Date.now() - t00) + 'ms', steps.join(', '));
      return json({ ok: true, answer: txt });
    }
    throw new Error('too many tool steps');
  } catch (e: any) { last = String(e?.message || e); }
  console.error('[support] failed after ' + (Date.now() - t00) + 'ms', last, '| steps:', steps.join(', '));
  return json({ ok: false, error: 'PPT Support could not answer right now. Please try again.' }, 502);
}
