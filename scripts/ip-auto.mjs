/**
 * IP Scheme: only Gateway and Subnet mask are filled; every device's IP comes from the standard formula
 * (ATG GW+5, FCC GW+12, NVR GW+2, cameras from GW+3 …, others from GW+1). As soon as both boxes of a network
 * hold a valid value the IPs are generated and saved, so Material Reconciliation and Clearance pick them up.
 */
import fs from 'node:fs';
import path from 'node:path';
const ap = path.join(process.cwd(), 'public', 'assets', 'app.js');
const log = (...a) => console.log('[ip-auto]', ...a);
let js = fs.readFileSync(ap, 'utf8');
if (js.includes('/*__ipAuto*/')) { log('already applied'); process.exit(0); }
const rep = (a, b) => { if (js.split(a).length !== 2) { log('anchor not found exactly once:', a.slice(0, 60)); process.exit(1); } js = js.replace(a, () => b); };
rep(`Start IP '+inp("main","start","192.168.1.10")+' Gateway`, `Gateway`);
rep(`Start IP '+inp("cctv","start","192.168.2.10")+' Gateway`, `Gateway`);
rep('if(a==="gen"){ try{', 'if(a==="gen"){ /*__ipAuto*/ st.main.start=""; st.cctv.start=""; try{');
js += `
;(function(){ /* fill Gateway + Subnet mask -> IPs generated and saved at once */
  const ok=v=>/^\\d{1,3}(\\.\\d{1,3}){3}$/.test(v)&&v.split(".").every(x=>+x<=255);
  document.addEventListener("change",e=>{ const t=e.target; if(!t||!t.matches||!t.matches("[data-ipc]")) return;
    const net=t.dataset.ipc.split(".")[0], v=f=>{ const x=document.querySelector('[data-ipc="'+net+'.'+f+'"]'); return x? x.value.trim() : ""; };
    if(!ok(v("gw"))||!ok(v("mask"))) return;
    const g=document.querySelector('[data-ipx="gen"]'); if(g&&!g.disabled) g.click(); });
})();
`;
fs.writeFileSync(ap, js);
log('gateway + subnet mask only, auto generate and save');
