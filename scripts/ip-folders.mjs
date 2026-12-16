// IP Scheme shown in the PPT subfolders too: "12 IP Scheme", "13 CCTV IP Scheme" and "15.1 CCTV IP Details"
// show the saved IPs right inside the folder (no upload needed), their tiles say "IP auto ✓", and PPT page 15.1
// is filled from the IP scheme when nothing was uploaded there. Idempotent.
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__ipFolders')) { console.log('[ip-folders] already applied'); process.exit(0); }
const rep = (a, b) => { if (s.split(a).length !== 2) { console.log('[ip-folders] anchor not found: ' + a.slice(0, 70) + '. Stopping the build.'); process.exit(1); } s = s.replace(a, () => b); };
// tile pill
rep(`(ph.length? '<span class="pill done">Uploaded</span>': (tplFor(f.name)||{}).table?`,
  `(ph.length? '<span class="pill done">Uploaded</span>': ipFoldRows(site,f.name)? '<span class="pill done">IP auto ✓</span>' : (tplFor(f.name)||{}).table?`);
// panel inside the folder
rep(`(canUp? camBtn(folder)+'<div class="drop"`, `ipFoldPanel(site,folder)+(canUp? camBtn(folder)+'<div class="drop"`);
// PPT page 15.1 from the scheme when no file was uploaded there
rep(`if((pg.n===50||pg.n===51) && ipDeckPages(site,pg,add,map)) return;`,
  `if((pg.n===50||pg.n===51) && ipDeckPages(site,pg,add,map)) return;\n    if(pg.n===53 && !pg.slots.some(s=>(Q[s.f]||[]).length) && ipDeckPages(site,pg,add,map)) return;`);
rep('/* ---------- PPT template helpers ---------- */', String.raw`/*__ipFolders*/
function ipFoldNet(name){ const t=String((typeof tplName==="function"&&tplName(name))||name||""); if(!/ip scheme|ip details/i.test(t)) return null; return /cctv/i.test(t)?"cctv":"main"; }
function ipFoldRows(site,name){ const net=ipFoldNet(name), sc=site&&site.ipScheme; if(!net||!sc||!Array.isArray(sc.rows)) return null;
  const r=sc.rows.filter(x=>x.net===net&&x.ip); return r.length? r : null; }
function ipFoldPanel(site,folder){ const net=ipFoldNet(folder.name); if(!net) return "";
  const rows=ipFoldRows(site,folder.name), sc=site.ipScheme||{}, cfg=sc[net]||{};
  const btn='<button class="btn" data-act="ip-scheme" style="border-color:#1565c0;color:#1565c0">🌐 '+(rows?'Edit':'Create')+' IP Scheme</button>';
  if(!rows) return '<div class="banner" style="margin:0 0 12px"><div><b>IP Scheme.</b> No '+(net==="cctv"?"CCTV ":"")+'IPs saved for this site yet. Create the IP scheme once and it fills this subfolder, the PPT, Clearance and Material Reconciliation automatically. '+btn+'</div></div>';
  const td=v=>'<td style="border:1px solid var(--line);padding:4px 8px">'+esc(String(v==null?"":v))+'</td>';
  return '<div class="banner" style="margin:0 0 12px;display:block"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><div><b>IP Scheme (auto from 🌐 IP Scheme)</b> · Gateway '+esc(cfg.gw||"-")+' · Subnet '+esc(cfg.mask||"-")+(sc.by?' · saved by '+esc(sc.by):'')+'<br><span style="font-size:12px">These IPs go into the PPT automatically. No upload is needed here.</span></div>'+btn+'</div>'+
    '<div style="overflow:auto;margin-top:8px"><table style="border-collapse:collapse;font-size:13px;background:#fff;width:100%"><tr style="background:#D9FFEB;font-weight:600">'+["S.No","Device","IP Address","Gateway","Subnet","Port Location"].map(td).join("")+'</tr>'+
    rows.map((r,i)=>'<tr>'+[i+1,r.name,r.ip,r.gw||cfg.gw||"",r.mask||cfg.mask||"",r.port||""].map(td).join("")+'</tr>').join("")+'</table></div></div>';
}
/* ---------- PPT template helpers ---------- */`);
fs.writeFileSync(p, s);
console.log('[ip-folders] IP scheme in the IP subfolders and PPT page 15.1');
