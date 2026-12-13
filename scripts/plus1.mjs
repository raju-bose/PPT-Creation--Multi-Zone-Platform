/**
 * Ease-of-use pack 1 (runs before hindi2.mjs, so every label here is translated to Hindi too):
 *  - 🎯 Guided shooting: once a folder gets its photo, offers the next empty folder and opens the camera by itself (5 s countdown, Stop button).
 *  - 📍 My sites today: one tap lists the sites the signed-in engineer is assigned to or checked in at; tap opens the site.
 *  - 🔍 Search everywhere: one box (button or Ctrl+K) finds any site, engineer or folder and opens it.
 *  - ❓ How to use: 3–4 simple steps for the screen you are on.
 *  - Bigger buttons on phones.
 */
import fs from 'node:fs';
const f = 'public/assets/app.js';
let s = fs.readFileSync(f, 'utf8');
if (s.includes('__plus1')) { console.log('[plus1] already patched'); process.exit(0); }
const A = 'async function twoStepDlg(){';
if (s.split(A).length !== 2) { console.error('[plus1] anchor not found'); process.exit(1); }
const code = String.raw`
/* ===== __plus1: guided shooting, my sites, search, how-to ===== */
const P1={guided:(()=>{try{return localStorage.getItem("p1_guided")==="1"}catch(e){return false}})(),last:null,timer:null};
(function(){ const st=document.createElement("style"); st.textContent=
 "#p1-bar{position:fixed;left:10px;bottom:62px;flex-direction:column-reverse;z-index:99990;display:flex;flex-direction:column;gap:8px}"+
 "#p1-bar button{font:600 14px system-ui,sans-serif;padding:10px 14px;border-radius:22px;border:0;background:#fff;color:#0d47a1;box-shadow:0 2px 8px rgba(0,0,0,.25);cursor:pointer;text-align:left}"+
 "#p1-bar button.on{background:#2e7d32;color:#fff}"+
 ".p1-sheet{position:fixed;inset:0;z-index:99995;background:rgba(0,0,0,.45);display:flex;align-items:flex-start;justify-content:center;padding:6vh 10px}"+
 ".p1-box{background:#fff;color:#1d2433;border-radius:14px;max-width:560px;width:100%;max-height:82vh;overflow:auto;padding:14px 16px;font:15px/1.45 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.3)}"+
 ".p1-box h3{margin:0 0 10px;font-size:18px}.p1-box input{width:100%;font:16px system-ui;padding:10px 12px;border:2px solid #90caf9;border-radius:10px;box-sizing:border-box}"+
 ".p1-item{display:block;width:100%;text-align:left;border:1px solid #e3e8ef;background:#f8fafc;border-radius:10px;padding:12px;margin:6px 0;font:15px system-ui;cursor:pointer;color:inherit}"+
 ".p1-item small{display:block;color:#607d8b}.p1-close{float:right;border:0;background:none;font-size:22px;cursor:pointer}"+
 "#p1-guide{position:fixed;left:10px;right:10px;bottom:120px;z-index:99992;background:#1b5e20;color:#fff;border-radius:12px;padding:12px 14px;font:600 15px system-ui;display:flex;gap:10px;align-items:center;box-shadow:0 4px 14px rgba(0,0,0,.3)}"+
 "#p1-guide button{border:0;border-radius:8px;padding:8px 12px;font:600 14px system-ui;cursor:pointer}"+
 "@media (max-width:700px){#hi-switch,#p-refresh{bottom:78px!important}#p1-bar{bottom:128px!important}#p1-guide{bottom:180px!important}.btn{min-height:44px;padding:10px 14px!important;font-size:15px!important}}";
 document.head.appendChild(st); })();
function p1Sheet(html){ p1Close(); const d=document.createElement("div"); d.className="p1-sheet"; d.id="p1-sheet"; d.innerHTML='<div class="p1-box"><button class="p1-close" aria-label="Close">×</button>'+html+'</div>';
  d.addEventListener("click",e=>{ if(e.target===d||e.target.closest(".p1-close")) p1Close(); }); document.body.appendChild(d); return d; }
function p1Close(){ const d=document.getElementById("p1-sheet"); if(d) d.remove(); }
function p1Open(siteId,folderId){ p1Close(); try{ if(S.view!=="folders") setView("folders"); }catch(e){} S.siteId=siteId; S.folderId=folderId||null; renderAll(); window.scrollTo({top:0,behavior:"smooth"}); }
function p1Bar(){ if(document.getElementById("p1-bar")||!document.body) return; const b=document.createElement("div"); b.id="p1-bar";
  b.innerHTML='<button type="button" data-p1="menu" style="background:#0d47a1;color:#fff">⚡ Quick menu</button><div id="p1-items" style="display:none;flex-direction:column;gap:8px"><button type="button" data-p1="mine">📍 My sites today</button><button type="button" data-p1="find">🔍 Search</button><button type="button" data-p1="guided" class="'+(P1.guided?"on":"")+'">🎯 Guided shooting: '+(P1.guided?"ON":"OFF")+'</button><button type="button" data-p1="help">❓ How to use</button></div>';
  document.body.appendChild(b); }
setInterval(()=>{ const ok=S&&Array.isArray(S.sites)&&S.sites.length; const b=document.getElementById("p1-bar"); if(ok) p1Bar(); else if(b) b.remove(); },1500);
const p1Low=x=>String(x||"").toLowerCase();
/* 📍 My sites today */
function p1Mine(){ const me=p1Low(S.myName).trim(); const today=new Date().toDateString();
  const mine=S.sites.filter(st=>{ if(!me) return false; const eng=p1Low(Array.isArray(st.engineers)?st.engineers.join(","):st.engineers); if(eng.includes(me)) return true;
    return (S.photos||[]).some(p=>p.siteId===st.id&&p.uploadedAt&&new Date(p.uploadedAt).toDateString()===today&&p1Low(p.uploadedBy||p.by).includes(me)); });
  const row=st=>{ const ph=(S.photos||[]).filter(p=>p.siteId===st.id).length, sf=(st.subfolders||[]).length, empty=(typeof uxPending==="function"?uxPending(st).length:0);
    return '<button class="p1-item" data-p1-site="'+esc(st.id)+'"><b>'+esc(st.code)+'</b> '+esc(st.name)+'<small>'+ph+' photos'+(empty?' · '+empty+' photo folders still empty':' · all photo folders done ✅')+'</small></button>'; };
  p1Sheet('<h3>📍 My sites today'+(S.myName?' – '+esc(S.myName):'')+'</h3>'+(mine.length? mine.map(row).join("") : '<p>No site is assigned to you yet. Use 🔍 Search to open any site.</p>')); }
/* 🔍 Search everywhere */
function p1Find(){ const d=p1Sheet('<h3>🔍 Search sites, engineers, folders</h3><input id="p1-q" placeholder="Type a site code, name, engineer or folder…" autocomplete="off"><div id="p1-res"></div>');
  const q=d.querySelector("#p1-q"), res=d.querySelector("#p1-res");
  const run=()=>{ const t=p1Low(q.value).trim(); if(t.length<2){ res.innerHTML='<p style="color:#607d8b">Type at least 2 letters.</p>'; return; } const out=[];
    for(const st of S.sites){ const eng=Array.isArray(st.engineers)?st.engineers.join(", "):(st.engineers||"");
      if(p1Low(st.code).includes(t)||p1Low(st.name).includes(t)) out.push('<button class="p1-item" data-p1-site="'+esc(st.id)+'"><b>'+esc(st.code)+'</b> '+esc(st.name)+'<small>Site'+(eng?' · '+esc(eng):'')+'</small></button>');
      else if(p1Low(eng).includes(t)) out.push('<button class="p1-item" data-p1-site="'+esc(st.id)+'"><b>'+esc(st.code)+'</b> '+esc(st.name)+'<small>Engineer: '+esc(eng)+'</small></button>');
      for(const sf of (st.subfolders||[])) if(p1Low(sf.name).includes(t)) out.push('<button class="p1-item" data-p1-site="'+esc(st.id)+'" data-p1-folder="'+esc(sf.id)+'">📁 '+esc(sf.name)+'<small>Folder in '+esc(st.code+" "+st.name)+'</small></button>');
      if(out.length>60) break; }
    res.innerHTML=out.length? out.slice(0,60).join("") : '<p>Nothing found.</p>'; };
  q.addEventListener("input",run); run(); setTimeout(()=>q.focus(),50); }
document.addEventListener("keydown",e=>{ if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"&&S&&S.sites&&S.sites.length){ e.preventDefault(); p1Find(); } if(e.key==="Escape") p1Close(); });
/* ❓ How to use */
const P1HELP={
  list:["Pick your zone at the top, then tap a site to open it.","Use 📍 My sites today to see only your sites.","Use 🔍 Search to find any site, engineer or folder.","The 📊 Dashboard at the top shows completed, pending and blocked sites."],
  site:["Inside a site you see its photo folders. Green = done, grey = still empty.","Tap 📷 Shoot next empty to open the camera in the next empty folder.","Turn on 🎯 Guided shooting to move to the next folder by itself after each photo.","When all folders are filled, make the PPT from the site page."],
  folder:["Tap the camera button to take a photo, or upload a file.","Add a caption: type it or tap 🎤 and speak.","If the photo is blurry or dark, the app warns you – take it again.","No network? Photos are saved on the phone and upload by themselves later."]};
function p1Help(){ const k=S.folderId?"folder":S.siteId?"site":"list"; const t={list:"Site list",site:"Inside a site",folder:"Inside a folder"}[k];
  p1Sheet('<h3>❓ How to use – '+t+'</h3><ol style="padding-left:20px;margin:0">'+P1HELP[k].map(x=>'<li style="margin:8px 0">'+x+'</li>').join("")+'</ol><p style="color:#607d8b;font-size:13px;margin-top:12px">Tap 🔄 Refresh at the bottom-right any time to load the latest data.</p>'); }
/* 🎯 Guided shooting */
function p1GuideBar(html){ let g=document.getElementById("p1-guide"); if(!html){ if(g) g.remove(); return; } if(!g){ g=document.createElement("div"); g.id="p1-guide"; document.body.appendChild(g); } g.innerHTML=html; return g; }
function p1Stop(){ clearInterval(P1.timer); P1.timer=null; p1GuideBar(null); }
setInterval(()=>{ try{ if(!P1.guided||!S.siteId||!S.folderId){ P1.last=null; return; }
  const n=(S.photos||[]).filter(p=>p.siteId===S.siteId&&p.folderId===S.folderId).length, key=S.siteId+"|"+S.folderId;
  if(!P1.last||P1.last.key!==key){ P1.last={key,n}; return; }
  if(n>P1.last.n&&!P1.timer){ P1.last.n=n; const site=S.sites.find(x=>x.id===S.siteId); const nx=site&&uxNextPending(site,S.folderId);
    if(!nx){ p1GuideBar('🎉 All folders of this site have photos.<button data-p1g="close" style="margin-left:auto">OK</button>'); return; }
    let left=5; const draw=()=>p1GuideBar('✅ Saved. Next: <b>'+esc(nx.name)+'</b> – camera opens in '+left+' s<span style="margin-left:auto;display:flex;gap:6px"><button data-p1g="go" style="background:#fff;color:#1b5e20">📷 Now</button><button data-p1g="stop">Stop</button></span>');
    draw(); P1.timer=setInterval(()=>{ if(--left<=0){ p1Stop(); p1Next(nx.id); } else draw(); },1000); }
  else if(n!==P1.last.n) P1.last.n=n; }catch(e){} },1200);
function p1Next(id){ uxGo(id); setTimeout(()=>{ const c=document.querySelector("[data-cam-open]"); if(c) c.click(); },400); }
document.addEventListener("click",e=>{ const t=e.target.closest&&e.target.closest("[data-p1],[data-p1-site],[data-p1g]"); if(!t) return;
  if(t.dataset.p1Site){ e.preventDefault(); p1Open(t.dataset.p1Site,t.dataset.p1Folder); return; }
  if(t.dataset.p1g){ e.preventDefault(); if(t.dataset.p1g==="go"){ const site=S.sites.find(x=>x.id===S.siteId); const nx=site&&uxNextPending(site,S.folderId); p1Stop(); if(nx) p1Next(nx.id); } else p1Stop(); return; }
  const a=t.dataset.p1; e.preventDefault();
  if(a==="menu"){ const it=document.getElementById("p1-items"); it.style.display=it.style.display==="none"?"flex":"none"; return; }
  const it=document.getElementById("p1-items"); if(it&&a!=="guided") it.style.display="none";
  if(a==="mine") p1Mine(); else if(a==="find") p1Find(); else if(a==="help") p1Help();
  else if(a==="guided"){ P1.guided=!P1.guided; try{ localStorage.setItem("p1_guided",P1.guided?"1":"0"); }catch(x){} t.className=P1.guided?"on":""; t.textContent="🎯 Guided shooting: "+(P1.guided?"ON":"OFF");
    toast(P1.guided?"Guided shooting ON – after each photo the next empty folder opens by itself":"Guided shooting OFF"); if(!P1.guided) p1Stop(); } });
`;
s = s.replace(A, code + A);
fs.writeFileSync(f, s);
console.log('[plus1] guided shooting, my sites, search, how-to');
