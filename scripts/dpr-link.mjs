// Adds a "DPR" link to the top bar of the main platform, after the Clearance link.
import fs from 'fs';
const f = 'public/assets/app.js';
let s = fs.readFileSync(f, 'utf8');
if (!s.includes('id="dpr-link"')) {
const a = 'Clearance with Email Automation \\u2192</a>';
if (!s.includes(a)) { console.error('dpr-link: anchor missing'); process.exit(1); }
s = s.split(a).join(a + '<a class="zb-prj" id="dpr-link" href="/dpr" style="margin-left:6px;border-color:#ef5350;color:#ef9a9a">\\u{1F4CB} DPR \\u2192</a>');
fs.writeFileSync(f, s);
console.log('dpr-link: added');
}

// Big always-visible DPR button, stacked above the Site Certificate button (bottom-right)
{
  const p = 'public/platform.html';
  let h = fs.readFileSync(p, 'utf8');
  if (!h.includes('id="dpr-float"')) {
    if (!h.includes('</body>')) { console.error('dpr-link: no </body>'); process.exit(1); }
    const btn = '<a id="dpr-float" href="/dpr" style="position:fixed;right:14px;bottom:calc(66px + env(safe-area-inset-bottom));z-index:900;background:#c62828;color:#fff;text-decoration:none;font:700 15px system-ui,sans-serif;padding:12px 18px;border-radius:24px;box-shadow:0 3px 10px rgba(0,0,0,.3)">📋 DPR</a>';
    h = h.replace('</body>', () => btn + '</body>');
    fs.writeFileSync(p, h);
    console.log('dpr-link: floating DPR button added');
  }
}
