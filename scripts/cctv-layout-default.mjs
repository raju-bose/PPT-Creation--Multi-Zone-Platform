// "15.2 CCTV Layout Diagram": when a site has no drawing uploaded, the PPT uses the standard layout drawing
// (scripts/cctv-layout-default.jpg, from the ASF034 document). An uploaded drawing always wins. Idempotent.
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__cctvLayDef')) { console.log('[cctv-layout-default] already applied'); process.exit(0); }
const rep = (a, b) => { if (s.split(a).length !== 2) { console.log('[cctv-layout-default] anchor not found: ' + a.slice(0, 70) + '. Stopping the build.'); process.exit(1); } s = s.replace(a, () => b); };
const du = 'data:image/jpeg;base64,' + fs.readFileSync('scripts/cctv-layout-default.jpg').toString('base64');
rep(`      if(it) e.push(...itemEls(it,s.x,s.y,s.w,s.h,!s.nb));`,
    `      if(it) e.push(...itemEls(it,s.x,s.y,s.w,s.h,!s.nb));
      else if(s.f==="15.2 CCTV Layout Diagram"){ /*__cctvLayDef*/ e.push({k:"dimg",du:CCTV_LAYOUT_DEF,iw:990,ih:781,x:s.x,y:s.y,w:s.w,h:s.h}); return {doc:1}; }`);
rep('/* ---------- rendering ---------- */', 'const CCTV_LAYOUT_DEF=' + JSON.stringify(du) + ';\n/* ---------- rendering ---------- */');
// folder tile: say the default drawing is used
rep(`(ph.length? '<span class="pill done">Uploaded</span>':`, `(ph.length? '<span class="pill done">Uploaded</span>': tplName(f.name)==="15.2 CCTV Layout Diagram"? '<span class="pill done">Default layout ✓</span>' :`);
fs.writeFileSync(p, s); console.log('[cctv-layout-default] applied');
