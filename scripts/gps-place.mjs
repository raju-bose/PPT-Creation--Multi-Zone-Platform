/**
 * Runs after camera-after.mjs. The camera shows the current place (area, city, district, state, PIN) under the GPS
 * coordinates, and stamps it as an extra line on every photo. The place name comes from BigDataCloud's free
 * reverse-geocoding service (no key); it is looked up again only after moving about 100 m.
 * If the lookup fails, photos are still stamped with latitude / longitude as before.
 */
import fs from 'node:fs';
import path from 'node:path';

const appPath = path.join(process.cwd(), 'public', 'assets', 'app.js');
const log = (...a) => console.log('[gps-place]', ...a);
let app = fs.readFileSync(appPath, 'utf8');
if (app.includes('function camPlace(')) { log('already applied'); process.exit(0); }
if (!app.includes('function camSavedView(')) { log('camera-after.mjs must run first. Stopping the build.'); process.exit(1); }

const PATCHES = [
  [`<span id="pc-gps">Waiting for GPS…</span>`, `<span id="pc-gps">Waiting for GPS…</span><br><span id="pc-place"></span>`],
  [`c.querySelector("#pc-sh").disabled=!g||!CAM.stream; };`, `c.querySelector("#pc-sh").disabled=!g||!CAM.stream; if(g) camPlace(g); };`],
  [`bh=fs*2+pad*2+Math.round(fs*0.35);`, `bh=fs*(CAM.place?3:2)+pad*2+Math.round(fs*0.35)*(CAM.place?2:1);`],
  [`pad,H-pad-fs-Math.round(fs*0.35),W-pad*2);`,
   `pad,H-pad-(fs+Math.round(fs*0.35))*(CAM.place?2:1),W-pad*2); if(CAM.place){ x.font="400 "+Math.round(fs*0.86)+"px "+ff; camFit(x,"📌 "+CAM.place,pad,H-pad-fs-Math.round(fs*0.35),W-pad*2); }`],
];
for (const [from, to] of PATCHES) {
  const n = app.split(from).length - 1;
  if (n !== 1) { log('NOT applied (found ' + n + ' times): ' + from.slice(0, 60) + ' Stopping the build.'); process.exit(1); }
  app = app.replace(from, () => to);
}

const helpers = String.raw`
/* ---------- place name for the GPS fix (shown in the camera and stamped on photos) ---------- */
function camDist(a,b){ const R=6371e3,r=Math.PI/180,dl=(b.lat-a.lat)*r,dn=(b.lng-a.lng)*r; const h=Math.sin(dl/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dn/2)**2; return 2*R*Math.asin(Math.sqrt(h)); }
async function camPlace(g){
  if(CAM.placeBusy || (CAM.placeAt && camDist(CAM.placeAt,g)<100)) return;
  CAM.placeBusy=true;
  try{
    const r=await fetch("https://api.bigdatacloud.net/data/reverse-geocode-client?latitude="+g.lat+"&longitude="+g.lng+"&localityLanguage=en");
    const j=await r.json(); const ad=(j.localityInfo&&j.localityInfo.administrative)||[];
    const dist=(ad.find(a=>a.adminLevel===5)||{}).name||"";
    const parts=[j.locality,j.city,dist,j.principalSubdivision].map(s=>String(s||"").replace(/ district$/i,"").trim()).filter(Boolean);
    const uniq=parts.filter((s,i)=>parts.findIndex(t=>t.toLowerCase()===s.toLowerCase())===i);
    const place=uniq.join(", ")+(j.postcode?" - "+j.postcode:"");
    if(place){ CAM.place=place; CAM.placeAt={lat:g.lat,lng:g.lng}; const el=document.getElementById("pc-place"); if(el) el.textContent="📌 "+place; }
  }catch(e){ const el=document.getElementById("pc-place"); if(el && !CAM.place) el.textContent="📌 Place name not available (no internet?)"; }
  finally{ CAM.placeBusy=false; }
}
`;
const end = app.lastIndexOf('})();');
app = app.slice(0, end) + helpers + app.slice(end);
fs.writeFileSync(appPath, app);
log('place name added to the camera');
