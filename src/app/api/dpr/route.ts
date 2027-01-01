import { withActivity } from '@/lib/activity';
import { NextRequest, NextResponse } from 'next/server';
import { APP_COOKIE, loginKey, nowMs, sb, verifySession } from '@/lib/core';

/** Daily Progress Report (/dpr) for NRO sites: daily log, activity status, site/material issues with admin clearance. */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (d: any, status = 200) => NextResponse.json(d, { status });
const txt = (v: unknown, n = 2000) => String(v == null ? '' : v).slice(0, n);
const day = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '');
const uuid = (v: unknown) => (/^[0-9a-f-]{36}$/i.test(String(v || '')) ? String(v) : '');
const engList = (v: unknown) => String(v || '').split(/[,;\n]+/).map((x) => loginKey(x)).filter(Boolean);
/** Coordinators allowed to import a DPR Excel besides the admin (PPT team). */
const IMPORTERS = /^(gaurav|yugandhar|pushpendrakamal|gouravthombe|subhashgarware)/;
const canImport = (s: any) => s.role === 'ppt' || IMPORTERS.test(loginKey(s.name));
const openTo = (eng: unknown, s: any) => canImport(s) || s.role === 'viewer' || !engList(eng).length || engList(eng).includes(loginKey(s.name));

async function handlePOST(req: NextRequest) {
  const s = verifySession(req.cookies.get(APP_COOKIE)?.value);
  if (!s) return json({ ok: false, error: 'Please sign in again.' }, 401);
  let b: any = {};
  try { b = JSON.parse((await req.text()) || '{}'); } catch { return json({ ok: false, error: 'Bad request' }, 400); }
  const a = String(b.action || '');
  const db = sb();
  const admin = s.role === 'ppt';
  try {
    if (s.role === 'viewer' && !['sites', 'get', 'master'].includes(a)) throw new Error('This login is view only.');
    const site = async (id: string) => {
      const { data } = await db.from('sites').select('id,code,name,state,engineers,dpr_start').eq('id', uuid(id)).maybeSingle();
      if (!data) throw new Error('Site not found');
      if (!openTo(data.engineers, s)) throw new Error('This site is not assigned to you.');
      return data;
    };
    if (a === 'sites') {
      const { data: sites } = await db.from('sites').select('id,code,name,state,engineers,dpr_start').order('code');
      const mine = (sites || []).filter((r: any) => openTo(r.engineers, s));
      const [{ data: iss }, { data: act }, { data: dl }] = await Promise.all([
        db.from('dpr_issues').select('site_id,cleared'),
        db.from('dpr_activity').select('site_id,pct,na'),
        db.from('dpr_daily').select('site_id,day'),
      ]);
      const m: Record<string, any> = {};
      for (const r of mine) m[r.id] = { id: r.id, code: r.code, name: r.name, state: r.state, start: r.dpr_start || '', open: 0, cleared: 0, pctSum: 0, pctN: 0, days: 0, last: '' };
      for (const r of iss || []) if (m[r.site_id]) r.cleared ? m[r.site_id].cleared++ : m[r.site_id].open++;
      for (const r of act || []) if (m[r.site_id] && !r.na && r.pct != null) { m[r.site_id].pctSum += Number(r.pct); m[r.site_id].pctN++; }
      for (const r of dl || []) if (m[r.site_id]) { m[r.site_id].days++; if (r.day > m[r.site_id].last) m[r.site_id].last = r.day; }
      return json({ ok: true, admin, sites: Object.values(m) });
    }
    // Master lists (PPT team edits): site engineers / technicians (dpr_engineers), coordinators and device make & model (dpr_master)
    const masterLists = async () => {
      const [{ data: en }, { data: ms }] = await Promise.all([
        db.from('dpr_engineers').select('name,zone,active').order('name'),
        db.from('dpr_master').select('id,kind,name,zone,item,make,model').eq('active', true).order('name'),
      ]);
      return {
        mEngineers: (en || []).filter((r: any) => r.active !== false).map((r: any) => ({ name: r.name, zone: r.zone === 'north' ? 'north' : 'east' })),
        coords: (ms || []).filter((r: any) => r.kind === 'coordinator').map((r: any) => ({ id: r.id, name: r.name, zone: r.zone === 'north' ? 'north' : 'east' })),
        matcoords: (ms || []).filter((r: any) => r.kind === 'matcoord').map((r: any) => ({ id: r.id, name: r.name, zone: r.zone === 'north' ? 'north' : 'east' })),
        devices: (ms || []).filter((r: any) => r.kind === 'device').map((r: any) => ({ id: r.id, item: r.item || '', make: r.make || '', model: r.model || '' })),
      };
    };
    // the Master is edited by the owners only (Raju Bose, Vinay Limaye, Avinash) – checked in the database
    const ownerNow = async () => { const { data: me } = await db.from('app_users').select('is_owner,active').ilike('login_id', String(s.name || '')).maybeSingle(); return !!(me && (me as any).is_owner && (me as any).active !== false); };
    if (a === 'master') {
      const owner = await ownerNow();
      const ml = await masterLists();
      let people: any[] = [];
      if (owner) {
        const { data: us } = await db.from('app_users').select('login_id,display_name,role,email,phone,active,last_seen').order('login_id');
        people = (us || []).map((u: any) => ({ login: u.login_id, name: u.display_name || u.login_id, role: u.role === 'uploader' ? 'Engineer' : u.role === 'viewer' ? 'View only' : 'PPT Team', email: u.email || '', phone: u.phone || '', active: u.active !== false, lastSeen: Number(u.last_seen) || 0 }));
      }
      return json({ ok: true, admin: owner, people, ...ml });
    }
    if (a === 'masterSave') {
      if (!(await ownerNow())) throw new Error('Only an owner (Raju Bose, Vinay Limaye, Avinash) can change the master lists.');
      const kind = String(b.kind || ''), op = String(b.op || '');
      if (kind === 'engineer') {
        const name = txt(b.name, 80).trim().replace(/\s+/g, ' '), zone = b.zone === 'north' ? 'north' : 'east';
        if (!name) throw new Error('Enter the name.');
        if (op === 'add') {
          const { data: ex } = await db.from('dpr_engineers').select('name').ilike('name', name).eq('zone', zone);
          if (ex && ex.length) { await db.from('dpr_engineers').update({ active: true }).ilike('name', name).eq('zone', zone); }
          else { const { error } = await db.from('dpr_engineers').insert({ name, zone, src: 'master', active: true }); if (error) throw new Error(error.message); }
        } else if (op === 'del' || op === 'left') {
          const { error } = await db.from('dpr_engineers').update({ active: false }).eq('name', name).eq('zone', zone); if (error) throw new Error(error.message);
          if (op === 'left') { await db.from('app_users').update({ active: false }).ilike('login_id', name).eq('is_owner', false); }
        } else if (op === 'edit') {
          const to = txt(b.to, 80).trim().replace(/\s+/g, ' '); if (!to) throw new Error('Enter the new name.');
          const { error } = await db.from('dpr_engineers').update({ name: to }).eq('name', name).eq('zone', zone); if (error) throw new Error(error.message);
        } else throw new Error('Bad request');
      } else if (kind === 'coordinator' || kind === 'matcoord' || kind === 'device') {
        const row: any = kind !== 'device'
          ? { name: txt(b.name, 80).trim(), zone: b.zone === 'north' ? 'north' : 'east' }
          : { item: txt(b.item, 200).trim(), make: txt(b.make, 80).trim(), model: txt(b.model, 120).trim() };
        if (kind === 'device') row.name = (row.make + ' ' + row.model).trim();
        if (op !== 'del' && !row.name) throw new Error(kind !== 'device' ? 'Enter the name.' : 'Enter the make and model.');
        if (kind === 'device' && op !== 'del' && !row.item) throw new Error('Pick the DPR work item.');
        if (op === 'add') {
          const { error } = await db.from('dpr_master').insert({ kind, ...row, active: true, updated_by: s.name, updated_at: nowMs() }); if (error) throw new Error(error.message);
        } else if (op === 'edit' || op === 'del') {
          if (!uuid(b.id)) throw new Error('Bad request');
          const { error } = await db.from('dpr_master').update(op === 'del' ? { active: false, updated_by: s.name, updated_at: nowMs() } : { ...row, updated_by: s.name, updated_at: nowMs() }).eq('id', b.id).eq('kind', kind);
          if (error) throw new Error(error.message);
        } else throw new Error('Bad request');
      } else throw new Error('Bad request');
      return json({ ok: true, ...(await masterLists()) });
    }
    if (a === 'get') {
      const st = await site(b.siteId);
      const [d, ac, is] = await Promise.all([
        db.from('dpr_daily').select('*').eq('site_id', st.id).order('day'),
        db.from('dpr_activity').select('*').eq('site_id', st.id),
        db.from('dpr_issues').select('*').eq('site_id', st.id).order('reported'),
      ]);
      const [{ data: eu }, { data: ee }] = await Promise.all([
        db.from('app_users').select('display_name,login_id').in('role', ['uploader', 'ppt']).eq('active', true),
        db.from('dpr_engineers').select('name,zone').eq('active', true),
      ]);
      const seen = new Set<string>(), engineers: { name: string; zone: string }[] = [];
      const add = (n: any, z: string) => { const name = String(n || '').trim().replace(/\s+/g, ' '); const k = z + '|' + name.toLowerCase(); if (name && !seen.has(k)) { seen.add(k); engineers.push({ name, zone: z }); } };
      for (const r of eu || []) add((r as any).display_name || (r as any).login_id, 'North');
      for (const r of ee || []) add((r as any).name, (r as any).zone === 'north' ? 'North' : 'East');
      engineers.sort((x, y) => x.zone.localeCompare(y.zone) || x.name.localeCompare(y.name));
      const ml = await masterLists();
      return json({ ok: true, admin, canImport: canImport(s), me: s.name, engineers, coords: ml.coords.map((c: any) => c.name), coordsZ: ml.coords, devices: ml.devices, site: { id: st.id, code: st.code, name: st.name, state: st.state, start: st.dpr_start || '', engineers: st.engineers || '' }, daily: d.data || [], activity: ac.data || [], issues: is.data || [] });
    }
    if (a === 'saveDaily') {
      const st = await site(b.siteId);
      const row: any = { site_id: st.id, day: day(b.day), visit_no: Math.max(1, Number(b.visitNo) || 1), coordinator: txt(b.coordinator, 80), employees: txt(b.employees, 400), work: txt(b.work), in_time: txt(b.inTime, 10), out_time: txt(b.outTime, 10) };
      if (!row.day) throw new Error('Pick the date.');
      if (st.dpr_start && row.day < st.dpr_start) throw new Error('This date is before the DPR start date (' + st.dpr_start + ').');
      if (uuid(b.id)) {
        const { data: old } = await db.from('dpr_daily').select('created_by').eq('id', b.id).eq('site_id', st.id).maybeSingle();
        if (!old) throw new Error('Entry not found');
        if (!admin && loginKey(old.created_by) !== loginKey(s.name)) throw new Error('Only the admin or the person who wrote this entry can change it.');
        const { error } = await db.from('dpr_daily').update(row).eq('id', b.id);
        if (error) throw new Error(error.message);
      } else {
        const { error } = await db.from('dpr_daily').insert({ ...row, created_by: s.name, created_at: nowMs() });
        if (error) throw new Error(error.message);
      }
      const ticked = (Array.isArray(b.items) ? b.items : []).map((x: any) => txt(x, 200)).filter(Boolean).slice(0, 60);
      if (ticked.length) {
        const { data: cur } = await db.from('dpr_activity').select('item,pct,na').eq('site_id', st.id).in('item', ticked);
        const has: Record<string, any> = Object.fromEntries((cur || []).map((r: any) => [r.item, r]));
        const up = ticked.filter((i: string) => !has[i] || (!has[i].na && !(Number(has[i].pct) > 0))).map((i: string) => ({ site_id: st.id, item: i, pct: 50, na: false, updated_by: s.name, updated_at: nowMs() }));
        if (up.length) await db.from('dpr_activity').upsert(up);
      }
      if (!st.dpr_start) await db.from('sites').update({ dpr_start: row.day }).eq('id', st.id).is('dpr_start', null);
      return json({ ok: true });
    }
    if (a === 'delDaily') {
      const { data: old } = await db.from('dpr_daily').select('site_id,created_by').eq('id', uuid(b.id)).maybeSingle();
      if (!old) throw new Error('Entry not found');
      await site(old.site_id);
      if (!admin && loginKey(old.created_by) !== loginKey(s.name)) throw new Error('Only the admin or the person who wrote this entry can delete it.');
      const { error } = await db.from('dpr_daily').delete().eq('id', uuid(b.id));
      if (error) throw new Error(error.message);
      return json({ ok: true });
    }
    if (a === 'setStart') {
      if (!admin) throw new Error('Only the admin can set the start date.');
      const st = await site(b.siteId);
      await db.from('sites').update({ dpr_start: day(b.start) || null }).eq('id', st.id);
      return json({ ok: true });
    }
    if (a === 'saveActivity') {
      if (!admin) throw new Error('Only the admin (PPT team) can tick the activity summary.');
      const st = await site(b.siteId);
      const rows = (Array.isArray(b.rows) ? b.rows : []).slice(0, 80).map((r: any) => ({
        site_id: st.id, item: txt(r.item, 200), na: !!r.na, pct: r.na || r.pct === '' || r.pct == null ? null : Math.max(0, Math.min(100, Number(r.pct) || 0)),
        remarks: txt(r.remarks, 500), done_dates: txt(r.doneDates, 200), updated_by: s.name, updated_at: nowMs(),
      })).filter((r: any) => r.item);
      if (rows.length) { const { error } = await db.from('dpr_activity').upsert(rows); if (error) throw new Error(error.message); }
      return json({ ok: true });
    }
    if (a === 'addIssue') {
      const st = await site(b.siteId);
      const row = { site_id: st.id, kind: b.kind === 'material' ? 'material' : 'site', reported: day(b.reported) || new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10), device: txt(b.device, 120), query: txt(b.query, 800), remarks: txt(b.remarks, 500), created_by: s.name, created_at: nowMs() };
      if (!row.query) throw new Error('Write the issue.');
      const { error } = await db.from('dpr_issues').insert(row);
      if (error) throw new Error(error.message);
      return json({ ok: true });
    }
    if (a === 'clearIssue') {
      if (!admin) throw new Error('Only the admin (PPT team) can tick an issue as cleared.');
      const id = uuid(b.id);
      const { data: is } = await db.from('dpr_issues').select('site_id').eq('id', id).maybeSingle();
      if (!is) throw new Error('Issue not found');
      const on = !!b.cleared;
      const { error } = await db.from('dpr_issues').update({ cleared: on, cleared_date: on ? day(b.date) || new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10) : null, cleared_by: on ? s.name : null, remarks: b.remarks != null ? txt(b.remarks, 500) : undefined }).eq('id', id);
      if (error) throw new Error(error.message);
      return json({ ok: true });
    }
    if (a === 'importDpr') {
      if (!canImport(s)) throw new Error('Only the admin (PPT team), or a named coordinator can import a DPR Excel.');
      const st = await site(b.siteId);
      const out = { daily: 0, activity: 0, issues: 0, skipped: 0 };
      const dIn = (Array.isArray(b.daily) ? b.daily : []).slice(0, 2000).map((r: any) => ({ site_id: st.id, day: day(r.day), visit_no: Math.max(1, Number(r.visitNo) || 1), coordinator: txt(r.coordinator, 80), employees: txt(r.employees, 400), work: txt(r.work), in_time: txt(r.inTime, 10), out_time: txt(r.outTime, 10), created_by: s.name, created_at: nowMs() })).filter((r: any) => r.day && (r.work || r.employees));
      if (dIn.length) {
        const { data: have } = await db.from('dpr_daily').select('day,work').eq('site_id', st.id);
        const k = (r: any) => r.day + '|' + String(r.work || '').trim().toLowerCase();
        const seen = new Set((have || []).map(k));
        const add = dIn.filter((r: any) => { const x = k(r); if (seen.has(x)) { out.skipped++; return false; } seen.add(x); return true; });
        if (add.length) { const { error } = await db.from('dpr_daily').insert(add); if (error) throw new Error(error.message); out.daily = add.length; }
        const first = dIn.map((r: any) => r.day).sort()[0];
        if (first && (!st.dpr_start || first < st.dpr_start)) await db.from('sites').update({ dpr_start: first }).eq('id', st.id);
      }
      const aIn = (Array.isArray(b.activity) ? b.activity : []).slice(0, 80).map((r: any) => ({ site_id: st.id, item: txt(r.item, 200), na: !!r.na, pct: r.na || r.pct === '' || r.pct == null ? null : Math.max(0, Math.min(100, Number(r.pct) || 0)), remarks: txt(r.remarks, 500), done_dates: txt(r.doneDates, 200), updated_by: s.name, updated_at: nowMs() })).filter((r: any) => r.item);
      if (aIn.length) { const { error } = await db.from('dpr_activity').upsert(aIn); if (error) throw new Error(error.message); out.activity = aIn.length; }
      const iIn = (Array.isArray(b.issues) ? b.issues : []).slice(0, 500).map((r: any) => { const done = !!r.cleared; return { site_id: st.id, kind: r.kind === 'material' ? 'material' : 'site', reported: day(r.reported) || new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10), device: txt(r.device, 120), query: txt(r.query, 800), remarks: txt(r.remarks, 500), cleared: done, cleared_date: done ? day(r.clearedDate) || null : null, cleared_by: done ? s.name : null, created_by: s.name, created_at: nowMs() }; }).filter((r: any) => r.query);
      if (iIn.length) {
        const { data: have } = await db.from('dpr_issues').select('reported,query').eq('site_id', st.id);
        const k = (r: any) => r.reported + '|' + String(r.query || '').trim().toLowerCase();
        const seen = new Set((have || []).map(k));
        const add = iIn.filter((r: any) => { const x = k(r); if (seen.has(x)) { out.skipped++; return false; } seen.add(x); return true; });
        if (add.length) { const { error } = await db.from('dpr_issues').insert(add); if (error) throw new Error(error.message); out.issues = add.length; }
      }
      return json({ ok: true, ...out });
    }
    if (a === 'delIssue') {
      if (!admin) throw new Error('Only the admin can delete an issue.');
      await db.from('dpr_issues').delete().eq('id', uuid(b.id));
      return json({ ok: true });
    }
    return json({ ok: false, error: 'Unknown action' }, 400);
  } catch (e: any) {
    return json({ ok: false, error: e?.message || String(e) }, 400);
  }
}

/** Every change made here is written to the activity log (see /activity). */
export async function POST(req: NextRequest) {
  let body: any = {};
  try { body = JSON.parse((await req.clone().text()) || '{}'); } catch {}
  return withActivity(req, 'dpr', body, () => handlePOST(req));
}
