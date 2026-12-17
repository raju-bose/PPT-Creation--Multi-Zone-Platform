// 15.2 CCTV Layout Diagram: every site uses the standard drawing; uploads to 15.2 are not put in the PPT. Idempotent.
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__layAlways')) { console.log('[cctv-layout-always] already applied'); process.exit(0); }
const rep = (a, b) => { if (s.split(a).length !== 2) { console.log('[cctv-layout-always] anchor not found: ' + a.slice(0, 70) + '. Stopping the build.'); process.exit(1); } s = s.replace(a, () => b); };
rep(`  const used={}; TEMPLATE_FOLDERS.forEach(t=>used[t]=0);`, `  Q["15.2 CCTV Layout Diagram"]=[]; /*__layAlways*/\n  const used={}; TEMPLATE_FOLDERS.forEach(t=>used[t]=0);`);
rep(`(ph.length? '<span class="pill done">Uploaded</span>': tplName(f.name)==="15.2 CCTV Layout Diagram"?`, `(tplName(f.name)==="15.2 CCTV Layout Diagram"? '<span class="pill done">Default layout ✓</span>' : ph.length? '<span class="pill done">Uploaded</span>': false?`);
fs.writeFileSync(p, s); console.log('[cctv-layout-always] applied');
