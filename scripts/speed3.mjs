/**
 * Faster opening, also in the installed desktop app (runs after speed.mjs):
 *  - chart.js comes from this site (/assets/vendor) instead of cdn.jsdelivr.net. It is a deferred script listed
 *    before app.js, so a slow CDN held up the whole app;
 *  - the Google Fonts stylesheet no longer blocks the first paint (system fonts show until it arrives).
 */
import fs from 'node:fs';
import path from 'node:path';
const pub = path.join(process.cwd(), 'public');
for (const f of ['platform.html', 'projects.html']) {
  const p = path.join(pub, f);
  let h = fs.readFileSync(p, 'utf8');
  if (h.includes('data-speed3')) { console.log('[speed3]', f, 'already applied'); continue; }
  const cdn = '<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.js" defer></script>';
  if (!h.includes(cdn)) { console.log('[speed3]', f, 'chart.js tag not found. Stopping the build.'); process.exit(1); }
  h = h.replace(cdn, '<script src="/assets/vendor/chart-4.4.1.umd.js" defer data-speed3></script>');
  h = h.replace(/<link rel="stylesheet" href="(https:\/\/fonts\.googleapis\.com\/css2[^"]*)">/,
    (_, u) => `<link rel="stylesheet" href="${u}" media="print" onload="this.media='all'"><noscript><link rel="stylesheet" href="${u}"></noscript>`);
  fs.writeFileSync(p, h);
  console.log('[speed3]', f, 'chart.js self-hosted, fonts non-blocking');
}
