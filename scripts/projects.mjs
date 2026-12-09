/**
 * Runs last in the front end build.
 *   - NRO (/platform.html): unchanged, plus a link in the zone bar to PPT Projects.
 *   - PPT Projects (/projects → public/projects.html): the same app with window.PRJ_MODE set. Same dashboard,
 *     site folders, checklist, history, ZIP and PPT status as NRO; every call carries scope "projects", so its sites
 *     and photos live in prj_sites / prj_photos / bucket project-photos, apart from NRO. Each site belongs to a project
 *     (CBG, MDU, C-Store, CCTV Refresh, or one the PPT team adds) and Generate PPT fills that project's template
 *     (scripts/projects-client.js).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pub = path.join(process.cwd(), 'public');
const appPath = path.join(pub, 'assets', 'app.js');
const log = (...a) => console.log('[projects]', ...a);
const stop = (m) => { log(m + ' Stopping the build.'); process.exit(1); };

let app = fs.readFileSync(appPath, 'utf8');
if (app.includes('const PRJ=(function(){')) { log('already applied'); process.exit(0); }

const PATCHES = [
  // every call of the projects page goes to the project tables
  ["const body=Object.assign({},payload||{},{action:action,code:S.code||'',user:S.myName||''});",
   "const body=Object.assign({},payload||{},{action:action,code:S.code||'',user:S.myName||''},window.PRJ_MODE?{scope:'projects'}:{});"],
  ["function photoUrl(fileId,big){ return '/api/app?f='+encodeURIComponent(fileId); }",
   "function photoUrl(fileId,big){ return '/api/app?f='+encodeURIComponent(fileId)+(window.PRJ_MODE?'&scope=projects':''); }"],
  // project filter next to the zone filter
  ['return zone==="all"||!s.region||s.region===zone;', 'return (zone==="all"||!s.region||s.region===zone)&&prjKeep(s);'],
  ['function zoneSites(){ return S.sites.filter(s=>!S.region||S.region==="all"||(s.region||"east")===S.region); }',
   'function zoneSites(){ return S.sites.filter(s=>(!S.region||S.region==="all"||(s.region||"east")===S.region)&&prjKeep(s)); }'],
  // zone bar: title, and a link to the other dashboard
  ['<span class="zb-title">Zones</span>', "<span class=\"zb-title\">'+(window.PRJ_MODE?'PPT Projects':'Zones')+'</span>"],
  ["html+='</span><span class=\"zb-count\" id=\"zb-count\"></span></div>';",
   "html+='</span><span class=\"zb-count\" id=\"zb-count\"></span>'+(window.PRJ_MODE?'<a class=\"zb-prj\" href=\"/\">← NRO dashboard</a>':'<a class=\"zb-prj\" href=\"/projects\">PPT Projects · CBG · MDU · C-Store · CCTV · Augmentation →</a>')+'</div>';"],
  // a project site's PPT comes from its project template
  ['function pptDialog(siteId){', 'function pptDialog(siteId){ if(prjIs(siteId)) return PRJ.dialog(siteId);'],
  ['async function exportPPT(siteId,opts){', 'async function exportPPT(siteId,opts){ if(prjIs(siteId)) return PRJ.exportPPT(siteId,opts);'],
  // New site folder: choose the project (projects page only)
  ["wordField('m-word')+layoutField('m',\"2DU2T\")+", "wordField('m-word')+PRJ.field('m')+layoutField('m',\"2DU2T\")+"],
  ['latlong=String(fd.get("ll")||"").trim(), layout=layoutValue(fd);', 'latlong=String(fd.get("ll")||"").trim(), layout=PRJ.layoutValue(fd)||layoutValue(fd);'],
  ["bindLayout('m',()=>{ const L=layoutOf({layout:layoutRaw('m')}); $(\"#m-subs\").value=foldersFor(L).join(\"\\n\"); });",
   "bindLayout('m',()=>{ const L=layoutOf({layout:layoutRaw('m')}); $(\"#m-subs\").value=foldersFor(L).join(\"\\n\"); });\n  PRJ.bind('m');"],
  ['latlong:String(fd.get("ll")||"").trim(),layout:layoutValue(fd)};', 'latlong:String(fd.get("ll")||"").trim(),layout:(PRJ.keyOf(site)? site.layout : layoutValue(fd))};'],
  // project label next to the site name (projects page only)
  ["<span class=\"af-tag '+(xl?\"good\":\"bad\")+'\">'+(xl? 'Excel uploaded' : 'No Excel')+'</span>", "'+(prjName(s)? '' : '<span class=\"af-tag '+(xl?\"good\":\"bad\")+'\">'+(xl? 'Excel uploaded' : 'No Excel')+'</span>')+'"],
  ['esc(layoutOf(s).key.replace("DU"," DU / ").replace(/T$/," Tank"))', '(prjName(s)? esc(prjName(s)) : esc(layoutOf(s).key.replace("DU"," DU / ").replace(/T$/," Tank")))'],
  ["'<tr><td class=\"mono\" style=\"font-weight:600\">'+esc(s.code)+'</td><td>'+esc(s.name)+'</td>",
   "'<tr><td class=\"mono\" style=\"font-weight:600\">'+esc(s.code)+'</td><td>'+esc(s.name)+prjTag(s)+'</td>"],
  ["<div class=\"af-card-nm\"><b>'+esc(s.code)+'</b><span>'+esc(s.name)+'</span></div>",
   "<div class=\"af-card-nm\"><b>'+esc(s.code)+prjTag(s)+'</b><span>'+esc(s.name)+'</span></div>"],
];
for (const [from, to] of PATCHES) {
  const n = app.split(from).length - 1;
  if (n !== 1) stop('NOT applied (found ' + n + ' times): ' + from.slice(0, 70) + '.');
  app = app.replace(from, () => to);
}
const end = app.lastIndexOf('})();');
if (end < 0) stop('The end of the front end was not found.');
// hoisted helpers: safe to call before the PRJ module below has run
const helpers =
  'function prjKeep(s){ try{ return PRJ.keep(s); }catch(e){ return true; } }\n' +
  'function prjIs(id){ try{ return PRJ.is(id); }catch(e){ return false; } }\n' +
  'function prjTag(s){ try{ return PRJ.tag(s); }catch(e){ return ""; } }\n' +
  'function prjName(s){ try{ return PRJ.on && PRJ.keyOf(s) ? PRJ.nameOf(s) : ""; }catch(e){ return ""; } }\n';
app = app.slice(0, end) + helpers + fs.readFileSync(path.join(here, 'projects-client.js'), 'utf8') + '\n' + app.slice(end);
fs.writeFileSync(appPath, app);

// /projects: the same page as NRO, in projects mode
let html = fs.readFileSync(path.join(pub, 'platform.html'), 'utf8');
const tag = '<script src="/assets/app.js"></script>';
if (html.split(tag).length - 1 !== 1) stop('The app script tag was not found in platform.html.');
html = html.split('>PPT Creation Photo Upload<').join('>PPT Projects<')
  .split('Each site gets one subfolder per photo place of the BHF141 PPT template, plus PDF folders for clearance mails and the checklist.')
  .join('Choose the project (CBG, MDU, C-Store, CCTV Refresh, Augmentation …). The site gets one subfolder for every slide of that project’s template that has pictures.');
html = html.replace(tag, '<script>window.PRJ_MODE=1</script>' + tag).replace(/<title>[^<]*<\/title>/, '<title>PPT Projects - CBG, MDU, C-Store, CCTV Refresh, Augmentation</title>');
fs.writeFileSync(path.join(pub, 'projects.html'), html);
log(PATCHES.length + ' changes applied, public/projects.html written');
