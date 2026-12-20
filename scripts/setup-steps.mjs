// After a site folder is created, the two set-up steps must be done: ① Material Reconciliation, then ② IP Scheme.
// The site page shows a step banner (Start buttons, ✓ when done) until both are done or the user presses Skip.
// A notification pops up right after the folder is created. Idempotent.
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__setupSteps')) { console.log('[setup-steps] already applied'); process.exit(0); }
const rep = (a, b) => { if (s.split(a).length !== 2) { console.log('[setup-steps] anchor not found: ' + a.slice(0, 70) + '. Stopping the build.'); process.exit(1); } s = s.replace(a, () => b); };
rep(`'<div class="folds">'+(site.subfolders||[])`, `setupBanner(site)+'<div class="folds">'+(site.subfolders||[])`);
rep(`toast("Folder "+code+" created with "+subs.length+" subfolders"); openSite(code);`,
  `toast("Folder "+code+" created with "+subs.length+" subfolders"); SETUP.fresh[code]=1; openSite(code); setTimeout(()=>setupNotify(code),400);`);
const at = s.indexOf('function openSite(id, folderId){');
if (at < 0) { console.log('[setup-steps] openSite not found. Stopping the build.'); process.exit(1); }
const h = String.raw`
/*__setupSteps*/
const SETUP={mat:null,loading:false,fresh:{},last:null};
function setupMatLoad(force){ if(SETUP.loading||(SETUP.mat&&!force)) return; SETUP.loading=true;
  fetch("/api/materials",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({action:"list"})})
    .then(r=>r.json()).then(j=>{ const m={}; (j.sites||[]).forEach(x=>{ if(x&&x.ro) m[String(x.ro).toUpperCase()]=(x.items||[]).length; }); SETUP.mat=m; })
    .catch(()=>{ SETUP.mat=SETUP.mat||{}; }).finally(()=>{ SETUP.loading=false; if(S.view==="folders"&&S.siteId&&!S.folderId) renderAll(); }); }
window.addEventListener("focus",()=>{ if(SETUP.mat) setupMatLoad(true); });
const setupSkipKey=c=>"setupSkip:"+String(c||"").toUpperCase();
function setupState(site){ const code=String(site.code||"").toUpperCase();
  const mat=SETUP.mat? !!SETUP.mat[code] : null;
  const ip=!!(site.ipScheme&&Array.isArray(site.ipScheme.rows)&&site.ipScheme.rows.some(r=>r&&r.ip));
  return {code,mat,ip}; }
function setupBanner(site){
  if(window.PRJ_MODE) return "";
  if(!S.canWrite&&!S.canEdit) return "";
  if(!SETUP.mat){ setupMatLoad(); return ""; }
  const st=setupState(site); if(st.mat&&st.ip) return "";
  if(SETUP.last!==site.id){ SETUP.last=site.id; setTimeout(()=>setupPopup(site.id),300); }
  const step=(n,label,done,act,enabled,hint)=>'<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px solid #e3e8f0">'+
    '<span style="width:26px;height:26px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-weight:700;color:#fff;background:'+(done?'#2e7d32':enabled?'#1565c0':'#9aa5b1')+'">'+(done?'✓':n)+'</span>'+
    '<div style="flex:1"><b>'+label+'</b><br><span style="font-size:12px;color:var(--ink-2)">'+(done?'Done':hint)+'</span></div>'+
    (done? '<span class="pill done">Done</span>' : '<button class="btn'+(enabled?' pri':'')+'" data-setup="'+act+'">'+(enabled?'Start':'Start anyway')+'</button>')+'</div>';
  return '<div class="banner" style="display:block;margin:0 0 14px;border-left:4px solid #f9a825">'+
    '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><div><b>⚠ Site set-up is not complete</b><br><span style="font-size:12px">Fill these two steps for '+esc(st.code)+' – first Material Reconciliation, then the IP Scheme.</span></div>'+
    '<b style="color:#c62828;font-size:12px">Priority</b></div>'+
    step(1,"Material Reconciliation",st.mat,"mat",true,"Opens Material Reconciliation for "+esc(st.code)+". Upload the material callout Excel there.")+
    step(2,"IP Scheme",st.ip,"ip",!!st.mat,st.mat?"Fill the Gateway and Subnet mask – the IPs are made automatically.":"Do this after Material Reconciliation.")+'</div>';
}
function setupPopup(id){ if(window.PRJ_MODE) return; const site=S.sites.find(x=>x.id===id); if(!site||S.siteId!==id||S.folderId) return; const st=setupState(site); if(st.mat&&st.ip) return;
  const old=document.getElementById("setup-pop"); if(old) old.remove();
  const li=(n,l,d)=>'<div style="display:flex;gap:10px;align-items:center;margin:8px 0"><span style="width:26px;height:26px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;color:#fff;font-weight:700;background:'+(d?'#2e7d32':'#c62828')+'">'+(d?'✓':n)+'</span><b style="flex:1">'+l+'</b><span style="font-size:12px;color:'+(d?'#2e7d32':'#c62828')+'">'+(d?'Done':'Pending')+'</span></div>';
  const w=document.createElement("div"); w.id="setup-pop";
  w.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px";
  w.innerHTML='<div style="background:#fff;color:#1b1f24;border-radius:14px;max-width:420px;width:100%;padding:18px;box-shadow:0 10px 40px rgba(0,0,0,.4);border-top:6px solid #c62828">'+
    '<div style="font-size:18px;font-weight:700;color:#c62828">⚠ Priority: complete site set-up</div>'+
    '<div style="font-size:13px;margin:6px 0 10px">'+esc(st.code)+' still needs these before other work:</div>'+
    li(1,"Material Reconciliation",st.mat)+li(2,"IP Scheme",st.ip)+
    '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">'+
    (st.mat?'':'<button class="btn pri" data-setup="mat">① Upload Material Reconciliation</button>')+
    (st.ip?'':'<button class="btn'+(st.mat?' pri':'')+'" data-setup="ip">② Fill IP Scheme</button>')+
    '<button class="btn" data-setup="later">Later</button></div>'+
    '<div style="font-size:11px;color:#5f6b7a;margin-top:8px">This reminder shows every time the site is opened until both are done.</div></div>';
  document.body.appendChild(w); }
function setupNotify(code){ if(window.PRJ_MODE) return; const site=S.sites.find(x=>String(x.code).toUpperCase()===String(code).toUpperCase()); if(!site) return;
  const st=setupState(site); if(st.mat&&st.ip) return;
  const n="Site "+st.code+" created. Next: ① Material Reconciliation, then ② IP Scheme.";
  toast(n);
  try{ if("Notification" in window && Notification.permission==="granted") new Notification("Site set-up pending",{body:n}); }catch(e){} }
document.addEventListener("click",e=>{
  const b=e.target.closest&&e.target.closest("[data-setup]"); if(!b) return; e.preventDefault(); e.stopPropagation();
  const pop=document.getElementById("setup-pop"); if(pop) pop.remove();
  const site=S.sites.find(x=>x.id===S.siteId); if(!site) return; const a=b.getAttribute("data-setup"), code=String(site.code||"").toUpperCase();
  if(a==="mat"){ window.open("/materials/?ro="+encodeURIComponent(code),"_blank","noopener"); toast("Material Reconciliation opened in a new tab. Come back here when it is saved."); return; }
  if(a==="ip"){ if(typeof ipScheme==="function") ipScheme(); return; }
  if(a==="later"){ toast("Reminder: "+code+" set-up is pending – it will pop up again next time."); }
},true);
`;
s = s.slice(0, at) + h + s.slice(at);
rep('function openSite(id, folderId){', 'function openSite(id, folderId){ if(id!==S.siteId) SETUP.last=null;');
fs.writeFileSync(p, s);
console.log('[setup-steps] set-up steps banner after a site is created');
