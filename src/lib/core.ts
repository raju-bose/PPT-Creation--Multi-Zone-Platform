import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const APP_COOKIE = 'cai_session';

export type ZoneId = 'north' | 'east';

export interface Zone {
  id: ZoneId;
  label: string;
  short: string;
  states: string[];
}

export const ZONES: Record<string, Zone> = {
  north: {
    id: 'north',
    label: 'North Zone',
    short: 'North',
    states: [
      'Punjab',
      'Haryana',
      'Himachal Pradesh',
      'Jammu & Kashmir',
      'Ladakh',
      'Rajasthan',
      'Uttar Pradesh',
      'Uttarakhand',
      'Delhi',
      'Chandigarh',
      'Madhya Pradesh',
      'Other',
    ],
  },
  east: {
    id: 'east',
    label: 'East Zone',
    short: 'East',
    states: [
      'Odisha',
      'West Bengal',
      'Bihar',
      'Jharkhand',
      'Assam',
      'Meghalaya',
      'Tripura',
      'Arunachal Pradesh',
      'Nagaland',
      'Manipur',
      'Mizoram',
      'Sikkim',
      'Other',
    ],
  },
};

export function zoneLabel(id: string): string {
  if (!id || id === 'all') return 'All zones';
  return ZONES[id] ? ZONES[id].label : String(id);
}

/** Shared engineer password. No default: this repository is public, so without the setting the shared login is off. */
export function adminPassword(): string {
  return process.env.ADMIN_PASSWORD || '';
}

export function sessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error('SESSION_SECRET is not configured');
  return secret;
}

export const SESSION_VERSION = 3;

/** Login IDs are compared without case, spaces or punctuation: "Raju Bose" = "raju.bose" = "RAJUBOSE". */
export function loginKey(id: unknown): string {
  return String(id || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 32);
  return 'scrypt$' + salt.toString('base64url') + '$' + hash.toString('base64url');
}

/* A readable copy of a password for the Login credentials page (Admins only), encrypted with the server secret
   so the database alone does not give it away. */
function passKey(): Buffer { return createHash('sha256').update(sessionSecret() + '|pass-copy').digest(); }
export function encPass(password: string): string {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', passKey(), iv);
  const enc = Buffer.concat([c.update(String(password), 'utf8'), c.final()]);
  return 'g1$' + iv.toString('base64url') + '$' + c.getAuthTag().toString('base64url') + '$' + enc.toString('base64url');
}
export function decPass(stored: string | null | undefined): string {
  try {
    const [v, iv, tag, enc] = String(stored || '').split('$'); if (v !== 'g1') return '';
    const d = createDecipheriv('aes-256-gcm', passKey(), Buffer.from(iv, 'base64url')); d.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([d.update(Buffer.from(enc, 'base64url')), d.final()]).toString('utf8');
  } catch { return ''; }
}
/** the stored fields for a new password: the one-way hash (sign-in) and the readable copy (Login credentials page) */
export function passFields(password: string): { pass_hash: string; pass_enc: string } { return { pass_hash: hashPassword(password), pass_enc: encPass(password) }; }

export function verifyPassword(password: string, stored: string | null | undefined): boolean {
  const parts = String(stored || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  try {
    const salt = Buffer.from(parts[1], 'base64url');
    const want = Buffer.from(parts[2], 'base64url');
    const got = scryptSync(password, salt, want.length);
    return got.length === want.length && timingSafeEqual(got, want);
  } catch {
    return false;
  }
}

export function newPassword(): string {
  const set = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const bytes = randomBytes(10);
  let out = '';
  for (let i = 0; i < 10; i++) out += set[bytes[i] % set.length];
  return out;
}

export function signSession(data: Record<string, unknown>): string {
  const payload = Buffer.from(JSON.stringify(data)).toString('base64url');
  const sig = createHmac('sha256', sessionSecret()).update(payload).digest('base64url');
  return payload + '.' + sig;
}

export function verifySession(token: string | undefined | null): any {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const expected = createHmac('sha256', sessionSecret()).update(parts[0]).digest('base64url');
  const a = Buffer.from(parts[1]);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    if (data && data.exp && Date.now() > data.exp) return null;
    // sessions made before individual logins existed carry no version and are signed out
    if (!data || data.v !== SESSION_VERSION) return null;
    return data;
  } catch {
    return null;
  }
}

let client: SupabaseClient | null = null;

export function sb(): SupabaseClient {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not configured');
  }
  client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

export function nowMs(): number {
  return Date.now();
}

export function baseUrl(req: Request): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, '');
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || 'localhost:3000';
  const proto = req.headers.get('x-forwarded-proto') || (host.indexOf('localhost') === 0 ? 'http' : 'https');
  return proto + '://' + host;
}

let rulesCache: any = null;
let templateCache: any = null;

export async function loadRules(req: Request): Promise<any> {
  if (rulesCache) return rulesCache;
  const res = await fetch(baseUrl(req) + '/assets/folders.json', { cache: 'no-store' });
  if (!res.ok) throw new Error('Folder rules are not available yet');
  rulesCache = await res.json();
  return rulesCache;
}

export async function loadTemplate(req: Request): Promise<any> {
  if (templateCache) return templateCache;
  const res = await fetch(baseUrl(req) + '/assets/bhf141.template.json', { cache: 'no-store' });
  if (!res.ok) throw new Error('Slide template is not available yet');
  templateCache = await res.json();
  return templateCache;
}

export function folderList(rules: any, layout: string): any[] {
  if (!rules) return [];
  const key = String(layout || '2DU2T').split(':')[0];
  const entry = rules[key] || rules['2DU2T'];
  if (!entry) return [];
  return entry.folders || [];
}
