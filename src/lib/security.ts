import { NextRequest } from 'next/server';
import { nowMs, sb } from '@/lib/core';

/**
 * Security alarm: refused or suspicious access to the platform's backend, code or database is written to
 * security_events with the login (if any), IP address and the location Vercel gives for that IP.
 * The same IP + kind within 10 minutes is counted on one row, so a bot cannot flood the list.
 */
export const SEC_LABEL: Record<string, string> = {
  probe: 'Tried to open internal code / secret files',
  no_login: 'Backend called without signing in',
  not_allowed: 'Tried a PPT-team-only action',
  view_only: 'View-only login tried to change data',
  admin_page: 'Non-admin tried to open Login credentials',
  admin_action: 'Non-admin tried an Admin-only action',
  bad_logins: 'Repeated wrong passwords',
};

const h = (req: NextRequest, k: string) => {
  const v = req.headers.get(k) || '';
  try { return decodeURIComponent(v); } catch { return v; }
};

export function geoOf(req: NextRequest) {
  return {
    ip: (h(req, 'x-forwarded-for').split(',')[0] || h(req, 'x-real-ip')).trim().slice(0, 60),
    city: h(req, 'x-vercel-ip-city').slice(0, 80),
    region: h(req, 'x-vercel-ip-country-region').slice(0, 40),
    country: h(req, 'x-vercel-ip-country').slice(0, 8),
    lat: h(req, 'x-vercel-ip-latitude').slice(0, 20),
    lon: h(req, 'x-vercel-ip-longitude').slice(0, 20),
  };
}

export async function secLog(req: NextRequest, kind: string, detail: string, login = '', role = '') {
  try {
    const g = geoOf(req);
    const db = sb(), now = nowMs();
    const pn = req.nextUrl?.pathname || '', path = (pn === '/api/sec' ? '' : pn).slice(0, 200);
    const { data: last } = await db.from('security_events').select('id,count').eq('ip', g.ip).eq('kind', kind).gt('at', now - 600000).order('at', { ascending: false }).limit(1).maybeSingle();
    if (last) {
      await db.from('security_events').update({ count: Number((last as any).count || 1) + 1, last_at: now, detail: String(detail).slice(0, 500), seen: false }).eq('id', (last as any).id);
      return;
    }
    await db.from('security_events').insert({
      at: now, last_at: now, count: 1, kind, label: SEC_LABEL[kind] || kind, login: String(login || '').slice(0, 80), role: String(role || '').slice(0, 20),
      ip: g.ip, city: g.city, region: g.region, country: g.country, lat: g.lat, lon: g.lon,
      path, detail: String(detail || '').slice(0, 500), device: (req.headers.get('user-agent') || '').slice(0, 200), seen: false,
    });
  } catch {
    // the alarm must never stop the platform
  }
}

/** Paths that only someone looking for source code, secrets or the database would ask for. */
export const PROBE_RE = /(^|\/)(\.env|\.git|\.svn|\.vercel|\.next|\.aws|\.ssh|\.DS_Store|node_modules|src|supabase|wp-admin|wp-login|wp-content|phpmyadmin|pma|adminer|server-status|cgi-bin|vendor\/phpunit)(\/|$|\.)|\.(sql|sqlite|db|bak|backup|old|swp|env|pem|key|ts|tsx|mjs|map|php|asp|aspx|jsp|yml|yaml|ini|log)$|(^|\/)(package(-lock)?\.json|tsconfig\.json|next\.config\.[a-z]+|config\.json|credentials|secrets?|id_rsa|dump|backup)(\/|$)/i;
