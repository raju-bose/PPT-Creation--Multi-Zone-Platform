// Adds the platform dashboard (public/assets/pdash.js) to the generated pages. Idempotent.
import fs from 'node:fs';
for (const [f, kind] of [['public/platform.html', 'NRO'], ['public/projects.html', 'PRJ']]) {
  if (!fs.existsSync(f)) continue;
  let s = fs.readFileSync(f, 'utf8');
  if (s.includes('pdash.js')) continue;
  s = s.replace('</body>', `<script src="/assets/pdash.js" data-kind="${kind}" data-site-link="/${kind === 'PRJ' ? 'projects' : 'platform'}.html" defer></script>\n</body>`);
  fs.writeFileSync(f, s); console.log('pdash: added to', f);
}
