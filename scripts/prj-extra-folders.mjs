/**
 * PPT Projects: "Remove extra subfolders" button on a site (PPT team only). Lists the subfolders that are not in the
 * project's requirement list; empty ones are ticked, folders that hold photos are shown but can not be removed.
 */
import fs from 'node:fs';
import path from 'node:path';
const p = path.join(process.cwd(), 'public', 'assets', 'app.js');
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__prjExtra')) { console.log('[prj-extra-folders] already applied'); process.exit(0); }
const rep = (a, b) => { if (!s.includes(a)) { console.log('[prj-extra-folders] anchor not found:', a.slice(0, 60)); process.exit(1); } s = s.replace(a, b); };
rep(`(missingTpl(site).length? '<button class="btn" data-act="add-tpl">`,
  `(window.PRJ_MODE&&S.canPPT? '<button class="btn" data-act="prj-extra">🧹 Remove extra subfolders</button>':'')+(missingTpl(site).length? '<button class="btn" data-act="add-tpl">`);
rep('if(act==="add-tpl") addTemplateFolders();', 'if(act==="prj-extra") prjExtra(); if(act==="add-tpl") addTemplateFolders();');
rep('async function addTemplateFolders(){', `/*__prjExtra*/async function prjExtra(){
  const site=S.sites.find(s=>s.id===S.siteId); if(!site) return;
  let need; try{ need=await PRJ.folders(PRJ.keyOf(site)); }catch(e){ toast("Could not read the project requirement: "+errText(e)); return; }
  const want=new Set(need.map(n=>String(n).trim().toLowerCase()));
  const subs=(site.subfolders||[]).filter(f=>!/^~N[RP]~/.test(String(f.name||"")));
  const cnt=id=>(S.photos||[]).filter(x=>x.siteId===site.id&&x.folderId===id).length;
  const extra=subs.filter(f=>!want.has(String(f.name).trim().toLowerCase())).map(f=>({f,n:cnt(f.id)}));
  if(!extra.length){ toast("No extra subfolders – this site has only its "+PRJ.nameOf(site)+" folders."); return; }
  const esc2=t=>String(t).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  modal('<h3>🧹 Remove extra subfolders</h3><p>'+extra.length+' subfolder'+(extra.length>1?'s are':' is')+' not in the <b>'+esc2(PRJ.nameOf(site))+'</b> requirement. Tick the ones to remove. Folders with photos can not be removed (move or delete the photos first).</p>'+
    '<div style="max-height:50vh;overflow:auto;border:1px solid #ddd;border-radius:6px;padding:6px">'+extra.map((x,i)=>'<label style="display:flex;gap:8px;padding:3px 0'+(x.n?';color:#999':'')+'"><input type="checkbox" name="rx" value="'+esc2(x.f.id)+'" '+(x.n?'disabled':'checked')+'>'+esc2(x.f.name)+(x.n?' <small>('+x.n+' photo'+(x.n>1?'s':'')+')</small>':'')+'</label>').join('')+'</div>'+
    '<div style="display:flex;justify-content:space-between;margin-top:10px"><button type="button" class="btn" id="m-cancel">Cancel</button><button type="submit" class="btn danger">Remove ticked subfolders</button></div>',
    async(fd)=>{ const rm=new Set((fd&&fd.getAll? fd.getAll("rx") : [...document.querySelectorAll('[name="rx"]:checked')].map(x=>x.value)).map(String));
      if(!rm.size){ closeModal(); return; }
      const keep=(site.subfolders||[]).filter(f=>!rm.has(String(f.id))||cnt(f.id)).map(f=>({id:f.id,name:f.name}));
      try{ await API.setSubfolders(site.id,keep); closeModal(); toast(rm.size+" extra subfolder"+(rm.size>1?"s":"")+" removed"); }catch(e){ toast("Could not remove: "+errText(e)); } });
  const c=document.getElementById("m-cancel"); if(c) c.onclick=closeModal;
}
async function addTemplateFolders(){`);
fs.writeFileSync(p, s);
console.log('[prj-extra-folders] remove extra subfolders button for PPT Projects sites');
