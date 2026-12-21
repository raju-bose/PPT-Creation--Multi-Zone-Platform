// Brings the East Zone Material Evaluation app into the platform at /mateval.
// Its files are copied from the existing app during the build; the platform adds a sign-in gate
// and the Smart cable estimate (ml-cable.js). A file that cannot be fetched stops the build, so a
// half-copied app is never published.
import fs from 'node:fs';
import path from 'node:path';
const SRC = 'https://aditya-material-evaluation.vercel.app/';
const OUT = 'public/mateval';
const FILES = ['index.html', 'supabase-config.js', 'dashboard.js', 'design.js', 'design.css', 'ux.js', 'file-center.js',
  'evaluation-run-storage.js', 'material-evaluation-runner.js', 'compare-fill.js', 'site-rules.js', 'tank-du-rules.js',
  'parser-fixes.js', 'cad-engine.js', 'cad-routes.js', 'cable-rules.js', 'smart-flow.js', 'dashboard-plus.js', 'home.js',
  'Material_Evaluation_Template.xlsx', 'Blank_Material_Evaluation_Template.xlsx',
  'BHF095_Maniari_Material_Evaluation.xlsx', 'BHF197_Jainagar_Material_Evaluation.xlsx',
  'ocr/tesseract.min.js', 'ocr/worker.min.js', 'ocr/tesseract-core-lstm.wasm.js', 'ocr/tesseract-core-simd-lstm.wasm.js',
  'ocr/eng.traineddata.gz', 'ocr/LICENSE-tesseract.js.md'];
const OPTIONAL = new Set(['smart-flow.js', 'ocr/LICENSE-tesseract.js.md']);
let n = 0;
for (const f of FILES) {
  let buf = null;
  for (let t = 0; t < 3 && !buf; t++) {
    try { const r = await fetch(SRC + f, { signal: AbortSignal.timeout(60000) }); if (r.ok) buf = Buffer.from(await r.arrayBuffer()); else if (r.status === 404) break; }
    catch (e) { await new Promise(s => setTimeout(s, 2000)); }
  }
  if (!buf) { if (OPTIONAL.has(f)) { console.log('[mateval] skipped ' + f); continue; } console.error('[mateval] could not fetch ' + f + '. Stopping the build.'); process.exit(1); }
  const dest = path.join(OUT, f); fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, buf); n++;
}
// Sign-in gate, relative paths under /mateval/, and the Smart cable estimate.
const p = path.join(OUT, 'index.html');
let s = fs.readFileSync(p, 'utf8');
if (!s.includes('<head>')) { console.error('[mateval] index.html has no <head>. Stopping the build.'); process.exit(1); }
s = s.replace('<head>', '<head><base href="/mateval/"><script src="/mateval/gate.js"></script>');
s = s.replace('</body>', '<script src="/mateval/ml-cable.js?v=2"></script></body>');
// "Browse material callout": pick several files at once, of every type the app reads (was one .docx only).
{
  const one = '<input id="calloutInput" type="file" accept=".docx" hidden>';
  if (s.includes(one)) s = s.replace(one, '<input id="calloutInput" type="file" multiple accept=".docx,.doc,.xlsx,.xls,.pdf,.dxf,.dwg,.png,.jpg,.jpeg" hidden>');
  else console.warn('[mateval] callout input not found; left as it is');
}
fs.writeFileSync(p, s);
console.log('[mateval] ' + n + ' files copied into /mateval');
