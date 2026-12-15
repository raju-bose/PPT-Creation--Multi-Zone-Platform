/**
 * "01 Site Front with Signboard" photo folder: added to every new site, used by the CCTV clearance
 * mail ("Site front with signboard"), and kept out of the generated PPT (no extra slide). Idempotent.
 */
import fs from 'node:fs';
import path from 'node:path';
const ap = path.join(process.cwd(), 'public', 'assets', 'app.js');
const log = (...a) => console.log('[site-front]', ...a);
let js = fs.readFileSync(ap, 'utf8');
if (js.includes('/*__siteFront*/')) { log('already applied'); process.exit(0); }
const rep = (a, b) => { if (js.split(a).length !== 2) { log('anchor not found exactly once:', a.slice(0, 60)); process.exit(1); } js = js.replace(a, () => b); };

// 1) new sites get the folder
rep('function foldersFor(L){', '/*__siteFront*/const SITE_FRONT_F="01 Site Front with Signboard";\nfunction foldersFor(L){ const r=foldersFor0(L); return r.some(n=>/site front/i.test(n))? r : r.concat([SITE_FRONT_F]); }\nfunction foldersFor0(L){');

// 2) its photos are for clearance mails only: no extra PPT slide
rep('else if(ph.length) extra.push({f,ph}); });', 'else if(ph.length && !/site front/i.test(f.name)) extra.push({f,ph}); });');

fs.writeFileSync(ap, js);
log('site front folder for new sites, kept out of the PPT');
