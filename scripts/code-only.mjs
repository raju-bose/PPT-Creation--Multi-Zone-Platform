// Site folders show only the RO code, not the RO name: site cards, the site page heading, the subfolder
// heading, breadcrumbs and pickers. Exports, PPT and search still use the name. Marker __codeOnly.
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__codeOnly')) { console.log('[code-only] already applied'); process.exit(0); }
const rep = (a, b, all) => { const n = s.split(a).length - 1; if (!n || (!all && n !== 1)) { console.log('[code-only] anchor not found: ' + a.slice(0, 70) + '. Stopping the build.'); process.exit(1); } s = s.split(a).join(b); };
rep(`'</div><div class="nm">'+esc(s.name)+'</div>`, `'</div>`);
rep(`<h2><span class="mono" style="font-size:.7em;color:var(--ink-2)">'+esc(site.code)+'</span><br>'+esc(site.name)+'</h2>`, `<h2><span class="mono">'+esc(site.code)+'</span></h2>`);
rep(`'</span> · '+esc(site.name)+' · '`, `'</span> · '`);
rep(`esc(site.code+" – "+site.name)`, `esc(site.code)`, true);
rep(`esc(s.code+" – "+s.name)`, `esc(s.code)`, true);
s = '/*__codeOnly*/' + s;
fs.writeFileSync(p, s);
console.log('[code-only] folders show the RO code only');
