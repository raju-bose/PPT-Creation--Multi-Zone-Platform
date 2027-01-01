// New site folder: ask the number of Indoor cameras (1-8) and Outdoor cameras (1-20) as drop-downs before the
// subfolders are made, and make the CCTV subfolders (11.1 CCTV n, 11.2 [DOME ]CCTV n) from those counts.
// If the site already has a Material Reconciliation sheet, the counts are filled in from it (dome = indoor,
// every other camera = outdoor). Outdoor cameras come first (1 ENTRY, 2 EXIT, 3 DU 1 ...), then indoor domes. Idempotent.
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__camCount')) { console.log('[cam-count] already applied'); process.exit(0); }
const rep = (a, b) => { if (s.split(a).length !== 2) { console.log('[cam-count] anchor not found: ' + a.slice(0, 70) + '. Stopping the build.'); process.exit(1); } s = s.replace(a, () => b); };
rep(`'<div class="fld"><label for="m-subs">`, `camFields()+'<div class="fld"><label for="m-subs">`);
rep(`bindLayout('m',()=>{ const L=layoutOf({layout:layoutRaw('m')}); $("#m-subs").value=foldersFor(L).join("\\n"); });\n  PRJ.bind('m');`,
`bindLayout('m',()=>{ const L=layoutOf({layout:layoutRaw('m')}); $("#m-subs").value=foldersFor(L).join("\\n"); camApply(); });
  PRJ.bind('m'); camBind();`);
rep('function layoutField(p,cur){', String.raw`/*__camCount*/
function camFields(){ const o=(n,l)=>'<option value="">Select…</option>'+Array.from({length:n},(x,i)=>'<option>'+(i+1)+'</option>').join("");
  return '<div class="row2"><div class="fld"><label for="m-cin">No. of Indoor cameras</label><select id="m-cin" name="cin" required>'+o(8)+'</select></div>'+
    '<div class="fld"><label for="m-cout">No. of Outdoor cameras</label><select id="m-cout" name="cout" required>'+o(20)+'</select></div></div>'+
    '<div class="fld"><span class="hint" id="m-camh" style="font-size:12px;color:var(--ink-2)">CCTV subfolders are made from these counts. Filled in from the Material Reconciliation sheet when it exists for the site code.</span></div>'; }
function camApply(){ const ta=$("#m-subs"), ci=$("#m-cin"), co=$("#m-cout"); if(!ta||!ci||!co) return;
  const isC=n=>/^11\.[12]\s/.test(n)&&/cctv/i.test(n), lines=ta.value.split("\n").map(x=>x.trim()).filter(Boolean);
  let at=lines.findIndex(isC); if(at<0) return;
  const rest=lines.filter(n=>!isC(n)), before=lines.slice(0,at).filter(n=>!isC(n)).length;
  const nin=+ci.value||0, nout=+co.value||0, t=[]; for(let k=0;k<nout;k++) t.push(""); for(let k=0;k<nin;k++) t.push("DOME ");
  let cams;
  if(!t.length) cams=["11.1 CCTV Camera Installation","11.2 CCTV Views on BOS PC"];
  else cams=t.map((x,k)=>"11.1 CCTV "+(k+1)).concat(t.map((x,k)=>"11.2 "+x+"CCTV "+(k+1)));
  ta.value=rest.slice(0,before).concat(cams,rest.slice(before)).join("\n"); }
let camMatP=null;
async function camFromMat(){ const c=$("#m-code"), ci=$("#m-cin"), co=$("#m-cout"), h=$("#m-camh"); if(!c||!ci) return;
  const code=String(c.value||"").trim().toUpperCase(); if(!code) return;
  try{ camMatP=camMatP||fetch("/api/materials",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({action:"list"})}).then(r=>r.json());
    const j=await camMatP; if(!j||!j.ok){ camMatP=null; return; }
    const m=(j.sites||[]).find(x=>String(x.ro||"").toUpperCase()===code); if(!m) { if(h) h.textContent="No Material Reconciliation sheet for "+code+" yet: choose the camera counts."; return; }
    let nin=0,nout=0; (m.items||[]).forEach(i=>{ const t=camType(i.desc||i.name||""); if(!t) return; const n=Math.max(Number(i.req)||0,(i.units||[]).length,0); if(t==="DOME") nin+=n; else nout+=n; });
    if(!nin&&!nout) return;
    ci.value=nin?String(Math.min(8,nin)):""; co.value=nout?String(Math.min(20,nout)):"";
    if(h) h.textContent="From the Material Reconciliation sheet of "+code+": "+nin+" indoor, "+nout+" outdoor"+(nin>8||nout>20?" (limited to 8 indoor / 20 outdoor)":"")+". You can change them.";
    camApply();
  }catch(e){ camMatP=null; } }
function camBind(){ const ci=$("#m-cin"), co=$("#m-cout"), c=$("#m-code"); if(!ci) return;
  ci.addEventListener("change",camApply); co.addEventListener("change",camApply);
  if(c){ c.addEventListener("change",camFromMat); c.addEventListener("blur",camFromMat); }
  const f=ci.closest("form"); if(f) f.addEventListener("change",e=>{ if(e.target!==ci&&e.target!==co) setTimeout(camApply,0); }); }
function layoutField(p,cur){`);
fs.writeFileSync(p, s);
console.log('[cam-count] indoor / outdoor camera drop-downs on New site folder');
