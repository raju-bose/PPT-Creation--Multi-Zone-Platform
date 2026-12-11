/**
 * Material requirement sheet: PPT team uploads the site's material requirement sheet (xlsx/xls/csv);
 * empty template subfolders whose material is not in the sheet are offered for removal.
 * Removed template names are remembered in a hidden marker subfolder ("~NR~a|b|c") so auto-sync never re-adds them.
 */
import fs from 'node:fs';
import path from 'node:path';
const ap = path.join(process.cwd(), 'public', 'assets', 'app.js');
const log = (...a) => console.log('[mat-req]', ...a);
let js = fs.readFileSync(ap, 'utf8');
if (js.includes('data-act="mat-req"')) { log('already applied'); process.exit(0); }
const rep = (a, b) => { if (js.split(a).length !== 2) { log('anchor not found exactly once:', a.slice(0, 60)); process.exit(1); } js = js.replace(a, () => b); };

rep("const mapSite=r=>Object.assign({},r,{region:r.region||'east',subfolders:Array.isArray(r.subfolders)?r.subfolders:[]});",
  "const NR_P='~NR~'; const mapSite=r=>{ const all=Array.isArray(r.subfolders)?r.subfolders:[]; const mk=all.find(f=>f&&String(f.name||'').startsWith(NR_P)); return Object.assign({},r,{region:r.region||'east',nr:mk?String(mk.name).slice(NR_P.length).split('|').filter(Boolean):[],subfolders:all.filter(f=>f!==mk)}); };");
rep('async setSubfolders(id,subs){ await call("setSubfolders",{id,subfolders:subs});',
  'async setSubfolders(id,subs){ const s0=S.sites.find(x=>x.id===id); subs=subs.filter(f=>!String(f.name||"").startsWith("~NR~")); await call("setSubfolders",{id,subfolders:(s0&&s0.nr&&s0.nr.length)?subs.concat([{id:"nr",name:"~NR~"+s0.nr.join("|")}]):subs});');
rep('return foldersFor(layoutOf(site)).filter(n=>!have.has(tplName(n))); }',
  'const nr=new Set(site.nr||[]); return foldersFor(layoutOf(site)).filter(n=>!have.has(tplName(n))&&!nr.has(tplName(n))); }');
rep(`(missingTpl(site).length? '<button class="btn" data-act="add-tpl">`,
  `(S.canEdit? '<button class="btn" data-act="mat-req" title="Upload the material requirement sheet to remove template subfolders that are not needed">📄 Material requirement sheet</button>'+((site.nr||[]).length?'<button class="btn" data-act="mat-restore">↺ Restore removed template subfolders ('+site.nr.length+')</button>':''):'')+(missingTpl(site).length? '<button class="btn" data-act="add-tpl">`);
rep('if(act==="add-tpl") addTemplateFolders();',
  'if(act==="add-tpl") addTemplateFolders(); if(act==="mat-req") matReq(); if(act==="mat-restore") matRestore();');

rep('/* ---------- PPT template helpers ---------- */', String.raw`/* ---------- material requirement sheet ---------- */
const MR_STOP=new Set("photo photos pic pics picture pictures of the and with for view views front back side top inside outside installation installed install work works site area details detail before after new old full general overall at in on to from near all other final".split(" "));
function mrKeys(name){ return String(name).toLowerCase().replace(/^[\d.\s]+/,"").replace(/[^a-z0-9]+/g," ").split(" ").filter(w=>w.length>=2&&!MR_STOP.has(w)&&!/^\d+$/.test(w)); }
function mrKeep(t){ const i=t?FINFO[t]:null; return !t || t===CLEAR_F || t===CHECK_F || (i&&(i.doc||i.table||i.opt)); }
async function matReq(){
  const site=S.sites.find(s=>s.id===S.siteId); if(!site) return;
  const inp=document.createElement("input"); inp.type="file"; inp.accept=".xlsx,.xls,.xlsm,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/vnd.ms-excel.sheet.macroEnabled.12,text/csv"; inp.style.display="none"; document.body.appendChild(inp);
  inp.onchange=async()=>{ const file=inp.files&&inp.files[0]; if(!file) return;
    let text="";
    try{ await loadScript(LIB.xlsx); const X=window.XLSX; const wb=X.read(new Uint8Array(await file.arrayBuffer()),{type:"array"});
      wb.SheetNames.forEach(n=>X.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:false,defval:""}).forEach(r=>{
        const cells=r.map(v=>String(v).trim()); const nums=cells.filter(c=>/^\d+(\.\d+)?$/.test(c)).map(Number);
        if(nums.length && nums.every(x=>x===0)) return;            // quantity 0 → not required
        text+=" "+cells.join(" ").toLowerCase().replace(/[^a-z0-9]+/g," ")+" "; }));
    }catch(e){ toast("Could not read the sheet: "+errText(e)); return; }
    if(!text.trim()){ toast("The sheet is empty"); return; }
    const st=siteStats(site);
    const rows=(site.subfolders||[]).map(f=>{ const t=tplName(f.name); const has=(st.byF[f.id]||[]).length; const ks=mrKeys(f.name);
      const hit=ks.some(k=>text.includes(" "+k)||text.includes(k+" ")); return {f,t,has,ks,need:has||mrKeep(t)||!t||hit}; });
    const cand=rows.filter(r=>!r.need);
    if(!cand.length){ toast("Every template subfolder matches the sheet – nothing to remove"); return; }
    modal('<h3>Material requirement sheet</h3><p><b>'+esc(file.name)+'</b> checked against <b>'+esc(site.code)+'</b>. These empty template subfolders have no matching material in the sheet. Ticked ones will be removed, and the site progress will no longer count them.</p>'+
      '<div style="max-height:50vh;overflow:auto;border:1px solid var(--line,#ddd);border-radius:8px;padding:6px 10px;margin:0 0 12px">'+
      cand.map(r=>'<label style="display:flex;gap:8px;align-items:center;padding:4px 0"><input type="checkbox" name="rm" value="'+esc(r.f.id)+'" checked> '+esc(r.f.name)+'</label>').join("")+'</div>'+
      '<p style="font-size:12px;color:var(--ink-2)">Folders that already have photos, clearance mails, the checklist and reference tables are always kept. You can bring removed folders back with “Restore removed template subfolders”.</p>'+
      '<div class="btns" style="justify-content:flex-end"><button type="button" class="btn" id="m-cancel">Cancel</button><button type="submit" class="btn danger">Remove ticked subfolders</button></div>',
      async fd=>{ const ids=new Set(fd.getAll("rm").map(String)); if(!ids.size){ closeModal(); return; }
        const gone=rows.filter(r=>ids.has(r.f.id)&&!r.has);
        site.nr=Array.from(new Set((site.nr||[]).concat(gone.map(r=>r.t).filter(Boolean))));
        const subs=(site.subfolders||[]).filter(f=>!gone.some(r=>r.f.id===f.id)).map(f=>({id:f.id,name:f.name}));
        try{ await API.setSubfolders(site.id,subs); closeModal(); toast(gone.length+" subfolder"+(gone.length>1?"s":"")+" removed (not in material requirement sheet)"); }
        catch(e){ toast("Could not remove: "+errText(e)); } });
    $("#m-cancel").onclick=closeModal; };
  setTimeout(()=>inp.click(),0); setTimeout(()=>inp.remove(),600000);
}
async function matRestore(){ const site=S.sites.find(s=>s.id===S.siteId); if(!site) return; site.nr=[]; AUTO_SYNC[site.id]=0;
  try{ await API.setSubfolders(site.id,(site.subfolders||[]).map(f=>({id:f.id,name:f.name}))); await addTemplateFolders(); }catch(e){ toast("Could not restore: "+errText(e)); } }
` + '\n/* ---------- PPT template helpers ---------- */');
fs.writeFileSync(ap, js);
log('added');
