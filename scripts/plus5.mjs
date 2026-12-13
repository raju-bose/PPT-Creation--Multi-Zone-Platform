// Bulk PPT, engineer's plan for today, example photo in the camera, site history (audit trail), client portals.
// Inserted before `async function twoStepDlg(){`. Idempotent (marker __plus5).
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__plus5')) { console.log('[plus5] already applied'); process.exit(0); }
const anchor = 'async function twoStepDlg(){';
for (const a of [anchor, 'async function exportPPT(', 'async function save(', 'function pxShare(', 'function siteStats(', 'function crumbs(', 'function renderAll(']) if (!s.includes(a)) { console.log('[plus5] anchor missing: ' + a + '. Stopping the build.'); process.exit(1); }
const code = String.raw`/*__plus5*/
(function(){
  const P5={plan:null,planAt:0,bulk:false};
  const post=(url,b)=>fetch(url,{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify(b)}).then(r=>r.json()).then(j=>{ if(!j.ok) throw new Error(j.error||"Server problem"); return j; });
  const dshow=t=>t? new Date(t).toLocaleDateString("en-IN",{day:"numeric",month:"short"}) : "";

  /* ---- hero buttons (PPT team): Bulk PPT, Client portals ---- */
  function heroExtra(){ const qa=document.querySelector(".hero .qa"); if(!qa) return;
    const add=(id,html,fn)=>{ let b=document.getElementById(id); if(!b){ b=document.createElement("button"); b.type="button"; b.className="btn"; b.id=id; b.innerHTML=html; b.addEventListener("click",fn); qa.appendChild(b); } b.style.display=S.canPPT?"":"none"; };
    add("qa-bulk","📦 Bulk PPT",bulkDlg); add("qa-portal","🌐 Client portals",portalDlg); }

  /* ---- 1. Bulk PPT: build many sites' PPTs one after another into one zip ---- */
  function bulkDlg(){
    if(!S.canPPT) return toast("Only the PPT team can generate the PPT.");
    const list=S.sites.filter(x=>!prjIs(x.id)).map(x=>({x,st:siteStats(x)})).sort((a,b)=>b.st.pct-a.st.pct||String(a.x.code).localeCompare(b.x.code));
    modal('<h3>📦 Bulk PPT</h3><p>Tick the sites. Their PPTs are built one after another and downloaded as <b>one ZIP</b>. Each PPT is also saved in the site’s earlier versions. Keep this tab open while it runs.</p>'+
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px"><button type="button" class="btn" id="bk-full">☑ All complete sites</button><button type="button" class="btn" id="bk-none">Clear</button><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="bk-pend" checked> Mark empty places “Photo pending”</label></div>'+
      '<div style="max-height:46vh;overflow:auto;border:1px solid var(--line,#ddd);border-radius:8px">'+list.map(({x,st})=>'<label style="display:flex;gap:8px;align-items:center;padding:6px 8px;border-bottom:1px solid var(--line,#eee)"><input type="checkbox" class="bk-s" value="'+esc(x.id)+'" data-pct="'+st.pct+'"><b>'+esc(x.code)+'</b> '+esc(x.name)+'<span style="margin-left:auto" class="muted">'+st.pct+'%</span></label>').join("")+'</div>'+
      '<p id="bk-msg" class="muted"></p><div class="btns" style="justify-content:flex-end"><button type="button" class="btn" id="m-cancel">Cancel</button><button type="submit" class="btn pri" id="bk-go">Build PPTs</button></div>',
      async()=>{ const ids=[...document.querySelectorAll(".bk-s:checked")].map(c=>c.value), pend=document.getElementById("bk-pend").checked; if(!ids.length) return toast("Tick at least one site."); closeModal(); runBulk(ids,pend); });
    $("#m-cancel").onclick=closeModal;
    $("#bk-full").onclick=()=>document.querySelectorAll(".bk-s").forEach(c=>c.checked=c.dataset.pct==="100");
    $("#bk-none").onclick=()=>document.querySelectorAll(".bk-s").forEach(c=>c.checked=false); }
  async function runBulk(ids,pend){
    if(P5.bulk) return toast("A bulk PPT is already running.");
    try{ await loadScript(LIB.zip); }catch(e){ return toast("Could not load the ZIP tool. Check the internet."); }
    P5.bulk=true; const zip=new window.JSZip(), fail=[]; let got=null;
    const sv=save, sh=pxShare; save=async(name,data)=>{ got={name,blob:data instanceof Blob?data:new Blob([data])}; }; pxShare=function(){};
    const bar=document.createElement("div"); bar.style.cssText="position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:99999;background:#0d47a1;color:#fff;padding:10px 16px;border-radius:22px;font:600 14px system-ui;box-shadow:0 3px 12px #0005"; document.body.appendChild(bar);
    try{ for(let i=0;i<ids.length;i++){ const st=S.sites.find(x=>x.id===ids[i]); if(!st) continue;
        bar.textContent="📦 Building "+(i+1)+" of "+ids.length+": "+st.code+" – keep this tab open"; got=null;
        try{ await exportPPT(st.id,{pending:pend}); if(got) zip.file(got.name,got.blob); else fail.push(st.code); }catch(e){ fail.push(st.code+" ("+errText(e)+")"); } }
      bar.textContent="📦 Making the ZIP…";
      if(Object.keys(zip.files).length){ const blob=await zip.generateAsync({type:"blob",compression:"STORE"}); save=sv; await sv("PPTs_"+new Date().toISOString().slice(0,10)+".zip",blob); }
      toast("📦 "+Object.keys(zip.files).length+" PPT"+(Object.keys(zip.files).length===1?"":"s")+" ready"+(fail.length?" · not built: "+fail.join(", "):""));
    }finally{ save=sv; pxShare=sh; P5.bulk=false; bar.remove(); } }

  /* ---- 2. Engineer's plan for today ---- */
  async function planCard(){
    if(S.canPPT||S.viewOnly||!S.myName){ const o=document.getElementById("p5-plan"); if(o) o.remove(); return; }
    if(Date.now()-P5.planAt>10*60000){ P5.planAt=Date.now(); try{ P5.plan=(await call("myPlan",{})).sites||[]; }catch(e){ P5.plan=P5.plan||[]; } }
    const host=document.querySelector("main"); if(!host||!P5.plan) return;
    let c=document.getElementById("p5-plan");
    if(!P5.plan.length){ if(c) c.remove(); return; }
    if(!c){ c=document.createElement("section"); c.id="p5-plan"; c.style.cssText="max-width:1200px;margin:10px auto;padding:12px 14px;background:#fff;border:2px solid #1976d2;border-radius:12px;box-sizing:border-box"; host.insertBefore(c,host.firstChild); }
    const L={late:"🔴 Late",risk:"🟠 Due soon"};
    c.innerHTML='<h3 style="margin:0 0 8px;font-size:17px">📋 My plan today – '+P5.plan.length+' site'+(P5.plan.length>1?'s':'')+' to finish</h3>'+P5.plan.slice(0,8).map(x=>'<div style="padding:8px 0;border-top:1px solid #e3e8ef"><a href="#site='+encodeURIComponent(x.code)+'" data-p5-open="'+esc(x.key.split(":")[1])+'"><b>'+esc(x.code)+'</b> '+esc(x.name)+'</a> '+(x.state&&L[x.state]?'<span style="background:'+(x.state==="late"?"#ffcdd2":"#ffe0b2")+';border-radius:10px;padding:1px 8px;font-size:12px;font-weight:600">'+L[x.state]+'</span>':'')+(x.target?' <span class="muted">target '+dshow(x.target)+'</span>':'')+
      '<div class="muted">'+(x.reshoots?'<b style="color:#c62828">'+x.reshoots+' re-shoot'+(x.reshoots>1?'s':'')+'</b> · ':'')+x.empty+' photo place'+(x.empty===1?'':'s')+' empty'+(x.emptyList.length?': '+esc(x.emptyList.slice(0,6).join(", "))+(x.empty>6?' …':''):'')+'</div></div>').join("")+(P5.plan.length>8?'<div class="muted">+ '+(P5.plan.length-8)+' more</div>':'');
    if(location.hash==="#plan"){ c.scrollIntoView({behavior:"smooth"}); history.replaceState(history.state,"",location.pathname); } }
  document.addEventListener("click",e=>{ const a=e.target.closest&&e.target.closest("[data-p5-open]"); if(!a) return; e.preventDefault(); const id=a.getAttribute("data-p5-open"); if(S.sites.some(x=>x.id===id)){ S.siteId=id; S.folderId=null; if(typeof setView==="function") setView("folders"); else renderAll(); window.scrollTo({top:0}); } });

  /* ---- 3. Example photo in the camera: an accepted photo of the same place from another site ---- */
  const EX={folder:null,url:""};
  setInterval(async()=>{ const pc=document.getElementById("pcam"); if(!pc||pc.hidden||typeof CAM==="undefined"||!CAM.folder||!CAM.site) return;
    const k=CAM.site.id+"|"+CAM.folder.name; let t=document.getElementById("p5-ex");
    if(EX.folder===k){ if(t) t.style.display=EX.url?"":"none"; return; } EX.folder=k; EX.url="";
    try{ const r=await call("samplePhoto",{siteId:CAM.site.id,folder:CAM.folder.name}); EX.url=r.sample&&r.sample.url||""; EX.code=r.sample&&r.sample.code||""; }catch(e){}
    if(!t){ t=document.createElement("button"); t.type="button"; t.id="p5-ex"; t.setAttribute("aria-label","Example photo");
      t.style.cssText="position:absolute;right:10px;top:64px;z-index:5;width:84px;height:84px;padding:0;border:2px solid #fff;border-radius:10px;overflow:hidden;background:#000;box-shadow:0 2px 10px #0008";
      t.onclick=()=>{ const v=document.createElement("div"); v.style.cssText="position:fixed;inset:0;z-index:2147483001;background:#000d;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:14px";
        v.innerHTML='<img src="'+esc(EX.url)+'" style="max-width:100%;max-height:78vh;border-radius:8px"><p style="color:#fff;font:15px system-ui;text-align:center">Example of “'+esc(CAM.folder.name)+'” from '+esc(EX.code)+' (accepted by the client).<br>Take your photo the same way.</p><button type="button" style="padding:12px 26px;border:0;border-radius:22px;font:600 16px system-ui">Close</button>';
        v.onclick=()=>v.remove(); document.body.appendChild(v); };
      pc.appendChild(t); }
    t.innerHTML=EX.url?'<img src="'+esc(EX.url)+'" alt="" style="width:100%;height:62px;object-fit:cover;display:block"><span style="display:block;color:#fff;font:600 11px system-ui;line-height:20px">Example</span>':""; t.style.display=EX.url?"":"none";
  },1200);

  /* ---- 4. Site history (audit trail) ---- */
  async function historyDlg(site){
    modal('<h3>🕘 Site history – '+esc(site.code)+'</h3><p class="muted">Every upload, deletion, change, PPT version, re-shoot, client e-mail and sign-off, newest first.</p><div id="p5-tl">Loading…</div><div class="btns" style="justify-content:flex-end"><button type="button" class="btn" id="m-cancel">Close</button></div>',()=>{});
    $("#m-cancel").onclick=closeModal;
    try{ const r=await call("siteTimeline",{siteId:site.id}), box=document.getElementById("p5-tl"); if(!box) return;
      let lastDay=""; box.innerHTML=r.events.length? '<div style="max-height:60vh;overflow:auto">'+r.events.map(e=>{ const d=new Date(e.at).toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short",year:"numeric"}); const h=d!==lastDay?'<div style="margin:10px 0 4px;font-weight:700;color:var(--accent,#0d47a1)">'+d+'</div>':""; lastDay=d;
        return h+'<div style="display:flex;gap:8px;padding:4px 0;border-bottom:1px solid var(--line,#eee)"><span>'+e.icon+'</span><span style="flex:1">'+esc(e.what)+(e.by?' <span class="muted">– '+esc(e.by)+'</span>':'')+'</span><span class="muted">'+new Date(e.at).toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit"})+'</span></div>'; }).join("")+'</div>' : '<p class="muted">Nothing recorded yet.</p>'; }
    catch(e){ const box=document.getElementById("p5-tl"); if(box) box.textContent="Could not load the history: "+errText(e); } }
  function historyBtn(){ const c=document.getElementById("crumbs"); if(!c||!S.siteId||S.view!=="folders") return; if(c.querySelector("[data-p5-hist]")) return;
    const site=S.sites.find(x=>x.id===S.siteId); if(!site||prjIs(site.id)) return;
    const b=document.createElement("button"); b.type="button"; b.className="btn"; b.setAttribute("data-p5-hist","1"); b.style.cssText="margin-left:10px"; b.textContent="🕘 History"; b.onclick=()=>historyDlg(site); c.appendChild(b); }

  /* ---- 5. Client portals: one no-login link per client with all their sites ---- */
  async function portalDlg(){
    modal('<h3>🌐 Client portals</h3><p>One link per client: they see all their sites – progress, the latest PPT / PDF and sign-off – without a login.</p><div id="p5-pl">Loading…</div><div class="btns" style="justify-content:flex-end"><button type="button" class="btn" id="m-cancel">Close</button><button type="button" class="btn pri" id="p5-new">+ New client link</button></div>',()=>{});
    $("#m-cancel").onclick=closeModal; $("#p5-new").onclick=()=>portalEdit(null);
    try{ const r=await post("/api/portal",{action:"list"}), box=document.getElementById("p5-pl"); if(!box) return;
      box.innerHTML=r.portals.length? r.portals.map(x=>'<div style="border:1px solid var(--line,#ddd);border-radius:8px;padding:8px;margin-bottom:8px;'+(x.active?'':'opacity:.55')+'"><b>'+esc(x.name)+'</b> <span class="muted">'+x.sites+' sites · by '+esc(x.created_by)+'</span><input readonly value="'+esc(x.url)+'" style="width:100%;margin:6px 0" onclick="this.select()">'+
        '<a class="btn" target="_blank" href="https://wa.me/?text='+encodeURIComponent("Site progress for "+x.name+": "+x.url)+'">🟢 WhatsApp</a> <a class="btn" href="mailto:?subject='+encodeURIComponent("Site progress – "+x.name)+'&body='+encodeURIComponent("Dear Sir/Madam,\n\nYou can follow all your sites here (no login needed):\n"+x.url+"\n\nThank you")+'">✉ E-mail</a> <button type="button" class="btn" data-p5-edit="'+esc(x.id)+'">✏ Sites</button> <button type="button" class="btn" data-p5-act="'+esc(x.id)+'" data-on="'+(x.active?0:1)+'">'+(x.active?'⏸ Switch off':'▶ Switch on')+'</button></div>').join("") : '<p class="muted">No client links yet.</p>';
      box.querySelectorAll("[data-p5-edit]").forEach(b=>b.onclick=()=>portalEdit(r.portals.find(x=>x.id===b.dataset.p5Edit)));
      box.querySelectorAll("[data-p5-act]").forEach(b=>b.onclick=async()=>{ try{ await post("/api/portal",{action:"active",id:b.dataset.p5Act,active:b.dataset.on==="1"}); portalDlg(); }catch(e){ toast(errText(e)); } }); }
    catch(e){ const box=document.getElementById("p5-pl"); if(box) box.textContent=errText(e); } }
  function portalEdit(pt){
    const have=new Set(pt?pt.site_ids:[]), sites=S.sites.filter(x=>!prjIs(x.id)).slice().sort((a,b)=>String(a.code).localeCompare(b.code));
    const states=[...new Set(sites.map(x=>x.state).filter(Boolean))].sort();
    modal('<h3>'+(pt?'Sites for '+esc(pt.name):'New client link')+'</h3><div class="fld"><label>Client name</label><input name="pn" value="'+esc(pt?pt.name:"")+'" required placeholder="e.g. IOCL Jharkhand"></div>'+
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0"><input id="p5-q" placeholder="Search" style="flex:1;min-width:140px"><select id="p5-st"><option value="">Tick a whole state…</option>'+states.map(x=>'<option>'+esc(x)+'</option>').join("")+'</select><button type="button" class="btn" id="p5-clr">Clear</button></div>'+
      '<div style="max-height:40vh;overflow:auto;border:1px solid var(--line,#ddd);border-radius:8px">'+sites.map(x=>'<label class="p5-row" data-t="'+esc((x.code+" "+x.name+" "+x.state).toLowerCase())+'" style="display:flex;gap:8px;padding:5px 8px;border-bottom:1px solid var(--line,#eee)"><input type="checkbox" class="p5-s" value="'+esc(x.id)+'" data-st="'+esc(x.state||"")+'"'+(have.has(x.id)?' checked':'')+'><b>'+esc(x.code)+'</b> '+esc(x.name)+' <span class="muted" style="margin-left:auto">'+esc(x.state||"")+'</span></label>').join("")+'</div>'+
      '<p id="p5-msg" class="muted"></p><div class="btns" style="justify-content:flex-end"><button type="button" class="btn" id="m-cancel">Back</button><button type="submit" class="btn pri">Save &amp; get link</button></div>',
      async fd=>{ const ids=[...document.querySelectorAll(".p5-s:checked")].map(c=>c.value), msg=document.getElementById("p5-msg");
        try{ const r=await post("/api/portal",{action:"save",id:pt?pt.id:undefined,name:String(fd.get("pn")||""),siteIds:ids}); try{ await navigator.clipboard.writeText(r.url); toast("✓ Saved · link copied"); }catch(e){ toast("✓ Saved"); } portalDlg(); }
        catch(e){ if(msg) msg.textContent="❌ "+errText(e); } });
    $("#m-cancel").onclick=portalDlg;
    $("#p5-q").oninput=e=>{ const q=e.target.value.toLowerCase().trim(); document.querySelectorAll(".p5-row").forEach(r=>r.style.display=!q||r.dataset.t.includes(q)?"":"none"); };
    $("#p5-st").onchange=e=>{ const v=e.target.value; if(v) document.querySelectorAll(".p5-s").forEach(c=>{ if(c.dataset.st===v) c.checked=true; }); e.target.value=""; };
    $("#p5-clr").onclick=()=>document.querySelectorAll(".p5-s").forEach(c=>c.checked=false); }

  try{ const ra=renderAll; renderAll=function(){ const r=ra.apply(this,arguments); try{ heroExtra(); historyBtn(); planCard(); }catch(e){} return r; }; }catch(e){}
})();
`;
s = s.replace(anchor, code + anchor);
fs.writeFileSync(p, s);
console.log('[plus5] applied');
