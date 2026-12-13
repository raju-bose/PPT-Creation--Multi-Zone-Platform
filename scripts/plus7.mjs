// Engineer start screen: "📦 My stock" and "🕒 My week" buttons; site folder view: "🤖 AI check" button.
// Inserted before `async function twoStepDlg(){`. Idempotent (marker __plus7).
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__plus7')) { console.log('[plus7] already applied'); process.exit(0); }
const anchor = 'async function twoStepDlg(){';
for (const a of [anchor, 'renderAll', 'function modal(']) if (!s.includes(a)) { console.log('[plus7] anchor missing: ' + a + '. Stopping the build.'); process.exit(1); }
const code = String.raw`/*__plus7*/
(function(){
  const post=b=>fetch("/api/plus7",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify(b)}).then(r=>r.json()).then(j=>{ if(!j.ok) throw new Error(j.error||"Server problem"); return j; });
  /* ---- spare parts ---- */
  function stockHtml(r){ return r.list.length? '<table style="width:100%"><tr><th align="left">Item</th><th>In hand</th><th>Used 30 days</th></tr>'+r.list.map(x=>'<tr><td>'+esc(x.item)+'</td><td align="center" style="'+(x.low?'color:#c62828;font-weight:700':'')+'">'+x.qty+(x.low?' ⚠':'')+'</td><td align="center">'+x.used30+'</td></tr>').join("")+'</table>' : '<p class="muted">Nothing recorded yet. Add what the store gave you below.</p>'; }
  async function stockDlg(){
    modal('<h3>📦 My stock</h3><p class="muted">Devices you carry. When you photograph a device label at a site, one is taken off automatically by its serial number. You get a phone alert when an item runs low.</p><div id="p7-sl">Loading…</div>'+
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px"><input id="p7-it" placeholder="Item, e.g. ATG Probe" style="flex:1;min-width:140px"><input id="p7-q" type="number" value="1" style="width:64px"></div>'+
      '<div class="btns" style="justify-content:flex-end"><button type="button" class="btn" id="m-cancel">Close</button><button type="button" class="btn" id="p7-out">− Gave back / used</button><button type="button" class="btn pri" id="p7-in">+ Received</button></div><p id="p7-m" class="muted"></p>',()=>{});
    $("#m-cancel").onclick=closeModal;
    const box=()=>document.getElementById("p7-sl"), mv=async sign=>{ const m=document.getElementById("p7-m");
      try{ const r=await post({action:"stockMove",mine:1,item:$("#p7-it").value,qty:sign*Math.abs(Number($("#p7-q").value)||1),reason:sign>0?"Received from store":"Given back / used"}); box().innerHTML=stockHtml(r); $("#p7-it").value=""; m.textContent="✓ Saved"; }
      catch(e){ m.textContent="❌ "+errText(e); } };
    $("#p7-in").onclick=()=>mv(1); $("#p7-out").onclick=()=>mv(-1);
    try{ const r=await post({action:"stock"}); if(box()) box().innerHTML=stockHtml(r); }catch(e){ if(box()) box().textContent=errText(e); } }
  /* ---- my week: check-ins, hours, km ---- */
  async function dayDlg(){
    modal('<h3>🕒 My last 7 days</h3><p class="muted">From your site check-ins and check-outs. Km is the straight-line distance between the places you checked in – useful for travel claims.</p><div id="p7-dl">Loading…</div><div class="btns" style="justify-content:flex-end"><button type="button" class="btn" id="m-cancel">Close</button></div>',()=>{});
    $("#m-cancel").onclick=closeModal;
    try{ const r=await post({action:"myDay",mine:1}), b=document.getElementById("p7-dl"); if(!b) return;
      b.innerHTML=r.days.length? '<table style="width:100%"><tr><th align="left">Day</th><th align="left">Sites</th><th>Hours</th><th>Km</th></tr>'+r.days.map(d=>'<tr><td>'+esc(d.date)+'</td><td>'+esc(d.sites.join(", "))+'</td><td align="center">'+d.hours+(d.open?' <span class="muted">(not checked out)</span>':'')+'</td><td align="center">'+d.km+'</td></tr>').join("")+'</table>' : '<p class="muted">No check-in in the last 7 days. Use “Check in” when you reach a site.</p>'; }
    catch(e){ const b=document.getElementById("p7-dl"); if(b) b.textContent=errText(e); } }
  function engButtons(){
    if(S.canPPT||S.viewOnly||!S.myName||S.siteId){ const o=document.getElementById("p7-eng"); if(o) o.remove(); return; }
    const host=document.querySelector("main"); if(!host||document.getElementById("p7-eng")) return;
    const c=document.createElement("div"); c.id="p7-eng"; c.style.cssText="max-width:1200px;margin:10px auto;display:flex;gap:8px;flex-wrap:wrap";
    c.innerHTML='<button type="button" class="btn" data-p7="stock">📦 My stock</button><button type="button" class="btn" data-p7="day">🕒 My week</button>';
    c.querySelector('[data-p7="stock"]').onclick=stockDlg; c.querySelector('[data-p7="day"]').onclick=dayDlg;
    const plan=document.getElementById("p5-plan"); if(plan&&plan.parentNode===host) plan.after(c); else host.insertBefore(c,host.firstChild);
    if(location.hash==="#stock"){ history.replaceState(history.state,"",location.pathname); stockDlg(); } }
  /* ---- AI check of a site before the PPT goes out ---- */
  async function aiDlg(site){
    modal('<h3>🤖 AI check – '+esc(site.code)+'</h3><p class="muted">AI reads every slide heading, photo caption and serial number and points out mistakes before the PPT goes to the client. It can be wrong – please look before you change anything.</p><div id="p7-ai">Checking… (about 10 seconds)</div><div class="btns" style="justify-content:flex-end"><button type="button" class="btn" id="m-cancel">Close</button></div>',()=>{});
    $("#m-cancel").onclick=closeModal;
    try{ const r=await post({action:"aiReview",siteId:site.id,scope:prjIs(site.id)?"prj":"nro"}), b=document.getElementById("p7-ai"); if(!b) return;
      b.innerHTML='<p>'+r.slides+' slides · '+(r.empty?'<b style="color:#c62828">'+r.empty+' empty</b>':'none empty')+'</p>'+(r.issues.length? r.issues.map(x=>'<div style="padding:6px 0;border-top:1px solid var(--line,#eee)">'+(x.level==="high"?"🔴":"🟡")+' <b>'+esc(x.slide)+'</b><br>'+esc(x.text)+'</div>').join("") : '<p style="color:#2e7d32;font-weight:700">✔ No problems found.</p>'); }
    catch(e){ const b=document.getElementById("p7-ai"); if(b) b.textContent="Could not check: "+errText(e); } }
  function aiBtn(){ const c=document.getElementById("crumbs"); if(!c||!S.siteId||S.view!=="folders"||S.viewOnly) return; if(c.querySelector("[data-p7-ai]")) return;
    const site=S.sites.find(x=>x.id===S.siteId); if(!site) return;
    const b=document.createElement("button"); b.type="button"; b.className="btn"; b.setAttribute("data-p7-ai","1"); b.style.cssText="margin-left:10px"; b.textContent="🤖 AI check"; b.onclick=()=>aiDlg(site); c.appendChild(b); }
  try{ const ra=renderAll; renderAll=function(){ const r=ra.apply(this,arguments); try{ engButtons(); aiBtn(); }catch(e){} return r; }; }catch(e){}
})();
`;
s = s.replace(anchor, code + anchor);
fs.writeFileSync(p, s);
console.log('[plus7] applied');
