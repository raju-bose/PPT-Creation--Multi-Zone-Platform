/**
 * IP Scheme in the standard NRO format (certification document, sections 12 and 13):
 * each known device gets a fixed gateway offset (ATG GW+5, FCC GW+12, NVR GW+2, cameras GW+3 …),
 * "Generate IPs" saves the scheme at once so Material Reconciliation and Clearance pick it up,
 * and a "Standard NRO list" button fills the usual devices. Idempotent.
 */
import fs from 'node:fs';
import path from 'node:path';
const ap = path.join(process.cwd(), 'public', 'assets', 'app.js');
const log = (...a) => console.log('[ip-std]', ...a);
let js = fs.readFileSync(ap, 'utf8');
if (js.includes('/*__ipStd*/')) { log('already applied'); process.exit(0); }
const rep = (a, b) => { if (js.split(a).length !== 2) { log('anchor not found exactly once:', a.slice(0, 60)); process.exit(1); } js = js.replace(a, () => b); };

// 1) standard offsets, used by ipGen
rep('function ipGen(rows,net,cfg){', String.raw`/*__ipStd*/
function ipStdOff(name,net){ const n=String(name||"").toLowerCase();
  if(net==="cctv"){ if(/\bnvr\b|\bdvr\b/.test(n)) return 2; return null; }
  if(/router|\bisr\b|meraki|air ?fiber/.test(n)) return 0;
  if(/\batg\b/.test(n) && !/probe|sensor|sump/.test(n)) return 5;
  if(/\bfcc\b|fore ?court/.test(n)) return 12;
  if(/\bams\b|activity monitoring/.test(n)) return 14;
  if(/\bpoe\b/.test(n)) return 46;
  if(/switch/.test(n)) return /(\b|-|\s)2\b/.test(n.replace(/l2/g,"")) ? 36 : 16;
  if(/\beps\b|price sign/.test(n)) return 17;
  if(/\bipc\b|industrial pc/.test(n)) return 21;
  const o=n.match(/\bopt\b\D*(\d+)/); if(o) return 21+(+o[1]); if(/\bopt\b|outdoor payment/.test(n)) return 22;
  if(/\bmms\b|head ?count/.test(n)) return 32;
  if(/access point|\bap\b|wi-?fi/.test(n)) return 33;
  if(/desktop|\bbos\b|\bpc\b/.test(n)) return 41;
  return null; }
const IP_STD_LIST=[["ATG","main"],["FCC","main"],["AMS","main"],["IPC","main"],["MMS","main"],["Router","main"],["Desktop BOS PC","main"],["Cisco L2 Switch - 1","main"],["Cisco L2 Switch - 2","main"],["POE Switch","main"],["Access Point","main"],["EPS","main"],["OPT 1","main"],["OPT 2","main"],["OPT 3","main"],["OPT 4","main"],["OPT 5","main"],["OPT 6","main"],["NVR","cctv"]].concat(Array.from({length:15},(_,i)=>["CCTV "+(i+1)+(i<3?"DM":i<5?"FX":"VF"),"cctv"]));
function ipGen(rows,net,cfg){ ipGenStd(rows,net,cfg); }
function ipGenStd(rows,net,cfg){
  const st=ip2n(cfg.start), gw=ip2n(cfg.gw), mk=ip2n(cfg.mask);
  if(gw===null||mk===null) throw new Error((net==="cctv"?"CCTV":"Main")+" network: fill a valid gateway and subnet mask");
  if(((~mk)>>>0)&(((~mk)>>>0)+1)) throw new Error((net==="cctv"?"CCTV":"Main")+" network: subnet mask is not valid");
  const base=(gw&mk)>>>0, bc=(base|((~mk)>>>0))>>>0, inNet=x=>x!==null&&((x&mk)>>>0)===base&&x!==base&&x!==bc;
  const R=rows.filter(r=>r.net===net), used=new Set(), fixed=new Map();
  R.forEach(r=>{ const o=ipStdOff(r.name,net); if(o!==null && inNet(gw+o) && !used.has(gw+o)){ fixed.set(r,gw+o); used.add(gw+o); } });
  if(net==="cctv"){ let c=gw+3; R.forEach(r=>{ if(fixed.has(r)) return; while(used.has(c)) c++; if(inNet(c)){ fixed.set(r,c); used.add(c); c++; } }); }
  R.forEach(r=>{ if(!fixed.has(r) && inNet(ip2n(r.ip)) && ip2n(r.ip)!==gw && !used.has(ip2n(r.ip))) { fixed.set(r,ip2n(r.ip)); used.add(ip2n(r.ip)); } });
  let n=inNet(st)? st : gw+1;
  R.forEach(r=>{ if(fixed.has(r)) return; while(n===gw||used.has(n)) n++; if(!inNet(n)) throw new Error((net==="cctv"?"CCTV":"Main")+" network: subnet is full – use a bigger subnet"); fixed.set(r,n); used.add(n); n++; });
  R.forEach(r=>{ r.ip=n2ip(fixed.get(r)); r.gw=cfg.gw; r.mask=cfg.mask; r.std=ipStdOff(r.name,net)!==null||net==="cctv" ? "GW"+(fixed.get(r)-gw?"+"+(fixed.get(r)-gw):"") : ""; });
}
function ipGenOld(rows,net,cfg){`);

// 2) Generate saves at once, so the other pages get the IPs
rep('draw(); toast("IPs generated – check and Save");',
  'draw(); try{ await call("setIpScheme",{id:site.id,scheme:{main:st.main,cctv:st.cctv,rows:st.rows}}); site.ipScheme=Object.assign({main:st.main,cctv:st.cctv,rows:st.rows},{by:S.myName||"",at:Date.now()}); toast("IPs generated and saved – Material Reconciliation and Clearance now use them"); }catch(err){ toast("IPs generated, but could not save: "+errText(err)); }');

// 3) one-tap standard device list
rep('<button class="btn" data-ipx="add">+ Add device</button>', '<button class="btn" data-ipx="std">📋 Standard NRO list</button><button class="btn" data-ipx="add">+ Add device</button>');
rep('if(a==="add"){', 'if(a==="std"){ if(st.rows.length && !confirm("Replace the "+st.rows.length+" devices in the list with the standard NRO list ("+IP_STD_LIST.length+" devices)?")) return; st.rows=IP_STD_LIST.map(([name,net])=>({name,net,ip:"",gw:"",mask:"",port:""})); draw(); toast("Standard list loaded – fill the gateways and press Generate IPs"); return; }\n    if(a==="add"){');

fs.writeFileSync(ap, js);
log('standard IP offsets, save on generate, standard list');
