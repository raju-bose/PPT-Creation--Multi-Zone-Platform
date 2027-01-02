// Adds a small Aditya Infonet logo to the top-right corner of the generated app pages.
import fs from 'node:fs';
const tag = '<style>#aditya-logo{position:fixed;left:12px;bottom:64px;height:30px;width:auto;z-index:2147483000;pointer-events:none;border-radius:6px;background:#fff;padding:2px 6px}@media (max-width:760px){#aditya-logo{bottom:80px}}#zonebar #aditya-logo{position:static;height:34px;align-self:center;margin-left:auto}</style><img id="aditya-logo" src="/aditya-logo.png" alt="Aditya Infonet"><script>(function(){var n=0,t=setInterval(function(){var i=document.getElementById("aditya-logo"),z=document.querySelector("#zonebar .zb-inner");if(i&&z){if(i.parentNode!==z)z.appendChild(i);}if(++n>40)clearInterval(t);},250);})();</script>';
for (const f of ['public/platform.html', 'public/projects.html']) {
  if (!fs.existsSync(f)) continue;
  let h = fs.readFileSync(f, 'utf8');
  if (h.includes('id="aditya-logo"')) continue;
  h = h.includes('</body>') ? h.replace('</body>', tag + '</body>') : h + tag;
  fs.writeFileSync(f, h);
  console.log('aditya logo added to', f);
}
