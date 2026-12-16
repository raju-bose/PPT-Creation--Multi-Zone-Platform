// NRO site: "📹 CCTV as per Material Reconciliation" sets the CCTV photo subfolders (11.1 / 11.2) to the
// cameras in the site's Material Reconciliation sheet, like DU / Tank folders follow the DU / Tank count.
// Camera rows: dome, varifocal, bullet / fixed (holders, brackets, junction boxes and mountings are not cameras).
// Empty CCTV folders not needed are removed (remembered, so they are not added back); folders with photos stay.
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__cctvMat')) { console.log('[cctv-mat] already applied'); process.exit(0); }
const rep = (a, b) => { if (s.split(a).length !== 2) { console.log('[cctv-mat] anchor not found: ' + a.slice(0, 60) + '. Stopping the build.'); process.exit(1); } s = s.replace(a, () => b); };
rep(`'<button class="btn" data-act="mat-req"`, `'<button class="btn" data-act="cctv-mat" title="Make the CCTV subfolders match the cameras in the Material Reconciliation sheet">📹 CCTV as per Material Reconciliation</button>'+'<button class="btn" data-act="mat-req"`);
rep('if(act==="mat-req") matReq();', 'if(act==="mat-req") matReq(); if(act==="cctv-mat") cctvMat();');
rep('async function matReq(){', String.raw`/*__cctvMat*/
function camType(d){ d=String(d).toLowerCase(); if(/holder|bracket|junction|mount|pole|cable|nvr|hdd|hard ?disk|monitor|switch/.test(d)) return ""; if(!/camera|cam\b/.test(d)) return "";
  return /vari ?focal|\bvf\b/.test(d)?"VF":/dome/.test(d)?"DOME":/bullet|fixed|\bfx\b/.test(d)?"FX":"CCTV"; }
async function cctvMat(){
  const site=S.sites.find(s=>s.id===S.siteId); if(!site) return;
  let j; try{ const r=await fetch("/api/materials",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({action:"list"})}); j=await r.json(); if(!j.ok) throw new Error(j.error||"error"); }catch(e){ toast("Could not read Material Reconciliation: "+errText(e)); return; }
  const code=String(site.code||"").toUpperCase(), m=(j.sites||[]).find(x=>String(x.ro||"").toUpperCase()===code);
  if(!m||!(m.items||[]).length){ toast("No Material Reconciliation sheet for "+code+" yet. Upload the Material Balance Sheet first."); return; }
  const cams=[]; (m.items||[]).forEach(i=>{ const t=camType(i.desc||i.name||""); if(!t) return; const n=Math.max(Number(i.req)||0,(i.units||[]).length,0); for(let k=0;k<n;k++) cams.push(t); });
  if(!cams.length){ toast("No cameras found in the Material Reconciliation sheet of "+code); return; }
  const want=[]; cams.forEach((t,k)=>want.push("11.1 CCTV "+(k+1))); cams.forEach((t,k)=>want.push("11.2 "+(t==="CCTV"?"":t+" ")+"CCTV "+(k+1)));
  const isC=n=>/^11\.[12]\s/.test(String(n))&&/cctv/i.test(String(n));
  const st=siteStats(site), wantN=new Set(want.map(normF));
  const cur=(site.subfolders||[]).filter(f=>isC(f.name));
  const gone=cur.filter(f=>!wantN.has(normF(f.name))&&!(st.byF[f.id]||[]).length);
  const haveN=new Set((site.subfolders||[]).map(f=>normF(f.name)));
  const add=want.filter(n=>!haveN.has(normF(n)));
  if(!gone.length&&!add.length){ toast("CCTV subfolders already match the "+cams.length+" cameras in the material sheet"); return; }
  const cnt={}; cams.forEach(t=>cnt[t]=(cnt[t]||0)+1);
  if(!confirm(code+": "+cams.length+" cameras in Material Reconciliation ("+Object.keys(cnt).map(t=>cnt[t]+" "+t).join(", ")+").\n\nAdd "+add.length+" and remove "+gone.length+" empty CCTV subfolders?\nFolders with photos are kept.")) return;
  site.nr=Array.from(new Set((site.nr||[]).concat(gone.map(f=>tplName(f.name)||f.name)).filter(n=>!wantN.has(normF(n)))));
  const keep=(site.subfolders||[]).filter(f=>!gone.some(g=>g.id===f.id)).map(f=>({id:f.id,name:f.name}));
  const mk=n=>({id:"f"+Date.now().toString(36)+Math.random().toString(36).slice(2,7),name:n});
  const at=keep.findIndex(f=>/^1[2-9]/.test(f.name)); const ins=add.map(mk);
  const subs=at<0?keep.concat(ins):keep.slice(0,at).concat(ins,keep.slice(at));
  try{ await API.setSubfolders(site.id,subs); toast("CCTV subfolders set to "+cams.length+" cameras"); renderAll(); }catch(e){ toast("Could not update: "+errText(e)); }
}
async function matReq(){`);
fs.writeFileSync(p, s);
console.log('[cctv-mat] CCTV subfolders from Material Reconciliation');
