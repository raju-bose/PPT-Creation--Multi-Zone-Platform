// Admin-only Edit buttons right on the folders (NRO and PPT Projects alike): each site card gets "✏️ Edit"
// (RO code / name), and each subfolder tile gets a ✏️ icon to rename it (or delete it when it has no photos).
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__adminEdit')) { console.log('[admin-edit] already applied'); process.exit(0); }
const rep = (a, b) => { if (s.split(a).length !== 2) { console.log('[admin-edit] anchor not found: ' + a.slice(0, 70) + '. Stopping the build.'); process.exit(1); } s = s.replace(a, b); };
rep(`'<button type="button" class="btn danger" data-card-del="'+esc(s.id)+'">Delete</button>'`,
  `'<button type="button" class="btn" data-card-edit="'+esc(s.id)+'">✏️ Edit</button><button type="button" class="btn danger" data-card-del="'+esc(s.id)+'">Delete</button>'`);
rep(`return '<button class="fold" data-open-folder="'+esc(f.id)+'">`,
  `return '<button class="fold" data-open-folder="'+esc(f.id)+'">'+(S.canEdit?'<span class="fold-edit" role="button" tabindex="0" title="Rename / delete subfolder" data-fold-edit="'+esc(f.id)+'">✏️</span>':'')+'`);
const helpers = `
/* ---------- __adminEdit: Edit on each site card and each subfolder (admin only) ---------- */
(function(){ const st=document.createElement("style"); st.textContent=".fold{position:relative}.fold-edit{position:absolute;top:6px;left:6px;z-index:2;background:#fff;border:1px solid var(--line);border-radius:8px;padding:2px 6px;font-size:14px;line-height:1.4;box-shadow:0 1px 3px rgba(0,0,0,.15)}.fold-edit:hover{background:#fff8e1}"; document.head.appendChild(st); })();
document.addEventListener("click",async e=>{
  const ce=e.target.closest&&e.target.closest("[data-card-edit]");
  if(ce){ e.preventDefault(); e.stopPropagation(); if(!S.canEdit){ toast("Only the admin can edit site folders."); return; }
    openSite(ce.getAttribute("data-card-edit")); setTimeout(()=>{ const b=document.querySelector('[data-act="edit-site"]'); if(b) b.click(); },150); return; }
  const fe=e.target.closest&&e.target.closest("[data-fold-edit]");
  if(fe){ e.preventDefault(); e.stopPropagation(); if(!S.canEdit){ toast("Only the admin can edit subfolders."); return; }
    const site=S.sites.find(x=>x.id===S.siteId), fid=fe.getAttribute("data-fold-edit"), cur=site&&(site.subfolders||[]).find(f=>f.id===fid); if(!cur) return;
    const n=S.photos.filter(ph=>ph.siteId===site.id&&ph.folderId===fid).length;
    const nn=prompt("Rename subfolder"+" (clear the name to delete this subfolder)"+":",cur.name); if(nn===null) return;
    const v=nn.trim().replace(/\\s+/g," ");
    if(!v){ if(n){ try{ if(!(typeof foldDropPhotos==="function"&&await foldDropPhotos(site,fid,cur.name))) return; }catch(err){ toast("Could not delete photos: "+errText(err)); return; } } else if(!confirm("Delete the empty subfolder "+cur.name+"?")) return;
      try{ await API.setSubfolders(site.id,(site.subfolders||[]).filter(f=>f.id!==fid).map(f=>({id:f.id,name:f.name}))); toast("Subfolder deleted"); renderAll(); }catch(err){ toast("Could not delete: "+errText(err)); } return; }
    if(v===cur.name) return;
    if((site.subfolders||[]).some(f=>f.id!==fid&&f.name.toLowerCase()===v.toLowerCase())){ toast("A subfolder with that name already exists."); return; }
    try{ await API.setSubfolders(site.id,(site.subfolders||[]).map(f=>({id:f.id,name:f.id===fid?v:f.name}))); toast("Subfolder renamed"); renderAll(); }catch(err){ toast("Could not rename: "+errText(err)); }
    return; }
},true);
`;
const at = s.indexOf('function openSite(id, folderId){');
if (at < 0) { console.log('[admin-edit] openSite not found. Stopping the build.'); process.exit(1); }
s = '/*__adminEdit*/' + s.slice(0, at) + helpers + s.slice(at);
fs.writeFileSync(p, s);
console.log('[admin-edit] Edit on site cards and subfolders added');
