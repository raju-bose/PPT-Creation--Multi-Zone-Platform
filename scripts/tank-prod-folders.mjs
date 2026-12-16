// Subfolders exactly like the Installation Certification Document:
//  - tank folders carry the site's own product for every tank (TANK 1 (HSD), TANK 3 (MS) …), not a fixed MS / HSD;
//  - a tank folder with any product label still maps to the same PPT place (older folders keep working);
//  - subfolders are listed in section order (01 Site Front first, 03.3 Jio Air Fiber after 03.2 …). Idempotent.
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__tankProd')) { console.log('[tank-prod-folders] already applied'); process.exit(0); }
const rep = (a, b) => { if (s.split(a).length !== 2) { console.log('[tank-prod-folders] anchor not found: ' + a.slice(0, 70) + '. Stopping the build.'); process.exit(1); } s = s.replace(a, () => b); };
rep('function foldersFor(L){ const r=foldersFor1(L);', String.raw`/*__tankProd*/
// put product v on tank number d, where the template puts it: "Sensor Tank 1 Sump (MS)", else "Tank 1 (MS) Sump"; "" = no product
function tankFmt(name,prodOf){ const sen=/sensor/i.test(String(name||""));
  return String(name||"").replace(/(tank(?: jb)? (\d+))( ?\([^)]*\))?( sump)?( ?\([^)]*\))?/ig,(m,a,d,p1,sump,p2)=>{ const v=prodOf(+d); if(v===null) return m; const pr=v? " ("+v+")" : "";
    return sen? a+(sump||"")+pr : a+pr+(sump||""); }); }
function tankCanon(name){ return tankFmt(name,d=>d===1?"MS":d===2?"HSD":""); }
function tankLabel(name,prods){ return tankFmt(name,d=>prods&&prods[d-1]?prods[d-1]:null); }
const foldSec=n=>(String(n).match(/^[\d.]+/)||[""])[0].split(".").filter(Boolean).map(Number);
function foldCmp(a,b){ const x=foldSec(a), y=foldSec(b); for(let i=0;i<Math.max(x.length,y.length);i++){ const d=(x[i]===undefined?-1:x[i])-(y[i]===undefined?-1:y[i]); if(d) return d; } return 0; }
function foldOrder(list,key){ return list.map((v,i)=>[v,i]).sort((a,b)=>foldCmp(key(a[0]),key(b[0]))||a[1]-b[1]).map(x=>x[0]); }
function foldSorted(site){ return foldOrder((site&&site.subfolders)||[],f=>f.name); }
function foldersFor(L){ return foldOrder(foldersFor2(L).map(n=>/tank/i.test(n)? tankLabel(n,L&&L.prods) : n),n=>n); }
function foldersFor2(L){ const r=foldersFor1(L);`);
rep('function tplName(name){', 'function tplName(name){ return tplName0(name) || (/tank/i.test(String(name||""))? tplName0(tankCanon(name)) : null); }\nfunction tplName0(name){');
rep(`'<div class="folds">'+(site.subfolders||[])`, `'<div class="folds">'+foldSorted(site)`);
fs.writeFileSync(p, s);
console.log('[tank-prod-folders] tank products in folder names, section order');
