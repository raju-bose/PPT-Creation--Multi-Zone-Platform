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

// The minified names in app.js change from build to build, so every patch below finds them with a pattern.
const mustMatch = (t, re, tag) => { const m = t.match(re); if (!m) { console.error(tag + ': anchor missing'); process.exit(1); } return m; };
const SV = (t) => mustMatch(t, /\((\w+)\.canPPT\?'<button class="btn pri" data-act="ppt-site">/, 'state-var')[1];

// "Delete site" on the open site: Admins only (the server refuses everyone else too).
{
  let t = fs.readFileSync(f, 'utf8');
  if (!/&&\w+\.isOwner\?'<span id="del-site-slot">/.test(t)) {
    const S = SV(t);
    const m = mustMatch(t, /\((\w+)\?'<span id="del-site-slot">/, 'admin-delete');
    t = t.replace(m[0], `(${m[1]}&&${S}.isOwner?'<span id="del-site-slot">`); fs.writeFileSync(f, t); console.log('admin-delete: applied');
  }
}

// Same % everywhere: the platform sends, per site, which folders its % counts (the folder-card rule), so the
// dashboard, coordinator page and reports use the same folders. Sent only when the list changed.
{
  let t = fs.readFileSync(f, 'utf8');
  if (!t.includes('window.__reqF=')) {
    const S = SV(t);
    const m = mustMatch(t, /function (\w+)\((\w+)\)\{const (\w+)=\2\.subfolders\|\|\[\],(\w+)=(\w+)\(\2\.id\),(\w+)=\{\};[^;]*;const \w+=\3\.filter\((\w+)=>\{(.*?)\|\|\(\6\[\7\.id\]\|\|\[\]\)\.length\}\)/, 'same-pct');
    const [all, , T, , , , , A, body] = m;
    const api = mustMatch(t, /async function (\w+)\((\w+),(\w+)\)\{const \w+=Object\.assign\(\{\},\3\|\|\{\},\{action:\2/, 'same-pct-api')[1];
    t = t.replace(all, `window.__reqF=function(${T}){return(${T}.subfolders||[]).filter(${A}=>{${body}}).map(${A}=>String(${A}.id))};window.__S0=()=>${S};window.__A0=${api};` + all);
    t += '\n;(function(){var busy=0;function run(){try{var S=window.__S0&&window.__S0();if(busy||!S||!S.canPPT||!S.loaded||!S.loaded.sites||!S.sites||!S.sites.length)return;var k="phreq:"+(window.PRJ_MODE?"p":"n"),old={};try{old=JSON.parse(localStorage.getItem(k)||"{}")}catch(e){}var items=[],now={};S.sites.forEach(function(s){if(String(s.id).indexOf("~")===0)return;var r=window.__reqF(s),h=r.join(",");now[s.id]=h;if(old[s.id]!==h)items.push({id:s.id,req:r})});if(!items.length)return;busy=1;var send=items.slice(0,300);window.__A0("syncReq",{items:send}).then(function(){send.forEach(function(x){old[x.id]=now[x.id]});localStorage.setItem(k,JSON.stringify(old))}).catch(function(){}).then(function(){busy=0})}catch(e){busy=0}}setTimeout(run,8000);setInterval(run,120000);})();\n';
    fs.writeFileSync(f, t);
    console.log('same-pct: applied');
  }
}

// Show the folder % as a number on each site folder card (same number as the dashboard).
{
  let t = fs.readFileSync(f, 'utf8');
  if (!t.includes('data-card-pct')) {
    const m = mustMatch(t, /<div class="meta"><span>'\+(\w+)\.done\+"\/"\+\1\.total\+" subfolders \\xB7 "/, 'card-pct');
    const x = m[1];
    t = t.replace(m[0], `<div class="meta"><span><b data-card-pct style="color:var(--fc,#1565c0);font-size:14px">'+${x}.pct+"%</b> \\xB7 "+${x}.done+"/"+${x}.total+" subfolders \\xB7 "`);
    fs.writeFileSync(f, t); console.log('card-pct: applied');
  }
}

// Show the folder % inside an opened site folder too (header line).
{
  let t = fs.readFileSync(f, 'utf8');
  if (!t.includes('data-site-pct')) {
    const m = mustMatch(t, /"<\/h2><p>"\+(\w+)\.done\+" of "\+\1\.total\+" subfolders have photos/, 'site-pct');
    const o = m[1];
    t = t.replace(m[0], `"</h2><p><b data-site-pct style=\\"font-size:20px;color:"+(${o}.pct===100?"var(--ok,#2e7d32)":"var(--b1,#1565c0)")+"\\">"+${o}.pct+"%</b> done \\xB7 "+${o}.done+" of "+${o}.total+" subfolders have photos`);
    fs.writeFileSync(f, t); console.log('site-pct: applied');
  }
}

// % on each subfolder tile: photos uploaded vs photo places that subfolder has in this site's PPT.
{
  let t = fs.readFileSync(f, 'utf8');
  if (!t.includes('data-fold-pct')) {
    const kh = mustMatch(t, /function (\w+)\((\w+)\)\{const (\w+)=(\w+)\(\2\);return \w+\(\3\.du,\3\.tank,\3\.prods\)\}/, 'fold-pct-ke');
    const [kAll, KE, , , HT] = kh;
    const mm = mustMatch(t, /function \w+\((\w+)\)\{const (\w+)=\1\.subfolders\|\|\[\],\w+=\w+\(\1\.id\),\w+=\{\};[^;]*;const \w+=\2\.filter\((\w+)=>\{const \w+=(\w+)\(\3\.name\)/, 'fold-pct-m0');
    const M0 = mm[4];
    const tile = mustMatch(t, /'<div class="folds">'\+\w+\((\w+)\)\.map\((\w+)=>\{const (\w+)=\w+\.byF\[\2\.id\]/, 'fold-pct-tile');
    const [, E, G, X] = tile;
    const re2 = new RegExp('"</b><span>"\\+' + X + '\\.length\\+" photo"\\+\\(' + X + '\\.length===1\\?"":"s"\\)\\+"</span></div></button>"');
    const m2 = mustMatch(t, re2, 'fold-pct');
    t = t.replace(kAll, kAll + `;window.__fpC={};window.__fp=function(e,g,n){try{const k=JSON.stringify(${HT}(e));let m=window.__fpC[k];if(!m){m={};${KE}(e).pages.forEach(p=>p.slots.forEach(s=>{if(!s.doc)m[s.f]=(m[s.f]||0)+1}));window.__fpC[k]=m}const key=${M0}(g.name),need=key?m[key]||0:0;return need?Math.min(100,Math.round(n*100/need)):(n?100:0)}catch(_){return n?100:0}};`);
    t = t.replace(m2[0], `"</b><span>"+${X}.length+" photo"+(${X}.length===1?"":"s")+(function(p){return' \\xB7 <b data-fold-pct style="color:'+(p===100?"#2e7d32":p?"#ef6c00":"#9e9e9e")+'">'+p+"%</b>"})(window.__fp(${E},${G},${X}.length))+"</span></div></button>"`);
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

// Clearance mails in the PPT: white margins around the mail are cut off and the page is drawn sharper, so the mail fills its slide and can be read.
{
  let t = fs.readFileSync(f, 'utf8');
  if (!t.includes('__clrTrim')) {
    const re = /(\w+)\[(\w+)\]\.push\(\.\.\.\(await (\w+)\((\w+),\4\.type\|\|\((\w+)\((\w+)\)\?"application\/pdf":"image\/jpeg"\),\2==="20 Checklist"\?1300:1500,\6\.fileName,\2==="20 Checklist"\?0:1\)\)\.slice\(0,\2==="20 Checklist"\?1\/0:1\)\)/;
    const m = t.match(re);
    if (!m) { console.error('clr-trim: anchor missing'); process.exit(1); }
    const [all, arr, k, fn, b, isPdf, p] = m;
    t = t.replace(all, `${arr}[${k}].push(...(await window.__clrTrim(${k},(await ${fn}(${b},${b}.type||(${isPdf}(${p})?"application/pdf":"image/jpeg"),${k}==="20 Checklist"?1300:2200,${p}.fileName,${k}==="20 Checklist"?0:1)).slice(0,${k}==="20 Checklist"?1/0:1))))`);
    t += '\n;window.__clrTrim=async function(f,pages){if(f==="20 Checklist"||!/^17/.test(String(f)))return pages;const out=[];for(const pg of pages){try{const im=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=pg.du});const W=im.naturalWidth,H=im.naturalHeight,c=document.createElement("canvas");c.width=W;c.height=H;const x=c.getContext("2d");x.drawImage(im,0,0);const d=x.getImageData(0,0,W,H).data;let x0=W,y0=H,x1=-1,y1=-1;for(let y=0;y<H;y+=2)for(let X=0;X<W;X+=2){const o=(y*W+X)*4;if(d[o]<232||d[o+1]<232||d[o+2]<232){if(X<x0)x0=X;if(X>x1)x1=X;if(y<y0)y0=y;if(y>y1)y1=y}}if(x1<0){out.push(pg);continue}const pad=Math.round(Math.max(W,H)*0.015);x0=Math.max(0,x0-pad);y0=Math.max(0,y0-pad);x1=Math.min(W,x1+pad);y1=Math.min(H,y1+pad);const w=x1-x0,h=y1-y0;if(w*h>W*H*0.92){out.push(pg);continue}const c2=document.createElement("canvas");c2.width=w;c2.height=h;const x2=c2.getContext("2d");x2.fillStyle="#fff";x2.fillRect(0,0,w,h);x2.drawImage(c,x0,y0,w,h,0,0,w,h);out.push({du:c2.toDataURL("image/jpeg",0.88),w,h});c.width=c.height=c2.width=c2.height=0}catch(e){out.push(pg)}}return out};\n';
    fs.writeFileSync(f, t); console.log('clr-trim: applied');
  }
}

// Phone layout (screens up to 640 px): no sideways scrolling, pop-ups fit the screen, smaller top links,
// and fewer floating buttons over the page (DPR and Hindi are in the top links; the page refreshes by itself).
{
  let t = fs.readFileSync(f, 'utf8');
  if (!t.includes('mobile-fit-css')) {
    const css = '@media (max-width:640px){html,body{overflow-x:hidden!important;max-width:100%}'
      + '.ux-prog{flex-wrap:wrap!important;row-gap:6px}.ux-prog .btn{white-space:normal}'
      + '#setup-pop>div,.modal,.dlg{max-width:calc(100vw - 20px)!important;box-sizing:border-box}'
      + 'body:not(.zb-open) #zonebar .zb-prj{display:none!important}'
      + '#zb-toggle{display:block!important}'
      + '#dpr-float,#hi-switch,#p-refresh,#lv-chip{display:none!important}'
      + '#pss-tab{transform:scale(.8);transform-origin:right center;opacity:.9}'
      + 'img,video,table{max-width:100%}.tblwrap,.table-wrap{overflow-x:auto}}';
    t += '\n;(function(){var st=document.createElement("style");st.id="mobile-fit-css";st.textContent=' + JSON.stringify(css) + ';(document.head||document.documentElement).appendChild(st);'
      + 'function tg(){var z=document.getElementById("zonebar");if(!z)return;var b=document.getElementById("zb-toggle");if(!b){b=document.createElement("button");b.type="button";b.id="zb-toggle";'
      + 'b.style.cssText="display:none;width:calc(100% - 16px);margin:6px 8px;padding:9px 12px;border-radius:12px;border:1px solid #42a5f5;background:#0d1b2a;color:#90caf9;font:600 14px system-ui,sans-serif;text-align:left";'
      + 'b.onclick=function(){document.body.classList.toggle("zb-open");lb()};}if(b.nextSibling!==z)z.parentNode.insertBefore(b,z);lb()}'
      + 'function lb(){var b=document.getElementById("zb-toggle");if(b)b.textContent=document.body.classList.contains("zb-open")?"\u2715 Hide tools & links":"\u2630 Tools & links"}'
      + 'tg();setInterval(tg,1500)})();\n';
    fs.writeFileSync(f, t); console.log('mobile-fit: applied');
  }
}

// Folder validity alert inside an opened site: valid 6 months from the DPR start (or created) date; the PPT team can extend.
{
  let t = fs.readFileSync(f, 'utf8');
  if (!t.includes('fv-alert')) {
    t += '\n;(function(){var C={},busy=0;function key(S){return (window.PRJ_MODE?"prj:":"nro:")+S.siteId}function dmy(t){var d=new Date(t+19800000);return ("0"+d.getUTCDate()).slice(-2)+"-"+("0"+(d.getUTCMonth()+1)).slice(-2)+"-"+d.getUTCFullYear()}'
      + 'function draw(k,v){var h=document.querySelector("[data-site-pct]");if(!h)return;var host=h.closest("p")||h.parentNode;var b=document.getElementById("fv-alert");if(b&&b.dataset.k===k+v.validUntil)return;if(b)b.remove();b=document.createElement("div");b.id="fv-alert";b.dataset.k=k+v.validUntil;'
      + 'var days=Math.ceil((v.validUntil-Date.now())/864e5),bad=days<=0,warn=days<=30;b.style.cssText="margin:8px 0;padding:9px 12px;border-radius:10px;font-size:13px;border:1px solid "+(bad?"#e57373;background:#ffebee;color:#b71c1c":warn?"#ffb74d;background:#fff8e1;color:#7a4f00":"#90caf9;background:#e3f2fd;color:#0d47a1");'
      + 'b.innerHTML="📅 <b>Folder valid until "+dmy(v.validUntil)+"</b> "+(bad?"– validity is over, the folder is blocked.":"("+days+" day"+(days===1?"":"s")+" left)")+" · 6 months from the "+(v.fromDpr?"DPR start":"site created")+" date ("+dmy(v.base)+"). "+(v.admin?"<label style=\\"margin-left:6px\\">Extend to <input type=\\"date\\" id=\\"fv-date\\" style=\\"font:inherit\\"></label> <button type=\\"button\\" id=\\"fv-save\\" style=\\"font:inherit\\">Save</button>":"To extend, ask the admin (PPT team).");'
      + 'host.parentNode.insertBefore(b,host.nextSibling);var di=document.getElementById("fv-date");if(di){di.value=v.draft||"";di.oninput=di.onchange=function(){v.draft=di.value}}var s=document.getElementById("fv-save");if(s)s.onclick=function(){var d=document.getElementById("fv-date").value;if(!d){alert("Pick the new date");return}fetch("/api/dash",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({action:"setValidity",key:k,date:d})}).then(function(r){return r.json()}).then(function(j){if(!j.ok){alert(j.error||"Could not save");return}C[k].validUntil=j.validUntil;C[k].at=Date.now();C[k].draft="";var o=document.getElementById("fv-alert");if(o)o.remove();draw(k,C[k])})}}'
      + 'function run(){try{var S=window.__S0&&window.__S0();if(!S||!S.siteId||!document.querySelector("[data-site-pct]"))return;var k=key(S),c=C[k];if(c&&Date.now()-c.at<300000){draw(k,c);return}if(busy)return;busy=1;fetch("/api/dash",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({action:"validity",key:k})}).then(function(r){return r.json()}).then(function(j){busy=0;if(j&&j.ok){j.at=Date.now();C[k]=j;draw(k,j)}}).catch(function(){busy=0})}catch(e){busy=0}}setInterval(run,1500)})();\n';
    fs.writeFileSync(f, t); console.log('fv-alert: applied');
  }
}

// Site Folders: "Sort by" – RO code (default), % complete high→low or low→high. Remembered on this device.
{
  let t = fs.readFileSync(f, 'utf8');
  if (!t.includes('site-sort-bar')) {
    t += '\n;(function(){var K="siteSort";function pct(c){var b=c.querySelector("[data-card-pct]");return b?parseFloat(b.textContent)||0:0}function code(c){var b=c.querySelector("b,h3,strong");return (b?b.textContent:c.textContent).trim()}'
      + 'function apply(box){var m=localStorage.getItem(K)||"hi",cards=[].slice.call(box.querySelectorAll(":scope > .site-card"));if(cards.length<2)return;cards.forEach(function(c,i){if(c.dataset.ord==null)c.dataset.ord=i});var o=function(c){return +c.dataset.ord};var s=cards.slice().sort(function(a,b){if(m==="hi")return pct(b)-pct(a)||o(a)-o(b);if(m==="lo")return pct(a)-pct(b)||o(a)-o(b);return o(a)-o(b)});'
      + 'var same=s.every(function(c,i){return c===cards[i]});if(!same)s.forEach(function(c){box.appendChild(c)})}'
      + 'function run(){var box=document.querySelector(".cards");if(!box||!box.querySelector(".site-card"))return;var bar=document.getElementById("site-sort-bar");if(!bar||bar.nextElementSibling!==box){if(bar)bar.remove();bar=document.createElement("div");bar.id="site-sort-bar";bar.style.cssText="display:flex;gap:8px;align-items:center;justify-content:flex-start;margin:8px 0;padding:8px 10px;font-size:14px;font-weight:600;background:#e3f2fd;border:1px solid #90caf9;border-radius:10px";'
      + 'bar.innerHTML="<label>↕ Sort site folders by <select id=\\"site-sort\\" style=\\"font:inherit;padding:4px 6px;border-radius:8px\\"><option value=\\"code\\">RO code</option><option value=\\"hi\\">% complete – high to low</option><option value=\\"lo\\">% complete – low to high</option></select></label>";box.parentNode.insertBefore(bar,box);var sel=bar.querySelector("select");sel.value=localStorage.getItem(K)||"hi";sel.onchange=function(){localStorage.setItem(K,sel.value);apply(box)}}apply(box)}setInterval(run,800)})();\n';
    fs.writeFileSync(f, t); console.log('site-sort: applied');
  }
}

// PPT error capture: a PPT build that throws, shows "PPT not built" or makes no progress for 4 minutes is shown in red
// and reported to the server (activity log "PPT failed"), so the cause can be seen.
{
  let t = fs.readFileSync(f, 'utf8');
  if (!t.includes('ppt-fail')) {
    t += '\n;' + "(function(){var st=null,STALL=240000;\nfunction txt(){var e=document.getElementById(\"af-prog\");return e&&!e.hidden?e.textContent.replace(/\\s+/g,\" \").trim():\"\"}\nfunction sid(){try{var S=window.__S0&&window.__S0();return S&&S.siteId||\"\"}catch(e){return \"\"}}\nfunction show(msg){var b=document.getElementById(\"ppt-fail\");if(!b){b=document.createElement(\"div\");b.id=\"ppt-fail\";b.setAttribute(\"role\",\"alert\");b.style.cssText=\"position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:100000;max-width:min(92vw,620px);background:#ffebee;border:2px solid #c62828;color:#7f0000;border-radius:12px;padding:12px 14px;font:14px system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.25)\";document.body.appendChild(b)}\n b.innerHTML=\"<b>\\u26A0 PPT not built</b><div style=\\\"margin:6px 0\\\">\"+String(msg).replace(/[&<>]/g,function(c){return {\"&\":\"&amp;\",\"<\":\"&lt;\",\">\":\"&gt;\"}[c]})+\"</div><div style=\\\"font-size:12px;color:#555\\\">This has been reported to the PPT team automatically. Close other tabs and try again, or use Chrome / Edge.</div><button type=\\\"button\\\" style=\\\"margin-top:8px;padding:5px 12px;border-radius:8px;border:1px solid #c62828;background:#fff;color:#c62828;font-weight:600;cursor:pointer\\\" onclick=\\\"this.parentNode.remove()\\\">Close</button>\"}\nfunction report(kind,msg){if(!st||st.done)return;st.done=1;var secs=Math.round((Date.now()-st.t0)/1000);show((kind===\"stalled\"?\"No progress for 4 minutes at: \":\"\")+msg+(kind===\"stalled\"?\" – it may still finish; if not, try again.\":\"\"));var fb=document.getElementById(\"ppt-fail\");if(fb)fb.dataset.k=kind;\n try{fetch(\"/api/app\"+(window.PRJ_MODE?\"?scope=projects\":\"\"),{method:\"POST\",credentials:\"same-origin\",headers:{\"content-type\":\"application/json\"},body:JSON.stringify({action:\"pptFailed\",siteId:st.site,kind:kind,error:String(msg).slice(0,700),step:st.last,secs:secs,photos:st.photos||0,mem:navigator.deviceMemory||null,ua:navigator.userAgent})}).catch(function(){})}catch(e){}}\nfunction tick(){var t=txt();\n if(/^Building the PPT/.test(t)){if(!st||st.done){st={t0:Date.now(),site:sid(),last:t,at:Date.now(),done:0}}}\n if(/^PPT ready/.test(t)){if(st)st.done=1;var b=document.getElementById(\"ppt-fail\");if(b&&b.dataset.k===\"stalled\")b.remove();return}\n if(!st||st.done)return;\n if(/^PPT not built/.test(t)){report(\"error\",t.replace(/^PPT not built\\s*/,\"\")||\"The PPT could not be built.\");return}\n var m=t.match(/(\\d+)\\s*\\/\\s*(\\d+)\\s*photos/);if(m)st.photos=+m[2];\n if(t&&t!==st.last){st.last=t;st.at=Date.now()}\n else if(Date.now()-st.at>STALL){report(\"stalled\",st.last||\"building\")}}\nwindow.addEventListener(\"error\",function(e){if(st&&!st.done&&e&&e.message)report(\"error\",e.message+(e.filename?\" (\"+String(e.filename).split(\"/\").pop().split(\"?\")[0]+\":\"+e.lineno+\")\":\"\"))});\nwindow.addEventListener(\"unhandledrejection\",function(e){if(st&&!st.done){var r=e&&e.reason;report(\"error\",(r&&(r.message||String(r)))||\"Unknown error\")}});\nsetInterval(tick,1000)})();" + '\n';
    fs.writeFileSync(f, t); console.log('ppt-fail: applied');
  }
}

// Security bell (Admins only): count of unseen security alerts in the top bar; click for the list
// (what, login, IP address, approximate location). Data from /api/sec.
{
  let t = fs.readFileSync(f, 'utf8');
  if (!t.includes('sec-bell')) {
    t += '\n;' + "(function(){var n=0,open=0,busy=0;\nfunction own(){try{var S=window.__S0&&window.__S0();return !!(S&&S.isOwner)}catch(e){return false}}\nfunction api(a){return fetch(\"/api/sec\",{method:\"POST\",credentials:\"same-origin\",headers:{\"content-type\":\"application/json\"},body:JSON.stringify({action:a})}).then(function(r){return r.json()})}\nfunction esc(s){return String(s==null?\"\":s).replace(/[&<>\"]/g,function(c){return {\"&\":\"&amp;\",\"<\":\"&lt;\",\">\":\"&gt;\",\"\\\"\":\"&quot;\"}[c]})}\nfunction when(t){return new Date(+t).toLocaleString(\"en-IN\",{timeZone:\"Asia/Kolkata\",day:\"2-digit\",month:\"short\",hour:\"2-digit\",minute:\"2-digit\",hour12:true})}\nfunction bell(){var who=document.getElementById(\"who\");if(!who||!own()){var o=document.getElementById(\"sec-bell\");if(o&&!own())o.remove();return null}\n var b=document.getElementById(\"sec-bell\");if(!b){b=document.createElement(\"button\");b.type=\"button\";b.id=\"sec-bell\";var th=document.getElementById(\"b-theme\");if(th)b.className=th.className;b.title=\"Security alerts\";b.setAttribute(\"aria-label\",\"Security alerts\");b.style.position=\"relative\";b.onclick=panel}\n if(b.nextElementSibling!==who)who.parentNode.insertBefore(b,who);\n b.innerHTML=\"\\uD83D\\uDD14\"+(n?\"<span style=\\\"position:absolute;top:-4px;right:-4px;min-width:18px;height:18px;padding:0 4px;box-sizing:border-box;border-radius:9px;background:#d32f2f;color:#fff;font:700 11px/18px system-ui,sans-serif;text-align:center\\\">\"+(n>99?\"99+\":n)+\"</span>\":\"\");\n b.style.animation=n?\"secpulse 1.2s ease-in-out 3\":\"\";return b}\nfunction count(){if(busy||!own())return;busy=1;api(\"count\").then(function(j){busy=0;if(j&&j.ok){n=j.unseen||0;bell()}}).catch(function(){busy=0})}\nfunction loc(e){var p=[e.city,e.region,e.country].filter(Boolean).join(\", \");if(!p)return \"unknown\";return esc(p)+(e.lat&&e.lon?\" \u00b7 <a href=\\\"https://www.google.com/maps?q=\"+encodeURIComponent(e.lat+\",\"+e.lon)+\"\\\" target=\\\"_blank\\\" rel=\\\"noopener\\\">map</a>\":\"\")}\nfunction panel(){var w=document.getElementById(\"sec-panel\");if(w){w.remove();return}\n w=document.createElement(\"div\");w.id=\"sec-panel\";w.style.cssText=\"position:fixed;top:60px;right:12px;z-index:100001;width:min(96vw,760px);max-height:75vh;overflow:auto;background:#fff;color:#222;border:1px solid #ccc;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.25);font:13px system-ui,sans-serif\";\n w.innerHTML=\"<div style=\\\"display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid #eee;position:sticky;top:0;background:#fff\\\"><b style=\\\"flex:1;font-size:15px\\\">\\uD83D\\uDD14 Security alerts</b><button type=\\\"button\\\" id=\\\"sec-seen\\\" style=\\\"padding:5px 10px;border-radius:8px;border:1px solid #1565c0;background:#e3f2fd;color:#0d47a1;font-weight:600;cursor:pointer\\\">Mark all as seen</button><button type=\\\"button\\\" id=\\\"sec-x\\\" style=\\\"padding:5px 10px;border-radius:8px;border:1px solid #bbb;background:#fff;cursor:pointer\\\">Close</button></div><div id=\\\"sec-list\\\" style=\\\"padding:8px 12px\\\">Loading\\u2026</div>\";\n document.body.appendChild(w);document.getElementById(\"sec-x\").onclick=function(){w.remove()};\n document.getElementById(\"sec-seen\").onclick=function(){api(\"seen\").then(function(){n=0;bell();panel();panel()})};\n api(\"list\").then(function(j){var L=document.getElementById(\"sec-list\");if(!L)return;if(!j||!j.ok){L.textContent=(j&&j.error)||\"Could not load\";return}\n  var ev=j.events||[];if(!ev.length){L.innerHTML=\"<p style=\\\"color:#2e7d32\\\">\\u2705 No security alerts.</p>\";return}\n  L.innerHTML=\"<table style=\\\"width:100%;border-collapse:collapse\\\"><thead><tr style=\\\"background:#fce4ec;text-align:left\\\"><th style=\\\"padding:6px\\\">When (IST)</th><th style=\\\"padding:6px\\\">What</th><th style=\\\"padding:6px\\\">Login</th><th style=\\\"padding:6px\\\">IP address</th><th style=\\\"padding:6px\\\">Location</th><th>Result</th></tr></thead><tbody>\"+ev.map(function(e){return \"<tr style=\\\"border-top:1px solid #eee;\"+(e.seen?\"\":\"background:#fff8e1;font-weight:600\")+\"\\\" title=\\\"\"+esc(e.device)+\"\\\"><td style=\\\"padding:6px;white-space:nowrap\\\">\"+when(e.last_at||e.at)+(e.count>1?\"<br><small>\"+e.count+\" times</small>\":\"\")+\"</td><td style=\\\"padding:6px\\\">\"+esc(e.label)+\"<br><small style=\\\"font-weight:400;color:#555\\\">\"+esc(e.detail)+(e.path?\" \\u00B7 \"+esc(e.path):\"\")+\"</small></td><td style=\\\"padding:6px\\\">\"+(e.login?esc(e.login)+(e.role?\" <small>(\"+esc(e.role)+\")</small>\":\"\"):\"<small>not signed in</small>\")+\"</td><td style=\\\"padding:6px;font-family:monospace\\\">\"+esc(e.ip||\"?\")+\"</td><td style=\\\"padding:6px\\\">\"+loc(e)+\"</td><td style=\\\"padding:6px;white-space:nowrap\\\"><span style=\\\"display:inline-block;padding:2px 8px;border-radius:10px;font-weight:700;font-size:12px;\"+(e.allowed?\"background:#fff3e0;color:#e65100\":\"background:#ffebee;color:#b71c1c\")+\"\\\">\"+(e.allowed?\"\u26A0 \":\"\u26D4 \")+esc(e.result||\"Blocked\")+\"</span></td></tr>\"}).join(\"\")+\"</tbody></table><p style=\\\"font-size:11px;color:#777\\\">Location is estimated from the IP address and is approximate (city level). Hover a row for the device / browser.</p>\"})}\nvar st=document.createElement(\"style\");st.textContent=\"@keyframes secpulse{0%,100%{transform:scale(1)}50%{transform:scale(1.25)}}\";document.head.appendChild(st);\nsetInterval(function(){bell()},1500);setInterval(count,60000);setTimeout(count,3000)})();" + '\n';
    fs.writeFileSync(f, t); console.log('sec-bell: applied');
  }
}

// Pending PPT slides / serial numbers / clearances inside each site folder, a 4-sheet Excel report, and the lock for
// new folders: no Generate PPT until all clearance mails are uploaded and a DPR is sent from the platform.
{
  let t = fs.readFileSync(f, 'utf8');
  if (!t.includes('pend-box')) {
    t += '\n;' + "(function(){var C={},busy={};\nfunction S0(){try{return window.__S0&&window.__S0()}catch(e){return null}}\nfunction call(p){return fetch(\"/api/app\",{method:\"POST\",credentials:\"same-origin\",headers:{\"content-type\":\"application/json\"},body:JSON.stringify(Object.assign({action:\"pending\"},p))}).then(function(r){return r.json()})}\nfunction esc(s){return String(s==null?\"\":s).replace(/[&<>\"]/g,function(c){return {\"&\":\"&amp;\",\"<\":\"&lt;\",\">\":\"&gt;\",\"\\\"\":\"&quot;\"}[c]})}\nfunction get(id,force){var c=C[id];if(!force&&c&&Date.now()-c.at<120000)return Promise.resolve(c.v);if(busy[id])return busy[id];\n busy[id]=call({siteId:id}).then(function(j){busy[id]=null;var v=j&&j.ok&&j.sites&&j.sites[0]||null;if(v)C[id]={at:Date.now(),v:v};return v}).catch(function(){busy[id]=null;return null});return busy[id]}\nfunction dl(b64,name){var a=document.createElement(\"a\");a.href=\"data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,\"+b64;a.download=name;document.body.appendChild(a);a.click();setTimeout(function(){a.remove()},1500)}\nfunction xls(siteId,btn){var t=btn&&btn.textContent;if(btn){btn.disabled=true;btn.textContent=\"Preparing\\u2026\"}\n call(siteId?{siteId:siteId,xlsx:true}:{all:true,xlsx:true}).then(function(j){if(!j||!j.ok)throw new Error(j&&j.error||\"Could not make the Excel\");var d=new Date(Date.now()+19800000).toISOString().slice(0,10);dl(j.file,(siteId?((C[siteId]&&C[siteId].v.code)||\"Site\")+\" \":\"All sites \")+\"- Pending report \"+d+\".xlsx\")}).catch(function(e){alert(e.message)}).then(function(){if(btn){btn.disabled=false;btn.textContent=t}})}\nwindow.__pendXls=xls;\nfunction list(title,arr,color){return \"<details style=\\\"margin:4px 0\\\"><summary style=\\\"cursor:pointer;font-weight:600;color:\"+color+\"\\\">\"+title+\" (\"+arr.length+\")</summary>\"+(arr.length?\"<ul style=\\\"margin:4px 0 4px 18px;padding:0;max-height:220px;overflow:auto\\\">\"+arr.map(function(x){return \"<li>\"+esc(x)+\"</li>\"}).join(\"\")+\"</ul>\":\"<div style=\\\"color:#2e7d32;margin:4px 0 0 4px\\\">\\u2705 Nothing pending</div>\")+\"</details>\"}\nfunction gateMsg(v){var w=[];if(v.clearance.length)w.push(v.clearance.length+\" clearance mail\"+(v.clearance.length>1?\"s\":\"\")+\" not uploaded in \\u201C17 Clearance Mails\\u201D\");if(!v.dpr)w.push(\"no DPR sent from the platform yet\");return w.join(\" and \")}\nfunction draw(v){var host=document.querySelector(\"[data-site-pct]\");if(!host)return;host=host.closest(\"p\")||host.parentNode;var b=document.getElementById(\"pend-box\");\n var key=v.id+\"|\"+v.slides.length+\"|\"+v.serial.length+\"|\"+v.clearance.length+\"|\"+v.dpr+\"|\"+v.gated;if(b&&b.dataset.k===key)return;if(!b){b=document.createElement(\"div\");b.id=\"pend-box\"}\n b.dataset.k=key;var bad=v.gated;\n b.style.cssText=\"margin:8px 0;padding:10px 12px;border-radius:10px;font-size:13px;border:1px solid \"+(bad?\"#e57373;background:#ffebee\":\"#90caf9;background:#e3f2fd\")+\";color:#1a2733\";\n b.innerHTML=(bad?\"<div style=\\\"font-weight:700;color:#b71c1c;margin-bottom:6px\\\">\\u26D4 Generate PPT is locked for this new folder: \"+esc(gateMsg(v))+\". Upload all 9 clearance mails and send the DPR from the platform (\\uD83D\\uDCCB DPR) \\u2013 then the PPT can be generated.</div>\":\"\")+\n  \"<div style=\\\"display:flex;gap:8px;flex-wrap:wrap;align-items:center\\\"><b>\\uD83D\\uDCCC Pending</b><span class=\\\"chip\\\" style=\\\"padding:2px 8px;border-radius:10px;background:#fff3e0\\\">PPT slides: <b>\"+v.slides.length+\"</b></span><span class=\\\"chip\\\" style=\\\"padding:2px 8px;border-radius:10px;background:#fce4ec\\\">Serial no.: <b>\"+v.serial.length+\"</b></span><span class=\\\"chip\\\" style=\\\"padding:2px 8px;border-radius:10px;background:#ede7f6\\\">Clearances: <b>\"+v.clearance.length+\"</b></span><span class=\\\"chip\\\" style=\\\"padding:2px 8px;border-radius:10px;background:\"+(v.dpr?\"#e8f5e9\":\"#ffebee\")+\"\\\">DPR entries: <b>\"+v.dpr+\"</b></span><span style=\\\"flex:1\\\"></span><button type=\\\"button\\\" class=\\\"btn\\\" id=\\\"pend-xls\\\" style=\\\"padding:4px 10px\\\">\\u2B07 Pending Excel</button></div>\"+\n  list(\"\\uD83D\\uDDBC Pending PPT slides\",v.slides,\"#e65100\")+list(\"\\uD83D\\uDD22 Pending serial no.\",v.serial,\"#ad1457\")+list(\"\\uD83D\\uDCE7 Pending clearances\",v.clearance,\"#4527a0\");\n if(!b.parentNode||b.previousElementSibling!==host&&b.previousElementSibling&&b.previousElementSibling.id!==\"fv-alert\"){var fv=document.getElementById(\"fv-alert\");(fv&&fv.parentNode?fv:host).insertAdjacentElement(\"afterend\",b)}\n var x=document.getElementById(\"pend-xls\");if(x)x.onclick=function(){xls(v.id,x)}}\nfunction run(){var S=S0();if(!S||!S.siteId||!document.querySelector(\"[data-site-pct]\"))return;var id=S.siteId;if(window.PRJ_MODE)return;get(id).then(function(v){var S2=S0();if(v&&S2&&S2.siteId===id)draw(v)})}\nsetInterval(run,1500);\n/* dashboard: report button next to the Excel report, and a notice for new folders that are locked */\nfunction dash(){var bx=document.getElementById(\"b-xlsx\");if(bx&&!document.getElementById(\"b-pend\")){var b=document.createElement(\"button\");b.id=\"b-pend\";b.className=bx.className;b.textContent=\"\\u2B07 Pending report (4 sheets)\";b.onclick=function(){xls(\"\",b)};bx.insertAdjacentElement(\"afterend\",b)}}\nsetInterval(dash,2000);\nvar noted=0;function notice(){if(noted||window.PRJ_MODE)return;var S=S0();if(!S||!S.sites||!S.sites.length)return;noted=1;\n call({all:true}).then(function(j){if(!j||!j.ok)return;(j.sites||[]).forEach(function(v){C[v.id]={at:Date.now(),v:v}});var L=(j.sites||[]).filter(function(v){return v.gated});if(!L.length)return;\n  var n=document.createElement(\"div\");n.id=\"pend-notice\";n.style.cssText=\"position:fixed;left:50%;top:70px;transform:translateX(-50%);z-index:99990;max-width:min(94vw,640px);background:#fff8e1;border:2px solid #f9a825;color:#5d4037;border-radius:12px;padding:10px 14px;font:13px system-ui,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.2)\";\n  n.innerHTML=\"<b>\\uD83D\\uDD14 \"+L.length+\" new site folder\"+(L.length>1?\"s\":\"\")+\" cannot generate the PPT yet</b><div style=\\\"margin:4px 0\\\">Upload all clearance mails and send the DPR from the platform from day 1:</div><ul style=\\\"margin:4px 0 6px 18px;padding:0;max-height:160px;overflow:auto\\\">\"+L.slice(0,20).map(function(v){return \"<li><b>\"+esc(v.code)+\"</b> \"+esc(v.name)+\" \\u2013 \"+esc(gateMsg(v))+\"</li>\"}).join(\"\")+\"</ul><button type=\\\"button\\\" onclick=\\\"this.parentNode.remove()\\\" style=\\\"padding:4px 12px;border-radius:8px;border:1px solid #f9a825;background:#fff;cursor:pointer\\\">OK</button>\";\n  document.body.appendChild(n)}).catch(function(){})}\nsetInterval(notice,3000);\n/* Generate PPT: refused while a new folder is locked */\nfunction block(v){alert(\"\\u26D4 PPT cannot be generated for \"+v.code+\" \"+v.name+\" yet.\\n\\nThis new folder needs: \"+gateMsg(v)+\".\\n\\nUpload all 9 clearance mails in \\u201C17 Clearance Mails\\u201D and send the DPR from the platform (\\uD83D\\uDCCB DPR), then try again.\")}\ndocument.addEventListener(\"click\",function(e){if(window.PRJ_MODE)return;var b=e.target.closest&&e.target.closest(\"[data-act=\\\"ppt-site\\\"],[data-af-ppt]\");if(!b||b.dataset.pendOk)return;\n var S=S0(),id=b.getAttribute(\"data-af-ppt\")||(S&&S.siteId);if(!id)return;var c=C[id];\n if(c&&Date.now()-c.at<120000){if(c.v.gated){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();block(c.v)}return}\n e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();\n get(id,true).then(function(v){if(v&&v.gated){block(v);return}b.dataset.pendOk=\"1\";b.click();setTimeout(function(){delete b.dataset.pendOk},0)})},true);\n})();" + '\n';
    fs.writeFileSync(f, t); console.log('pend-box: applied');
  }
}

// "IRP Execution" link (the page at /irp), after the Activity monitor link.
{
  let t = fs.readFileSync(f, 'utf8');
  if (!t.includes('id="irp-link"')) {
    const b = '\\u{1F4DC} Activity monitor \\u2192</a>';
    if (!t.includes(b)) { console.error('irp-link: anchor missing'); process.exit(1); }
    t = t.split(b).join(b + '<a class="zb-prj" id="irp-link" href="/irp/" style="margin-left:6px;border-color:#00a650;color:#a5d6a7">\\u2705 IRP Execution \\u2192</a>');
    fs.writeFileSync(f, t);
    console.log('irp-link: added');
  }
}

// "Site Certification" link (PPT team and admins only): hidden until /api/sc-app?check=1 says this login may open it.
{
  let t = fs.readFileSync(f, 'utf8');
  if (!t.includes('id="sc-app-link"')) {
    const b = '\\u{1F4DC} Activity monitor \\u2192</a>';
    if (!t.includes(b)) { console.error('sc-app-link: anchor missing'); process.exit(1); }
    t = t.split(b).join(b + '<a class="zb-prj" id="sc-app-link" href="/api/sc-app" target="_blank" rel="noopener" hidden style="margin-left:6px;border-color:#ffb300;color:#ffe082">\\u{1F3C5} Site Certification \\u2192</a>');
    t += '\n;' + "(function(){var ok=null;function run(){var a=document.getElementById(\"sc-app-link\");if(!a)return;if(ok===null){ok=0;fetch(\"/api/sc-app?check=1\",{credentials:\"same-origin\"}).then(function(r){return r.json()}).then(function(j){ok=j&&j.ok?1:-1}).catch(function(){ok=null})}a.hidden=ok!==1}setInterval(run,1500)})();" + '\n';
    fs.writeFileSync(f, t);
    console.log('sc-app-link: added');
  }
}
