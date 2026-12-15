/**
 * Faster photos: instead of one server call per thumbnail (/api/app?f=… then a redirect),
 * fetch direct storage links for all the photos in one call and use them in every <img>.
 * Falls back to /api/app?f=… for photos without a link yet. Idempotent.
 */
import fs from 'node:fs';
import path from 'node:path';
const ap = path.join(process.cwd(), 'public', 'assets', 'app.js');
const log = (...a) => console.log('[photo-links]', ...a);
let js = fs.readFileSync(ap, 'utf8');
if (js.includes('/*__photoLinks*/')) { log('already applied'); process.exit(0); }
const a = "function photoUrl(fileId,big){ return '/api/app?f='+encodeURIComponent(fileId)+(window.PRJ_MODE?'&scope=projects':''); }";
if (js.split(a).length !== 2) { log('anchor not found exactly once'); process.exit(1); }
js = js.replace(a, () => String.raw`/*__photoLinks*/
const PL={map:{},at:0,busy:false};
function photoUrl(fileId,big){ const u=PL.map[fileId]; if(u && Date.now()-PL.at<45*60e3) return u; return '/api/app?f='+encodeURIComponent(fileId)+(window.PRJ_MODE?'&scope=projects':''); }
async function plPrime(){ if(PL.busy||typeof S==="undefined"||!S.photos||!S.photos.length) return;
  const fresh=Date.now()-PL.at<45*60e3; const ids=S.photos.map(p=>p.assetId).filter(x=>x&&(!fresh||!PL.map[x])); if(!ids.length) return;
  PL.busy=true; try{ const all=fresh?ids:S.photos.map(p=>p.assetId).filter(Boolean); const m={};
    for(let i=0;i<all.length;i+=1000){ const r=await call("photoUrls",{fileIds:all.slice(i,i+1000)}); Object.assign(m,(r&&r.urls)||{}); }
    if(!fresh){ PL.map=m; PL.at=Date.now(); } else Object.assign(PL.map,m);
  }catch(_){} finally{ PL.busy=false; } }
setInterval(plPrime,3000); setTimeout(plPrime,400);`);
fs.writeFileSync(ap, js);
log('direct photo links in one call');
