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

// Same % everywhere: the platform sends, per site, which folders its % counts (the folder-card rule), so the
// dashboard, coordinator page and reports use the same folders. Sent only when the list changed.
{
  let t = fs.readFileSync(f, 'utf8');
  if (!t.includes('window.__reqF=')) {
    const a = 'function B0(t){const e=t.subfolders||[],o=R0(t.id)';
    if (!t.includes(a)) { console.error('same-pct: anchor missing'); process.exit(1); }
    t = t.replace(a, 'window.__reqF=function(t){return(t.subfolders||[]).filter(A=>{const g=M0(A.name),x=g?D0[g]:null;return!(x&&(x.table||x.opt||!es(t,g))||He.test(Y0(A.name)))}).map(A=>String(A.id))};window.__S0=()=>i;window.__A0=A0;' + a);
    t += '\n;(function(){var busy=0;function run(){try{var S=window.__S0&&window.__S0();if(busy||!S||!S.canPPT||!S.loaded||!S.loaded.sites||!S.sites||!S.sites.length)return;var k="phreq:"+(window.PRJ_MODE?"p":"n"),old={};try{old=JSON.parse(localStorage.getItem(k)||"{}")}catch(e){}var items=[],now={};S.sites.forEach(function(s){if(String(s.id).indexOf("~")===0)return;var r=window.__reqF(s),h=r.join(",");now[s.id]=h;if(old[s.id]!==h)items.push({id:s.id,req:r})});if(!items.length)return;busy=1;var send=items.slice(0,300);window.__A0("syncReq",{items:send}).then(function(){send.forEach(function(x){old[x.id]=now[x.id]});localStorage.setItem(k,JSON.stringify(old))}).catch(function(){}).then(function(){busy=0})}catch(e){busy=0}}setTimeout(run,8000);setInterval(run,120000);})();\n';
    fs.writeFileSync(f, t);
    console.log('same-pct: applied');
  }
}

// Show the folder % as a number on each site folder card (same number as the dashboard).
{
  let t = fs.readFileSync(f, 'utf8');
  const a = '<div class="meta"><span>\'+x.done+"/"+x.total+" subfolders \\xB7 "';
  if (!t.includes('data-card-pct')) {
    if (!t.includes(a)) { console.error('card-pct: anchor missing'); process.exit(1); }
    t = t.replace(a, '<div class="meta"><span><b data-card-pct style="color:var(--fc,#1565c0);font-size:14px">\'+x.pct+"%</b> \\xB7 "+x.done+"/"+x.total+" subfolders \\xB7 "');
    fs.writeFileSync(f, t); console.log('card-pct: applied');
  }
}

// Show the folder % inside an opened site folder too (header line).
{
  let t = fs.readFileSync(f, 'utf8');
  const a = '"</h2><p>"+o.done+" of "+o.total+" subfolders have photos';
  if (!t.includes('data-site-pct')) {
    if (!t.includes(a)) { console.error('site-pct: anchor missing'); process.exit(1); }
    t = t.replace(a, '"</h2><p><b data-site-pct style=\\"font-size:20px;color:"+(o.pct===100?"var(--ok,#2e7d32)":"var(--b1,#1565c0)")+"\\">"+o.pct+"%</b> done \\xB7 "+o.done+" of "+o.total+" subfolders have photos');
    fs.writeFileSync(f, t); console.log('site-pct: applied');
  }
}

// % on each subfolder tile: photos uploaded vs photo places that subfolder has in this site's PPT.
{
  let t = fs.readFileSync(f, 'utf8');
  const a = '"</b><span>"+x.length+" photo"+(x.length===1?"":"s")+"</span></div></button>"';
  if (!t.includes('data-fold-pct')) {
    if (!t.includes(a) || !t.includes('function gt(){')) { console.error('fold-pct: anchor missing'); process.exit(1); }
    t = t.replace('function gt(){', 'const __fpC={};function __fp(e,g,n){try{const k=JSON.stringify(ht(e));let m=__fpC[k];if(!m){m={};ke(e).pages.forEach(p=>p.slots.forEach(s=>{if(!s.doc)m[s.f]=(m[s.f]||0)+1}));__fpC[k]=m}const key=M0(g.name),need=key?m[key]||0:0;return need?Math.min(100,Math.round(n*100/need)):(n?100:0)}catch(_){return n?100:0}}function gt(){');
    t = t.replace(a, '"</b><span>"+x.length+" photo"+(x.length===1?"":"s")+(function(p){return\' \\xB7 <b data-fold-pct style="color:\'+(p===100?"#2e7d32":p?"#ef6c00":"#9e9e9e")+\'">\'+p+"%</b>"})(__fp(e,g,x.length))+"</span></div></button>"');
    fs.writeFileSync(f, t); console.log('fold-pct: applied');
  }
}

// Only Admins see the subfolder delete controls (PPT team can still delete photos inside a subfolder).
{
  let t = fs.readFileSync(f, 'utf8');
  if (!t.includes('fold-del-admin-only')) {
    t += '\n;(function(){var st=document.createElement("style");st.id="fold-del-admin-only";st.textContent="body:not(.is-owner) .fold-del,body:not(.is-owner) [data-act=\\"del-folder\\"],body:not(.is-owner) #del-folder-slot{display:none!important}";(document.head||document.documentElement).appendChild(st);})();\n';
    fs.writeFileSync(f, t); console.log('fold-del-admin-only: applied');
  }
}
