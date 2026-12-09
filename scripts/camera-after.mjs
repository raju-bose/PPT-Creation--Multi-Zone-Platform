/**
 * Runs after back-nav.mjs. After a camera photo is saved, the camera shows it with three choices:
 *   ↺ Retake      – deletes the photo just saved and opens the camera again
 *   📷 Next photo  – keeps it and opens the camera again
 *   ← Folders     – keeps it, closes the camera and goes back to the site's subfolders to pick another one
 * A "← Back" button at the top-left of the camera does the same at any time.
 * Works on the NRO page and on PPT Projects (all projects).
 */
import fs from 'node:fs';
import path from 'node:path';

const appPath = path.join(process.cwd(), 'public', 'assets', 'app.js');
const log = (...a) => console.log('[camera-after]', ...a);
let app = fs.readFileSync(appPath, 'utf8');
if (app.includes('function camSavedView(')) { log('already applied'); process.exit(0); }
if (!app.includes('function navBack(')) { log('back-nav.mjs must run first. Stopping the build.'); process.exit(1); }

const PATCHES = [
  [`<div class="tp"><div><b id="pc-where"></b>`,
   `<div class="tp"><button class="cb" id="pc-bk" style="min-width:auto;font-weight:700;padding:10px 12px">← Back</button><div><b id="pc-where"></b>`],
  [`'<div class="bar" id="pc-rev" hidden>`,
   `'<div class="bar" id="pc-ok" hidden style="gap:8px"><button class="cb" id="pc-again" style="flex:1">↺ Retake</button><button class="ok" id="pc-next" style="flex:1.3;padding:14px 10px">📷 Next photo</button><button class="cb" id="pc-back" style="flex:1">← Folders</button></div>'+'<div class="bar" id="pc-rev" hidden>`],
  [`c.querySelector("#pc-re").onclick=camLive;`,
   `c.querySelector("#pc-re").onclick=camLive; c.querySelector("#pc-again").onclick=camRetakeSaved; c.querySelector("#pc-next").onclick=camLive; c.querySelector("#pc-back").onclick=camToFolders; c.querySelector("#pc-bk").onclick=camToFolders; c.querySelector("#pc-done").onclick=camToFolders; c.querySelector("#pc-done").textContent="← Folders";`],
  [`c.querySelector("#pc-live").hidden=false; c.querySelector("#pc-rev").hidden=true;`,
   `c.querySelector("#pc-live").hidden=false; c.querySelector("#pc-rev").hidden=true; c.querySelector("#pc-ok").hidden=true;`],
  [`toast("✓ Photo saved"); camLive(); }`,
   `toast("✓ Photo saved"); camSavedView(file.name); }`],
];
for (const [from, to] of PATCHES) {
  const n = app.split(from).length - 1;
  if (n !== 1) { log('NOT applied (found ' + n + ' times): ' + from.slice(0, 60) + ' Stopping the build.'); process.exit(1); }
  app = app.replace(from, () => to);
}

const helpers = String.raw`
/* ---------- after a camera photo is saved: Retake / Next photo / Back to folders ---------- */
function camSavedView(name){
  const c=camEl(); CAM.lastName=name; CAM.shot=null;
  c.querySelector("#pc-rev").hidden=true; c.querySelector("#pc-live").hidden=true; c.querySelector("#pc-ok").hidden=false;
}
async function camRetakeSaved(){
  const c=camEl(), b=c.querySelector("#pc-again");
  const p=(S.photos||[]).filter(x=>x.fileName===CAM.lastName && x.folderId===(CAM.folder&&CAM.folder.id)).sort((a,b)=>b.uploadedAt-a.uploadedAt)[0];
  if(!p){ toast("Photo not found yet – delete it from the folder if needed."); camLive(); return; }
  b.disabled=true; b.textContent="Deleting…";
  try{ await API.deletePhoto(p); CAM.saved=Math.max(0,CAM.saved-1); c.querySelector("#pc-n").textContent=CAM.saved+" saved"; toast("Photo removed – take it again"); camLive(); }
  catch(e){ toast("Could not delete the photo: "+(e&&e.message||e)); }
  finally{ b.disabled=false; b.textContent="↺ Retake"; }
}
function camToFolders(){ camClose(); if(S.folderId){ S.folderId=null; renderAll(); window.scrollTo({top:0}); } }
`;
const end = app.lastIndexOf('})();');
app = app.slice(0, end) + helpers + app.slice(end);
fs.writeFileSync(appPath, app);
log('Retake / Next photo / Folders added after saving');
