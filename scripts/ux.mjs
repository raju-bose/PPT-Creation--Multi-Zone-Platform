/**
 * Friendlier, more interactive screens (runs after slide-remove.mjs):
 *  - Site list: search box and status chips (All / Not started / In progress / Completed).
 *  - Inside a site: progress header with ring, chips All / Pending / Uploaded, subfolder search, "Next pending folder".
 *  - Inside a subfolder: "Next pending folder" and a clear empty state.
 *  - Dashboard: clickable KPI tiles and a "Needs attention" strip of sites to open in one tap.
 *  - Phones: sticky bottom bar (Back / Camera / Upload / Next) and larger tap targets.
 *  - Guidance: one short dismissible tip per screen; after an upload, a nudge to the next pending folder.
 * Everything wraps existing render functions; nothing in the data changes.
 */
import fs from 'node:fs';
import path from 'node:path';
const ap = path.join(process.cwd(), 'public', 'assets', 'app.js');
const log = (...a) => console.log('[ux]', ...a);
let js = fs.readFileSync(ap, 'utf8');
if (js.includes('function uxNextPending(')) { log('already applied'); process.exit(0); }
for (const need of ['function renderFolders(', 'function renderDash(', 'function siteStats(', 'function navBack(']) {
  if (!js.includes(need)) { log('missing ' + need + '. Stopping the build.'); process.exit(1); }
}

const helpers = String.raw`
/* ---------- friendlier screens (ux.mjs) ---------- */
const UX={siteQ:"",siteF:"all",foldF:"all",foldQ:""};
(function(){ const st=document.createElement("style"); st.textContent=
 ".ux-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 14px;padding:10px 12px;border:1px solid var(--line,#e3e6ea);border-radius:14px;background:var(--card,#fff)}"+
 ".ux-bar input[type=search]{flex:1;min-width:160px;padding:10px 12px;border:1px solid var(--line,#d5d9de);border-radius:10px;font:inherit;background:transparent;color:inherit}"+
 ".ux-chip{border:1px solid var(--line,#d5d9de);background:transparent;color:inherit;border-radius:999px;padding:7px 13px;font:inherit;font-size:13px;cursor:pointer;transition:background .15s,transform .1s}"+
 ".ux-chip:active{transform:scale(.96)}.ux-chip[aria-pressed=true]{background:var(--c1,#0f766e);border-color:var(--c1,#0f766e);color:#fff}"+
 ".ux-chip b{margin-left:4px}"+
 ".ux-prog{display:flex;gap:14px;align-items:center;margin:0 0 12px;padding:12px 14px;border-radius:14px;background:linear-gradient(135deg,rgba(15,118,110,.09),rgba(21,101,192,.07))}"+
 ".ux-ring{--p:0;width:58px;height:58px;border-radius:50%;flex:none;display:grid;place-items:center;font-weight:700;font-size:14px;background:conic-gradient(var(--c1,#0f766e) calc(var(--p)*1%),rgba(127,127,127,.18) 0)}"+
 ".ux-ring span{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;background:var(--card,#fff)}"+
 ".ux-prog .t{flex:1;min-width:0}.ux-prog .t b{display:block;font-size:15px}.ux-prog .t span{font-size:13px;opacity:.75}"+
 ".ux-tip{display:flex;gap:10px;align-items:flex-start;margin:0 0 12px;padding:10px 12px;border-radius:12px;background:rgba(245,158,11,.12);border:1px solid rgba(245,158,11,.35);font-size:13.5px;line-height:1.45}"+
 ".ux-tip button{margin-left:auto;border:0;background:transparent;font-size:18px;line-height:1;cursor:pointer;color:inherit;opacity:.6}"+
 ".ux-att{display:flex;gap:8px;overflow-x:auto;padding:2px 0 10px;margin:0 0 6px}"+
 ".ux-att button{flex:none;text-align:left;border:1px solid var(--line,#e3e6ea);background:var(--card,#fff);color:inherit;border-radius:12px;padding:9px 12px;cursor:pointer;font:inherit;min-width:170px}"+
 ".ux-att button:hover{border-color:var(--c1,#0f766e)}.ux-att small{display:block;opacity:.7;font-size:12px}"+
 ".kpi.ux-click{cursor:pointer;transition:transform .12s,box-shadow .12s}.kpi.ux-click:hover{transform:translateY(-2px);box-shadow:0 6px 18px rgba(0,0,0,.08)}"+
 ".fold,.site-card{transition:transform .12s,box-shadow .12s}.fold:hover,.site-card:hover{transform:translateY(-2px)}"+
 ".ux-dock{display:none}"+
 "@media (max-width:700px){"+
   ".btn{min-height:44px}.ux-chip{padding:9px 14px}"+
   ".ux-dock{display:flex;position:fixed;left:0;right:0;bottom:var(--ux-tabs,0px);z-index:900;gap:6px;padding:8px 8px calc(8px + env(safe-area-inset-bottom));background:var(--card,#fff);border-top:1px solid var(--line,#e3e6ea);box-shadow:0 -4px 16px rgba(0,0,0,.08)}"+
   ".ux-dock button{flex:1;min-height:52px;border:0;border-radius:12px;font:inherit;font-size:13px;font-weight:600;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;background:rgba(127,127,127,.12);color:inherit}"+
   ".ux-dock button.pri{background:var(--c1,#0f766e);color:#fff}.ux-dock button i{font-style:normal;font-size:19px}"+
   "body.ux-docked{padding-bottom:calc(var(--ux-tabs,0px) + 84px)}"+"body.ux-docked #af-fab{bottom:calc(var(--ux-tabs,0px) + 84px)!important}body.ux-docked #sc-ppt-link{display:none!important}body.ux-docked .toast{bottom:calc(var(--ux-tabs,0px) + 92px)!important}"+
 "}";
 document.head.appendChild(st); })();

function uxTip(key,html){ try{ if(localStorage.getItem("uxtip_"+key)) return ""; }catch(e){}
  return '<div class="ux-tip" data-ux-tip="'+key+'"><span>💡</span><span>'+html+'</span><button type="button" aria-label="Hide tip" data-ux-tip-x="'+key+'">×</button></div>'; }
function uxPending(site){ const st=siteStats(site);
  return (site.subfolders||[]).filter(f=>{ const t=tplFor(f.name); return !(st.byF[f.id]||[]).length && !(t&&t.table) && !(t&&t.opt); }); }
function uxNextPending(site,afterId){ const p=uxPending(site); if(!p.length) return null;
  const all=site.subfolders||[], i=all.findIndex(f=>f.id===afterId);
  return p.find(f=>all.indexOf(f)>i) || p[0]; }
function uxGo(id){ S.folderId=id; renderAll(); window.scrollTo({top:0,behavior:"smooth"}); }
function uxChips(name,cur,opts){ return opts.map(([v,l,n])=>'<button type="button" class="ux-chip" data-ux-'+name+'="'+v+'" aria-pressed="'+(cur===v)+'">'+l+(n!=null?'<b>'+n+'</b>':'')+'</button>').join(""); }
function uxDock(items){ let d=document.getElementById("ux-dock");
  if(!items||!items.length){ if(d) d.remove(); document.body.classList.remove("ux-docked"); return; }
  if(!d){ d=document.createElement("nav"); d.id="ux-dock"; d.className="ux-dock"; d.setAttribute("aria-label","Quick actions"); document.body.appendChild(d); }
  d.innerHTML=items.map(([k,ic,l,pri])=>'<button type="button" data-ux-dock="'+k+'"'+(pri?' class="pri"':'')+'><i>'+ic+'</i>'+l+'</button>').join("");
  const tb=document.querySelector("nav.tabs"), fixed=tb&&getComputedStyle(tb).position==="fixed"&&tb.offsetHeight;
  document.documentElement.style.setProperty("--ux-tabs",(fixed?tb.offsetHeight:0)+"px");
  document.body.classList.add("ux-docked"); }

function uxSiteList(body){
  const cards=[...body.querySelectorAll(".site-card")]; if(!cards.length) return;
  const stOf=c=>{ const s=S.sites.find(x=>x.id===c.dataset.cardSite); return s? siteStats(s).status : ""; };
  const cnt={all:cards.length,"Not Started":0,"In Progress":0,"Completed":0}; cards.forEach(c=>{ const s=stOf(c); if(cnt[s]!=null) cnt[s]++; });
  const bar=document.createElement("div"); bar.className="ux-bar";
  bar.innerHTML='<input type="search" id="ux-site-q" placeholder="🔍 Find a site by code or name" value="'+esc(UX.siteQ)+'">'+
    uxChips("sitef",UX.siteF,[["all","All",cnt.all],["Not Started","Not started",cnt["Not Started"]],["In Progress","In progress",cnt["In Progress"]],["Completed","Completed",cnt.Completed]]);
  const cardsWrap=body.querySelector(".cards"); cardsWrap.insertAdjacentHTML("beforebegin",uxTip("sites","Tap a site card to open its photo subfolders. Use the search box or the chips to find a site quickly."));
  cardsWrap.parentNode.insertBefore(bar,cardsWrap);
  const apply=()=>{ const q=UX.siteQ.trim().toLowerCase(); let shown=0;
    cards.forEach(c=>{ const s=S.sites.find(x=>x.id===c.dataset.cardSite)||{}; const ok=(!q||(String(s.code)+" "+String(s.name)+" "+String(s.state||"")).toLowerCase().includes(q))&&(UX.siteF==="all"||stOf(c)===UX.siteF);
      c.style.display=ok?"":"none"; if(ok) shown++; });
    let e=body.querySelector("#ux-none"); if(!shown){ if(!e){ cardsWrap.insertAdjacentHTML("afterbegin",'<div id="ux-none" class="empty" style="grid-column:1/-1">No site matches. Clear the search or choose “All”.</div>'); } } else if(e) e.remove(); };
  bar.querySelector("#ux-site-q").oninput=e=>{ UX.siteQ=e.target.value; apply(); };
  apply();
}

function uxSite(body,site){
  const st=siteStats(site), folds=[...body.querySelectorAll(".fold[data-open-folder]")]; if(!folds.length) return;
  const pend=uxPending(site), next=pend[0];
  const prog=document.createElement("div"); prog.className="ux-prog";
  prog.innerHTML='<div class="ux-ring" style="--p:'+st.pct+'"><span>'+st.pct+'%</span></div><div class="t"><b>'+(pend.length? pend.length+" subfolder"+(pend.length>1?"s":"")+" still need photos" : "All photo subfolders are done 🎉")+'</b><span>'+st.done+' of '+st.total+' done · '+st.photos+' photos</span></div>'+
    (next? '<button type="button" class="btn pri" data-ux-next="1">Next pending →</button>' : '');
  const bar=document.createElement("div"); bar.className="ux-bar";
  bar.innerHTML='<input type="search" id="ux-fold-q" placeholder="🔍 Find a subfolder" value="'+esc(UX.foldQ)+'">'+
    uxChips("foldf",UX.foldF,[["all","All",folds.length],["pending","Pending",pend.length],["done","Uploaded",folds.length-folds.filter(b=>pend.some(f=>f.id===b.dataset.openFolder)).length-folds.filter(b=>{const f=(site.subfolders||[]).find(x=>x.id===b.dataset.openFolder);const t=f&&tplFor(f.name);return t&&(t.table||t.opt)&&!(st.byF[f.id]||[]).length;}).length]]);
  const wrap=body.querySelector(".folds");
  wrap.insertAdjacentHTML("beforebegin",uxTip("site","Green folders are done. Tap <b>Next pending →</b> to jump straight to the next folder that still needs photos."));
  wrap.parentNode.insertBefore(prog,wrap.previousSibling&&wrap.previousSibling.classList&&wrap.previousSibling.classList.contains("ux-tip")?wrap.previousSibling:wrap);
  wrap.parentNode.insertBefore(bar,wrap);
  const apply=()=>{ const q=UX.foldQ.trim().toLowerCase();
    folds.forEach(b=>{ const f=(site.subfolders||[]).find(x=>x.id===b.dataset.openFolder)||{}; const has=(st.byF[f.id]||[]).length>0, isP=pend.some(x=>x.id===f.id);
      const ok=(!q||String(f.name).toLowerCase().includes(q))&&(UX.foldF==="all"||(UX.foldF==="pending"&&isP)||(UX.foldF==="done"&&has)); b.style.display=ok?"":"none"; }); };
  bar.querySelector("#ux-fold-q").oninput=e=>{ UX.foldQ=e.target.value; apply(); };
  apply();
  uxDock([["back","←","Back"],next?["next","➡️","Next pending",true]:null].filter(Boolean));
}

function uxFolder(body,site,folder){
  const next=uxNextPending(site,folder.id), has=photosOf(site.id,folder.id).length>0;
  const h=body.querySelector(".sec-h .btns");
  if(h && next && next.id!==folder.id) h.insertAdjacentHTML("afterbegin",'<button type="button" class="btn" data-ux-next="1" title="'+esc(next.name)+'">Next pending →</button>');
  const em=body.querySelector(".empty"); if(em && !has && /No photos/.test(em.textContent))
    em.innerHTML='<div style="font-size:30px">📷</div><b>No photos here yet</b><div style="margin-top:4px">Tap <b>Take photo</b> to use the camera, or the upload box to choose files.</div>';
  const cam=!!body.querySelector("[data-cam-open]"), up=!!body.querySelector("#drop");
  uxDock([["back","←","Back"], cam?["cam","📷","Camera",true]:null, up?["up","⬆️","Upload",!cam]:null, next&&next.id!==folder.id?["next","➡️","Next"]:null].filter(Boolean));
}

function uxDash(){
  const k=(id,fn)=>{ const e=document.getElementById(id); if(e&&!e.classList.contains("ux-click")){ e.classList.add("ux-click"); e.tabIndex=0; e.setAttribute("role","button"); e.onclick=fn; e.onkeydown=ev=>{ if(ev.key==="Enter") fn(); }; } };
  const toSites=f=>()=>{ UX.siteF=f; S.siteId=null; S.folderId=null; setView("folders"); };
  k("k-sites",toSites("all")); k("k-comp",toSites("Completed"));
  const kp=document.getElementById("kpis"); if(!kp||!ready()) return;
  let a=document.getElementById("ux-att"); if(a) a.remove();
  const list=sortedSites().map(s=>({s,st:siteStats(s)})).filter(x=>x.st.status!=="Completed").sort((x,y)=>y.st.pct-x.st.pct).slice(0,10);
  if(!list.length) return;
  kp.insertAdjacentHTML("afterend",'<div id="ux-att"><div style="font-weight:700;margin:14px 0 6px">⚡ Needs attention <span style="font-weight:400;opacity:.7;font-size:13px">– closest to done first, tap to open</span></div><div class="ux-att">'+
    list.map(x=>'<button type="button" data-ux-open-site="'+esc(x.s.id)+'"><b>'+esc(x.s.code)+'</b> · '+x.st.pct+'%<small>'+esc(x.s.name)+'</small><small>'+(x.st.total-x.st.done)+' subfolders pending</small></button>').join("")+'</div></div>');
}

try{ const rf=renderFolders; renderFolders=function(){ const r=rf.apply(this,arguments);
  try{ const body=$("#folders-body"); const site=S.sites.find(s=>s.id===S.siteId); const folder=site&&(site.subfolders||[]).find(f=>f.id===S.folderId);
    if(!site) { uxSiteList(body); uxDock(null); } else if(!folder) uxSite(body,site); else uxFolder(body,site,folder);
  }catch(e){ console.warn("ux",e); } return r; }; }catch(e){}
try{ const rd=renderDash; renderDash=function(){ const r=rd.apply(this,arguments); try{ uxDash(); uxDock(null); }catch(e){ console.warn("ux",e); } return r; }; }catch(e){}
try{ const rc=renderChecklist; renderChecklist=function(){ const r=rc.apply(this,arguments); uxDock(null); return r; }; }catch(e){}
try{ const up=uploadFiles; uploadFiles=async function(){ const r=await up.apply(this,arguments);
  try{ const site=S.sites.find(s=>s.id===S.siteId); if(site&&S.folderId&&photosOf(site.id,S.folderId).length){ const n=uxNextPending(site,S.folderId);
    if(n&&n.id!==S.folderId&&!(document.getElementById("pcam")&&!document.getElementById("pcam").hidden)) setTimeout(()=>toast("✓ Saved. Next pending folder: "+n.name+" – tap “Next pending →”"),3300); else if(!n) setTimeout(()=>toast("🎉 Every photo subfolder of "+site.code+" now has photos"),3300); } }catch(e){}
  return r; }; }catch(e){}

document.addEventListener("click",e=>{ const t=e.target.closest&&e.target.closest("[data-ux-sitef],[data-ux-foldf],[data-ux-next],[data-ux-tip-x],[data-ux-dock],[data-ux-open-site]"); if(!t) return;
  const site=S.sites.find(s=>s.id===S.siteId);
  if(t.dataset.uxSitef){ UX.siteF=t.dataset.uxSitef; renderAll(); }
  else if(t.dataset.uxFoldf){ UX.foldF=t.dataset.uxFoldf; renderAll(); }
  else if(t.dataset.uxNext){ const n=site&&uxNextPending(site,S.folderId); if(n) uxGo(n.id); }
  else if(t.dataset.uxTipX){ try{ localStorage.setItem("uxtip_"+t.dataset.uxTipX,"1"); }catch(err){} const b=t.closest(".ux-tip"); if(b) b.remove(); }
  else if(t.dataset.uxOpenSite){ S.siteId=t.dataset.uxOpenSite; S.folderId=null; setView("folders"); }
  else if(t.dataset.uxDock){ const k=t.dataset.uxDock;
    if(k==="back") navBack(); else if(k==="next"){ const n=site&&uxNextPending(site,S.folderId); if(n) uxGo(n.id); }
    else if(k==="cam"){ const c=document.querySelector("[data-cam-open]"); if(c) c.click(); } else if(k==="up"){ const d=document.getElementById("drop"); if(d) d.click(); } }
});
`;
const end = js.lastIndexOf('})();');
js = js.slice(0, end) + helpers + js.slice(end);
fs.writeFileSync(ap, js);
log('added');
