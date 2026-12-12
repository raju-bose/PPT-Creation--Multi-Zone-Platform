/**
 * Faster first load (runs last in prebuild):
 *  - chart.js and app.js load with `defer`, so the page shell paints without waiting for them (order is kept);
 *  - early connections to the font and CDN hosts;
 *  - app.js is minified with esbuild (same code, roughly half the download).
 */
import fs from 'node:fs';
import path from 'node:path';
const pub = path.join(process.cwd(), 'public');
const log = (...a) => console.log('[speed]', ...a);
for (const f of ['platform.html', 'projects.html']) {
  const p = path.join(pub, f);
  let h = fs.readFileSync(p, 'utf8');
  if (h.includes('data-speed')) { log(f, 'already applied'); continue; }
  h = h.replace('<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.js"></script>',
    '<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.js" defer></script>');
  h = h.replace('<script src="/assets/app.js"></script>', '<script src="/assets/app.js" defer data-speed></script>');
  h = h.replace('<link rel="preconnect" href="https://fonts.googleapis.com">',
    '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>');
  if (!h.includes('data-speed')) { log(f, 'app.js tag not found'); process.exit(1); }
  fs.writeFileSync(p, h);
  log(f, 'scripts deferred');
}
const ap = path.join(pub, 'assets', 'app.js');
const src = fs.readFileSync(ap, 'utf8');
try {
  const { transformSync } = await import('esbuild');
  const out = transformSync(src, { minify: true, target: 'es2019', legalComments: 'none' }).code;
  fs.writeFileSync(ap, out);
  log('app.js minified', src.length, '->', out.length, 'bytes');
} catch (e) { log('minify skipped:', e.message); }
