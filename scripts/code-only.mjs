// Site folders and progress tables show only the RO code, not the RO name: site cards, the site page heading, the subfolder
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
// Progress tables: no RO name column (status table, photo checklist, monitor rows).
rep(`'</span> <span style="color:var(--ink-2)">'+esc(s.name)+'</span>`, `'</span>`);
rep(`esc(s.code)+'</td><td>'+esc(s.name)+prjTag(s)+'</td>`, `esc(s.code)+prjTag(s)+'</td>`);
rep(`'</td><td>'+esc(r.s.name)+'</td>`, `'</td>`);
rep(`colspan="8"`, `colspan="7"`, true);
rep(`colspan="9"`, `colspan="8"`, true);
// Auto-fill site picker: code only (its search still matches the name).
rep(`<b>'+esc(s.code)+'</b> '+esc(s.name)+'<small>'`, `<b>'+esc(s.code)+'</b> <small>'`, true);
// Excel and ZIP exports: RO code only (no "Site Name" column, folder names without the name). The PPT keeps it.
rep(`"Site Name":s.name,`, ``);
rep(`"Site Name":r.s.name,`, ``);
rep(`"Site Name":s?s.name:"",`, ``);
rep(`safe(s.code+" - "+s.name)`, `safe(s.code)`);
rep(`safe(site.code+(f?" - "+f.name:" - "+site.name))`, `safe(site.code+(f?" - "+f.name:""))`);
const hp = 'public/platform.html'; let h = fs.readFileSync(hp, 'utf8');
if (h.split('<th>Site name</th>').length !== 3) { console.log('[code-only] Site name headers not found twice. Stopping the build.'); process.exit(1); }
fs.writeFileSync(hp, h.split('<th>Site name</th>').join(''));
s = '/*__codeOnly*/' + s;
fs.writeFileSync(p, s);
console.log('[code-only] folders show the RO code only');
