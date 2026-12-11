import { NextRequest, NextResponse } from 'next/server';
import { geminiModels } from '@/lib/gemini';
import { SUPPORT_TOOLS, runSupportTool } from '@/lib/support-data';
import { APP_COOKIE, verifySession } from '@/lib/core';

/** PPT Support chat (/api/support): answers questions with Gemini. Any signed-in user (viewers too) may ask. */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const json = (data: any, status = 200) => NextResponse.json(data, { status });

const SYSTEM = `You are "PPT Support", the help assistant of the Aditya Infonet PPT Creation Multi-Zone Platform used by field engineers who automate fuel retail outlets (petrol pumps) in India.
The platform has: PPT zones and PPT Projects with site folders and photo subfolders; PPT (PowerPoint) generation from site photos; material requirement sheet upload to remove unneeded subfolders; IP Scheme per site (main network + separate CCTV network: enter start IP, gateway and subnet mask, load devices from Material Evaluation or a material callout / Device & CCTV Sr No sheet, Generate IPs, choose port location, Save, export Excel or PDF; the IP scheme also appears on the PPT pages); work status; Clearance Mails with AI photo sorting; Materials; Site Certificate; view-only logins.
Also answer general technical questions about networking (IP addressing, subnets, gateways, switches, PoE, NVR/CCTV, routers), site automation equipment (FCC, ATG, OPT, EPS, MMS, AMS, VSAT), Excel and PowerPoint.
Answer briefly and clearly, in the language the user writes in, using short steps or bullet points where helpful. If you do not know something specific to this platform or a site, say so and suggest contacting the program manager. Never ask for or reveal passwords or API keys.
You can read live platform data with your tools (platform_summary, find_sites, site_details). Use them whenever a question is about sites, RO codes, projects, zones, photos, work status, PPTs, IP schemes, materials or clearance, instead of guessing. Times are in IST. Never invent site data; if a tool finds nothing, say so.`;

export async function POST(req: NextRequest) {
  const s = verifySession(req.cookies.get(APP_COOKIE)?.value);
  if (!s) return json({ ok: false, error: 'Please sign in again.' }, 401);
  let body: any = {};
  try { body = JSON.parse((await req.text()) || '{}'); } catch { return json({ ok: false, error: 'Bad request' }, 400); }
  const gkey = process.env.GEMINI_API_KEY;
  if (!gkey) return json({ ok: false, error: 'PPT Support is not configured (GEMINI_API_KEY missing).' }, 500);
  const hist = (Array.isArray(body.messages) ? body.messages : []).slice(-12)
    .map((m: any) => ({ role: m?.role === 'model' ? 'model' : 'user', parts: [{ text: String(m?.text || '').slice(0, 4000) }] }))
    .filter((m: any) => m.parts[0].text.trim());
  if (!hist.length || hist[hist.length - 1].role !== 'user') return json({ ok: false, error: 'Please type a question.' }, 400);
  let last = '';
  const deadline = Date.now() + 52000;
  const steps: string[] = [];
  const sys = { parts: [{ text: SYSTEM + `\nThe user is ${s.name}.` }] };
  const tools = [{ functionDeclarations: SUPPORT_TOOLS }];
  for (const gm of (await geminiModels(gkey))) {
    const contents: any[] = [...hist];
    try {
      for (let step = 0; step < 5; step++) {
        const left = deadline - Date.now();
        const t0 = Date.now();
        if (left < 3000) throw new Error('out of time');
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${gm.trim()}:generateContent`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': gkey },
          body: JSON.stringify({ systemInstruction: sys, contents, tools, generationConfig: { temperature: 0.3, maxOutputTokens: 4000, ...(/gemini-[3-9]/.test(gm) ? { thinkingConfig: { thinkingLevel: 'LOW' } } : {}) } }),
          signal: AbortSignal.timeout(Math.min(30000, left)),
        });
        const t = await r.text();
        steps.push(gm + '#' + step + ' ' + (Date.now() - t0) + 'ms');
        if (!r.ok) throw new Error(r.status + ' ' + t.slice(0, 200));
        const content = JSON.parse(t)?.candidates?.[0]?.content;
        const parts: any[] = content?.parts || [];
        const calls = parts.filter((p) => p.functionCall);
        if (calls.length) {
          contents.push({ role: 'model', parts });
          const tt = Date.now();
          const results = await Promise.all(calls.map((p) => runSupportTool(p.functionCall.name, p.functionCall.args || {})));
          steps.push('tools ' + calls.map((p) => p.functionCall.name).join('+') + ' ' + (Date.now() - tt) + 'ms');
          contents.push({ role: 'user', parts: calls.map((p, i) => ({ functionResponse: { ...(p.functionCall.id ? { id: p.functionCall.id } : {}), name: p.functionCall.name, response: { result: results[i] } } })) });
          continue;
        }
        const txt = parts.map((p: any) => (p.thought ? '' : p.text || '')).join('').trim();
        if (!txt) throw new Error('empty');
        console.log('[support] ok', steps.join(', '));
        return json({ ok: true, answer: txt });
      }
      throw new Error('too many tool steps');
    } catch (e: any) { last += ' | ' + gm + ': ' + (e?.message || e); steps.push(gm + ' failed after ' + (Date.now() - (deadline - 52000)) + 'ms'); }
  }
  console.error('[support] failed', last, '| steps:', steps.join(', '));
  return json({ ok: false, error: 'PPT Support could not answer right now. Please try again.' }, 502);
}
