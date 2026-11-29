/**
 * Runs last in the front end build. Adds project types to public/assets/app.js (scripts/projects-client.js):
 *   - "Project" choice in the New site folder form: NRO (BHF141 template), CBG, MDU, C-Store, and any project the PPT team adds
 *   - a project site gets one subfolder per template slide with pictures, and Generate PPT fills that project's own template
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const appPath = path.join(process.cwd(), 'public', 'assets', 'app.js');
const log = (...a) => console.log('[projects]', ...a);

let app = fs.readFileSync(appPath, 'utf8');
if (app.includes('const PRJ=(function(){')) { log('already applied'); process.exit(0); }

const PATCHES = [
  ['function pptDialog(siteId){', 'function pptDialog(siteId){ if(PRJ.is(siteId)) return PRJ.dialog(siteId);'],
  ['async function exportPPT(siteId,opts){', 'async function exportPPT(siteId,opts){ if(PRJ.is(siteId)) return PRJ.exportPPT(siteId,opts);'],
  ["wordField('m-word')+layoutField('m',\"2DU2T\")+", "wordField('m-word')+PRJ.field('m')+layoutField('m',\"2DU2T\")+"],
  ['latlong=String(fd.get("ll")||"").trim(), layout=layoutValue(fd);', 'latlong=String(fd.get("ll")||"").trim(), layout=PRJ.layoutValue(fd)||layoutValue(fd);'],
  ["bindLayout('m',()=>{ const L=layoutOf({layout:layoutRaw('m')}); $(\"#m-subs\").value=foldersFor(L).join(\"\\n\"); });",
   "bindLayout('m',()=>{ const L=layoutOf({layout:layoutRaw('m')}); $(\"#m-subs\").value=foldersFor(L).join(\"\\n\"); });\n  PRJ.bind('m',()=>{ const L=layoutOf({layout:layoutRaw('m')}); $(\"#m-subs\").value=foldersFor(L).join(\"\\n\"); });"],
  // every site shows its project (NRO, CBG, MDU, C-Store …) next to its name
  ["'<tr><td class=\"mono\" style=\"font-weight:600\">'+esc(s.code)+'</td><td>'+esc(s.name)+'</td>", "'<tr><td class=\"mono\" style=\"font-weight:600\">'+esc(s.code)+'</td><td>'+esc(s.name)+PRJ.tag(s)+'</td>"],
  ["<div class=\"af-card-nm\"><b>'+esc(s.code)+'</b><span>'+esc(s.name)+'</span></div>", "<div class=\"af-card-nm\"><b>'+esc(s.code)+PRJ.tag(s)+'</b><span>'+esc(s.name)+'</span></div>"],
  // editing a project site keeps its project
  ['latlong:String(fd.get("ll")||"").trim(),layout:layoutValue(fd)};', 'latlong:String(fd.get("ll")||"").trim(),layout:(PRJ.keyOf(site)? site.layout : layoutValue(fd))};'],
];
for (const [from, to] of PATCHES) {
  const n = app.split(from).length - 1;
  if (n !== 1) { log('NOT applied (found ' + n + ' times): ' + from.slice(0, 70) + '. Stopping the build.'); process.exit(1); }
  app = app.replace(from, () => to);
}
const end = app.lastIndexOf('})();');
if (end < 0) { log('The end of the front end was not found. Stopping the build.'); process.exit(1); }
app = app.slice(0, end) + fs.readFileSync(path.join(here, 'projects-client.js'), 'utf8') + '\n' + app.slice(end);
fs.writeFileSync(appPath, app);
log(PATCHES.length + ' changes applied');
