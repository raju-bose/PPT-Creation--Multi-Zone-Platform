/**
 * Field pack 2 for the platform app:
 *  1 photo checklist: what to shoot + sample photos from other sites' same folder
 *  2 GPS / date / site stamp on photos, warning when more than 500 m from the site
 *  3 AI reads serial numbers from device label photos and fills the clearance + material sheets
 *  4 site check-in / check-out with GPS
 *  5 Hindi / English interface (texts translated once by AI, then cached)
 */
import fs from 'node:fs';
const f = 'public/assets/app.js';
let s = fs.readFileSync(f, 'utf8');
if (s.includes('__fieldPack2')) { console.log('[field-pack] already patched'); process.exit(0); }
const rep = (a, b) => { if (s.split(a).length !== 2) { console.error('[field-pack] anchor not found: ' + a.slice(0, 70)); process.exit(1); } s = s.replace(a, () => b); };
rep(`+(S.canEdit?'<button class="btn" data-rs-photo=`, `+(isPdf(p)?'':'<button class="btn" data-sn-photo="'+esc(p.id)+'" title="AI reads the serial number and fills the clearance and material sheets">🔎 Serial</button>')+(S.canEdit?'<button class="btn" data-rs-photo=`);
rep(`'<a class="zb-prj" href="#" data-disp="1"`, `'<a class="zb-prj" href="#" data-lang="1" style="border-color:#90caf9;color:#bbdefb">'+(localStorage.getItem("ui_lang")==="hi"?"🌐 English":"🌐 Hindi")+'</a>'+'<a class="zb-prj" href="#" data-disp="1"`);

// UI strings for the Hindi interface: text between tags and plain quoted sentences in the app's own code
const set = new Set();
const add = (t) => { t = t.replace(/\s+/g, ' ').trim(); if (t.length >= 2 && t.length <= 160 && /[A-Za-z]{2}/.test(t) && !/[{}=;\\]|^\w+\(|^[a-z-]+$|^[#.\/]|https?:|\.(js|css|png|jpg)\b/.test(t)) set.add(t); };
for (const m of s.matchAll(/>([^<>"'{}+]{2,160})</g)) add(m[1]);
for (const m of s.matchAll(/(?:toast|alert|confirm|prompt)\(\s*"([^"\\]{3,160})"/g)) add(m[1]);
for (const m of s.matchAll(/(?:placeholder|title)="([^"<>{}+]{3,160})"/g)) add(m[1]);
fs.writeFileSync('public/assets/ui-strings.json', JSON.stringify([...set]));

const code = String.raw`
/* ===== __fieldPack2 ===== */
(function(){
const FP={last:null,pos:null,posAt:0,visits:{},vLoad:{}};
const warn=h=>{ if(window.ftWarn) window.ftWarn(h); else toast(h.replace(/<[^>]+>/g," ")); };
const curSite=()=>S.sites.find(x=>x.id===S.siteId);
const folderOf=(st,id)=>st&&(st.subfolders||[]).find(x=>x.id===id);
const norm=t=>String(t||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const fmt=t=>new Date(t).toLocaleString("en-GB",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"});
function siteLL(st){ const n=String(st&&st.latlong||"").match(/-?\d{1,3}\.\d{3,}/g); if(!n||n.length<2) return null; let a=Number(n[0]),b=Number(n[1]); if(a>=68&&a<=98&&b>=6&&b<=37){const t=a;a=b;b=t;} return [a,b]; }
function metres(a,b){ const R=6371000,r=x=>x*Math.PI/180,dl=r(b[0]-a[0]),dn=r(b[1]-a[1]); const h=Math.sin(dl/2)**2+Math.cos(r(a[0]))*Math.cos(r(b[0]))*Math.sin(dn/2)**2; return Math.round(2*R*Math.asin(Math.sqrt(h))); }
function getPos(){ if(FP.pos&&Date.now()-FP.posAt<120000) return Promise.resolve(FP.pos);
  return new Promise(ok=>{ if(!navigator.geolocation) return ok(null); navigator.geolocation.getCurrentPosition(p=>{ FP.pos=[p.coords.latitude,p.coords.longitude]; FP.posAt=Date.now(); ok(FP.pos); },()=>ok(null),{enableHighAccuracy:true,timeout:9000,maximumAge:120000}); }); }

/* ---- 1. checklist: what to shoot + sample photos ---- */
const HINTS=[[/atg|probe/,"ATG probe / console with the serial number label readable"],[/sump|sensor|interstitial/,"Sensor fitted in the sump, cable gland and label visible"],[/tank/,"Tank top / manhole with tank number painted and visible"],[/du\b|dispens|nozzle/,"Full dispenser front with DU number, then close-up of the nameplate"],[/cctv|camera/,"Camera fitted at height, with the view it covers"],[/nvr|dvr/,"NVR front panel and the label with model and serial number"],[/router|airfiber|jio|sdwan|network|switch|rack/,"Rack / router with lights on and the label readable"],[/ups|battery|inverter/,"UPS front with display on and the nameplate"],[/earth/,"Earth pit with the cover open and the test reading"],[/cable|trench|conduit/,"Cable route / trench with measuring tape or marker"],[/board|signage|canopy|front|overview|site view/,"Wide photo of the whole outlet from the road, in daylight"],[/before/,"Area before work starts, from the same angle you will use for 'after'"],[/after/,"Same angle as the 'before' photo, after work is complete"],[/serial|label|name ?plate/,"Close-up of the label: serial number sharp and fully in the frame"],[/ipc|automation|fcc|controller/,"Controller / IPC with screen on and label visible"],[/opt|edc|pos/,"Payment terminal fitted on the DU, screen on"]];
function hintFor(name){ const n=norm(name); const h=HINTS.find(x=>x[0].test(n)); return h? h[1] : "Clear, bright photo of the "+name+", subject filling the frame, labels readable"; }
function samples(st,fo){ const key=norm(fo.name); const fids={}; S.sites.forEach(x=>{ if(x.id===st.id) return; (x.subfolders||[]).forEach(g=>{ if(norm(g.name)===key) fids[x.id+"|"+g.id]=x; }); });
  return S.photos.filter(p=>fids[p.siteId+"|"+p.folderId]&&!isPdf(p)&&!/\.(xlsx?|xlsm|csv|docx?)$/i.test(p.fileName||"")).sort((a,b)=>(b.uploadedAt||0)-(a.uploadedAt||0)).slice(0,3); }
function checklistCard(st,fo){ const sm=samples(st,fo);
  return '<div id="fp-check" style="border:1px solid #64b5f6;background:#e3f2fd;color:#0d2b45;border-radius:10px;padding:8px 12px;margin:0 0 10px"><b>📋 What to shoot:</b> '+esc(hintFor(fo.name))+
   (sm.length? '<div style="font-size:12px;margin-top:6px">Sample photos from other sites:</div><div style="display:flex;gap:6px;margin-top:4px;overflow-x:auto">'+sm.map(p=>'<a href="'+esc(photoUrl(p.assetId))+'" target="_blank" rel="noopener"><img src="'+esc(photoUrl(p.assetId))+'" alt="sample" loading="lazy" referrerpolicy="no-referrer" style="height:84px;border-radius:6px;border:1px solid #90caf9"></a>').join("")+'</div>':'')+'</div>'; }

/* ---- 4. check-in / check-out ---- */
async function loadVisits(id,force){ if(FP.vLoad[id]&&!force) return; FP.vLoad[id]=1; try{ const j=await call("visits",{siteId:id}); FP.visits[id]=j; if(S.siteId===id&&!S.folderId) renderAll(); }catch(e){} }
function visitBar(st){ const v=FP.visits[st.id]; if(!v) { loadVisits(st.id); return '<div id="fp-visit" style="margin:0 0 10px;font-size:13px;color:var(--ink-2)">Loading visits…</div>'; }
  const mine=v.visits.find(x=>x.by===v.me&&!x.out);
  const dist=d=>d===null||d===undefined?'':' ('+(d>1000?(d/1000).toFixed(1)+' km':d+' m')+' from site)';
  return '<div id="fp-visit" style="border:1px solid #81c784;background:#e8f5e9;color:#1b5e20;border-radius:10px;padding:8px 12px;margin:0 0 10px"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b style="flex:1">📍 Site visit</b>'+
   (S.viewOnly?'':(mine? '<span style="font-size:13px">Checked in '+fmt(mine.in)+'</span><button type="button" class="btn danger" data-fp-visit="checkOut">Check out</button>' : '<button type="button" class="btn pri" data-fp-visit="checkIn">✅ Check in</button>'))+'</div>'+
   (v.visits.length? '<details style="margin-top:4px;font-size:12px"><summary>Visit record ('+v.visits.length+')</summary>'+v.visits.map(x=>'<div>'+esc(x.by)+': '+fmt(x.in)+dist(x.inDist)+' → '+(x.out? fmt(x.out)+dist(x.outDist)+' · '+Math.round((x.out-x.in)/60000)+' min' : '<b>on site</b>')+'</div>').join("")+'</details>':'')+'</div>'; }

const rfC=renderFolders; renderFolders=function(){ const r=rfC.apply(this,arguments); try{
  const b=document.getElementById("folders-body"), st=curSite(); if(!b||!st) return r;
  if(S.folderId){ const fo=folderOf(st,S.folderId); if(fo&&!document.getElementById("fp-check")) b.insertAdjacentHTML("afterbegin",checklistCard(st,fo)); }
  else if(!document.getElementById("fp-visit")) b.insertAdjacentHTML("afterbegin",visitBar(st));
 }catch(e){} return r; };

/* ---- 2. stamp: site, date/time, GPS ---- */
const prepC=prepImage;
prepImage=async function(file,offOk){ const out=await prepC.apply(this,arguments);
  try{ if(!out||!/^image\/(jpeg|png|webp)$/.test(out.type)) return out; const st=curSite(); if(!st) return out;
    const fresh=!file.lastModified||Date.now()-file.lastModified<15*60000;
    const pos=fresh? await getPos() : null, ll=siteLL(st), d=pos&&ll? metres(pos,ll) : null;
    if(d!==null&&d>500) warn('<div><b>⚠ You are '+(d>1000?(d/1000).toFixed(1)+' km':d+' m')+' away from '+esc(st.code)+'</b><br>Photos for this site should be taken at the site. Check you chose the right site.</div>');
    const bmp=await createImageBitmap(out.blob), w=bmp.width, h=bmp.height, cv=document.createElement("canvas"); cv.width=w; cv.height=h; const x=cv.getContext("2d"); x.drawImage(bmp,0,0); bmp.close&&bmp.close();
    const fs=Math.max(14,Math.round(w/55)), lines=[(st.code+" "+(st.name||"")).trim(), fmt(file.lastModified||Date.now())+(pos? "  ·  "+pos[0].toFixed(5)+", "+pos[1].toFixed(5)+(d!==null?"  ·  "+(d>1000?(d/1000).toFixed(1)+" km":d+" m")+" from site":"") : "")];
    const bh=Math.round(fs*2.9); x.fillStyle="rgba(0,0,0,.55)"; x.fillRect(0,h-bh,w,bh); x.fillStyle="#fff"; x.font="600 "+fs+"px system-ui,sans-serif"; x.textBaseline="top";
    lines.forEach((t,i)=>x.fillText(t,Math.round(fs*.6),h-bh+Math.round(fs*.35)+i*Math.round(fs*1.25),w-fs));
    const blob=await new Promise(r=>cv.toBlob(r,"image/jpeg",0.85)); if(blob) return {blob,type:"image/jpeg"};
  }catch(e){} return out; };

/* ---- 3. serial numbers ---- */
const DEV=/serial|label|name ?plate|probe|atg|sensor|sump|nvr|dvr|router|switch|ups|ipc|controller|fcc|opt|edc|airfiber|modem|camera|cctv|device/i;
const callF=call; call=async function(a,p){ const j=await callF(a,p); if((a==="upload"||a==="uploadDone")&&j&&j.photo) FP.last=j.photo; return j; };
function toDataUrl(blob){ return new Promise(async ok=>{ try{ const b=await createImageBitmap(blob),sc=Math.min(1,1600/Math.max(b.width,b.height)),c=document.createElement("canvas"); c.width=Math.round(b.width*sc); c.height=Math.round(b.height*sc); c.getContext("2d").drawImage(b,0,0,c.width,c.height); b.close&&b.close(); ok(c.toDataURL("image/jpeg",0.85)); }catch(e){ ok(null); } }); }
async function readSerial(blob,siteId,folderName,photoId,quiet){ const image=await toDataUrl(blob); if(!image) return;
  try{ const j=await callF("readSerial",{image,siteId,folder:folderName,photoId});
    if(!j.serial){ if(!quiet) toast("No readable serial number in this photo"); return; }
    toast("🔎 "+j.device+": "+j.serial+(j.saved&&j.saved.length? " → saved in "+j.saved.join(", ") : " (no clearance / material sheet for "+(j.ro||"this site")+" yet)"));
  }catch(e){ if(!quiet) toast(errText(e)); } }
const upF=API.upload; API.upload=async function(siteId,folderId,blob,type){ FP.last=null; const r=await upF.apply(this,arguments);
  try{ const st=S.sites.find(x=>x.id===siteId), fo=folderOf(st,folderId); if(fo&&/^image\//.test(type||"")&&DEV.test(fo.name)) readSerial(blob,siteId,fo.name,FP.last&&FP.last.id,true); }catch(e){} return r; };

document.addEventListener("click",async e=>{ const t=e.target.closest&&e.target.closest("[data-sn-photo],[data-fp-visit],[data-lang]"); if(!t) return; e.preventDefault(); e.stopPropagation();
  if(t.dataset.snPhoto){ const p=S.photos.find(x=>x.id===t.dataset.snPhoto); if(!p) return; t.disabled=true; t.textContent="🔎 Reading…";
    try{ const b=await (await fetch(photoUrl(p.assetId),{credentials:"same-origin"})).blob(); const st=S.sites.find(x=>x.id===p.siteId), fo=folderOf(st,p.folderId); await readSerial(b,p.siteId,fo?fo.name:"",p.id,false); }catch(er){ toast("Could not open the photo"); }
    t.disabled=false; t.textContent="🔎 Serial"; return; }
  if(t.dataset.fpVisit){ const st=curSite(); if(!st) return; t.disabled=true; t.textContent="Getting location…";
    const pos=await getPos(), ll=siteLL(st), d=pos&&ll? metres(pos,ll) : null;
    if(!pos&&!confirm("Location is off or not allowed. "+(t.dataset.fpVisit==="checkIn"?"Check in":"Check out")+" without GPS?")){ renderAll(); return; }
    if(d!==null&&d>500&&!confirm("You are "+(d>1000?(d/1000).toFixed(1)+" km":d+" m")+" away from "+st.code+". Continue anyway?")){ renderAll(); return; }
    try{ const j=await callF(t.dataset.fpVisit,{siteId:st.id,lat:pos&&pos[0],lng:pos&&pos[1],dist:d}); FP.visits[st.id]=j; toast(t.dataset.fpVisit==="checkIn"?"✅ Checked in at "+st.code:"Checked out from "+st.code); }catch(er){ toast(errText(er)); }
    renderAll(); return; }
  if(t.dataset.lang){ try{ localStorage.setItem("ui_lang",localStorage.getItem("ui_lang")==="hi"?"en":"hi"); }catch(er){} location.reload(); } },true);

/* ---- 5. Hindi interface ---- */
(async function(){ let lang="en"; try{ lang=localStorage.getItem("ui_lang")||"en"; }catch(e){} if(lang!=="hi") return;
  let map={}; try{ map=JSON.parse(localStorage.getItem("ui_hi")||"{}"); }catch(e){}
  const SKIP={SCRIPT:1,STYLE:1,TEXTAREA:1,INPUT:1,CODE:1};
  function tr(root){ const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT); let n; while((n=w.nextNode())){ const p=n.parentNode; if(!p||SKIP[p.nodeName]||p.closest&&p.closest("[contenteditable],.mono")) continue;
      const k=n.nodeValue.replace(/\s+/g," ").trim(); if(k&&map[k]&&map[k]!==k) n.nodeValue=n.nodeValue.replace(n.nodeValue.trim(),map[k]); }
    root.querySelectorAll&&root.querySelectorAll("[placeholder],[title]").forEach(el=>{ ["placeholder","title"].forEach(a=>{ const v=el.getAttribute(a); if(v&&map[v]) el.setAttribute(a,map[v]); }); }); }
  let busy=false; const mo=new MutationObserver(()=>{ if(busy) return; busy=true; requestAnimationFrame(()=>{ mo.disconnect(); try{ tr(document.body); }catch(e){} mo.observe(document.body,{childList:true,subtree:true,characterData:true}); busy=false; }); });
  const go=()=>{ tr(document.body); mo.observe(document.body,{childList:true,subtree:true,characterData:true}); }; go();
  try{ const all=await (await fetch("/assets/ui-strings.json")).json(); let need=all.filter(t=>!(t in map));
    for(let w=0;w<20&&!S.db;w++) await new Promise(r=>setTimeout(r,1500));
    for(let i=0;i<30&&need.length;i++){
      const j=await callF("i18n",{lang:"hi",texts:need}); Object.assign(map,j.map||{}); try{ localStorage.setItem("ui_hi",JSON.stringify(map)); }catch(e){}
      mo.disconnect(); tr(document.body); mo.observe(document.body,{childList:true,subtree:true,characterData:true});
      if(!j.more) break; need=need.filter(t=>!(t in map)); }
  }catch(e){} })();
})();
`;
const i = s.lastIndexOf('\n})();');
s = s.slice(0, i) + '\n' + code + s.slice(i);
fs.writeFileSync(f, s);
console.log('[field-pack] checklist, GPS stamp, serial reading, check-in, Hindi (' + set.size + ' UI texts)');
