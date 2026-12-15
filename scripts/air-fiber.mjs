/**
 * "03.3 Jio Air Fiber (ODU, Config, Speed Test)" photo folder: added to every new site, used by the
 * Air-Fiber clearance mail, and kept out of the generated PPT (no extra slide). Runs after site-front. Idempotent.
 */
import fs from 'node:fs';
import path from 'node:path';
const ap = path.join(process.cwd(), 'public', 'assets', 'app.js');
const log = (...a) => console.log('[air-fiber]', ...a);
let js = fs.readFileSync(ap, 'utf8');
if (js.includes('/*__airFiber*/')) { log('already applied'); process.exit(0); }
const rep = (a, b) => { if (js.split(a).length !== 2) { log('anchor not found exactly once:', a.slice(0, 60)); process.exit(1); } js = js.replace(a, () => b); };

// 1) new sites get the folder
rep('function foldersFor(L){ const r=foldersFor0(L);', '/*__airFiber*/const AIR_FIBER_F="03.3 Jio Air Fiber (ODU, Config, Speed Test)";\nfunction foldersFor(L){ const r=foldersFor1(L); return r.some(n=>/air ?fiber/i.test(n))? r : r.concat([AIR_FIBER_F]); }\nfunction foldersFor1(L){ const r=foldersFor0(L);');

// 2) its photos are for clearance mails only: no extra PPT slide
rep('!/site front/i.test(f.name)', '!/site front|air ?fiber/i.test(f.name)');

fs.writeFileSync(ap, js);
log('Jio Air Fiber folder for new sites, kept out of the PPT');
