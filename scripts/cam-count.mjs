// New site folder: ask the number of Bullet, Varifocal and Dome cameras (1-20 each, required) as drop-downs before the
// subfolders are made, and make the CCTV subfolders (11.1 CCTV n, 11.2 BULLET|VF|DOME CCTV n) from those counts.
// The PPT CCTV slides follow these subfolders when the site has no IP Scheme yet (cctv-pages.mjs).
// If the site already has a Material Reconciliation sheet, the counts are filled in from it. Idempotent.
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
function camFields(){ const o='<option value="">Select…</option>'+Array.from({length:20},(x,i)=>"<option>"+(i+1)+"</option>").join("");
  const f=(id,l)=>'<div class="fld"><label for="m-'+id+'">No. of '+l+' cameras</label><select id="m-'+id+'" name="'+id+'" required>'+o+'</select></div>';
  return '<div class="row2">'+f("cbul","Bullet")+f("cvf","Varifocal")+f("cdome","Dome")+'</div>'+
    '<div class="fld"><span class="hint" id="m-camh" style="font-size:12px;color:var(--ink-2)">CCTV subfolders and PPT slides are made from these counts. Filled in from the Material Reconciliation sheet when it exists for the site code.</span></div>'; }
function camApply(){ const ta=$("#m-subs"), cb=$("#m-cbul"), cv=$("#m-cvf"), cd=$("#m-cdome"); if(!ta||!cb) return;
  const isC=n=>/^11\.[12]\s/.test(n)&&/cctv/i.test(n), lines=ta.value.split("\n").map(x=>x.trim()).filter(Boolean);
  let at=lines.findIndex(isC); if(at<0) return;
  const rest=lines.filter(n=>!isC(n)), before=lines.slice(0,at).filter(n=>!isC(n)).length;
  const t=[]; [[cb,"BULLET "],[cv,"VF "],[cd,"DOME "]].forEach(([e,x])=>{ for(let k=0;k<(+e.value||0);k++) t.push(x); });
  let cams;
  if(!t.length) cams=["11.1 CCTV Camera Installation","11.2 CCTV Views on BOS PC"];
  else cams=t.map((x,k)=>"11.1 CCTV "+(k+1)).concat(t.map((x,k)=>"11.2 "+x+"CCTV "+(k+1)));
  ta.value=rest.slice(0,before).concat(cams,rest.slice(before)).join("\n"); }
let camMatP=null;
async function camFromMat(){ const c=$("#m-code"), cb=$("#m-cbul"), cv=$("#m-cvf"), cd=$("#m-cdome"), h=$("#m-camh"); if(!c||!cb) return;
  const code=String(c.value||"").trim().toUpperCase(); if(!code) return;
  try{ camMatP=camMatP||fetch("/api/materials",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({action:"list"})}).then(r=>r.json());
    const j=await camMatP; if(!j||!j.ok){ camMatP=null; return; }
    const m=(j.sites||[]).find(x=>String(x.ro||"").toUpperCase()===code); if(!m) { if(h) h.textContent="No Material Reconciliation sheet for "+code+" yet: choose the camera counts."; return; }
    let nb=0,nv=0,nd=0; (m.items||[]).forEach(i=>{ const t=camType(i.desc||i.name||""); if(!t) return; const n=Math.max(Number(i.req)||0,(i.units||[]).length,0); if(t==="DOME") nd+=n; else if(t==="VF") nv+=n; else nb+=n; });
    if(!nb&&!nv&&!nd) return;
    const v=n=>n?String(Math.min(20,n)):""; cb.value=v(nb); cv.value=v(nv); cd.value=v(nd);
    if(h) h.textContent="From the Material Reconciliation sheet of "+code+": "+nb+" bullet, "+nv+" varifocal, "+nd+" dome"+(nb>20||nv>20||nd>20?" (limited to 20 each)":"")+". You can change them.";
    camApply();
  }catch(e){ camMatP=null; } }
function camBind(){ const sel=["#m-cbul","#m-cvf","#m-cdome"].map(x=>$(x)), ci=sel[0], c=$("#m-code"); if(!ci) return;
  sel.forEach(e=>e.addEventListener("change",camApply));
  if(c){ c.addEventListener("change",camFromMat); c.addEventListener("blur",camFromMat); }
  const f=ci.closest("form"); if(f) f.addEventListener("change",e=>{ if(!sel.includes(e.target)) setTimeout(camApply,0); }); }
function layoutField(p,cur){`);
fs.writeFileSync(p, s);
console.log('[cam-count] bullet / varifocal / dome camera drop-downs on New site folder');
