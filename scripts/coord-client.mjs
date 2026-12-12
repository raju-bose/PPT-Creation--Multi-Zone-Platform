/**
 * Coordinator / ease-of-use features in the platform app:
 *  - re-shoot requests: PPT team marks a photo "🔁 Retake" with a reason; engineers see them on top and get alerts
 *  - duplicate photo warning (64-bit picture hash sent with each upload) and wrong-site warning (outlet code read by AI)
 *  - Display options: dark mode and larger text; Install as an app (PWA) with alert permission
 *  - top-bar link to the Coordinator dashboard (/coord) and #gen=CODE links that open a site's Generate PPT
 */
import fs from 'node:fs';
const f = 'public/assets/app.js';
let s = fs.readFileSync(f, 'utf8');
if (s.includes('__coordClient')) { console.log('[coord-client] already patched'); process.exit(0); }
const rep = (a, b) => { if (s.split(a).length !== 2) { console.error('[coord-client] anchor not found: ' + a.slice(0, 70)); process.exit(1); } s = s.replace(a, () => b); };
rep(`'<a class="zb-prj" id="reco-link" href="/reco"`, `((S.canEdit||S.viewOnly)?'<a class="zb-prj" id="coord-link" href="/coord" style="border-color:#ffb74d;color:#ffcc80">📊 Coordinator →</a>':'')+'<a class="zb-prj" href="#" data-disp="1" style="border-color:#b0bec5;color:#cfd8dc">Aa Display</a>'+'<a class="zb-prj" href="#" id="inst-link" data-install="1" style="border-color:#ce93d8;color:#e1bee7">📲 Install app</a>'+'<a class="zb-prj" id="reco-link" href="/reco"`);
rep(`'<div class="pa" id="pa-'+esc(p.id)+'"><button class="btn" data-cap-photo="'+esc(p.id)+'">Caption</button>'`,
    `'<div class="pa" id="pa-'+esc(p.id)+'"><button class="btn" data-cap-photo="'+esc(p.id)+'">Caption</button>'+(S.canEdit?'<button class="btn" data-rs-photo="'+esc(p.id)+'" title="Ask the engineer to take this photo again">🔁 Retake</button>':'')`);
const code = String.raw`
/* ===== __coordClient ===== */
(function(){
const CT={ph:null,seen:null,dp:null};
S.reshoots=S.reshoots||[];
/* ---- picture hash (difference hash, 64 bits) ---- */
function dhash(blob){ return new Promise(ok=>{ const u=URL.createObjectURL(blob),i=new Image(); i.onload=()=>{ const c=document.createElement("canvas"); c.width=9; c.height=8; const x=c.getContext("2d"); x.drawImage(i,0,0,9,8); URL.revokeObjectURL(u);
  const d=x.getImageData(0,0,9,8).data, g=[]; for(let k=0;k<72;k++) g.push(d[k*4]*.299+d[k*4+1]*.587+d[k*4+2]*.114);
  let h=""; for(let r=0;r<8;r++){ let n=0; for(let q=0;q<8;q++) n=(n<<1)|(g[r*9+q]>g[r*9+q+1]?1:0); h+=(n>>>0).toString(16).padStart(2,"0"); } ok(h); };
  i.onerror=()=>{ URL.revokeObjectURL(u); ok(null); }; i.src=u; }); }
const warn=h=>{ if(window.ftWarn) window.ftWarn(h); else toast(h.replace(/<[^>]+>/g," ")); };
const siteName=id=>{ const st=S.sites.find(x=>x.id===id); return st? (st.code+" "+st.name).trim() : "site"; };
const folderName=(sid,fid)=>{ const st=S.sites.find(x=>x.id===sid), fo=st&&(st.subfolders||[]).find(x=>x.id===fid); return fo? fo.name : "folder"; };
const upC=API.upload;
API.upload=async function(siteId,folderId,blob,type){ try{ CT.ph=/^image\//.test(type||"")&&blob? await dhash(blob) : null; }catch(e){ CT.ph=null; } return upC.apply(this,arguments); };
const callC=call;
call=async function(action,payload){ payload=payload||{};
  if((action==="upload"||action==="uploadDone")&&CT.ph) payload=Object.assign({},payload,{phash:CT.ph});
  const st=action==="photoCheck"? S.sites.find(x=>x.id===S.siteId) : null;
  const j=await callC(action,payload);
  try{
    if(action==="list"&&j&&Array.isArray(j.reshoots)){ S.reshoots=j.reshoots; rsAlert(j.reshoots); }
    if((action==="upload"||action==="uploadDone")&&j){ CT.ph=null;
      if(j.dup) warn('<div><b>⚠ Same photo already uploaded</b><br>'+(j.dup.sameFolder? 'This picture is already in this folder' : 'This picture is already in <b>'+esc(j.dup.site)+'</b> › '+esc(j.dup.folder)+(j.dup.sameSite?'':' – a different site!'))+'<br><span style="color:#666">'+esc(j.dup.fileName||"")+' · '+esc(j.dup.by||"")+(j.dup.at?' · '+new Date(j.dup.at).toLocaleDateString("en-GB"):'')+'</span></div>');
      if(j.reshootDone&&j.photo){ S.reshoots=S.reshoots.filter(r=>!(r.siteId===j.photo.siteId&&r.folderId===j.photo.folderId)); toast("✓ Re-shoot request completed"); } }
    if(st&&j&&j.ro&&st.code&&j.ro.toUpperCase()!==String(st.code).toUpperCase()) warn('<div><b>⚠ Wrong site?</b><br>The photo shows outlet code <b>'+esc(j.ro)+'</b>, but this is site <b>'+esc(st.code)+'</b>. Check before leaving.</div>');
  }catch(e){}
  return j; };

/* ---- re-shoot requests ---- */
function rsAlert(list){ let seen; try{ seen=JSON.parse(localStorage.getItem("rs_seen")||"null"); }catch(e){}
  const ids=list.map(r=>r.id); if(!seen){ try{ localStorage.setItem("rs_seen",JSON.stringify(ids)); }catch(e){} return; }
  const fresh=list.filter(r=>!seen.includes(r.id)); try{ localStorage.setItem("rs_seen",JSON.stringify(ids)); }catch(e){}
  if(!fresh.length||S.canEdit) return;
  const body=fresh.map(r=>siteName(r.siteId)+" › "+folderName(r.siteId,r.folderId)+": "+r.reason).join("\n");
  toast("🔁 "+fresh.length+" new re-shoot request"+(fresh.length>1?"s":""));
  try{ if(window.Notification&&Notification.permission==="granted"&&navigator.serviceWorker) navigator.serviceWorker.ready.then(g=>g.showNotification("🔁 Re-shoot requested",{body,tag:"reshoot",icon:"/icons/app-192.png"})); }catch(e){} }
setInterval(async()=>{ if(!S.db||document.hidden) return; try{ const j=await callC("reshoots",{}); if(j&&Array.isArray(j.reshoots)){ const was=S.reshoots.map(r=>r.id).join(); S.reshoots=j.reshoots; rsAlert(j.reshoots); if(was!==j.reshoots.map(r=>r.id).join()) renderAll(); } }catch(e){} },180000);
function rsBanner(){ const b=document.getElementById("banners"); if(!b) return; let d=document.getElementById("rs-banner"); const L=(S.reshoots||[]).filter(r=>S.sites.some(x=>x.id===r.siteId));
  if(!L.length){ if(d) d.remove(); return; }
  if(!d){ d=document.createElement("div"); d.id="rs-banner"; b.appendChild(d); }
  d.className="banner"; d.style.cssText="background:#fff3e0;border:2px solid #fb8c00;color:#4e342e;border-radius:10px;padding:8px 12px;margin:8px 0";
  d.innerHTML='<b>🔁 Re-shoot requested ('+L.length+')</b>'+L.slice(0,20).map(r=>'<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px;font-size:13px"><span style="flex:1;min-width:200px"><b>'+esc(siteName(r.siteId))+'</b> › '+esc(folderName(r.siteId,r.folderId))+' – '+esc(r.reason)+' <span style="color:#8d6e63">('+esc(r.by)+', '+new Date(r.at).toLocaleDateString("en-GB")+')</span></span><button type="button" class="btn pri" data-rs-go="'+esc(r.id)+'">📷 Go</button><button type="button" class="btn" data-rs-done="'+esc(r.id)+'">✓ Done</button></div>').join("")+(L.length>20?'<div style="font-size:12px">…and '+(L.length-20)+' more</div>':''); }
function rsMark(){ (S.reshoots||[]).forEach(r=>{ if(!r.photoId) return; const pa=document.getElementById("pa-"+r.photoId), card=pa&&pa.parentNode; if(card&&!card.querySelector(".rs-tag")){ card.style.outline="3px solid #fb8c00"; card.insertAdjacentHTML("afterbegin",'<div class="rs-tag" style="background:#fb8c00;color:#fff;font:600 12px system-ui;padding:3px 6px">🔁 Retake: '+esc(r.reason)+'</div>'); } }); }
const raC=renderAll; renderAll=function(){ const r=raC.apply(this,arguments); try{ rsBanner(); rsMark(); }catch(e){} return r; };
document.addEventListener("click",async e=>{ const t=e.target.closest&&e.target.closest("[data-rs-photo],[data-rs-go],[data-rs-done],[data-disp],[data-install]"); if(!t) return; e.preventDefault();
  if(t.dataset.rsPhoto){ const p=S.photos.find(x=>x.id===t.dataset.rsPhoto); if(!p) return;
    const why=prompt("🔁 Ask the engineer to retake this photo.\nReason (e.g. blurred, wrong device, serial number not readable):","Photo not clear – please retake"); if(!why||!why.trim()) return;
    try{ const j=await callC("requestReshoot",{siteId:p.siteId,folderId:p.folderId,photoId:p.id,reason:why.trim()}); S.reshoots.unshift(j.reshoot); renderAll(); toast("Re-shoot requested – the engineer will see it at the top"); }catch(er){ toast(errText(er)); } return; }
  if(t.dataset.rsGo){ const r=S.reshoots.find(x=>x.id===t.dataset.rsGo); if(r){ openSite(r.siteId,r.folderId); } return; }
  if(t.dataset.rsDone){ if(!confirm("Mark this re-shoot request as done?")) return; try{ await callC("resolveReshoot",{id:t.dataset.rsDone}); S.reshoots=S.reshoots.filter(x=>x.id!==t.dataset.rsDone); renderAll(); }catch(er){ toast(errText(er)); } return; }
  if(t.dataset.disp) return dispPanel();
  if(t.dataset.install) return install(); },true);

/* ---- display: dark mode + larger text ---- */
function applyDisp(){ let th="auto",sz="100"; try{ th=localStorage.getItem("disp_theme")||"auto"; sz=localStorage.getItem("disp_size")||"100"; }catch(e){}
  const h=document.documentElement; h.classList.toggle("mode-dark",th==="dark"); h.classList.toggle("mode-light",th==="light");
  if(th==="auto") h.removeAttribute("data-theme"); else h.setAttribute("data-theme",th);
  document.body.style.zoom=sz==="100"?"":(Number(sz)/100); }
applyDisp();
function dispPanel(){ let th="auto",sz="100"; try{ th=localStorage.getItem("disp_theme")||"auto"; sz=localStorage.getItem("disp_size")||"100"; }catch(e){}
  const o=document.createElement("div"); o.style.cssText="position:fixed;inset:0;background:#0007;z-index:90;display:flex;align-items:center;justify-content:center;padding:12px";
  const opt=(k,v,l,cur)=>'<button type="button" class="btn'+(v===cur?' pri':'')+'" data-k="'+k+'" data-v="'+v+'" style="flex:1">'+l+'</button>';
  const notif=window.Notification? (Notification.permission==="granted"?'🔔 Alerts are on':'🔔 Turn on re-shoot alerts') : '';
  o.innerHTML='<div style="background:var(--card,#fff);color:var(--ink,#222);border-radius:12px;padding:16px;max-width:420px;width:100%"><h3 style="margin:0 0 10px">Aa Display</h3><div style="font-size:13px;margin-bottom:4px">Theme</div><div style="display:flex;gap:6px">'+opt("theme","auto","Auto",th)+opt("theme","light","☀ Light",th)+opt("theme","dark","🌙 Dark",th)+'</div><div style="font-size:13px;margin:12px 0 4px">Text size (bigger is easier outdoors)</div><div style="display:flex;gap:6px">'+opt("size","100","Normal",sz)+opt("size","115","Large",sz)+opt("size","130","Extra large",sz)+'</div>'+
   (notif?'<button type="button" class="btn" data-k="notif" style="width:100%;margin-top:12px">'+notif+'</button>':'')+'<button type="button" class="btn" data-k="inst" style="width:100%;margin-top:8px">📲 Install as an app on this phone</button><button type="button" class="btn" data-k="x" style="width:100%;margin-top:8px">Close</button></div>';
  o.onclick=async e=>{ const b=e.target.closest("button"); if(e.target===o||(b&&b.dataset.k==="x")){ o.remove(); return; } if(!b) return;
    if(b.dataset.k==="theme"||b.dataset.k==="size"){ try{ localStorage.setItem("disp_"+b.dataset.k,b.dataset.v); }catch(er){} applyDisp(); o.remove(); dispPanel(); }
    if(b.dataset.k==="notif"){ const p=await Notification.requestPermission(); b.textContent=p==="granted"?"🔔 Alerts are on":"Alerts blocked – allow them in the browser settings"; }
    if(b.dataset.k==="inst"){ o.remove(); install(); } };
  document.body.appendChild(o); }

/* ---- install as an app ---- */
try{ if("serviceWorker" in navigator) navigator.serviceWorker.register("/app-sw.js",{scope:"/"}).catch(()=>{}); }catch(e){}
window.addEventListener("beforeinstallprompt",e=>{ e.preventDefault(); CT.dp=e; });
async function install(){ if(CT.dp){ CT.dp.prompt(); try{ await CT.dp.userChoice; }catch(e){} CT.dp=null; return; }
  if(window.matchMedia&&matchMedia("(display-mode: standalone)").matches) return toast("Already installed – open it from your home screen");
  alert(/iphone|ipad/i.test(navigator.userAgent)? "On iPhone: tap the Share button ⬆ in Safari, then “Add to Home Screen”." : "In Chrome: tap the ⋮ menu, then “Install app” or “Add to Home screen”."); }

/* ---- #gen=CODE: open a site and its Generate PPT dialog (from the Coordinator dashboard) ---- */
(function(){ const m=location.hash.match(/gen=([A-Za-z0-9_-]+)/); if(!m) return; const code=m[1].toUpperCase(); let n=0;
  const t=setInterval(()=>{ if(++n>120){ clearInterval(t); return; } const st=(S.sites||[]).find(x=>String(x.code).toUpperCase()===code); if(!st) return; clearInterval(t);
    history.replaceState(null,"",location.pathname); openSite(st.id); setTimeout(()=>{ const b=document.querySelector('[data-act="ppt-site"]'); if(b) b.click(); else toast("Open "+code+" – only the PPT team can generate the PPT"); },500); },500); })();
})();
`;
const i = s.lastIndexOf('\n})();');
if (i < 0) { console.error('[coord-client] end of app not found'); process.exit(1); }
s = s.slice(0, i) + '\n' + code + s.slice(i);
fs.writeFileSync(f, s);
for (const h of ['public/platform.html', 'public/projects.html']) {
  let x = fs.readFileSync(h, 'utf8');
  if (!x.includes('app.webmanifest')) { x = x.replace('</head>', '<link rel="manifest" href="/app.webmanifest"><meta name="theme-color" content="#0d2b45"><link rel="apple-touch-icon" href="/icons/app-192.png">\n</head>'); fs.writeFileSync(h, x); }
}
console.log('[coord-client] re-shoots, duplicates, display, install app, coordinator link');
