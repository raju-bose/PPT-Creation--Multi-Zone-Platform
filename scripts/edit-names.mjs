// Edit option for site folders and subfolders: the site edit form can change the RO code (not only the RO name),
// and each subfolder page gets "Rename subfolder". PPT team only. Marker __editNames.
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__editNames')) { console.log('[edit-names] already applied'); process.exit(0); }
const rep = (a, b) => { if (s.split(a).length !== 2) { console.log('[edit-names] anchor not found: ' + a.slice(0, 70) + '. Stopping the build.'); process.exit(1); } s = s.replace(a, b); };
rep(`<label>Site code</label><input value="'+esc(site.code)+'" disabled>`,
  `<label for="e-code">RO code</label><input id="e-code" name="code" value="'+esc(site.code)+'" style="text-transform:uppercase" autocomplete="off">`);
rep(`const d={name:String(fd.get("name")||"").trim(),state:`, `const d={code:String(fd.get("code")||"").trim().toUpperCase().replace(/\\s+/g,""),name:String(fd.get("name")||"").trim(),state:`);
rep(`if(!d.name){ $("#m-err").textContent="Enter the site name."; return; }`,
  `if(!d.code){ $("#m-err").textContent="Enter the RO code."; return; } if(!d.name){ $("#m-err").textContent="Enter the site name."; return; } if(d.code===site.code) delete d.code; else if(!confirm("Change the RO code from "+site.code+" to "+d.code+"? Clearance, material and sign-off records move with it.")) return;`);
rep(`data-act="edit-site">Edit site details / DU-Tank set-up</button>`, `data-act="edit-site">✏️ Edit RO code / name / DU-Tank set-up</button>`);
rep(`(S.canEdit && !ph.length? '<span id="del-folder-slot">`, `(S.canEdit? '<button class="btn" data-act="ren-folder">✏️ Rename subfolder</button>':'')+(S.canEdit && ph.length? '<button class="btn danger" data-fold-del="'+esc(S.folderId)+'">🗑 Delete subfolder</button>':'')+(S.canEdit && !ph.length? '<span id="del-folder-slot">`);
rep(`  if(act==="del-folder"){`, `  if(act==="ren-folder"){ const site=S.sites.find(s=>s.id===S.siteId), fid=S.folderId, cur=(site&&(site.subfolders||[]).find(f=>f.id===fid)); if(!cur) return; const nn=(prompt("New name for this subfolder:",cur.name)||"").trim().replace(/\\s+/g," "); if(!nn||nn===cur.name) return; if((site.subfolders||[]).some(f=>f.id!==fid&&f.name.toLowerCase()===nn.toLowerCase())){ toast("A subfolder with that name already exists."); return; } const subs=(site.subfolders||[]).map(f=>({id:f.id,name:f.id===fid?nn:f.name})); API.setSubfolders(site.id,subs).then(()=>{ toast("Subfolder renamed"); renderAll(); }).catch(e=>toast("Could not rename: "+errText(e))); return; }\n  if(act==="del-folder"){`);
s = '/*__editNames*/' + s;
fs.writeFileSync(p, s);
console.log('[edit-names] RO code edit and subfolder rename added');
