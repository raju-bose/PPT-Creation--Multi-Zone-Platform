// 🗑 Delete icon on each subfolder tile (admin only). An empty subfolder that is not required is removed and
// remembered, so the template check does not add it back. A subfolder with photos is deleted with its photos after typing DELETE.
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__foldDel')) { console.log('[fold-delete] already applied'); process.exit(0); }
const a = `'<span class="fold-edit" role="button" tabindex="0" title="Rename / delete subfolder" data-fold-edit="'+esc(f.id)+'">✏️</span>'`;
if (s.split(a).length !== 2) { console.log('[fold-delete] anchor not found. Stopping the build.'); process.exit(1); }
s = s.replace(a, a + `+'<span class="fold-del" role="button" tabindex="0" title="Delete this subfolder (not required)" data-fold-del="'+esc(f.id)+'">🗑</span>'`);
const at = s.indexOf('function openSite(id, folderId){');
if (at < 0) { console.log('[fold-delete] openSite not found. Stopping the build.'); process.exit(1); }
const h = `
/*__foldDel*/
(function(){ const st=document.createElement("style"); st.textContent=".fold-del{position:absolute;top:6px;right:6px;z-index:2;background:#fff;border:1px solid var(--line);border-radius:8px;padding:2px 6px;font-size:14px;line-height:1.4;box-shadow:0 1px 3px rgba(0,0,0,.15)}.fold-del:hover{background:#ffebee}"; document.head.appendChild(st); })();
async function foldDropPhotos(site,fid,name){
  const ps=S.photos.filter(ph=>ph.siteId===site.id&&ph.folderId===fid);
  const t=prompt("“"+name+"” has "+ps.length+" photo"+(ps.length>1?"s":"")+".\\nDeleting the subfolder also deletes these photos for good.\\n\\nType DELETE to confirm:","");
  if(t===null) return false; if(t.trim().toUpperCase()!=="DELETE"){ toast("Not deleted – you must type DELETE."); return false; }
  for(const p of ps){ await API.deletePhoto(p); }
  S.photos=S.photos.filter(ph=>!(ph.siteId===site.id&&ph.folderId===fid)); return true;
}
async function foldRemove(site,fid){
  const f=(site.subfolders||[]).find(x=>x.id===fid); if(!f) return;
  const n=S.photos.filter(ph=>ph.siteId===site.id&&ph.folderId===fid).length;
  if(n){ try{ if(!(await foldDropPhotos(site,fid,f.name))) return; }catch(err){ toast("Could not delete photos: "+errText(err)); return; } }
  else if(!confirm("Delete the subfolder “"+f.name+"”? (not required for this site)")) return;
  const t=(typeof tplName==="function"&&tplName(f.name))||f.name;
  site.nr=Array.from(new Set((site.nr||[]).concat([t])));
  try{ await API.setSubfolders(site.id,(site.subfolders||[]).filter(x=>x.id!==fid).map(x=>({id:x.id,name:x.name}))); toast("Subfolder deleted"); if(S.folderId===fid) S.folderId=null; renderAll(); }
  catch(err){ toast("Could not delete: "+errText(err)); }
}
document.addEventListener("click",e=>{
  const d=e.target.closest&&e.target.closest("[data-fold-del]"); if(!d) return; e.preventDefault(); e.stopPropagation();
  if(!S.canEdit){ toast("Only the admin can delete subfolders."); return; }
  const site=S.sites.find(x=>x.id===S.siteId); if(site) foldRemove(site,d.getAttribute("data-fold-del"));
},true);
`;
s = s.slice(0, at) + h + s.slice(at);
fs.writeFileSync(p, s);
console.log('[fold-delete] delete icon on each subfolder');
