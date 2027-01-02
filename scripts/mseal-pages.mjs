// 3 slides "M Seal of CCTV Camera Holder" after the CCTV views pages: 4 photos per slide (CCTV 1-12), all from the
// subfolder "11.3 M Seal of CCTV Camera Holder". New site folders get that subfolder (folders come from the template
// pages). The slides are optional: a site with no photos in that subfolder (every older folder) gets no extra slides.
// Runs right after four-du.mjs. Idempotent.
import fs from 'node:fs';
import path from 'node:path';
const assets = path.join(process.cwd(), 'public', 'assets');
const appPath = path.join(assets, 'app.js');
const F = '11.3 M Seal of CCTV Camera Holder';
let s = fs.readFileSync(appPath, 'utf8');
if (s.includes('__msealPages')) { console.log('[mseal-pages] already applied'); process.exit(0); }
const anchor = '    if(n===52) out.push(docPage(';
if (s.split(anchor).length !== 2) { console.log('[mseal-pages] anchor not found. Stopping the build.'); process.exit(1); }
const add = `    /*__msealPages*/ if(n===49){ [0,1,2].forEach(k=>{ const m=pg(37); m.n=49+(k+1)/10; m.optional=true;
      m.els.forEach(e=>{ if(e.k!=="t") return; if(/^Camera installation/i.test(e.t)){ e.t="M Seal of CCTV Camera Holder :"; e.w=e.tw=3.6; }
        if(e.cap!==undefined){ e.t="CCTV "+(k*4+e.cap+1); e.tw=Math.min(e.w>1?e.w:3,e.t.length*0.12); } });
      m.slots.forEach(sl=>{ sl.f=${JSON.stringify(F)}; }); out.push(m); }); }
`;
s = s.replace(anchor, () => add + anchor);
// folder page: the M Seal subfolder shows one photo place per camera of the site (not a fixed 12)
const slotsTxt = "'+tplFor(folder.name).slots+' photo place'+(tplFor(folder.name).slots>1?'s':'')+'";
if (!s.includes(slotsTxt)) { console.log('[mseal-pages] photo place text not found. Stopping the build.'); process.exit(1); }
s = s.split(slotsTxt).join("'+__msealSlots(folder,site)+' photo place'+(__msealSlots(folder,site)>1?'s':'')+'");
s = s.replace('function tplName(name){', () => 'function __msealSlots(folder,site){ const t=tplFor(folder.name)||{slots:0}; if(tplName(folder.name)!=="11.3 M Seal of CCTV Camera Holder") return t.slots;\n  const n=typeof __cctvCams==="function"? __cctvCams(site).length : 0; return n||t.slots; }\nfunction tplName(name){');
fs.writeFileSync(appPath, s);
// folder lists per layout (used by the create_site tool)
const fp = path.join(assets, 'folders.json');
if (fs.existsSync(fp)) {
  const rules = JSON.parse(fs.readFileSync(fp, 'utf8'));
  for (const r of Object.values(rules)) {
    if (!Array.isArray(r.folders) || r.folders.includes(F)) continue;
    const i = r.folders.indexOf('11.2 CCTV Views on BOS PC');
    r.folders.splice(i >= 0 ? i + 1 : r.folders.length, 0, F);
  }
  fs.writeFileSync(fp, JSON.stringify(rules, null, 1));
}
console.log('[mseal-pages] 3 M Seal camera holder slides added');
