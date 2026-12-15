/**
 * PPT Projects sites keep only their own project folders: the NRO "missing template subfolders" check
 * (which also runs on its own when a site is opened) is switched off in projects mode.
 */
import fs from 'node:fs';
import path from 'node:path';
const p = path.join(process.cwd(), 'public', 'assets', 'app.js');
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__prjNoNro')) { console.log('[prj-no-nro-folders] already applied'); process.exit(0); }
const a = 'function missingTpl(site){';
if (!s.includes(a)) { console.log('[prj-no-nro-folders] anchor not found'); process.exit(1); }
s = s.replace(a, a + ' /*__prjNoNro*/ if(window.PRJ_MODE) return [];');
fs.writeFileSync(p, s);
console.log('[prj-no-nro-folders] NRO folders no longer added to PPT Projects sites');
