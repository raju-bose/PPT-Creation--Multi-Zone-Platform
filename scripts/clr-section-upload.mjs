// "17 Clearance Mails": an Upload button on every section row (17.1 – 17.9), so a pending clearance mail
// can be uploaded straight into its own section at any time. The file is renamed "17.x <section> <RO>.pdf"
// so it always lands in that section.
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__clrSecUp')) { console.log('[clr-section-upload] already applied'); process.exit(0); }
const a = `'<span class="pill none">Pending</span>')+'</td></tr>'; }).join("");`;
if (s.split(a).length !== 2) { console.log('[clr-section-upload] anchor not found. Stopping the build.'); process.exit(1); }
s = s.replace(a, `'<span class="pill none">Pending</span>')+(S.canWrite!==false?' <button type="button" class="btn" style="padding:2px 10px;font-size:12px;margin-left:6px" data-clr-up="'+esc(t)+'">⬆ Upload</button>':'')+'</td></tr>'; }).join("");`);
const at = s.indexOf('function openSite(id, folderId){');
if (at < 0) { console.log('[clr-section-upload] openSite not found. Stopping the build.'); process.exit(1); }
const h = `
/*__clrSecUp*/
document.addEventListener("click",e=>{
  const b=e.target.closest&&e.target.closest("[data-clr-up]"); if(!b) return; e.preventDefault(); e.stopPropagation();
  const t=b.getAttribute("data-clr-up"), site=S.sites.find(x=>x.id===S.siteId), ro=site&&(site.code||site.ro||"")||"";
  const i=document.createElement("input"); i.type="file"; i.multiple=true; i.accept="application/pdf,image/*"; i.style.display="none";
  i.onchange=()=>{ const fs=[...i.files].map((f,n)=>{ const ext=(f.name.match(/\\.[A-Za-z0-9]{2,5}$/)||[".pdf"])[0]; const nm=(t+(ro?" "+ro:"")+(n?" ("+(n+1)+")":"")).replace(/[\\\\/:*?"<>|]+/g," ")+ext; try{ return new File([f],nm,{type:f.type}); }catch(_){ return f; } });
    i.remove(); if(fs.length) uploadFiles(fs); };
  document.body.appendChild(i); i.click();
},true);
`;
s = s.slice(0, at) + h + s.slice(at);
fs.writeFileSync(p, s);
console.log('[clr-section-upload] Upload button on each clearance mail section');
