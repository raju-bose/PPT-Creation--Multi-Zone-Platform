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
// "Login credentials" tab: only the owners (Raju Bose, Avinash, Vinay Limaye) see it; the page and API also refuse anyone else.
{
  let t = fs.readFileSync(f, 'utf8');
  if (!t.includes('id="users-link"')) {
    const b = '\\u{1F4DC} Activity monitor \\u2192</a>';
    if (!t.includes(b)) { console.error('users-link: anchor missing'); process.exit(1); }
    t = t.split(b).join(b + '<a class="zb-prj" id="users-link" href="/users" style="margin-left:6px;border-color:#ba68c8;color:#e1bee7">\\u{1F511} Login credentials \\u2192</a>');
    // the top bar is redrawn often, so hide/show by a class on <body> (kept across redraws), not on the link itself
    t += '\n;(function(){var st=document.createElement("style");st.textContent="body:not(.is-owner) #users-link{display:none!important}";(document.head||document.documentElement).appendChild(st);function show(){fetch("/api/users",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({ping:1})}).then(function(r){return r.ok?r.json():null}).then(function(j){if(j&&j.ok)document.body.classList.add("is-owner");else document.body.classList.remove("is-owner")}).catch(function(){})}if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",show);else show();setInterval(show,60000);window.addEventListener("focus",show);})();\n';
    fs.writeFileSync(f, t);
    console.log('users-link: added');
  }
}

// "Delete site" on the open site: Admins only (the server refuses everyone else too).
{
  let t = fs.readFileSync(f, 'utf8');
  const a = `(A?'<span id="del-site-slot">`;
  if (t.includes(a)) { t = t.split(a).join(`(A&&i.isOwner?'<span id="del-site-slot">`); fs.writeFileSync(f, t); console.log('admin-delete: applied'); }
  else if (!t.includes(`(A&&i.isOwner?'<span id="del-site-slot">`)) { console.error('admin-delete: anchor missing'); process.exit(1); }
}
