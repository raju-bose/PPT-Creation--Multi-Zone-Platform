// Adds a small Aditya Infonet logo to the top-right corner of the generated app pages.
import fs from 'node:fs';
const tag = '<img id="aditya-logo" src="/aditya-logo.png" alt="Aditya Infonet" style="position:fixed;top:6px;right:8px;height:24px;width:auto;z-index:2147483000;pointer-events:none;border-radius:4px;background:#fff">';
for (const f of ['public/platform.html', 'public/projects.html']) {
  if (!fs.existsSync(f)) continue;
  let h = fs.readFileSync(f, 'utf8');
  if (h.includes('id="aditya-logo"')) continue;
  h = h.includes('</body>') ? h.replace('</body>', tag + '</body>') : h + tag;
  fs.writeFileSync(f, h);
  console.log('aditya logo added to', f);
}
