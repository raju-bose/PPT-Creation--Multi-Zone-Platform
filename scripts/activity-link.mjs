// Adds an "Activity monitor" link to the top bar, after the DPR link (the page itself lets only admins in).
import fs from 'fs';
const f = 'public/assets/app.js';
let s = fs.readFileSync(f, 'utf8');
if (!s.includes('id="activity-link"')) {
  const a = '\\u{1F4CB} DPR \\u2192</a>';
  if (!s.includes(a)) { console.error('activity-link: anchor missing'); process.exit(1); }
  s = s.split(a).join(a + '<a class="zb-prj" id="activity-link" href="/activity" style="margin-left:6px;border-color:#42a5f5;color:#90caf9">\\u{1F4DC} Activity monitor \\u2192</a>');
  fs.writeFileSync(f, s);
  console.log('activity-link: added');
}
// "Material evaluation" link (the app at /mateval), after the Activity monitor link.
{
  let t = fs.readFileSync(f, 'utf8');
  if (!t.includes('id="mateval-link"')) {
    const b = '\\u{1F4DC} Activity monitor \\u2192</a>';
    if (!t.includes(b)) { console.error('mateval-link: anchor missing'); process.exit(1); }
    t = t.split(b).join(b + '<a class="zb-prj" id="mateval-link" href="/mateval/" style="margin-left:6px;border-color:#66bb6a;color:#a5d6a7">\\u{1F9EE} Material evaluation \\u2192</a>');
    fs.writeFileSync(f, t);
    console.log('mateval-link: added');
  }
}
