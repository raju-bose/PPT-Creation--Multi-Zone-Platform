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
rep('["main","cctv"].forEach(n=>{ if(st.rows.some(r=>r.net===n)) ipGen(st.rows,n,st[n]); });',
  '{ const okIp=v=>/^\\d{1,3}(\\.\\d{1,3}){3}$/.test(String(v||"").trim()); const todo=["main","cctv"].filter(n=>st.rows.some(r=>r.net===n)&&okIp(st[n].gw)&&okIp(st[n].mask));'+
  ' if(!todo.length) throw new Error("Fill the Gateway and Subnet mask of the main or CCTV network"); todo.forEach(n=>ipGen(st.rows,n,st[n])); }');
js += `
;(function(){ /* fill Gateway + Subnet mask -> IPs generated and saved at once */
  const ok=v=>/^\\d{1,3}(\\.\\d{1,3}){3}$/.test(v)&&v.split(".").every(x=>+x<=255);
  let tm=0, last="";
  const run=net=>{ const v=f=>{ const x=document.querySelector('[data-ipc="'+net+'.'+f+'"]'); return x? x.value.trim() : ""; };
    if(!ok(v("gw"))||!ok(v("mask"))) return; const key=net+v("gw")+v("mask"); if(key===last) return; last=key;
    const g=document.querySelector('[data-ipx="gen"]'); if(g&&!g.disabled) g.click(); };
  const on=e=>{ const t=e.target; if(!t||!t.matches||!t.matches("[data-ipc]")) return; const net=t.dataset.ipc.split(".")[0];
    clearTimeout(tm); tm=setTimeout(()=>run(net), e.type==="input"? 900 : 0); };
  document.addEventListener("input",on,true); document.addEventListener("change",on,true);
})();
`;
fs.writeFileSync(ap, js);
log('gateway + subnet mask only, auto generate and save');
