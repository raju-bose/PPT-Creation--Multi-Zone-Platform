/** Material Balance Sheet (/reco): top-bar link and a per-site button that opens the sheet for that RO code. */
import fs from 'node:fs';
import path from 'node:path';
const ap = path.join(process.cwd(), 'public', 'assets', 'app.js');
const log = (...a) => console.log('[reco-link]', ...a);
let js = fs.readFileSync(ap, 'utf8');
if (js.includes('id="reco-link"')) { log('already applied'); process.exit(0); }
const rep = (a, b) => { if (js.split(a).length !== 2) { log('anchor not found exactly once:', a.slice(0, 60)); process.exit(1); } js = js.replace(a, () => b); };
rep(`'<a class="zb-prj" id="mat-link" href="/materials"`, `'<a class="zb-prj" id="reco-link" href="/reco" style="border-color:#81c784;color:#a5d6a7">🧾 Material Balance Sheet →</a>'+'<a class="zb-prj" id="mat-link" href="/materials"`);
rep(`'</button>'+'<button class="btn" data-act="mat-req"`, `'</button>'+'<a class="btn" href="/reco?ro='+encodeURIComponent(site.code||'')+'&name='+encodeURIComponent(site.name||'')+(/^PRJ:/.test(String(site.layout||''))?'&prj='+encodeURIComponent(String(site.layout).slice(4)):'')+'" title="Fill the material balance (reco) sheet for this site">🧾 Material Balance Sheet</a>'+'<button class="btn" data-act="mat-req"`);
fs.writeFileSync(ap, js);
log('applied');
