import { NextResponse } from 'next/server';
import { ai, member } from '@/lib/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const ROLE = `You are an expert business email writer for Aditya Infonet, an Indian company that installs and maintains automation at fuel retail outlets (petrol pumps) for oil companies.
Write in clear, polite Indian business style. Keep facts exactly as given (site codes, names, dates, amounts, numbers). Never invent facts; where something is missing write [to be confirmed].
Do not add a signature block unless context.signature is given; if given, end with it exactly.`;

export async function POST(req: Request) {
  try {
    const { db, me } = await member(req);
    const b: any = await req.json().catch(() => ({}));
    const kind = ['new', 'reply', 'improve'].includes(b.kind) ? b.kind : 'new';
    const points = String(b.points || '').slice(0, 6000), original = String(b.original || '').slice(0, 20000);
    const tone = String(b.tone || 'Formal').slice(0, 40), lang = String(b.lang || 'English').slice(0, 40), length = String(b.length || 'Medium').slice(0, 20);
    const recipient = String(b.recipient || '').slice(0, 200);
    if (!points.trim() && !original.trim()) throw new Error('Write a few points first.');
    const task = kind === 'reply'
      ? `Write a reply to the email in context.original. Cover the points in context.points (if any).`
      : kind === 'improve'
        ? `Rewrite and polish the draft in context.original: fix grammar, make it clear and professional, keep the meaning. Apply context.points as extra instructions (if any).`
        : `Write a new email from the points in context.points.`;
    const prompt = `${ROLE}
${task}
Recipient: ${recipient || 'not given (use a neutral greeting like "Dear Sir/Madam,")'}. Tone: ${tone}. Language: ${lang}. Length: ${length} (Short = 3-5 lines, Medium = 6-12 lines, Detailed = as needed with bullet points).
Return JSON: {"subject":"<short clear subject>","body":"<the full email body in plain text with line breaks>","alternatives":["<2 other subject options>"]}`;
    const r = await ai(prompt, { points, original, signature: me.signature || '', sender: me.name });
    const out = { subject: String(r.subject || ''), body: String(r.body || ''), alternatives: Array.isArray(r.alternatives) ? r.alternatives.map(String).slice(0, 3) : [] };
    const { data: saved } = await db.from('em_drafts').insert({ user_email: me.email, kind, points, original, recipient, tone, lang, subject: out.subject, body: out.body }).select('id').single();
    return NextResponse.json({ ok: true, ...out, id: saved?.id });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || String(e) }, { status: e?.status || 400 });
  }
}
