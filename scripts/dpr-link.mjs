// Adds a "DPR" link to the top bar of the main platform, after the Clearance link.
import fs from 'fs';
const f = 'public/assets/app.js';
let s = fs.readFileSync(f, 'utf8');
if (s.includes('id="dpr-link"')) process.exit(0);
const a = 'Clearance with Email Automation \\u2192</a>';
if (!s.includes(a)) { console.error('dpr-link: anchor missing'); process.exit(1); }
s = s.split(a).join(a + '<a class="zb-prj" id="dpr-link" href="/dpr" style="margin-left:6px;border-color:#ef5350;color:#ef9a9a">\\u{1F4CB} DPR \\u2192</a>');
fs.writeFileSync(f, s);
console.log('dpr-link: added');
