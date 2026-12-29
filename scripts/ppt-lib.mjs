/**
 * Runs after fast-zip.mjs and before speed.mjs. Fixes "window.PptxGenJS is not a constructor":
 *  - loadScript() treated a script tag that was already on the page as loaded, even when its download had failed or was
 *    still running. After one failed download every later PPT failed until the page was refreshed. It now waits for a
 *    running download, and removes a failed tag so the next click tries again;
 *  - the PPT library comes from this site (/assets/vendor), with the CDN as the fallback.
 * Also keeps a PPT going while its tab is in the background: pdf.js draws "display" pages with requestAnimationFrame,
 * which browsers pause in a hidden tab, so the build stood still at "Reading 20 Checklist". "print" pages do not wait for it.
 */
import fs from 'node:fs';
import path from 'node:path';

const appPath = path.join(process.cwd(), 'public', 'assets', 'app.js');
const fail = (m) => { console.log('[ppt-lib]', m, 'Stopping the build.'); process.exit(1); };
let app = fs.readFileSync(appPath, 'utf8');
if (app.includes('SCRIPT_LOADS')) { console.log('[ppt-lib] already applied'); process.exit(0); }
const once = (from, to) => {
  const n = app.split(from).length - 1;
  if (n !== 1) fail('Expected once, found ' + n + ' times: ' + from.slice(0, 60));
  app = app.replace(from, () => to);
};

const start = app.indexOf('function loadScript(');
const end = app.indexOf('function photosOf(', start);
if (start < 0 || end < 0 || end - start > 700) fail('loadScript was not found.');
app = app.slice(0, start) + `const SCRIPT_LOADS={};
function loadScript(src){
  return SCRIPT_LOADS[src]||(SCRIPT_LOADS[src]=new Promise((res,rej)=>{ const s=document.createElement("script"); s.src=src;
    s.onload=()=>res(); s.onerror=()=>{ delete SCRIPT_LOADS[src]; s.remove(); rej(new Error("Could not load a helper library. Check your connection and try again.")); };
    document.head.appendChild(s); })); }
async function loadPptLib(){
  for(const src of ["/assets/vendor/pptxgen-3.12.0.bundle.js",LIB.ppt]){
    if(window.PptxGenJS) return;
    try{ await loadScript(src); }catch(e){}
    if(!window.PptxGenJS) delete SCRIPT_LOADS[src];
  }
  if(!window.PptxGenJS) throw new Error("Could not load the PPT tool. Check your connection and try again.");
}
` + app.slice(end);
once('loadScript(LIB.ppt)', 'loadPptLib()');
once('await page.render({canvasContext:ctx,viewport:v}).promise;', 'await page.render({canvasContext:ctx,viewport:v,intent:"print"}).promise;');
fs.writeFileSync(appPath, app);
console.log('[ppt-lib] PPT library is self-hosted and retried after a failed download');
