import { NextRequest, NextResponse } from 'next/server';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { nowMs, sb } from '@/lib/core';

/**
 * WhatsApp Business Cloud API receiver for Clearance photos/videos.
 * Engineers send a photo/video to the business number with a caption like
 *   "JHF100 CCTV NVR and rack"
 * and it is saved to storage bucket "clearance" at JHF100/CCTV/<time>_NVR_and_rack.jpg,
 * the same place the /clearance page reads. A reply confirms where it went.
 *
 * Vercel environment variables (set in the Vercel dashboard, never in code):
 *   WA_VERIFY_TOKEN  – any secret word; the same word is typed into Meta's webhook setup
 *   WA_APP_SECRET    – Meta app secret, used to check that requests really come from Meta
 *   WA_TOKEN         – permanent access token of the WhatsApp Business system user
 *   WA_ALLOWED       – optional: comma-separated sender numbers allowed to upload (e.g. 919876543210)
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const GRAPH = 'https://graph.facebook.com/v21.0';
const BUCKET = 'clearance';
const MAX_BYTES = 49 * 1024 * 1024;

const REQ: Record<string, string[]> = {
  JIO_AIRFIBER: ['Air-Fiber ODU installed', 'Router with LAN connection', 'Router configuration screen', 'Speed test'],
  CCTV: ['NVR and rack', 'NVR view - all cameras', 'NVR network settings', 'Switch or Router', 'Site front with signboard'],
  OEM_AMS: ['AMS cabinet front', 'AMS cabinet inside wiring', 'AMS status screen', 'Sensors installed'],
  OEM_EPS: ['EPS display front with price', 'EPS controller', 'EPS cabling'],
  OEM_IPC: ['IPC front', 'IPC rear connections', 'IPC status screen'],
  OEM_MMS: ['MMS camera installed', 'MMS count screen'],
  OEM_OPT: ['OPT installed on DU', 'OPT screen', 'OPT serial number label'],
};
const TYPE_WORDS: [RegExp, string][] = [
  [/\bATG\b/i, 'ATG'],
  [/\bAUTOMATION\b/i, 'AUTOMATION'],
  [/\bCCTV|NVR\b/i, 'CCTV'],
  [/\bAMS\b/i, 'OEM_AMS'],
  [/\bEPS\b/i, 'OEM_EPS'],
  [/\bIPC\b/i, 'OEM_IPC'],
  [/\bMMS\b/i, 'OEM_MMS'],
  [/\bOPT\b/i, 'OEM_OPT'],
  [/AIR[\s-]?FIBER|AIRFIBER|\bJIO\b/i, 'JIO_AIRFIBER'],
];
const EXT: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic',
  'video/mp4': 'mp4', 'video/3gpp': '3gp', 'video/quicktime': 'mov', 'application/pdf': 'pdf',
};
const slug = (n: string) => String(n).replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'photo';
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);

/** Read "JHF100 CCTV NVR and rack" → { ro, type, label }. */
function parseCaption(caption: string, isVideo: boolean) {
  const text = String(caption || '').trim();
  const m = text.match(/\b([A-Za-z]{3}\d{3,4})\b/);
  const ro = m ? m[1].toUpperCase() : '';
  let rest = m ? text.replace(m[0], ' ') : text;
  let type = '';
  for (const [re, k] of TYPE_WORDS) if (re.test(rest)) { type = k; break; }
  // Without a type word, guess the type from the photo name (e.g. "IPC front" → OEM_IPC).
  const rw = words(rest);
  let label = '';
  let best = 0;
  for (const [k, list] of Object.entries(REQ)) {
    if (type && k !== type) continue;
    for (const l of list) {
      const n = words(l).filter((w) => rw.includes(w)).length;
      if (n > best) { best = n; label = l; if (!type) type = k; }
    }
  }
  if (!type) type = 'WHATSAPP';
  if (type === 'ATG' && isVideo) {
    // ATG part 2 folders are "Video 1" … "Video 3".
    const n = (rest.match(/video\s*(\d)/i) || [])[1];
    return { ro, type: 'ATG_P2', label: `Video ${n && +n >= 1 && +n <= 3 ? n : 1}` };
  }
  if (!label) {
    for (const [re] of TYPE_WORDS) rest = rest.replace(re, ' ');
    label = rest.replace(/\s+/g, ' ').trim() || (isVideo ? 'Video' : 'Photo');
  }
  return { ro, type, label };
}

function validSignature(raw: string, header: string | null) {
  const secret = process.env.WA_APP_SECRET;
  if (!secret || !header || !header.startsWith('sha256=')) return false;
  const want = Buffer.from(createHmac('sha256', secret).update(raw).digest('hex'));
  const got = Buffer.from(header.slice(7));
  return got.length === want.length && timingSafeEqual(got, want);
}

async function graph(path: string, init?: RequestInit) {
  const r = await fetch(path.startsWith('http') ? path : `${GRAPH}/${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.WA_TOKEN}`, ...(init?.headers || {}) },
  });
  if (!r.ok) throw new Error(`WhatsApp API ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r;
}

async function reply(phoneId: string, to: string, text: string) {
  try {
    await graph(`${phoneId}/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body: text } }),
    });
  } catch (e: any) {
    console.error('[whatsapp] reply failed', e?.message);
  }
}

async function saveMedia(msg: any, phoneId: string) {
  const kind = msg.type as 'image' | 'video' | 'document';
  const media = msg[kind];
  const from = String(msg.from || '');
  const isVideo = kind === 'video';
  const { ro, type, label } = parseCaption(media.caption || media.filename || '', isVideo);
  if (!ro) {
    await reply(phoneId, from, '⚠ Not saved. Please send the photo again with the RO code in the caption, e.g. "JHF100 CCTV NVR and rack".');
    return;
  }
  const info = await (await graph(media.id)).json();
  if (Number(info.file_size) > MAX_BYTES) {
    await reply(phoneId, from, `⚠ ${ro}: file is larger than 49 MB and was not saved.`);
    return;
  }
  const bytes = Buffer.from(await (await graph(info.url)).arrayBuffer());
  const mime = String(info.mime_type || media.mime_type || 'application/octet-stream').split(';')[0];
  const ext = EXT[mime] || (isVideo ? 'mp4' : 'jpg');
  const path = `${ro}/${type}/${Date.now()}_${slug(label)}.${ext}`;
  const db = sb();
  const { error } = await db.storage.from(BUCKET).upload(path, bytes, { contentType: mime, upsert: false });
  if (error) throw new Error(error.message);
  // Make sure the RO folder exists on the Clearance page.
  await db.from('clr_sites').upsert({ ro, data: { ro, name: '', eng: '', phone: '', engMail: '', details: '', notes: {}, sent: {}, custom: [] }, updated_by: 'WhatsApp', updated_at: nowMs() }, { onConflict: 'ro', ignoreDuplicates: true });
  console.log('[whatsapp] saved', path, 'from', from.slice(-4));
  const where = type === 'WHATSAPP' ? `${ro} (no clearance type in caption – add CCTV, ATG, IPC, AMS, EPS, MMS or OPT)` : `${ro} › ${type.replace('OEM_', '').replace('_P2', ' videos')} › ${label}`;
  await reply(phoneId, from, `✔ Saved to ${where}`);
}

/** Meta calls this once to check the webhook. */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  if (q.get('hub.mode') === 'subscribe' && process.env.WA_VERIFY_TOKEN && q.get('hub.verify_token') === process.env.WA_VERIFY_TOKEN) {
    return new NextResponse(q.get('hub.challenge') || '', { status: 200 });
  }
  return new NextResponse('Forbidden', { status: 403 });
}

/** Incoming WhatsApp messages. */
export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (!validSignature(raw, req.headers.get('x-hub-signature-256'))) {
    console.error('[whatsapp] rejected: bad or missing signature');
    return new NextResponse('Forbidden', { status: 403 });
  }
  let body: any = {};
  try { body = JSON.parse(raw); } catch { return NextResponse.json({ ok: true }); }
  const allowed = String(process.env.WA_ALLOWED || '').split(',').map((s) => s.replace(/\D/g, '')).filter(Boolean);
  for (const entry of body.entry || []) {
    for (const ch of entry.changes || []) {
      const v = ch.value || {};
      const phoneId = v.metadata?.phone_number_id;
      for (const msg of v.messages || []) {
        try {
          if (allowed.length && !allowed.includes(String(msg.from))) {
            console.error('[whatsapp] sender not allowed', String(msg.from).slice(-4));
            continue;
          }
          if (['image', 'video', 'document'].includes(msg.type)) await saveMedia(msg, phoneId);
          else if (msg.type === 'text') await reply(phoneId, msg.from, 'Send the site photo or video with a caption like "JHF100 CCTV NVR and rack". It is saved to that RO folder on the Clearance page.');
        } catch (e: any) {
          console.error('[whatsapp] failed', e?.message);
          await reply(phoneId, msg.from, '⚠ Could not save this file. Please try again.');
        }
      }
    }
  }
  return NextResponse.json({ ok: true });
}
