import { overview } from '@/lib/coord';
import { pushTo } from '@/lib/push';

const names = (s: string) => String(s || '').split(/[,/&]/).map((x) => x.trim()).filter(Boolean);

/** Daily: overdue clearance mails go to the PPT team (all) and to each site's engineers (their sites). Never throws. */
export async function clearanceAlerts() {
  try {
    const ov = await overview(), now = Date.now();
    const late = ov.rows.filter((r) => r.clrOverdue).sort((a, b) => a.clrDueAt - b.clrDueAt);
    if (!late.length) return 0;
    const days = (r: any) => Math.max(1, Math.floor((now - r.clrDueAt) / 86400000));
    await pushTo({ roles: ['ppt'] }, { title: `✉ ${late.length} clearance${late.length === 1 ? '' : 's'} overdue`, body: late.slice(0, 6).map((r) => `${r.code}: ${r.clrPending.join(', ')} (${days(r)}d)`).join(' · ') + (late.length > 6 ? ' …' : ''), url: '/platform.html', tag: 'clr-late' });
    const byEng = new Map<string, string[]>();
    for (const r of late) for (const e of names(r.engineers)) { if (!byEng.has(e)) byEng.set(e, []); byEng.get(e)!.push(`${r.code}: ${r.clrPending.join(', ')}`); }
    for (const [e, l] of byEng) await pushTo({ names: [e] }, { title: `✉ Clearance mail overdue on ${l.length} site${l.length === 1 ? '' : 's'}`, body: l.slice(0, 5).join(' · '), url: '/platform.html', tag: 'clr-eng' });
    return late.length;
  } catch (e: any) { console.error('[clr]', e?.message); return 0; }
}
