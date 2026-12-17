// IP scheme "Port Location": filled from the standard NRO document (ATG/FCC/IPC/MMS/BOS/EPS/OPT → IT ROOM,
// AMS → M STORE, Router/Switches/POE/NVR → IT Rack, Access Point → W STORE, cameras → VF-n / FX-n / DOME-n)
// when IPs are generated or the standard list is loaded; engineers can type or pick any other location. Idempotent.
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__ipPortLoc')) { console.log('[ip-port-loc] already applied'); process.exit(0); }
const rep = (a, b) => { if (s.split(a).length !== 2) { console.log('[ip-port-loc] anchor not found: ' + a.slice(0, 70) + '. Stopping the build.'); process.exit(1); } s = s.replace(a, () => b); };
// editable field with suggestions instead of a fixed list
rep(`const sel=(i,v)=>'<select data-ipr="'+i+'.port" '+(ro?'disabled':'')+' style="max-width:170px">'+IP_PORTS.map(p=>'<option'+(p===v?' selected':'')+'>'+esc(p)+'</option>').join("")+(v&&!IP_PORTS.includes(v)?'<option selected>'+esc(v)+'</option>':'')+'</select>';`,
    `const sel=(i,v)=>'<input data-ipr="'+i+'.port" list="ip-port-list" value="'+esc(v||"")+'" placeholder="Port location" '+(ro?'disabled':'')+' style="width:150px">'+(i===0||!document.getElementById("ip-port-list")?'<datalist id="ip-port-list">'+IP_LOCS.concat(IP_PORTS.filter(Boolean)).map(p=>'<option value="'+esc(p)+'">').join("")+'</datalist>':''); /*__ipPortLoc*/`);
// fill blanks when generating IPs and when loading the standard list
rep(`if(a==="gen"){ /*__ipAuto*/`, `if(a==="gen"){ /*__ipAuto*/ ipFillLoc(st.rows);`);
rep(`toast("Standard list loaded – fill the gateways and press Generate IPs"); return; }`, `ipFillLoc(st.rows); toast("Standard list loaded – fill the gateways and press Generate IPs"); return; }`);
// PPT table: blank location falls back to the standard one
rep(`[i+k+1,r.name||"",r.ip||"",r.port||""]`, `[i+k+1,r.name||"",r.ip||"",r.port||ipLoc(r.name)]`);
rep('const ip2n=s=>', String.raw`const IP_LOCS=["IT ROOM","IT Rack","M STORE","W STORE","Sales Room","Forecourt","Canopy","DU Island","Tank Farm","Office"];
function ipLoc(name){ const n=String(name||"").toUpperCase();
  const cam=n.match(/\b(VF|FX|DOME|DM|BULLET|PTZ)\b[^0-9]*(\d+)|CCTV\s*(\d+)\s*(DM|FX|VF)?/);
  if(/CCTV|CAMERA/.test(n)&&cam){ const t=(cam[1]||cam[4]||"VF").replace("DM","DOME"), k=cam[2]||cam[3]; return t+"-"+k; }
  if(/\bAMS\b|ACTIVITY/.test(n)) return "M STORE";
  if(/ACCESS POINT|\bAP\b|WI-?FI/.test(n)) return "W STORE";
  if(/ROUTER|SWITCH|\bPOE\b|\bL2\b|\bNVR\b|FIREWALL/.test(n)) return "IT Rack";
  if(/\bATG\b|\bFCC\b|\bIPC\b|\bMMS\b|BOS|DESKTOP|\bEPS\b|\bOPT\b|PRINTER/.test(n)) return "IT ROOM";
  return ""; }
function ipFillLoc(rows){ (rows||[]).forEach(r=>{ if(!r.port){ const l=ipLoc(r.name); if(l) r.port=l; } }); }
const ip2n=s=>`);
fs.writeFileSync(p, s); console.log('[ip-port-loc] applied');
