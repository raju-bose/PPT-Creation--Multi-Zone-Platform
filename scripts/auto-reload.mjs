/**
 * Auto refresh: every 15 minutes the page reloads itself, so everyone sees the newest data and the newest
 * version of the platform. It waits while the person is busy: a dialog or photo viewer is open, a field is
 * being typed in, the camera is open or photos are still uploading. It then tries again every minute.
 * A page in a background tab reloads as soon as it is shown again. Idempotent.
 */
import fs from 'node:fs';
import path from 'node:path';
const ap = path.join(process.cwd(), 'public', 'assets', 'app.js');
let js = fs.readFileSync(ap, 'utf8');
if (js.includes('/*__autoReload*/')) { console.log('[auto-reload] already applied'); process.exit(0); }
js += String.raw`
/*__autoReload*/
(function(){
  const EVERY=15*60*1000, t0=Date.now();
  function busy(){
    const ov=document.getElementById("overlay"); if(ov&&ov.children.length) return true;
    const a=document.activeElement; if(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)&&a.type!=="button") return true;
    const pc=document.getElementById("pcam"); if(pc&&!pc.hidden) return true;
    const q=document.getElementById("queue"); if(q&&/Uploading|Waiting|Queued|Retry|%/i.test(q.innerText||"")) return true;
    if(document.querySelector("video:not([paused])")&&[...document.querySelectorAll("video")].some(v=>!v.paused)) return true;
    return false;
  }
  function due(){ return Date.now()-t0>=EVERY; }
  function go(){ if(!due()||document.hidden||busy()) return; location.reload(); }
  setInterval(go,60000);
  document.addEventListener("visibilitychange",()=>{ if(!document.hidden) setTimeout(go,1500); });
})();
`;
fs.writeFileSync(ap, js);
console.log('[auto-reload] added');
