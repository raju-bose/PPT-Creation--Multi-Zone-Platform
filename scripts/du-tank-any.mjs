// Any DU / Tank set-up (DU 1-6, Tanks 2-4), not only 2+2, 3+3 and 1+2. Folders and PPT places follow the counts,
// as in the ASF034 document (4 DU + 3 Tanks): OPT 1..2×DU, DU JB 1..DU (2 photos each), Sensor DU 1..DU Sump,
// FPL / Tank Sump / Tank JB / Sensor Tank Sump for every tank. Extra places are copies of the same template pages.
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__duTankAny')) { console.log('[du-tank-any] already applied'); process.exit(0); }
const rep = (a, b) => { if (s.split(a).length !== 2) { console.log('[du-tank-any] anchor not found: ' + a.slice(0, 70) + '. Stopping the build.'); process.exit(1); } s = s.replace(a, () => b); };
rep('const LAYOUTS=[["2DU2T","2 DU + 2 Tanks (Bodhgaya template)",2,2],["3DU3T","3 DU + 3 Tanks (ORT015 layout)",3,3],["1DU2T","1 DU + 2 Tanks",1,2],["4DU2T","4 DU + 2 Tanks",4,2],["4DU3T","4 DU + 3 Tanks",4,3]];',
  `const LAYOUTS=[["2DU2T","2 DU + 2 Tanks (Bodhgaya template)",2,2],["3DU3T","3 DU + 3 Tanks (ORT015 layout)",3,3],["1DU2T","1 DU + 2 Tanks",1,2],["4DU2T","4 DU + 2 Tanks",4,2],["4DU3T","4 DU + 3 Tanks",4,3]];/*__duTankAny*/
for(let d=1;d<=6;d++) for(let t=2;t<=4;t++){ const k=d+"DU"+t+"T"; if(!LAYOUTS.some(l=>l[0]===k)) LAYOUTS.push([k,d+" DU + "+t+" Tanks",d,t]); }
LAYOUTS.sort((a,b)=>a[2]-b[2]||a[3]-b[3]);`);
rep('const DEF_PROD=["MS","HSD","MS"];', 'const DEF_PROD=["MS","HSD","MS","HSD"];');
rep('prods=[0,1,2].map(i=>prods[i]||DEF_PROD[i]).slice(0,L[3]);', 'prods=Array.from({length:L[3]},(x,i)=>prods[i]||DEF_PROD[i]||"MS");');
rep('function makeVariant(du,tank,prods){', String.raw`function makeVariant(du,tank,prods){
  if(du<=4&&tank<=3) return makeVariant0(du,tank,prods);
  prods=(prods&&prods.length?prods:DEF_PROD).slice(); while(prods.length<tank) prods.push(DEF_PROD[prods.length]||"MS");
  const key="x"+du+"/"+tank+"/"+prods.join(","); if(VARIANT[key]) return VARIANT[key];
  const base=makeVariant0(Math.min(du,4),Math.min(tank,3),prods.slice(0,3)), P=TPLX.pages, pg=n=>cloneJ(P[n-1]);
  const out=base.pages.map(x=>x);
  const after=(test,pages)=>{ let i=-1; out.forEach((x,j)=>{ if(test(x)) i=j; }); if(i<0) i=out.length-1; const n0=out[i].n; pages.forEach((x,k)=>x.n=Math.floor(n0)+0.6+k*0.01); out.splice(i+1,0,...pages); };
  const has=f=>x=>x.slots.some(sl=>sl.f===f);
  const page=(n,keep,names,caps)=>{ const g=pg(n); g.slots=g.slots.slice(0,keep).map((sl,i)=>Object.assign(sl,{f:names[i]})); g.els=g.els.filter(e=>e.cap===undefined||e.cap<keep);
    g.els.forEach(e=>{ if(e.cap!==undefined&&caps[e.cap]!=null){ e.t=caps[e.cap]; e.tw=Math.min(e.w>1?e.w:3,e.t.length*0.12); } }); return g; };
  const chunk=(a,n)=>{ const r=[]; for(let i=0;i<a.length;i+=n) r.push(a.slice(i,i+n)); return r; };
  if(du>4){
    const opt=[]; for(let k=9;k<=2*du;k++) opt.push(k);
    after(has("9.1 OPT 8"),chunk(opt,4).map(c=>page(22,c.length,c.map(k=>"9.1 OPT "+k),c.map(k=>"OPT "+k))));
    const dj=[]; for(let k=5;k<=du;k++) dj.push(page(30,2,["9.5.2 DU JB "+k+" - Photo 1","9.5.2 DU JB "+k+" - Photo 2"],["DU JB "+k,"DU JB "+k]));
    after(has("9.5.2 DU JB 4 - Photo 1"),dj);
    const ds=[]; for(let k=5;k<=du;k++) ds.push(k);
    after(has("9.6 Sensor DU 4 Sump"),chunk(ds,2).map(c=>page(32,c.length,c.map(k=>"9.6 Sensor DU "+k+" Sump"),c.map(k=>"DU "+k+" Sump"))));
  }
  if(tank>3){
    const tk=[]; for(let k=4;k<=tank;k++) tk.push(k); const T=k=>prods[k-1]||"";
    after(has("9.2 FPL TANK 3"),chunk(tk,2).map(c=>page(24,c.length,c.map(k=>"9.2 FPL TANK "+k),c.map(k=>"TANK "+k+" ("+T(k)+")"))));
    after(has("9.4 Tank 3 Sump"),tk.map(k=>{ const g=page(27,3,["9.4 Tank "+k+" Sump","9.4 Tank "+k+" Riser Cap Lock","9.4 Tank "+k+" Manual Dip Lock"],{}); g.els.forEach(e=>{ if(/^TANK 2/.test(e.t)) e.t="TANK "+k+" :"+T(k); }); return g; }));
    after(has("9.5.1 Tank JB 3"),chunk(tk,2).map(c=>page(29,c.length,c.map(k=>"9.5.1 Tank JB "+k),c.map(k=>"TANK JB "+k+" ("+T(k)+")"))));
    after(has("9.6 Sensor Tank 3 Sump"),chunk(tk,2).map(c=>page(31,c.length,c.map(k=>"9.6 Sensor Tank "+k+" Sump"),c.map(k=>"Tank "+k+" Sump ("+T(k)+")"))));
  }
  const set=new Set(); out.forEach(pp=>pp.slots.forEach(sl=>set.add(sl.f)));
  return VARIANT[key]={pages:out,folders:set};
}
function makeVariant0(du,tank,prods){`);
rep('[[2,2],[3,3],[1,2],[4,2],[4,3]].forEach(([d,t])=>{', 'LAYOUTS.map(l=>[l[2],l[3]]).forEach(([d,t])=>{');
s = s.split('const n=/3T$/.test(k)?3:2;').join('const n=/[34]T$/.test(k)?3:2;').split('.hidden=!/3T$/.test(').join('.hidden=!/[34]T$/.test(');
fs.writeFileSync(p, s);
console.log('[du-tank-any] DU 1-6 / Tanks 2-4 set-ups');
