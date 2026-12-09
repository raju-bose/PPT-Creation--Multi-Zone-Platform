/**
 * Runs after gps-place.mjs. The photo stamp is written as separate lines so nothing is cut off on portrait photos:
 *   site code + name › subfolder
 *   📌 place name (when found)
 *   📍 latitude, longitude ±accuracy
 *   🕒 date and time (IST) + 👷 engineer   (bold, own line)
 */
import fs from 'node:fs';
import path from 'node:path';

const appPath = path.join(process.cwd(), 'public', 'assets', 'app.js');
const log = (...a) => console.log('[stamp-lines]', ...a);
let app = fs.readFileSync(appPath, 'utf8');
if (app.includes('/*stamp-lines*/')) { log('already applied'); process.exit(0); }
if (!app.includes('function camPlace(')) { log('gps-place.mjs must run first. Stopping the build.'); process.exit(1); }

const start = app.indexOf('const g=CAM.gps, fs=');
const endTok = '(S.myName||""),pad,H-pad,W-pad*2);';
const end = app.indexOf(endTok, start);
if (start < 0 || end < 0 || end - start > 3000) { log('stamp code not found. Stopping the build.'); process.exit(1); }

const code = String.raw`/*stamp-lines*/const g=CAM.gps, fs=Math.max(13,Math.round(Math.min(W,H)*0.026)), pad=Math.round(fs*0.7), gap=Math.round(fs*0.35), sm=Math.round(fs*0.9);
  const L=[["600",fs,CAM.site.code+" "+CAM.site.name+"  ›  "+CAM.folder.name]];
  if(CAM.place) L.push(["400",sm,"📌 "+CAM.place]);
  L.push(["400",sm,"📍 "+g.lat.toFixed(6)+", "+g.lng.toFixed(6)+"  ±"+g.acc+" m"]);
  L.push(["700",fs,"🕒 "+camIst(new Date())+" IST"+(S.myName?"    👷 "+S.myName:"")]);
  const bh=L.reduce((a,l)=>a+l[1]+gap,0)-gap+pad*2;
  const gr=x.createLinearGradient(0,H-bh-fs,0,H); gr.addColorStop(0,"rgba(0,0,0,0)"); gr.addColorStop(0.35,"rgba(0,0,0,.55)"); gr.addColorStop(1,"rgba(0,0,0,.72)");
  x.fillStyle=gr; x.fillRect(0,H-bh-fs,W,bh+fs); x.fillStyle="#fff"; x.shadowColor="rgba(0,0,0,.6)"; x.shadowBlur=2;
  const ff="system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif";
  let yy=H-bh+pad; L.forEach(l=>{ yy+=l[1]; x.font=l[0]+" "+l[1]+"px "+ff; camFit(x,l[2],pad,yy,W-pad*2); yy+=gap; });`;
app = app.slice(0, start) + code + app.slice(end + endTok.length);
fs.writeFileSync(appPath, app);
log('stamp written as separate lines with its own date/time line');
