// Adds ?v=<content hash> to /assets/ links in the generated pages so browsers can
// keep those files cached for a year and only fetch them again when they change.
// Runs last in prebuild, after the assets are final. Idempotent.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
const pages = ['public/platform.html', 'public/projects.html'];
for (const page of pages) {
  if (!existsSync(page)) continue;
  let s = readFileSync(page, 'utf8');
  s = s.replace(/(["'])\/assets\/([\w./-]+\.(?:js|css))(?:\?v=[\w]+)?\1/g, (m, q, f) => {
    const p = 'public/assets/' + f;
    if (!existsSync(p)) return m;
    const h = createHash('sha1').update(readFileSync(p)).digest('hex').slice(0, 10);
    return `${q}/assets/${f}?v=${h}${q}`;
  });
  writeFileSync(page, s);
}
console.log('fingerprint: done');
