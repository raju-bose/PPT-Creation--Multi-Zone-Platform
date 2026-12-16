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
const SETUP={mat:null,loading:false,fresh:{}};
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
  if(!S.canWrite&&!S.canEdit) return "";
  if(!SETUP.mat){ setupMatLoad(); return ""; }
  const st=setupState(site); if(st.mat&&st.ip) return "";
  try{ if(localStorage.getItem(setupSkipKey(st.code))) return ""; }catch(e){}
  const step=(n,label,done,act,enabled,hint)=>'<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px solid #e3e8f0">'+
    '<span style="width:26px;height:26px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-weight:700;color:#fff;background:'+(done?'#2e7d32':enabled?'#1565c0':'#9aa5b1')+'">'+(done?'✓':n)+'</span>'+
    '<div style="flex:1"><b>'+label+'</b><br><span style="font-size:12px;color:var(--ink-2)">'+(done?'Done':hint)+'</span></div>'+
    (done? '<span class="pill done">Done</span>' : '<button class="btn'+(enabled?' pri':'')+'" data-setup="'+act+'">'+(enabled?'Start':'Start anyway')+'</button>')+'</div>';
  return '<div class="banner" style="display:block;margin:0 0 14px;border-left:4px solid #f9a825">'+
    '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><div><b>⚠ Site set-up is not complete</b><br><span style="font-size:12px">Fill these two steps for '+esc(st.code)+' – first Material Reconciliation, then the IP Scheme.</span></div>'+
    '<button class="btn" data-setup="skip">Skip for now</button></div>'+
    step(1,"Material Reconciliation",st.mat,"mat",true,"Opens Material Reconciliation for "+esc(st.code)+". Upload the material callout Excel there.")+
    step(2,"IP Scheme",st.ip,"ip",!!st.mat,st.mat?"Fill the Gateway and Subnet mask – the IPs are made automatically.":"Do this after Material Reconciliation.")+'</div>';
}
function setupNotify(code){ const site=S.sites.find(x=>String(x.code).toUpperCase()===String(code).toUpperCase()); if(!site) return;
  const st=setupState(site); if(st.mat&&st.ip) return;
  const n="Site "+st.code+" created. Next: ① Material Reconciliation, then ② IP Scheme.";
  toast(n);
  try{ if("Notification" in window && Notification.permission==="granted") new Notification("Site set-up pending",{body:n}); }catch(e){} }
document.addEventListener("click",e=>{
  const b=e.target.closest&&e.target.closest("[data-setup]"); if(!b) return; e.preventDefault(); e.stopPropagation();
  const site=S.sites.find(x=>x.id===S.siteId); if(!site) return; const a=b.getAttribute("data-setup"), code=String(site.code||"").toUpperCase();
  if(a==="mat"){ window.open("/materials/?ro="+encodeURIComponent(code),"_blank","noopener"); toast("Material Reconciliation opened in a new tab. Come back here when it is saved."); return; }
  if(a==="ip"){ if(typeof ipScheme==="function") ipScheme(); return; }
  if(a==="skip"){ if(!confirm("Skip the set-up steps for "+code+"? You can still use 🌐 IP Scheme and Material Reconciliation later.")) return;
    try{ localStorage.setItem(setupSkipKey(code),"1"); }catch(err){} toast("Set-up steps skipped for "+code); renderAll(); }
},true);
`;
s = s.slice(0, at) + h + s.slice(at);
fs.writeFileSync(p, s);
console.log('[setup-steps] set-up steps banner after a site is created');
