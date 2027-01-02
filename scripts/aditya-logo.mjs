// Adds a small Aditya Infonet logo to the top-right corner of the generated app pages.
import fs from 'node:fs';
const tag = '<style>#aditya-logo{position:fixed;left:12px;bottom:64px;height:24px;width:auto;z-index:25;pointer-events:none;border-radius:4px;background:#fff}@media (max-width:760px){#aditya-logo{bottom:80px}}</style><img id="aditya-logo" src="/aditya-logo.png" alt="Aditya Infonet">';
for (const f of ['public/platform.html', 'public/projects.html']) {
  if (!fs.existsSync(f)) continue;
  let h = fs.readFileSync(f, 'utf8');
  if (h.includes('id="aditya-logo"')) continue;
  h = h.includes('</body>') ? h.replace('</body>', tag + '</body>') : h + tag;
  fs.writeFileSync(f, h);
  console.log('aditya logo added to', f);
}
