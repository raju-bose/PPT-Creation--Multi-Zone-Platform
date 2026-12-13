import webpush from 'web-push';
import { sb } from '@/lib/core';

/**
 * Phone push notifications. The VAPID key pair is made by the server the first time it is needed and kept in
 * app_kv (service role only), so no key is ever typed or copied by hand.
 */
let keys: Promise<{ publicKey: string; privateKey: string }> | null = null;
export function vapid() {
  if (!keys) keys = (async () => {
    const { data } = await sb().from('app_kv').select('v').eq('k', 'vapid').maybeSingle();
    if (data?.v?.publicKey) return data.v;
    const k = webpush.generateVAPIDKeys();
    await sb().from('app_kv').upsert({ k: 'vapid', v: k }, { onConflict: 'k', ignoreDuplicates: true });
    const { data: again } = await sb().from('app_kv').select('v').eq('k', 'vapid').maybeSingle();
    return again?.v || k;
  })().catch((e) => { keys = null; throw e; });
  return keys;
}

export type PushMsg = { title: string; body: string; url?: string; tag?: string };

/** Send to everyone whose role is in roles, and/or whose name is in names (case-insensitive). Never throws. */
export async function pushTo(to: { roles?: string[]; names?: string[] }, msg: PushMsg) {
  try {
    const k = await vapid();
    const { data } = await sb().from('push_subs').select('endpoint,sub,user_name,role').limit(2000);
    const names = (to.names || []).map((n) => n.toLowerCase().trim()).filter(Boolean);
    const list = (data || []).filter((s: any) => (to.roles || []).includes(s.role) || names.some((n) => String(s.user_name || '').toLowerCase().includes(n)));
    const payload = JSON.stringify({ ...msg, url: msg.url || '/platform.html' });
    await Promise.all(list.map(async (s: any) => {
      try {
        await webpush.sendNotification(s.sub, payload, { vapidDetails: { subject: 'mailto:noreply@example.com', publicKey: k.publicKey, privateKey: k.privateKey }, TTL: 86400 });
      } catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) await sb().from('push_subs').delete().eq('endpoint', s.endpoint);
      }
    }));
    return list.length;
  } catch (e: any) {
    console.error('[push]', e?.message);
    return 0;
  }
}
