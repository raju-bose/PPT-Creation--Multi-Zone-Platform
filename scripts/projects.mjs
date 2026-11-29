/**
 * Runs last in the front end build. NRO stays on its own: the only change to the NRO app is a link in the zone bar
 * to PPT Projects (/projects – CBG, MDU, C-Store, CCTV Refresh), which has its own tables and storage.
 */
import fs from 'node:fs';
import path from 'node:path';

const appPath = path.join(process.cwd(), 'public', 'assets', 'app.js');
const log = (...a) => console.log('[projects]', ...a);
let app = fs.readFileSync(appPath, 'utf8');
if (app.includes('class="zb-prj"')) { log('already applied'); process.exit(0); }
const from = "html+='</span><span class=\"zb-count\" id=\"zb-count\"></span></div>';";
const to = "html+='</span><span class=\"zb-count\" id=\"zb-count\"></span><a class=\"zb-prj\" href=\"/projects\">PPT Projects · CBG · MDU · C-Store · CCTV →</a></div>';";
if (app.split(from).length - 1 !== 1) { log('The zone bar was not found. Stopping the build.'); process.exit(1); }
app = app.replace(from, () => to);
fs.writeFileSync(appPath, app);
log('link to PPT Projects added');
