// PDF / Excel / Word files (e.g. "14.1 Device Serial Numbers"): when Drive has no thumbnail, render the
// first page in the browser (same renderer the PPT uses) and show it as the preview. Idempotent.
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__docPrev')) { console.log('[doc-previews] already applied'); process.exit(0); }
const rep = (a, b) => { if (s.split(a).length !== 2) { console.log('[doc-previews] anchor not found: ' + a.slice(0, 70) + '. Stopping the build.'); process.exit(1); } s = s.replace(a, () => b); };
rep(`if(im.dataset.pdf){ im.removeAttribute("src"); im.style.visibility="hidden"; return; }`,
  `if(im.dataset.pdf){ /*__docPrev*/ im.removeAttribute("src"); im.style.visibility="hidden"; docPrev(id).then(u=>{ if(u){ im.src=u; im.style.visibility=""; im.style.objectFit="contain"; im.style.background="#fff"; } }).catch(()=>{}); return; }`);
rep(`(isPdf(first)?' data-pdf="1"':'')`, `(isPdf(first)||isOffice(first)?' data-pdf="1"':'')`);
rep('/* ---------- rendering ---------- */', String.raw`const DOCPREV={};
function docPrev(id){ if(DOCPREV[id]) return DOCPREV[id];
  const ph=(typeof S!=="undefined"&&S.photos||[]).find(x=>x.assetId===id)||{}; const name=ph.fileName||"";
  return DOCPREV[id]=fetchBlob(id).then(b=>docToPages(b,b.type,900,name)).then(pg=>pg&&pg[0]?pg[0].du:null).catch(()=>null); }
/* ---------- rendering ---------- */`);
fs.writeFileSync(p, s); console.log('[doc-previews] applied');
