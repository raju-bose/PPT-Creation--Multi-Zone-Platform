import { createHmac, timingSafeEqual } from 'node:crypto';
import { sessionSecret } from '@/lib/core';

/** Client sign-off links: signed with their own key, so a link can never act as a login. */
const KEY = () => sessionSecret() + ':client-signoff';
export const LINK_DAYS = 30;
const SITE = 'https://ppt-creation-multi-zone-platform.vercel.app';

export function signToken(d: Record<string, unknown>) {
  const p = Buffer.from(JSON.stringify(d)).toString('base64url');
  return p + '.' + createHmac('sha256', KEY()).update(p).digest('base64url');
}
export function checkToken(t: string): { k: string; s: string; exp: number } | null {
  const [p, g] = String(t || '').split('.');
  if (!p || !g) return null;
  const a = Buffer.from(g), b = Buffer.from(createHmac('sha256', KEY()).update(p).digest('base64url'));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try { const d = JSON.parse(Buffer.from(p, 'base64url').toString('utf8')); return d && d.k === 'signoff' && Date.now() < d.exp ? d : null; } catch { return null; }
}
export const signoffUrl = (siteId: string, base = SITE) => base + '/signoff#t=' + signToken({ k: 'signoff', s: siteId, exp: Date.now() + LINK_DAYS * 86400000 });

/** Client portal links: one per client, valid a year; the portal can be switched off by the PPT team. */
export const portalToken = (id: string) => signToken({ k: 'portal', s: id, exp: Date.now() + 365 * 86400000 });
export function checkPortal(t: string): string | null {
  const [p, g] = String(t || '').split('.');
  if (!p || !g) return null;
  const a = Buffer.from(g), b = Buffer.from(createHmac('sha256', KEY()).update(p).digest('base64url'));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try { const d = JSON.parse(Buffer.from(p, 'base64url').toString('utf8')); return d && d.k === 'portal' && Date.now() < d.exp && /^[0-9a-f-]{36}$/.test(d.s) ? d.s : null; } catch { return null; }
}
