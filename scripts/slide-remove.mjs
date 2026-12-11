/**
 * Remove slides that a site does not need.
 * Inside a site the PPT team gets "🗂 Slides": every slide of the template with its own Remove / Restore button,
 * plus "Remove extra CCTV slides", which reads the cameras delivered to the site from the material list
 * (/materials/inventory.json) and removes the CCTV slides for camera numbers above that count.
 * Removed slides are left out of the generated PPT and the preview; photos move up into the slides that stay.
 * The removed slide numbers are kept in a hidden marker subfolder ("~NP~37|40|45"), like "~NR~" in mat-req.mjs.
 * Runs after mat-req.mjs.
 */
import fs from 'node:fs';
import path from 'node:path';
const ap = path.join(process.cwd(), 'public', 'assets', 'app.js');
const log = (...a) => console.log('[slide-remove]', ...a);
let js = fs.readFileSync(ap, 'utf8');
if (js.includes('data-act="slides"')) { log('already applied'); process.exit(0); }
const rep = (a, b) => { if (js.split(a).length !== 2) { log('anchor not found exactly once:', a.slice(0, 70)); process.exit(1); } js = js.replace(a, () => b); };

// 1. read / keep the ~NP~ marker
rep("subfolders:all.filter(f=>f!==mk)}); };",
  "np:(()=>{ const m=all.find(f=>f&&String(f.name||'').startsWith('~NP~')); return m?String(m.name).slice(4).split('|').map(Number).filter(n=>n>0):[]; })(),subfolders:all.filter(f=>f!==mk&&!String(f&&f.name||'').startsWith('~NP~'))}); };");
rep('subs=subs.filter(f=>!String(f.name||"").startsWith("~NR~"));',
  'subs=subs.filter(f=>!/^~N[RP]~/.test(String(f.name||""))); if(s0&&s0.np&&s0.np.length) subs=subs.concat([{id:"np",name:"~NP~"+s0.np.join("|")}]);');

// 2. leave removed slides out of the deck; photos beyond the remaining places still get extra pages
rep(`  V.pages.forEach(pg=>{
    if(pg.optional`, `  const SKIP=new Set((site.np||[]).map(Number));
  V.pages.forEach(pg=>{
    if(SKIP.has(pg.n) && pg.kind!=="cover" && pg.kind!=="closing"){ restOf(pg); return; }
    if(pg.optional`);
rep(`    map[pg.n]=n;
    // extra pages for photos / PDF pages beyond the template's places
    TEMPLATE_FOLDERS.filter(t=>lastPageOf[t]===pg.n).forEach(t=>{`, `    map[pg.n]=n;
    restOf(pg);
  });
  // extra pages for photos / PDF pages beyond the template's places
  function restOf(pg){
    TEMPLATE_FOLDERS.filter(t=>lastPageOf[t]===pg.n).forEach(t=>{`);
rep(`    });
  });
  tocEls.forEach(el=>{`, `    });
  }
  tocEls.forEach(el=>{`);

// 3. the button and its action
rep(`'<button class="btn" data-act="mat-req"`, `'<button class="btn" data-act="slides" title="Remove slides this site does not need">🗂 Slides'+((site.np||[]).length?' ('+site.np.length+' removed)':'')+'</button>'+'<button class="btn" data-act="mat-req"`);
rep('if(act==="mat-req") matReq();', 'if(act==="mat-req") matReq(); if(act==="slides") slidesDlg();');

rep('/* ---------- material requirement sheet ---------- */', String.raw`/* ---------- remove slides not needed ---------- */
const CCTV_F=["11.1 CCTV Camera Installation","11.2 CCTV Views on BOS PC"];
let INV_P=null;
function camsDelivered(code){
  INV_P=INV_P||fetch("/materials/inventory.json",{credentials:"same-origin"}).then(r=>r.ok?r.json():{rows:[]}).catch(()=>({rows:[]}));
  return INV_P.then(j=>{ const c=String(code||"").trim().toUpperCase(); return (j.rows||[]).filter(r=>String(r[1]).trim().toUpperCase()===c && /^\s*camera\b/i.test(String(r[6]))).length; });
}
function slideInfo(pg){
  const ts=(pg.els||[]).filter(x=>x.k==="t"&&x.role!=="toc"&&x.role!=="title"&&x.role!=="addr"&&x.role!=="ll").map(x=>String(x.t).trim()).filter(Boolean);
  const head=ts.find(t=>/^\d+\.?\s/.test(t))||ts[0]||"";
  const sub=ts.find(t=>t!==head&&/:\s*$/.test(t))||"";
  const caps=(pg.els||[]).filter(x=>x.k==="t"&&x.cap!==undefined).map(x=>String(x.t).trim());
  const cctv=(pg.slots||[]).some(s=>CCTV_F.includes(s.f));
  const nums=cctv? ts.flatMap(t=>(t.match(/CCTV\s+(\d+)/gi)||[]).map(m=>+m.replace(/\D+/g,""))) : [];
  return {n:pg.n, head, sub, caps, cctv, first:nums.length?Math.min(...nums):0};
}
async function slidesDlg(){
  const site=S.sites.find(s=>s.id===S.siteId); if(!site) return;
  let list;
  if(typeof prjIs==="function"&&prjIs(site.id)){ try{ toast("Reading the project template…"); list=(await PRJ.slideList(site.id)).filter(s=>s.n>1).map(s=>({n:s.n,head:s.head,sub:"",caps:[],cctv:s.cctv,first:s.first})); }catch(e){ toast(errText(e)); return; } }
  else { const V=AF.variant(variantOf(site),site,{}); list=V.pages.filter(pg=>pg.kind!=="cover"&&pg.kind!=="closing").map(slideInfo); }
  const off=new Set((site.np||[]).map(Number));
  const row=s=>'<div style="display:flex;gap:10px;align-items:center;padding:6px 0;border-bottom:1px solid var(--line,#eee)" data-sl="'+s.n+'">'+
    '<span style="flex:1;min-width:0"><b>Slide '+s.n+'</b> · '+esc(s.head)+(s.sub?' · '+esc(s.sub.replace(/:\s*$/,"")):'')+(s.caps.length?'<br><span style="font-size:12px;color:var(--ink-2)">'+esc(s.caps.join(", "))+'</span>':'')+'</span>'+
    '<button type="button" class="btn" data-sl-t="'+s.n+'" style="min-width:96px;justify-content:center"></button></div>';
  modal('<button type="button" class="btn" id="sl-back" style="margin:0 0 10px;font-weight:600">← Back to '+esc(site.code)+' folders</button><h3>Slides for '+esc(site.code)+'</h3><p>Tap <b>Remove</b> on any slide this site does not need. Removed slides are left out of the PPT and the preview; photos move up into the slides that stay.</p>'+
    '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:0 0 10px;padding:8px 10px;border-radius:8px;background:var(--bg-2,#f4f6f8)">'+
    '<span>Cameras delivered: <input id="sl-cams" type="number" min="0" max="99" style="width:64px"> <span id="sl-src" style="font-size:12px;color:var(--ink-2)">reading material list…</span></span>'+
    '<button type="button" class="btn danger" id="sl-cctv">Remove extra CCTV slides</button></div>'+
    '<div style="max-height:50vh;overflow:auto;border:1px solid var(--line,#ddd);border-radius:8px;padding:2px 10px;margin:0 0 12px">'+list.map(row).join("")+'</div>'+
    '<div class="btns" style="justify-content:space-between"><button type="button" class="btn" id="sl-all">↺ Restore all</button><span><button type="button" class="btn" id="m-cancel">Cancel</button> <button type="submit" class="btn pri">Save</button></span></div>',
    async()=>{ site.np=Array.from(off).sort((a,b)=>a-b);
      try{ await API.setSubfolders(site.id,(site.subfolders||[]).map(f=>({id:f.id,name:f.name}))); closeModal(); toast(site.np.length? site.np.length+" slide"+(site.np.length>1?"s":"")+" removed from the PPT" : "All slides are back in the PPT"); try{ renderAll(); }catch(e){} }
      catch(e){ toast("Could not save: "+errText(e)); } });
  const paint=()=>document.querySelectorAll("[data-sl-t]").forEach(b=>{ const n=+b.dataset.slT, gone=off.has(n);
    b.textContent=gone?"↺ Restore":"✕ Remove"; b.classList.toggle("danger",!gone); b.closest("[data-sl]").style.opacity=gone?.45:1; });
  document.querySelectorAll("[data-sl-t]").forEach(b=>b.onclick=()=>{ const n=+b.dataset.slT; off.has(n)?off.delete(n):off.add(n); paint(); });
  $("#sl-all").onclick=()=>{ off.clear(); paint(); };
  $("#sl-cctv").onclick=()=>{ const c=parseInt($("#sl-cams").value,10); if(!(c>=0)) return toast("Enter the number of cameras delivered");
    const ex=list.filter(s=>s.cctv&&s.first>c); ex.forEach(s=>off.add(s.n)); paint();
    toast(ex.length? ex.length+" extra CCTV slide"+(ex.length>1?"s":"")+" marked – tap Save" : "No extra CCTV slides for "+c+" cameras"); };
  $("#m-cancel").onclick=closeModal; $("#sl-back").onclick=closeModal; paint();
  camsDelivered(site.code).then(n=>{ const i=$("#sl-cams"), s=$("#sl-src"); if(!i) return; if(n){ i.value=n; s.textContent="from the material list"; } else s.textContent="not in the material list – enter it"; });
}
` + '\n/* ---------- material requirement sheet ---------- */');
fs.writeFileSync(ap, js);
log('added');
