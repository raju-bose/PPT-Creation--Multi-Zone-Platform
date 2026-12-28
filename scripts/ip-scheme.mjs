/**
 * IP Scheme per site: devices from the material callout sheet, auto IPs from start IP / gateway / subnet mask
 * (separate CCTV network), port location per device, save to the site, export Excel / PDF.
 */
import fs from 'node:fs';
import path from 'node:path';
const ap = path.join(process.cwd(), 'public', 'assets', 'app.js');
const log = (...a) => console.log('[ip-scheme]', ...a);
let js = fs.readFileSync(ap, 'utf8');
if (js.includes('data-act="ip-scheme"')) { log('already applied'); process.exit(0); }
const rep = (a, b) => { if (js.split(a).length !== 2) { log('anchor not found exactly once:', a.slice(0, 60)); process.exit(1); } js = js.replace(a, () => b); };
rep(`'<button class="btn" data-act="zip-site" `, `'<button class="btn" data-act="ip-scheme" style="border-color:#1565c0;color:#1565c0">🌐 IP Scheme</button>'+'<button class="btn" data-act="zip-site" `);
rep('if(act==="add-tpl") addTemplateFolders();', 'if(act==="add-tpl") addTemplateFolders(); if(act==="ip-scheme") ipScheme();');
rep('/* ---------- PPT template helpers ---------- */', String.raw`/* ---------- IP scheme ---------- */
/* device type from a name: "C1121X-8PLTEP ROUTER" and "Router" both → router; cameras of every kind → camera */
function devKey(n){const s=String(n||"").toLowerCase();
 const T=[["fpl",/fill pipe/],["rpl",/riser/],["lock",/\block\b|padlock/],["poe",/poe/],["l2",/\bl2\b|managed switch|lan switch|ms120-24(?!p)/],["router",/router|c11\d\d/],["wifi",/wi-?fi|access point|\bap\b/],["nvr",/\bnvr\b|video recorder/],["hdd",/\bhdd\s*-?\s*\d*\b|hard dis/],
  ["acc",/junction box|mounting|bracket|multi(?:ple)?\s*-?\s*dimension(?:al)?/],["camera",/camera|\bcam\b|cctv|dome|bullet|varifocal|ptz/],["atg",/\batg\b|tank gaug|in-tank/],["fcc",/\bfcc\b|fore ?court controller/],["opt",/\bopt\b|payment terminal/],["ipc",/\bipc\b|industrial pc/],
  ["ams",/\bams\b|activity monitoring/],["eps",/\beps\b|price sign/],["mms",/\bmms\b|head ?count|man ?power/],["monitor",/monitor(?!ing)/],["desktop",/desktop|bos ?pc|back ?office|\bpc\b|hp 280/],
  ["hooter",/hooter/],["ack",/\back\b|acknowledg/],["sensor",/sensor/]];
 for(const [k,re] of T) if(re.test(s)) return k; return "";}
function devNo(n){const t=String(n||"");const m=t.match(/(\d+)\s*$/)||t.match(/(?:cctv|camera|cam|l2|hdd|opt|du)\s*[-#]?\s*(\d+)/i);return m?+m[1]:0}
/* pairs Excel rows X with target rows R (same type; numbered ones by number, then in order). Returns [[x,r],...] */
function devPair(X,R,nameOf){const used=new Set(),out=[];const by={};R.forEach((r,i)=>{const k=devKey(nameOf(r));if(k)(by[k]=by[k]||[]).push(i)});
 const nk=v=>String(v||"").toLowerCase().replace(/[^a-z0-9]/g,"");
 X.forEach(x=>{let j=R.findIndex((r,i)=>!used.has(i)&&nk(nameOf(r))===nk(x.name));
  if(j<0){const k=devKey(x.name)||(x.net==="cctv"?"camera":""),L=(by[k]||[]).filter(i=>!used.has(i));if(L.length){const no=devNo(x.name),all=by[k];j=no&&all[no-1]!==undefined&&!used.has(all[no-1])?all[no-1]:L[0]}}
  if(j>=0){used.add(j);out.push([x,R[j]])}else out.push([x,null])});return out}
const IP_DEV=/vsat|\bl2\b|\bpoe\b|fore ?court|price sign|head count|desktop|cabinet|cctv|camera|\bcam\b|nvr|dvr|\bipc\b|industrial pc|fcc|forecourt|controller|atg|\bpc\b|computer|bos|router|switch|access point|\bap\b|wifi|wi-fi|ups|printer|\bopt\b|outdoor payment|edc|pos\b|mms|ams|activity monitoring|display|server|firewall|modem|tablet|kiosk|instrument panel|epaper|e-paper|biometric|vms|lan|dispens|\bdu\b|tank|probe|gateway|smart|sensor hub|instrument/i;
const IP_NO=/multi(?:ple)?\s*-?\s*dimension(?:al)?|cable|junction|mounting|holder|bracket|\bpole\b|\block\b|\bcap\b|\bcpl\b|coupler|probe|float|sensor|\bkit\b|\bhdd\b|hard disk|\bmonitor\b|\brack\b|seal[ae]nt|\bpipe\b|annunciator|\back\.?\s*switch|hooter|battery|connector|patch cord|conduit|gland|screw|\bmount\b/i;
const IP_CCTV=/cctv|camera|\bcam\b|nvr|dvr/i;
const ipIsDev=n=>IP_DEV.test(n)&&!IP_NO.test(n);
const IP_PORTS=[""].concat(
  Array.from({length:24},(_,i)=>"Switch-1 Port "+(i+1)), Array.from({length:24},(_,i)=>"Switch-2 Port "+(i+1)),
  Array.from({length:16},(_,i)=>"PoE Switch Port "+(i+1)), Array.from({length:16},(_,i)=>"NVR PoE Port "+(i+1)),
  Array.from({length:4},(_,i)=>"Router LAN "+(i+1)), ["Firewall LAN","Wi-Fi","Direct to IT Rack","Other"]);
const ip2n=s=>{ const p=String(s||"").trim().split("."); if(p.length!==4||p.some(x=>!/^\d{1,3}$/.test(x)||+x>255)) return null; return ((+p[0]<<24)>>>0)+(+p[1]<<16)+(+p[2]<<8)+(+p[3]); };
const n2ip=n=>[n>>>24,(n>>>16)&255,(n>>>8)&255,n&255].join(".");
function ipGen(rows,net,cfg){
  const st=ip2n(cfg.start), gw=ip2n(cfg.gw), mk=ip2n(cfg.mask);
  if(st===null||gw===null||mk===null) throw new Error((net==="cctv"?"CCTV":"Main")+" network: fill a valid start IP, gateway and subnet mask");
  if(((~mk)>>>0)&(((~mk)>>>0)+1)) throw new Error((net==="cctv"?"CCTV":"Main")+" network: subnet mask is not valid");
  const base=(gw&mk)>>>0, bc=(base|((~mk)>>>0))>>>0;
  if(((st&mk)>>>0)!==base) throw new Error((net==="cctv"?"CCTV":"Main")+" network: start IP is not in the gateway's subnet");
  const used=new Set(rows.filter(r=>r.net===net&&ip2n(r.ip)!==null).map(r=>ip2n(r.ip)));
  let n=st; rows.filter(r=>r.net===net).forEach(r=>{ if(ip2n(r.ip)!==null && (((ip2n(r.ip)&mk)>>>0)===base)){ r.gw=cfg.gw; r.mask=cfg.mask; return; } while(n===gw||n===base||used.has(n)) n++; if(n>=bc) throw new Error((net==="cctv"?"CCTV":"Main")+" network: subnet is full – use a bigger subnet"); r.ip=n2ip(n); used.add(n); r.gw=cfg.gw; r.mask=cfg.mask; n++; });
}
function ipDevicesFromRows(rows,all){
  const out=[]; let hi=-1, ni=-1, qi=-1;
  const isNum=x=>/^\d+(\.\d+)?$/.test(String(x).trim());
  for(let i=0;i<Math.min(rows.length,40);i++){ const r=rows[i].map(v=>String(v).toLowerCase().trim());
    const pick=re=>r.findIndex(c=>re.test(c));
    let a=pick(/description|desc\b/); if(a<0) a=pick(/material|equipment|particular|device|item name|product|\bitem\b|name/);
    const b=pick(/qty|quantity|\bnos\b|count|\bunits?\b/);
    if(a>=0 && r.filter(Boolean).length>=2){ hi=i; ni=a; qi=b; break; } }
  if(ni>=0){ // if the chosen column is mostly codes, use the column with the most device-like text
    const col=k=>rows.slice(hi+1).map(r=>String(r[k]||"")); const score=k=>col(k).filter(x=>ipIsDev(x)).length;
    const w=(rows[hi]||[]).length; let best=ni; for(let k=0;k<w;k++) if(score(k)>score(best)) best=k; ni=best; }
  rows.slice(hi+1).forEach(r=>{ const c=r.map(v=>String(v).replace(/\s+/g," ").trim());
    const name=ni>=0? c[ni] : c.find(x=>x&&!isNum(x)&&x.length>2); if(!name||isNum(name)) return; if(!all && !ipIsDev(name)) return;
    let q=qi>=0? parseFloat(c[qi]) : parseFloat(c.find(isNum)||"1"); if(isNaN(q)) q=1; q=Math.min(Math.round(q),200); if(q<=0) return;
    for(let k=1;k<=q;k++) out.push({name:q>1? name+" "+k : name, net:IP_CCTV.test(name)?"cctv":"main", ip:"", gw:"", mask:"", port:""}); });
  return out;
}
function ipScheme(){
  const site=S.sites.find(s=>s.id===S.siteId); if(!site) return;
  const old=site.ipScheme||{};
  const st={main:Object.assign({start:"",gw:"",mask:"255.255.255.0"},old.main), cctv:Object.assign({start:"",gw:"",mask:"255.255.255.0"},old.cctv), rows:(old.rows||[]).map(r=>Object.assign({},r))};
  const ro=!!S.viewOnly;
  const ov=document.createElement("div"); ov.id="ipov";
  ov.style.cssText="position:fixed;inset:0;z-index:2147482000;background:var(--bg,#fff);overflow:auto;padding:14px;font-size:14px";
  document.body.appendChild(ov);
  const inp=(k,f,ph)=>'<input data-ipc="'+k+'.'+f+'" value="'+esc(st[k][f]||"")+'" placeholder="'+ph+'" style="width:140px;padding:6px;border:1px solid #bbb;border-radius:6px" '+(ro?'disabled':'')+'>';
  const draw=()=>{
    const sel=(i,v)=>'<select data-ipr="'+i+'.port" '+(ro?'disabled':'')+' style="max-width:170px">'+IP_PORTS.map(p=>'<option'+(p===v?' selected':'')+'>'+esc(p)+'</option>').join("")+(v&&!IP_PORTS.includes(v)?'<option selected>'+esc(v)+'</option>':'')+'</select>';
    const tbl=net=>{ const rs=st.rows.map((r,i)=>[r,i]).filter(([r])=>r.net===net);
      return '<table style="border-collapse:collapse;width:100%;margin:6px 0 16px"><tr style="background:#1565c0;color:#fff"><th style="padding:6px">#</th><th>Device</th><th>Network</th><th>IP address</th><th>Subnet mask</th><th>Gateway</th><th>Make / Model</th><th>Serial no.</th><th>Port location</th><th></th></tr>'+
      (rs.length? rs.map(([r,i],k)=>'<tr style="border-bottom:1px solid #ddd"><td style="padding:4px">'+(k+1)+'</td><td><input data-ipr="'+i+'.name" value="'+esc(r.name)+'" '+(ro?'disabled':'')+' style="width:180px"></td><td><select data-ipr="'+i+'.net" '+(ro?'disabled':'')+'><option value="main"'+(r.net==="main"?' selected':'')+'>Main</option><option value="cctv"'+(r.net==="cctv"?' selected':'')+'>CCTV</option></select></td><td><input data-ipr="'+i+'.ip" value="'+esc(r.ip||"")+'" '+(ro?'disabled':'')+' style="width:120px"></td><td>'+esc(r.mask||"")+'</td><td>'+esc(r.gw||"")+'</td><td><input data-ipr="'+i+'.make" value="'+esc(r.make||"")+'" placeholder="Make" '+(ro?'disabled':'')+' style="width:80px"><input data-ipr="'+i+'.model" value="'+esc(r.model||"")+'" placeholder="Model" '+(ro?'disabled':'')+' style="width:100px"></td><td><input data-ipr="'+i+'.sn" value="'+esc(r.sn||"")+'" '+(ro?'disabled':'')+' style="width:120px"></td><td>'+sel(i,r.port||"")+'</td><td>'+(ro?'':'<button class="btn" data-ipdel="'+i+'" title="Remove">✕</button>')+'</td></tr>').join("") : '<tr><td colspan="10" style="padding:8px;color:#888">No devices yet</td></tr>')+'</table>'; };
    ov.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><h2 style="margin:0">🌐 IP Scheme · '+esc(site.code+" "+site.name)+'</h2><button class="btn" data-ipx="close">✕ Close</button></div>'+
      (old.by? '<p style="color:#666;margin:4px 0">Last saved by '+esc(old.by)+(old.at?' · '+new Date(old.at).toLocaleString():'')+'</p>':'')+
      '<div style="display:flex;gap:16px;flex-wrap:wrap;margin:10px 0"><fieldset style="border:1px solid #ccc;border-radius:8px;padding:8px"><legend><b>Main network</b></legend>Start IP '+inp("main","start","192.168.1.10")+' Gateway '+inp("main","gw","192.168.1.1")+' Subnet mask '+inp("main","mask","255.255.255.0")+'</fieldset>'+
      '<fieldset style="border:1px solid #ccc;border-radius:8px;padding:8px"><legend><b>CCTV network</b></legend>Start IP '+inp("cctv","start","192.168.2.10")+' Gateway '+inp("cctv","gw","192.168.2.1")+' Subnet mask '+inp("cctv","mask","255.255.255.0")+'</fieldset></div>'+
      '<div class="btns" style="margin:0 0 10px">'+(ro?'':'<button class="btn" data-ipx="xl">📥 Fetch serial no. &amp; IP from subfolders</button><button class="btn" data-ipx="mat">📦 Load devices from Material Evaluation</button><button class="btn" data-ipx="sheet">📄 Load devices from material callout sheet</button><button class="btn" data-ipx="add">+ Add device</button><button class="btn pri" data-ipx="gen">⚙ Generate IPs</button><button class="btn pri" data-ipx="save">💾 Save</button>')+
      '<button class="btn" data-ipx="xlsx">⬇ Export Excel</button><button class="btn" data-ipx="pdf">⬇ Export PDF</button></div>'+
      '<h3 style="margin:8px 0 0">Main network devices</h3>'+tbl("main")+'<h3 style="margin:8px 0 0">CCTV devices</h3>'+tbl("cctv");
  };
  const sync=()=>{ ov.querySelectorAll("[data-ipc]").forEach(e=>{ const [k,f]=e.dataset.ipc.split("."); st[k][f]=e.value.trim(); });
    ov.querySelectorAll("[data-ipr]").forEach(e=>{ const [i,f]=e.dataset.ipr.split("."); if(st.rows[+i]) st.rows[+i][f]=f==="name"?e.value:e.value.trim(); }); };
  const out=()=>{ sync(); const R=net=>st.rows.filter(r=>r.net===net).map((r,i)=>({"S.No":i+1,"Device":r.name,"IP Address":r.ip||"","Subnet Mask":r.mask||st[net].mask||"","Gateway":r.gw||st[net].gw||"","Port Location":r.port||""})); return {main:R("main"),cctv:R("cctv")}; };
  /* serial numbers / IPs from Excel files in the site's subfolders: fills empty boxes, adds devices not in the list */
  const ipFromExcel=async auto=>{ try{ const j=await (await fetch("/api/ipscheme?ro="+encodeURIComponent(site.code),{credentials:"same-origin",cache:"no-store"})).json();
      const X=((j&&j.excel)||{}).rows||[]; if(!X.length){ if(!auto) toast("No serial no. / IP Excel found in this site's subfolders"); return; }
      let add=0,fill=0;
      devPair(X,st.rows,r=>r.name).forEach(([x,r])=>{
        if(r){ ["ip","sn","make","model","gw","mask"].forEach(f=>{ if(!r[f]&&x[f]){ r[f]=x[f]; fill++; } }); }
        else { st.rows.push({name:x.name,net:x.net,ip:x.ip||"",gw:x.gw||"",mask:x.mask||"",port:"",make:x.make||"",model:x.model||"",sn:x.sn||""}); add++; } });
      draw(); toast((auto?"Filled from site Excel: ":"")+add+" devices added, "+fill+" values filled – check and Save"); }catch(err){ if(!auto) toast("Could not read the Excel: "+errText(err)); } };
  ov.addEventListener("change",e=>{ if(e.target.matches('[data-ipr$=".net"]')){ sync(); draw(); } });
  if(!st.rows.length && !ro) ipFromExcel(true);
  ov.addEventListener("click",async e=>{
    const d=e.target.closest("[data-ipdel]"); if(d){ sync(); st.rows.splice(+d.dataset.ipdel,1); draw(); return; }
    const b=e.target.closest("[data-ipx]"); if(!b) return; e.stopPropagation(); const a=b.dataset.ipx;
    if(a==="close"){ ov.remove(); return; }
    if(a==="xl"){ sync(); await ipFromExcel(false); try{ const r=await (await fetch("/api/ipscheme",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({ro:site.code})})).json(); if(r.ok&&r.mat&&r.mat.filled) toast("Material Reconciliation: "+r.mat.filled+" serial no./IP filled too"); }catch(e){} return; }
    sync();
    if(a==="add"){ const nm=prompt("Device name (e.g. CCTV Camera 5, BOS PC)"); if(nm){ st.rows.push({name:nm.trim(),net:IP_CCTV.test(nm)?"cctv":"main",ip:"",gw:"",mask:"",port:""}); draw(); } return; }
    if(a==="gen"){ try{ ["main","cctv"].forEach(n=>{ if(st.rows.some(r=>r.net===n)) ipGen(st.rows,n,st[n]); }); draw(); toast("IPs generated – check and Save"); }catch(err){ alert(err.message); } return; }
    if(a==="save"){ try{ await call("setIpScheme",{id:site.id,scheme:{main:st.main,cctv:st.cctv,rows:st.rows}}); site.ipScheme=Object.assign({main:st.main,cctv:st.cctv,rows:st.rows},{by:S.myName||"",at:Date.now()}); toast("IP scheme saved"); }catch(err){ toast("Could not save: "+errText(err)); } return; }
    if(a==="mat"){ try{ const r=await fetch("/api/materials",{method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",body:JSON.stringify({action:"list"})}).then(x=>x.json());
        if(!r.ok) throw new Error(r.error||"could not load");
        const code=String(site.code||"").trim().toUpperCase(); const m=(r.sites||[]).find(x=>String(x.ro||"").toUpperCase()===code);
        if(!m||!(m.items||[]).length){ alert("No Material Evaluation saved for "+code+" on the Material Reconciliation page. Upload the sheet there first, or use “Load devices from material callout sheet”."); return; }
        const devs=ipDevicesFromRows([["Description","Qty"]].concat(m.items.map(i=>[i.desc||"",String(i.req==null?"1":i.req)])));
        if(!devs.length){ alert("No network devices found in the Material Evaluation for "+code+"."); return; }
        if(st.rows.length && !confirm("Replace the "+st.rows.length+" devices in the list with "+devs.length+" devices from the Material Evaluation of "+code+"?")) return;
        st.rows=devs; try{ ["main","cctv"].forEach(n=>{ if(st[n].start&&st[n].gw&&st.rows.some(r=>r.net===n)) ipGen(st.rows,n,st[n]); }); }catch(_){}
        draw(); toast(devs.length+" devices loaded from "+(m.file||"Material Evaluation"));
      }catch(err){ toast("Could not load the Material Evaluation: "+errText(err)); } return; }
    if(a==="sheet"){ const f=document.createElement("input"); f.type="file"; f.accept=".xlsx,.xls,.xlsm,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/vnd.ms-excel.sheet.macroEnabled.12,text/csv"; f.style.display="none"; document.body.appendChild(f);
      f.onchange=async()=>{ const file=f.files&&f.files[0]; f.remove(); if(!file) return;
        try{ await loadScript(LIB.xlsx); const X=window.XLSX; const wb=X.read(new Uint8Array(await file.arrayBuffer()),{type:"array"}); let devs=[]; const sheets=wb.SheetNames.map(n=>X.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:false,defval:""}));
          const sr=ipFromSrSheets(sheets);
          if(sr && sr.rows.length){ if(st.rows.length && !confirm("Replace the "+st.rows.length+" devices in the list with "+sr.rows.length+" devices (with their IPs) from "+file.name+"?")) return;
            st.rows=sr.rows; ["main","cctv"].forEach(n=>{ if(sr[n].gw) st[n].gw=sr[n].gw; if(sr[n].mask) st[n].mask=sr[n].mask;
              const ips=st.rows.filter(r=>r.net===n&&r.ip).map(r=>ip2n(r.ip)).sort((a,b)=>a-b); if(ips.length && !st[n].start) st[n].start=n2ip(ips[0]); });
            draw(); toast(sr.rows.length+" devices with IPs loaded from "+file.name+" – check and Save"); return; }
          sheets.forEach(rs=>{ devs=devs.concat(ipDevicesFromRows(rs)); });
          if(!devs.length){ let allD=[]; sheets.forEach(rs=>{ allD=allD.concat(ipDevicesFromRows(rs,true)); });
            if(!allD.length){ alert("Could not find any items in "+file.name+". Check that the sheet has a Material/Description column and a Qty column."); return; }
            if(!confirm("No known network devices (CCTV, NVR, PC, FCC, ATG, router, switch …) were recognised in "+file.name+".\n\nLoad all "+allD.length+" items anyway? You can remove the ones that need no IP with ✕.")) return; devs=allD; }
          if(st.rows.length && !confirm("Replace the "+st.rows.length+" devices in the list with "+devs.length+" devices from "+file.name+"?")) return;
          st.rows=devs; try{ ["main","cctv"].forEach(n=>{ if(st[n].start&&st[n].gw&&st.rows.some(r=>r.net===n)) ipGen(st.rows,n,st[n]); }); }catch(_){}
          draw(); toast(devs.length+" devices loaded"); }catch(err){ toast("Could not read the sheet: "+errText(err)); } };
      f.click(); return; }
    if(a==="xlsx"){ try{ await loadScript(LIB.xlsx); const X=window.XLSX, o=out(), wb=ipSrWorkbook(X,site,st);
        const add=(rows,name,cfg)=>{ const ws=X.utils.aoa_to_sheet([[site.code+" "+site.name+" – "+name],["Gateway: "+(cfg.gw||"")+"   Subnet mask: "+(cfg.mask||"")],[]]); X.utils.sheet_add_json(ws,rows.length?rows:[{"Info":"No devices"}],{origin:"A4"}); ws["!cols"]=[{wch:6},{wch:30},{wch:16},{wch:16},{wch:16},{wch:22}]; X.utils.book_append_sheet(wb,ws,name); };
        add(o.main,"IP Scheme",st.main); add(o.cctv,"CCTV IP Scheme",st.cctv);   // summary sheets after the Device / CCTV Sr No sheets
        const blob=new Blob([X.write(wb,{bookType:"xlsx",type:"array"})],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
        const u=URL.createObjectURL(blob), l=document.createElement("a"); l.href=u; l.download=(site.code||"site")+"_IP_Scheme.xlsx"; document.body.appendChild(l); l.click(); l.remove(); setTimeout(()=>URL.revokeObjectURL(u),5000);
      }catch(err){ toast("Could not export: "+errText(err)); } return; }
    if(a==="pdf"){ const o=out(); const t=(rows,title,cfg)=>'<h2>'+esc(title)+'</h2><p>Gateway: <b>'+esc(cfg.gw||"")+'</b> &nbsp; Subnet mask: <b>'+esc(cfg.mask||"")+'</b></p><table><tr><th>S.No</th><th>Device</th><th>IP Address</th><th>Subnet Mask</th><th>Gateway</th><th>Port Location</th></tr>'+(rows.length?rows.map(r=>'<tr>'+["S.No","Device","IP Address","Subnet Mask","Gateway","Port Location"].map(k=>'<td>'+esc(String(r[k]))+'</td>').join("")+'</tr>').join(""):'<tr><td colspan="6">No devices</td></tr>')+'</table>';
      const w=window.open("","_blank"); if(!w){ alert("Allow pop-ups to export the PDF"); return; }
      w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>'+esc((site.code||"site")+"_IP_Scheme")+'</title><style>body{font:13px Arial,sans-serif;margin:20px}h1{font-size:18px}h2{font-size:15px;margin:18px 0 4px;color:#1565c0}table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:5px;text-align:left}th{background:#1565c0;color:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}.pb{page-break-before:always}</style></head><body><h1>IP Scheme – '+esc(site.code+" "+site.name)+'</h1>'+t(o.main,"IP Scheme",st.main)+'<div class="pb"></div>'+t(o.cctv,"CCTV IP Scheme",st.cctv)+'<script>setTimeout(function(){print()},300)<\/script></body></html>');
      w.document.close(); return; }
  });
  draw();
}
document.addEventListener("click",e=>{ const t=e.target.closest&&e.target.closest("[data-ip-site]"); if(!t) return; e.preventDefault(); e.stopPropagation(); openSite(t.dataset.ipSite); setTimeout(ipScheme,60); },true);
/* Device & CCTV Sr No sheet (the site format): read it with the IPs, write it back */
function ipFromSrSheets(sheets){
  let dev=null, cam=null;
  sheets.forEach(rs=>{ for(let i=0;i<Math.min(rs.length,15);i++){ const h=rs[i].map(v=>String(v).toLowerCase().replace(/\s+/g," ").trim());
      const f=re=>h.findIndex(c=>re.test(c));
      if(f(/camera ip/)>=0){ cam={rs,i,name:f(/camera name/),make:f(/^make/),model:f(/model/),sn:f(/sr no|serial/)>=0?h.findIndex((c,k)=>/camera sr|serial/.test(c)):-1,gw:f(/gateway/),ip:f(/camera ip/),mask:f(/subnet/),loc:f(/location/)}; break; }
      if(f(/ip address/)>=0 && f(/material|device/)>=0){ dev={rs,i,name:f(/material|device/),make:f(/^make/),model:f(/model/),sn:f(/serial/),ip:f(/ip address/)}; break; } } });
  if(!dev && !cam) return null;
  const rows=[], out={rows,main:{},cctv:{}}, g=(r,k)=>k>=0? String(r[k]==null?"":r[k]).trim() : "";
  if(dev){ for(let i=0;i<dev.i;i++){ const m=dev.rs[i].join(" ").match(/gateway\s*[:\-]*\s*(\d+\.\d+\.\d+\.\d+)/i); if(m) out.main.gw=m[1]; }
    dev.rs.slice(dev.i+1).forEach(r=>{ const name=g(r,dev.name), ip=g(r,dev.ip); if(!name) return; if(!ip && !ipIsDev(name)) return;
      rows.push({name,net:IP_CCTV.test(name)?"cctv":"main",ip:ip2n(ip)!==null?ip:"",gw:"",mask:"",port:"",make:g(r,dev.make),model:g(r,dev.model),sn:g(r,dev.sn)}); }); }
  if(cam){ cam.rs.slice(cam.i+1).forEach(r=>{ const name=g(r,cam.name), ip=g(r,cam.ip); if(!name && !ip) return;
      if(!out.cctv.gw && ip2n(g(r,cam.gw))!==null) out.cctv.gw=g(r,cam.gw); if(!out.cctv.mask && ip2n(g(r,cam.mask))!==null) out.cctv.mask=g(r,cam.mask);
      rows.push({name:"Camera – "+(name||"CCTV"),net:"cctv",ip:ip2n(ip)!==null?ip:"",gw:"",mask:"",port:"",make:g(r,cam.make),model:g(r,cam.model),sn:g(r,cam.sn),loc:g(r,cam.loc)}); }); }
  rows.forEach(r=>{ const c=out[r.net]; r.gw=c.gw||""; r.mask=c.mask||""; });
  return out;
}
function ipSrWorkbook(X,site,st){
  const wb=X.utils.book_new(), code=site.code||"", nm=site.name||"", reg=site.region==="north"?"North":"East", state=site.state||"";
  const devs=st.rows.filter(r=>!/^camera – /i.test(r.name));
  const d=[["Gateway:- "+(st.main.gw||"")],["SR. NO.","PROJECT TYPE","REGION","STATE","RO CODE","RO NAME","MATERIAL","MAKE","MODEL","SERIAL NO.","IP ADDRESS","PORT LOCATION","Installation Date"]]
    .concat(devs.map((r,i)=>[i+1,"NRO",reg,state,code,nm,r.name,r.make||"",r.model||"",r.sn||"",r.ip||"",r.port||"",""]));
  const ws1=X.utils.aoa_to_sheet(d); ws1["!cols"]=[6,12,8,12,10,18,26,18,20,22,16,18,14].map(w=>({wch:w})); X.utils.book_append_sheet(wb,ws1,"Device Sr No Sheet");
  const nvr=st.rows.find(r=>/nvr/i.test(r.name)&&r.ip), cams=st.rows.filter(r=>r.net==="cctv"&&!/nvr|dvr/i.test(r.name));
  const c=[["NVR IP :-"+(nvr?nvr.ip:""),"","","","Site Code & Name :- "+code+" "+nm],["SR NO","Camera Name","Make","Model No.","Camera Sr No","User Name","Password","CCTV Gateway","Camera IP","Subnet","Location","Port Location","Installation Date"]]
    .concat(cams.map((r,i)=>[i+1,r.name.replace(/^camera – /i,""),r.make||"",r.model||"",r.sn||"","","",r.gw||st.cctv.gw||"",r.ip||"",r.mask||st.cctv.mask||"",r.loc||i+1,r.port||"",""]));
  const ws2=X.utils.aoa_to_sheet(c); ws2["!cols"]=[6,20,10,24,20,10,10,14,14,16,10,18,14].map(w=>({wch:w})); X.utils.book_append_sheet(wb,ws2,"CCTV SR NO Sheet");
  return wb;
}
function ipDeckPages(site,pg,add,map){
  const sc=site.ipScheme; if(!sc||!Array.isArray(sc.rows)) return false;
  const net=pg.n===50?"main":"cctv", cfg=sc[net]||{}, rows=sc.rows.filter(r=>r.net===net&&(r.ip||r.name));
  if(!rows.length && !cfg.gw) return false;
  const tt=pg.els.find(x=>x.k==="t"&&x.y<1.2);
  const ips=rows.map(r=>ip2n(r.ip)).filter(x=>x!==null).sort((a,b)=>a-b);
  const range=ips.length? n2ip(ips[0])+" - "+n2ip(ips[ips.length-1]) : "-";
  const X=0.75, W=PW-1.5, per1=18, perN=26; let i=0, first=null, pn=0;
  do{ const e=[FRAME()];
    if(tt) e.push(tEl(tt,repl(tt.t,site)+(pn?" (contd.)":"")));
    let y=1.5;
    if(pn===0){ e.push({k:"tbl",x:X,y,w:W,colW:[1.6,2.6,1.6,1.2].map(v=>v*W/7),rh:0.36,size:11,rows:[["Site Code","IP Range","Gateway","Subnet Mask"],[site.code||"",range,cfg.gw||"",cfg.mask||""]]}); y+=1.1; }
    const per=pn===0?per1:perN, chunk=rows.slice(i,i+per);
    if(chunk.length) e.push({k:"tbl",x:X,y,w:W,colW:[0.6,2.9,1.6,1.9].map(v=>v*W/7),rh:0.3,size:10,rows:[["S.No","Device","IP Address","Port Location"]].concat(chunk.map((r,k)=>[i+k+1,r.name||"",r.ip||"",r.port||""]))});
    const n=add(e); e.push(PGNUM(n)); if(first==null) first=n; i+=per; pn++;
  } while(i<rows.length);
  map[pg.n]=first; return true;
}
/* ---------- PPT template helpers ---------- */`);
rep('    const e=[];\n    if(pg.kind==="cover") e.push({k:"bg"', '    if((pg.n===50||pg.n===51) && ipDeckPages(site,pg,add,map)) return;\n    const e=[];\n    if(pg.kind==="cover") e.push({k:"bg"');
rep('      else if(el.k==="dimg"){ const [x,y,w,h]=fitBox(', '      else if(el.k==="tbl"){ sl.addTable(el.rows.map((r,ri)=>r.map(c=>({text:String(c),options:ri===0?{bold:true,fill:{color:"D9FFEB"}}:{}}))),{x:el.x,y:el.y,w:el.w,colW:el.colW,rowH:el.rh,fontFace:FONT,fontSize:el.size,color:"000000",border:{type:"solid",pt:0.75,color:"555555"},valign:"middle",margin:0.04}); }\n      else if(el.k==="dimg"){ const [x,y,w,h]=fitBox(');
rep('    if(el.k==="dimg") return \'<div', '    if(el.k==="tbl") return \'<table style="position:absolute;left:\'+px(el.x)+\';top:\'+px(el.y)+\';width:\'+px(el.w)+\';border-collapse:collapse;font:\'+el.size+\'px Calibri,Arial,sans-serif">\'+el.rows.map((r,ri)=>\'<tr style="height:\'+px(el.rh)+(ri?\'\':\';background:#D9FFEB;font-weight:bold\')+\'">\'+r.map((c,ci)=>\'<td style="border:1px solid #555;padding:0 3px;width:\'+px(el.colW[ci])+\';white-space:nowrap;overflow:hidden">\'+esc(String(c))+\'</td>\').join("")+\'</tr>\').join("")+\'</table>\';\n    if(el.k==="dimg") return \'<div');
rep(`'<div class="af-card-btns"><button type="button" class="btn" data-af-site="'+esc(s.id)+'">Open</button>'`, `'<div class="af-card-btns"><button type="button" class="btn" data-af-site="'+esc(s.id)+'">Open</button><button type="button" class="btn" data-ip-site="'+esc(s.id)+'" style="border-color:#1565c0;color:#1565c0">🌐 IP Scheme</button>'`);
fs.writeFileSync(ap, js);
log('added');

// PPT Support chat panel on the generated pages
for (const f of ['platform.html', 'projects.html']) {
  const fp = new URL('../public/' + f, import.meta.url);
  let h = fs.readFileSync(fp, 'utf8');
  if (!h.includes('/assets/support.js')) { h = h.replace('</body>', '<script src="/assets/support.js" defer></script>\n</body>'); fs.writeFileSync(fp, h); }
}
