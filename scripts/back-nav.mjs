/**
 * Runs after site-camera.mjs. Inside a site or a subfolder there is a "← Back" button (top, and at the bottom of
 * each subfolder) that goes up one level only: subfolder → the site's subfolders → all sites.
 * The phone / browser back button does the same, and closes the camera first if it is open.
 */
import fs from 'node:fs';
import path from 'node:path';

const appPath = path.join(process.cwd(), 'public', 'assets', 'app.js');
const log = (...a) => console.log('[back-nav]', ...a);
let app = fs.readFileSync(appPath, 'utf8');
if (app.includes('function navBack(')) { log('already applied'); process.exit(0); }
if (!app.includes('function camClose(')) { log('site-camera.mjs must run first. Stopping the build.'); process.exit(1); }

const helpers = String.raw`
/* ---------- one-level Back button + phone back button ---------- */
function navBack(){
  const pc=document.getElementById("pcam"); if(pc && !pc.hidden){ camClose(); return; }
  if(S.folderId) S.folderId=null; else if(S.siteId) S.siteId=null; else return;
  renderAll(); window.scrollTo({top:0});
}
function backLabel(){
  const site=S.sites.find(s=>s.id===S.siteId); if(!site) return "";
  return S.folderId? "Back to "+site.code+" folders" : "Back to all sites";
}
try{ const cr=crumbs; crumbs=function(){ const r=cr.apply(this,arguments); const c=$("#crumbs");
  if(c && S.siteId) c.insertAdjacentHTML("afterbegin",'<button type="button" class="btn" data-nav-back="1" style="margin-right:10px;font-weight:600">← Back</button>');
  return r; }; }catch(e){}
try{ const rf=renderFolders; renderFolders=function(){ const r=rf.apply(this,arguments); const b=$("#folders-body");
  if(b && S.siteId && S.folderId) b.insertAdjacentHTML("beforeend",'<button type="button" class="btn" data-nav-back="1" style="width:100%;justify-content:center;padding:14px;font-size:16px;margin:16px 0 90px">← '+esc(backLabel())+'</button>');
  return r; }; }catch(e){}
document.addEventListener("click",e=>{ const b=e.target.closest&&e.target.closest("[data-nav-back]"); if(b){ e.preventDefault(); e.stopPropagation(); history.state&&history.state.nav? history.back() : navBack(); } },true);
/* history: every step into a site or subfolder is one entry, so the phone's back button goes up one level */
const NAV={key:null,pop:false};
const navKey=()=>S.view==="folders"? (S.siteId||"")+"|"+(S.folderId||"") : S.view;
const navDepth=()=>S.view!=="folders"||!S.siteId? 0 : S.folderId? 2 : 1;
try{ const ra=renderAll; renderAll=function(){ const r=ra.apply(this,arguments);
  try{ const k=navKey(); if(k!==NAV.key){ const st={nav:1,view:S.view,s:S.siteId||null,f:S.folderId||null,d:navDepth()};
    if(NAV.pop) history.replaceState(st,""); else if(NAV.key!==null && st.d>((history.state&&history.state.d)||0)) history.pushState(st,""); else history.replaceState(st,"");
    NAV.key=k; } }catch(e){}
  NAV.pop=false; return r; }; }catch(e){}
window.addEventListener("popstate",e=>{
  const pc=document.getElementById("pcam");
  if(pc && !pc.hidden){ camClose(); try{ history.pushState({nav:1,view:S.view,s:S.siteId||null,f:S.folderId||null,d:navDepth()},""); }catch(err){} return; }
  const st=e.state; if(!st||!st.nav){ if(S.folderId||S.siteId){ NAV.pop=true; navBack(); } return; }
  NAV.pop=true; S.siteId=st.s; S.folderId=st.f;
  if(st.view && st.view!==S.view) setView(st.view); else renderAll();
  window.scrollTo({top:0});
});
`;
const end = app.lastIndexOf('})();');
app = app.slice(0, end) + helpers + app.slice(end);
fs.writeFileSync(appPath, app);
log('back buttons added');
