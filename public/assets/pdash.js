/* Platform dashboard: shown at the top of every platform page.
   Site counts (completed / pending / blocked), photos and progress, engineers, charts.
   Filters: zone and project type. <script src="/assets/pdash.js" data-kind="NRO|PRJ|all" data-site-link="/platform.html"> */
(function(){
if(window.__pdash) return; window.__pdash=1;
const me=document.currentScript||document.querySelector('script[src*="pdash.js"]');
const PAGE=location.pathname.replace(/\/+$/,'')||'/';
const DEF_KIND=(me&&me.dataset.kind)||'all', LINK=(me&&me.dataset.siteLink)||'/platform.html';
const LS='pdash:'+PAGE;
const st=Object.assign({open:true,zone:'',kind:DEF_KIND,show:''},JSON.parse(localStorage.getItem(LS)||'{}'));
if(!st.zone){ try{ st.zone=localStorage.getItem('sph-region')||'all'; }catch(e){ st.zone='all'; } }
const save=()=>{ try{ localStorage.setItem(LS,JSON.stringify({open:st.open,zone:st.zone,kind:st.kind})); }catch(e){} };
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ago=t=>{ if(!t) return '—'; const m=Math.round((Date.now()-t)/60000); return m<60? m+' min ago' : m<1440? Math.round(m/60)+' h ago' : Math.round(m/1440)+' days ago'; };
const hm=t=>t? new Date(t).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'}) : '—';
const ZL={all:'All zones',north:'North Zone',east:'East Zone',south:'South Zone',west:'West Zone'};
const css=`#pdash{font:14px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1d2433;margin:10px auto 14px;max-width:1200px;padding:0 10px;box-sizing:border-box}
#pdash *{box-sizing:border-box}#pdash .pd-card{background:#fff;border:1px solid #d6dde6;border-radius:12px;box-shadow:0 1px 3px rgba(0,0,0,.06);overflow:hidden}
#pdash .pd-head{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 12px;background:linear-gradient(90deg,#0d47a1,#1976d2);color:#fff}
#pdash .pd-head b{font-size:16px;margin-right:auto}#pdash select,#pdash .pd-btn{font:inherit;border-radius:8px;border:1px solid #90caf9;padding:4px 8px;background:#fff;color:#0d47a1;cursor:pointer}
#pdash .pd-body{padding:12px}#pdash .pd-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px}
#pdash .pd-t{border-radius:10px;padding:10px;cursor:pointer;border:2px solid transparent;text-align:left;background:#f5f7fa;font:inherit;color:inherit}
#pdash .pd-t.on{border-color:#0d47a1}#pdash .pd-t .n{font-size:24px;font-weight:700;display:block}#pdash .pd-t .l{font-size:12px;color:#455a64}
#pdash .c-total{background:#e3f2fd}#pdash .c-completed{background:#e8f5e9}#pdash .c-pending{background:#fff8e1}#pdash .c-blocked{background:#ffebee}#pdash .c-ppt{background:#ede7f6}#pdash .c-ph{background:#e0f7fa}
#pdash .pd-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px;margin-top:12px}
#pdash .pd-box{border:1px solid #e3e8ef;border-radius:10px;padding:10px}#pdash .pd-box h4{margin:0 0 8px;font-size:14px;color:#0d47a1}
#pdash table{width:100%;border-collapse:collapse;font-size:13px}#pdash td,#pdash th{padding:4px 6px;border-bottom:1px solid #eef1f5;text-align:left;vertical-align:top}
#pdash .bar{height:8px;background:#eceff1;border-radius:4px;overflow:hidden;min-width:60px}#pdash .bar i{display:block;height:100%;background:#43a047}
#pdash .chip{display:inline-block;background:#e8f5e9;color:#1b5e20;border-radius:12px;padding:2px 9px;margin:2px;font-size:12px}
#pdash .pill{border-radius:10px;padding:1px 7px;font-size:11px;font-weight:600}#pdash .s-completed{background:#c8e6c9;color:#1b5e20}#pdash .s-pending{background:#ffecb3;color:#7a5c00}#pdash .s-blocked{background:#ffcdd2;color:#b71c1c}
#pdash a{color:#1565c0;text-decoration:none}#pdash .muted{color:#78909c;font-size:12px}#pdash canvas{max-height:220px}
@media (prefers-color-scheme:dark){html.mode-dark #pdash .pd-card{background:#1e252e;color:#e6edf3;border-color:#34404d}}`;
const sty=document.createElement('style'); sty.textContent=css; document.head.appendChild(sty);
const root=document.createElement('section'); root.id='pdash'; root.setAttribute('aria-label','Dashboard');
const CK='pdash:data:'+PAGE; let data=null, charts=[], busy=false;
try{ const c=JSON.parse(sessionStorage.getItem(CK)||'null'); if(c&&c.filter&&c.filter.zone===st.zone&&c.filter.kind===st.kind) data=c; }catch(e){}
function mount(){ if(document.getElementById('pdash')) return; const m=document.querySelector('main'); if(m&&m.parentNode) m.parentNode.insertBefore(root,m.nextSibling); else document.body.insertBefore(root,document.body.firstChild); render(); const go=()=>{ if(st.open) load(); }; const idle=()=> window.requestIdleCallback? requestIdleCallback(go,{timeout:6000}) : setTimeout(go,2500); if(document.readyState==='complete') setTimeout(idle,1500); else addEventListener('load',()=>setTimeout(idle,1500),{once:true}); }
async function load(){ if(busy) return; busy=true;
  try{ const r=await fetch('/api/dash',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({zone:st.zone,kind:st.kind})});
    if(r.status===401){ root.style.display='none'; busy=false; setTimeout(load,15000); return; }
    const j=await r.json(); if(!j.ok||!j.tiles) throw new Error(j.error||'Failed'); data=j; root.style.display=''; try{ if(!localStorage.getItem('pdash:userset')&&j.role==='uploader'&&st.open){ st.open=false; lastSig=''; } }catch(e){} try{ sessionStorage.setItem(CK,JSON.stringify(j)); }catch(e){} }
  catch(e){ data={error:e.message}; }
  busy=false; const sig=JSON.stringify(data&&data.tiles)+JSON.stringify(data&&data.photos)+(data&&data.error||''); if(sig!==lastSig||!root.innerHTML){ lastSig=sig; render(); } }
let lastSig='';
function loadChart(){ return window.Chart? Promise.resolve() : new Promise((ok,no)=>{ const s=document.createElement('script'); s.src='/assets/vendor/chart-4.4.1.umd.js'; s.onload=ok; s.onerror=no; document.head.appendChild(s); }); }
function head(){
  const zones=['all'].concat((data&&data.zones)||[]), kinds=['all'].concat(((data&&data.kinds)||[]));
  if(!kinds.includes('PRJ')&&kinds.some(k=>k!=='NRO'&&k!=='all')) kinds.push('PRJ');
  const kl=k=>k==='all'?'All project types':k==='PRJ'?'All Projects (non-NRO)':k;
  return '<div class="pd-head"><b>📊 Dashboard</b>'+
   '<select data-pd="zone" aria-label="Zone">'+zones.map(z=>'<option value="'+esc(z)+'"'+(z===st.zone?' selected':'')+'>'+esc(ZL[z]||z)+'</option>').join('')+'</select>'+
   '<select data-pd="kind" aria-label="Project type">'+kinds.map(k=>'<option value="'+esc(k)+'"'+(k===st.kind?' selected':'')+'>'+esc(kl(k))+'</option>').join('')+'</select>'+
   (('PushManager' in window&&'serviceWorker' in navigator)?'<button class="pd-btn" data-pd="push" title="Phone alerts">'+(localStorage.getItem('pd_push')==='1'?'🔔 Alerts on':'🔕 Phone alerts')+'</button>':'')+'<button class="pd-btn" data-pd="refresh" title="Refresh">⟳</button><button class="pd-btn" data-pd="toggle">'+(st.open?'▲ Hide':'▼ Show')+'</button></div>'; }
function render(){
  charts.forEach(c=>{ try{ c.destroy(); }catch(e){} }); charts=[];
  if(!st.open){ root.innerHTML='<div class="pd-card">'+head()+'</div>'; return; }
  if(!data){ root.innerHTML='<div class="pd-card">'+head()+'<div class="pd-body muted">Loading dashboard…</div></div>'; return; }
  if(data.error){ root.innerHTML='<div class="pd-card">'+head()+'<div class="pd-body">Could not load the dashboard: '+esc(data.error)+'</div></div>'; return; }
  const t=data.tiles, p=data.photos, e=data.engineers;
  const tile=(k,cls,n,l)=>'<button class="pd-t '+cls+(st.show===k?' on':'')+'" data-pd-show="'+k+'"><span class="n">'+n+'</span><span class="l">'+l+'</span></button>';
  let h='<div class="pd-card">'+head()+'<div class="pd-body"><div class="pd-tiles">'+
    tile('all','c-total',t.total,'Total sites')+tile('completed','c-completed',t.completed,'✅ Completed')+tile('pending','c-pending',t.pending,'⏳ Pending')+tile('blocked','c-blocked',t.blocked,'⛔ Blocked')+
    tile('ppt','c-ppt',t.pptDone,'📑 PPT made')+tile('photos','c-ph',p.today+' / '+p.week,'📷 Photos today / 7 days')+'</div>';
  if(st.show){ const list=data.progress.filter(s=>st.show==='all'||s.status===st.show||(st.show==='ppt'&&s.ppt)||(st.show==='photos'&&s.last>Date.now()-7*864e5));
    h+='<div class="pd-box" style="margin-top:10px"><h4>'+esc({all:'All sites',completed:'Completed sites',pending:'Pending sites',blocked:'Blocked sites (re-shoot open or 6-month folder validity over)',ppt:'Sites with PPT',photos:'Sites with photos in the last 7 days'}[st.show])+' ('+list.length+')</h4>'+
      (list.some(x=>x.ppt)? '<div style="margin:0 0 6px;display:flex;gap:6px;flex-wrap:wrap;align-items:center"><button class="pd-btn" data-pd="selall">☑ Select all with PPT</button><button class="pd-btn" data-pd="zip" style="background:#2e7d32;color:#fff;border-color:#2e7d32">⬇ Download PPTs (zip)</button><span class="muted" id="pd-zipmsg"></span></div>' : '')+
      siteTable(list.slice(0,100),false,true)+'</div>'; }
  h+='<div class="pd-grid">'+
   '<div class="pd-box"><h4>📷 Photos uploaded – last 14 days</h4><canvas id="pd-c1"></canvas><div class="muted">Total photos: '+p.total+'</div></div>'+
   '<div class="pd-box"><h4>📈 Progress by site</h4>'+siteTable(data.progress.slice(0,8),true)+'</div>'+
   '<div class="pd-box"><h4>👷 Engineers today</h4>'+(e.activeToday.length? e.activeToday.map(n=>'<span class="chip">'+esc(n)+'</span>').join('') : '<span class="muted">Nobody has uploaded or checked in today yet.</span>')+
     (e.live.length? '<div style="margin-top:8px"><b>Live work:</b> '+e.live.map(l=>'<span class="chip" style="background:'+(l.status==='green'?'#c8e6c9':'#fff9c4')+'">'+(l.status==='green'?'🟢':'🟡')+' '+esc(l.code+' '+l.name)+(l.by?' · '+esc(l.by):'')+'</span>').join('')+'</div>' : '')+
     (e.checkins.length? '<table style="margin-top:8px"><tr><th>Engineer</th><th>Site</th><th>In</th><th>Out</th></tr>'+e.checkins.slice(0,10).map(c=>'<tr><td>'+esc(c.name)+'</td><td>'+esc(c.site)+'</td><td>'+hm(c.in)+'</td><td>'+(c.out?hm(c.out):'on site')+'</td></tr>').join('')+'</table>' : '')+'</div>'+
   '<div class="pd-box"><h4>🏆 Engineers – photos this week</h4><canvas id="pd-c2"></canvas></div>'+
   '<div class="pd-box"><h4>🗺 By zone</h4><canvas id="pd-c3"></canvas></div>'+
   '<div class="pd-box"><h4>🧩 By project type</h4><canvas id="pd-c4"></canvas></div>'+
   '<div class="pd-box"><h4>📅 Photos per week</h4><canvas id="pd-c5"></canvas></div>'+
   '<div class="pd-box" style="grid-column:1/-1"><h4>🗺 Site map <span class="muted">('+(data.map||[]).length+' sites with a location · 🟢 completed 🟡 in progress 🔴 blocked)</span></h4><div id="pd-map" style="height:380px;border-radius:8px;background:#eef2f5"></div></div>'+
   '<div class="pd-box"><h4>⏰ Open the longest <span class="muted">(alert to engineers after '+((data.aging||{}).warn||7)+' days, managers after '+((data.aging||{}).esc||14)+')</span></h4>'+agingTable(((data.aging||{}).list)||[])+'</div>'+
   '<div class="pd-box"><h4>📍 Photos taken far from the site</h4>'+farTable(data.far||[])+'</div>'+
   '<div class="pd-box" style="grid-column:1/-1"><h4>🎯 Target dates – planned vs actual</h4>'+targetBox(data.targets)+'</div>'+
   '<div class="pd-box" style="grid-column:1/-1"><h4>✉ Clearance mails <span class="muted">(due 7 days after the first photo · overdue ones send a daily phone alert)</span></h4>'+clrTable(data.clearance||[])+'</div>'+
   '<div class="pd-box" style="grid-column:1/-1"><h4>🏅 Engineer scorecard <span class="muted">(last 30 days)</span></h4>'+scoreTable(data.scorecard||[])+'</div>'+
   (data.role==='ppt'||data.role==='viewer'?'<div class="pd-box" style="grid-column:1/-1"><h4>🧰 Stock, billing, attendance &amp; client rating</h4><div id="p7-box" class="muted">Loading…</div></div>':'')+
   '<div class="pd-box"><h4>📊 Weekly report</h4><p class="muted" style="margin:0 0 8px">Excel with Zones, Open sites (oldest first) and Engineers. It is also emailed to the coordinators every Monday morning.</p><button class="pd-btn" data-pd="weekly" style="background:#2e7d32;color:#fff;border-color:#2e7d32">⬇ Download this week’s Excel</button> <span class="muted" id="pd-wkmsg"></span>'+
     '<h4 style="margin-top:12px">📅 Monthly report</h4><p class="muted" style="margin:0 0 8px">Last month: sites done vs target, average days per site, re-shoot rate, best and worst zones. Emailed to management on the 1st of every month.</p><button class="pd-btn" data-pd="monthly" style="background:#2e7d32;color:#fff;border-color:#2e7d32">⬇ Last month’s report</button>'+(data.role==='ppt'?' <button class="pd-btn" data-pd="monthlysend">📧 Email it now</button>':'')+' <div class="muted" id="pd-momsg"></div></div></div>'+
   '<div class="muted" style="margin-top:6px">Updated '+ago(data.at)+' · Completed = all photo folders filled and PPT made · Blocked = re-shoot open or folder validity (6 months from DPR start) over – admin can unblock or extend</div></div></div>';
  root.innerHTML=h; drawCharts(); drawMap(); p7Box(); }
const dd=t=>t? new Date(t+19800000).toISOString().slice(0,10) : '';
const dshow=t=>t? new Date(t).toLocaleDateString('en-IN',{day:'numeric',month:'short'}) : '—';
function targetBox(T){
  if(!T) return '<div class="muted">Loading…</div>';
  const c=T.count, can=data.role==='ppt', SL={late:'🔴 Late',risk:'🟠 At risk',ok:'🟢 On track',done:'✅ Done'}, SC={late:'#ffcdd2',risk:'#ffe0b2',ok:'#c8e6c9',done:'#e0e0e0'};
  let h='<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">'+[['late',c.late],['risk',c.risk],['ok',c.ok],['done',c.done]].map(([k,n])=>'<span class="pill" style="background:'+SC[k]+';font-size:13px;padding:3px 10px">'+SL[k]+': '+n+'</span>').join('')+
    '<span class="pill" style="background:#eceff1;font-size:13px;padding:3px 10px">No target: '+c.noTarget+'</span>'+(c.done?'<span class="muted" style="align-self:center">'+c.onTime+' of '+c.done+' finished on time</span>':'')+'</div>';
  h+=T.list.length? '<div style="max-height:320px;overflow:auto"><table><tr><th>Site</th><th>Zone</th><th>Target</th><th>Progress</th><th>Status</th></tr>'+T.list.map(t=>'<tr><td><a href="'+esc(LINK)+'#site='+encodeURIComponent(t.code)+'">'+esc(t.code)+'</a> '+esc(t.name)+'</td><td>'+esc(t.zone)+'</td><td>'+(can&&!t.done?'<input type="date" data-pdt="'+esc(t.key)+'" value="'+dd(t.target)+'" style="font:inherit">':dshow(t.target))+'</td><td>'+t.pct+'%</td><td><span class="pill" style="background:'+SC[t.state]+'">'+SL[t.state]+'</span></td></tr>').join('')+'</table></div>' : '<div class="muted">No target dates set yet.</div>';
  if(can&&T.noTarget.length) h+='<details style="margin-top:8px"><summary><b>Set a target for open sites without one ('+T.noTarget.length+')</b></summary><div style="margin:6px 0;display:flex;gap:6px;flex-wrap:wrap;align-items:center"><button class="pd-btn" data-pd="tgall">☑ Select all</button><input type="date" id="pd-tgdate" style="font:inherit"><button class="pd-btn" data-pd="tgset" style="background:#0d47a1;color:#fff">Set target</button><span class="muted" id="pd-tgmsg"></span></div><div style="max-height:260px;overflow:auto"><table>'+T.noTarget.map(s=>'<tr><td><input type="checkbox" class="pd-tg" value="'+esc(s.key)+'" aria-label="'+esc(s.code)+'"></td><td>'+esc(s.code)+' '+esc(s.name)+'</td><td>'+esc(s.zone)+'</td><td>'+s.pct+'%</td></tr>').join('')+'</table></div></details>';
  return h; }
async function setTarget(keys,date,msg){
  try{ const r=await fetch('/api/dash',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action:'setTarget',keys,date})}); const j=await r.json(); if(!j.ok) throw new Error(j.error||'Failed');
    if(msg) msg.textContent='✅ Saved'; lastSig=''; load(); }catch(e){ if(msg) msg.textContent='❌ '+e.message; else alert(e.message); } }
function clrTable(list){
  if(!list.length) return '<div class="muted">No clearance mail pending. 👍</div>';
  const late=list.filter(x=>x.overdue).length;
  return '<div style="margin-bottom:6px"><span class="pill s-blocked" style="font-size:13px;padding:3px 10px">🔴 Overdue: '+late+'</span> <span class="pill s-pending" style="font-size:13px;padding:3px 10px">⏳ Pending: '+(list.length-late)+'</span></div><div style="max-height:320px;overflow:auto"><table><tr><th>Site</th><th>Zone</th><th>Still to send</th><th>Sent</th><th>Due</th><th>Engineers</th></tr>'+
    list.map(x=>'<tr><td><a href="'+esc(LINK)+'#site='+encodeURIComponent(x.code)+'">'+esc(x.code)+'</a> '+esc(x.name)+'</td><td>'+esc(x.zone)+'</td><td><b>'+esc(x.pending.join(', '))+'</b></td><td class="muted">'+esc(x.sent.join(', ')||'—')+'</td><td style="'+(x.overdue?'color:#c62828;font-weight:700':'')+'">'+dshow(x.due)+(x.overdue?' · overdue':'')+'</td><td class="muted">'+esc(x.engineers||'')+'</td></tr>').join('')+'</table></div>'; }
function scoreTable(list){
  if(!list.length) return '<div class="muted">No engineer activity in the last 30 days.</div>';
  const bad=(v,lim)=>v>lim?' style="color:#c62828;font-weight:700"':'';
  return '<div style="max-height:360px;overflow:auto"><table><tr><th>Engineer</th><th>Sites done</th><th>Avg days / site</th><th>Open sites</th><th>Photos</th><th>Re-shoots</th><th>Far photos</th></tr>'+list.map(e=>'<tr><td><b>'+esc(e.name)+'</b></td><td>'+e.done+'</td><td>'+(e.avgDays==null?'—':e.avgDays)+'</td><td>'+e.open+'</td><td>'+e.photos+' <span class="muted">('+e.sites+' sites)</span></td><td'+bad(e.reshootPct,5)+'>'+e.reshoots+(e.photos?' <span class="muted">('+e.reshootPct+'%)</span>':'')+'</td><td'+bad(e.far,0)+'>'+e.far+'</td></tr>').join('')+'</table></div><div class="muted">Sites done = PPT made in the last 30 days. Re-shoots and far photos (over 500 m) count photos the engineer uploaded.</div>'; }
function agingTable(list){
  if(!list.length) return '<div class="muted">No site has been open that long. 👍</div>';
  return '<table><tr><th>Site</th><th>Days open</th><th>Progress</th><th>Last photo</th></tr>'+list.slice(0,15).map(s=>'<tr><td><a href="'+esc(LINK)+'#site='+encodeURIComponent(s.code)+'">'+esc(s.code)+'</a> '+esc(s.name)+'</td><td><b style="color:'+(s.age>=((data.aging||{}).esc||14)?'#c62828':'#ef6c00')+'">'+s.age+'</b></td><td>'+s.pct+'%</td><td class="muted">'+ago(s.last)+'</td></tr>').join('')+'</table>'; }
function farTable(list){
  if(!list.length) return '<div class="muted">No photo was taken far from its site. (Checked for photos taken with the app camera.)</div>';
  const km=d=>d>=1000?(d/1000).toFixed(1)+' km':d+' m';
  return '<table><tr><th>Site</th><th>Photo</th><th>Distance</th><th>By</th></tr>'+list.slice(0,15).map(f=>'<tr><td><a href="'+esc(LINK)+'#site='+encodeURIComponent(f.code)+'">'+esc(f.code)+'</a></td><td>'+esc(f.file)+'</td><td><b style="color:#c62828">'+km(f.dist)+'</b></td><td class="muted">'+esc(f.by||'')+'</td></tr>').join('')+'</table>'; }
let lmap=null;
function loadLeaflet(){ if(window.L&&window.L.map) return Promise.resolve();
  return new Promise((ok,no)=>{ const c=document.createElement('link'); c.rel='stylesheet'; c.href='https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(c);
    const sc=document.createElement('script'); sc.src='https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js'; sc.onload=ok; sc.onerror=()=>no(new Error('map')); document.head.appendChild(sc); }); }
function drawMap(){
  const el=document.getElementById('pd-map'); if(!el) return; const pts=(data&&data.map)||[];
  if(!pts.length){ el.innerHTML='<div class="muted" style="padding:14px">No site has a latitude / longitude yet.</div>'; el.style.height='auto'; return; }
  const go=()=>loadLeaflet().then(()=>{ if(!document.body.contains(el)) return; try{ if(lmap){ lmap.remove(); lmap=null; } }catch(e){}
    const L=window.L; lmap=L.map(el,{scrollWheelZoom:false}); L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:18,attribution:'© OpenStreetMap'}).addTo(lmap);
    const col={completed:'#2e7d32',pending:'#f9a825',blocked:'#c62828'}, b=[];
    pts.forEach(p=>{ b.push([p.lat,p.lng]); L.circleMarker([p.lat,p.lng],{radius:7,color:'#fff',weight:1.5,fillColor:col[p.status]||'#777',fillOpacity:.95}).addTo(lmap)
      .bindPopup('<b>'+esc(p.code)+'</b> '+esc(p.name)+'<br>'+p.pct+'% photos'+(p.status!=='completed'?' · open '+p.age+' days':'')+'<br><a href="'+esc(LINK)+'#site='+encodeURIComponent(p.code)+'">Open site →</a>'); });
    lmap.fitBounds(b,{padding:[20,20],maxZoom:12}); }).catch(()=>{ el.innerHTML='<div class="muted" style="padding:14px">Could not load the map.</div>'; });
  if('IntersectionObserver' in window){ const io=new IntersectionObserver(es=>{ if(es.some(e=>e.isIntersecting)){ io.disconnect(); go(); } }); io.observe(el); } else go(); }
const p7=async(action,p)=>{ const r=await fetch('/api/plus7',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action,...(p||{})})}); const j=await r.json(); if(!j.ok) throw new Error(j.error||'Failed'); return j; };
const p7dl=(b64,name)=>{ const bin=atob(b64),u=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i); const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([u],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})); a.download=name; document.body.appendChild(a); a.click(); a.remove(); };
let p7c=null;
async function p7Box(){ const el=root.querySelector('#p7-box'); if(!el) return;
  try{ if(!p7c||Date.now()-p7c.t>120000){ const [st,dy,fb,bk]=await Promise.all([p7('stock'),p7('myDay'),p7('feedback'),p7('backupState')]); p7c={t:Date.now(),st,dy,fb,bk}; } }catch(e){ el.textContent='❌ '+e.message; return; }
  const {st,dy,fb,bk}=p7c, low=st.list.filter(x=>x.low), mon=new Date(Date.now()+19800000).toISOString().slice(0,7), star=n=>'★'.repeat(Math.round(n))+'☆'.repeat(5-Math.round(n));
  const today=new Date(Date.now()+19800000).toISOString().slice(0,10), td=dy.days.filter(d=>d.date===today);
  el.classList.remove('muted');
  el.innerHTML='<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px"><input type="month" id="p7-mon" value="'+mon+'" style="font:inherit"><button class="pd-btn" data-pd="p7bill" style="background:#2e7d32;color:#fff;border-color:#2e7d32">🧾 Billing sheet</button><button class="pd-btn" data-pd="p7att">🕒 Attendance &amp; travel</button><button class="pd-btn" data-pd="p7stockx">📦 Stock Excel</button>'+(data.role==='ppt'?'<button class="pd-btn" data-pd="p7bk" title="'+(bk.ready?'Weekly on Sunday':'Needs a Google service account')+'">☁ Drive backup'+(bk.ready?'':' (not connected)')+'</button>':'')+'<span class="muted" id="p7-msg"></span></div>'+
   '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px">'+
   '<div><b>📦 Low spare parts ('+low.length+')</b>'+(low.length?'<table><tr><th>Engineer</th><th>Item</th><th>In hand</th></tr>'+low.slice(0,20).map(x=>'<tr><td>'+esc(x.name)+'</td><td>'+esc(x.item)+'</td><td style="color:#c62828;font-weight:700">'+x.qty+'</td></tr>').join('')+'</table>':'<div class="muted">'+(st.list.length?'Nobody is low. 👍':'No stock recorded yet. Engineers add it from “📦 My stock” on their start screen.')+'</div>')+
   (data.role==='ppt'?'<details style="margin-top:6px"><summary>Give stock to an engineer</summary><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"><input id="p7-n" placeholder="Engineer" style="font:inherit;width:120px"><input id="p7-i" placeholder="Item, e.g. ATG Probe" style="font:inherit;width:150px"><input id="p7-q" type="number" value="1" style="font:inherit;width:60px"><button class="pd-btn" data-pd="p7give">Add</button></div></details>':'')+'</div>'+
   '<div><b>🕒 Engineers on site today ('+td.length+')</b>'+(td.length?'<table><tr><th>Engineer</th><th>Sites</th><th>Hours</th><th>Km</th></tr>'+td.map(d=>'<tr><td>'+esc(d.name)+'</td><td>'+esc(d.sites.join(', '))+'</td><td>'+d.hours+(d.open?' <span class="muted">(on site)</span>':'')+'</td><td>'+d.km+'</td></tr>').join('')+'</table>':'<div class="muted">No check-in today yet.</div>')+'</div>'+
   '<div><b>⭐ Client rating</b> '+(fb.count?'<span style="color:#f9a825">'+star(fb.avg)+'</span> '+fb.avg+' from '+fb.count+' client'+(fb.count>1?'s':'')+
     '<table><tr><th>Zone</th><th>Avg</th><th>Ratings</th></tr>'+fb.zones.map(z=>'<tr><td>'+esc(z.k)+'</td><td'+(z.avg<3.5?' style="color:#c62828;font-weight:700"':'')+'>'+z.avg+'</td><td>'+z.n+'</td></tr>').join('')+'</table>'+
     (fb.engineers.length?'<details><summary>By engineer</summary><table>'+fb.engineers.map(z=>'<tr><td>'+esc(z.k)+'</td><td>'+z.avg+'</td><td>'+z.n+'</td></tr>').join('')+'</table></details>':'')+
     fb.recent.filter(r=>r.comment).slice(0,4).map(r=>'<div class="muted">'+esc(r.code)+' '+'★'.repeat(r.stars)+': “'+esc(r.comment)+'”</div>').join('')
    :'<div class="muted">No rating yet. Clients are asked for stars after they approve on the sign-off page.</div>')+'</div></div>'; }
async function p7Act(k,b){ const msg=root.querySelector('#p7-msg'), mon=(root.querySelector('#p7-mon')||{}).value; b.disabled=true; if(msg) msg.textContent='Working…';
  try{ if(k==='p7bill'){ const j=await p7('billing',{month:mon}); p7dl(j.file,'Billing_'+j.key+'.xlsx'); msg.textContent='✅ '+j.count+' signed-off site'+(j.count===1?'':'s')+' in '+j.label; }
    else if(k==='p7att'){ const j=await p7('attendanceXlsx',{month:mon}); p7dl(j.file,'Attendance_'+j.key+'.xlsx'); msg.textContent='✅ '+j.label; }
    else if(k==='p7stockx'){ const j=await p7('stockXlsx'); p7dl(j.file,'Stock_'+new Date().toISOString().slice(0,10)+'.xlsx'); msg.textContent='✅'; }
    else if(k==='p7bk'){ if(!confirm('Copy this week’s PPTs and the site list to Google Drive now?')){ msg.textContent=''; } else { const j=await p7('backupNow'); msg.textContent=j.skipped?'⚠ '+j.skipped:'✅ '+j.files+' files copied'; } }
    else if(k==='p7give'){ await p7('stockMove',{name:root.querySelector('#p7-n').value,item:root.querySelector('#p7-i').value,qty:root.querySelector('#p7-q').value,reason:'Given by PPT team'}); p7c=null; await p7Box(); return; } }
  catch(e){ if(msg) msg.textContent='❌ '+e.message; }
  b.disabled=false; }
async function monthly(btn,send){
  const msg=root.querySelector('#pd-momsg'); if(send&&!confirm('Email last month’s report to management and the coordinators now?')) return; btn.disabled=true; if(msg) msg.textContent=send?'Sending…':'Making the Excel…';
  try{ const r=await fetch('/api/pending',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action:send?'monthlyNow':'monthlyXlsx'})});
    const j=await r.json(); if(!j.ok) throw new Error(j.error||'Failed');
    if(send){ if(msg) msg.textContent='✅ Sent to '+j.sent.length+' people'; }
    else{ const bin=atob(j.file), u=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i);
      const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([u],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})); a.download='Monthly_report_'+j.label.replace(/\s+/g,'_')+'.xlsx'; document.body.appendChild(a); a.click(); a.remove();
      if(msg) msg.innerHTML='<b>'+esc(j.label)+'</b><br>'+j.lines.map(esc).join('<br>'); } }
  catch(e){ if(msg) msg.textContent='❌ '+e.message; }
  btn.disabled=false; }
async function weekly(btn){
  const msg=root.querySelector('#pd-wkmsg'); btn.disabled=true; if(msg) msg.textContent='Making the Excel…';
  try{ const r=await fetch('/api/pending',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action:'weeklyXlsx',zone:st.zone})});
    const j=await r.json(); if(!j.ok) throw new Error(j.error||'Failed');
    const bin=atob(j.file), u=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i);
    const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([u],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})); a.download='Weekly_report_'+new Date().toISOString().slice(0,10)+'.xlsx'; document.body.appendChild(a); a.click(); a.remove();
    if(msg) msg.textContent='✅ '+j.summary; }catch(e){ if(msg) msg.textContent='❌ '+e.message; }
  btn.disabled=false; }
function ubCell(s){
  if(s.status!=='blocked') return '';
  if(s.why==='reshoot') return '<div class="muted" style="font-size:11px">Re-shoot open</div>';
  const ask=s.ask?'<div class="muted" style="font-size:11px">🔓 Asked by '+esc(s.ask.by)+': '+esc(s.ask.reason)+'</div>':'';
  if(data&&data.role==='ppt') return '<div class="muted" style="font-size:11px">No photo for 15+ days</div>'+ask+'<button class="pd-btn" data-pd="unblock" data-key="'+esc(s.key)+'" data-code="'+esc(s.code)+'" style="font-size:12px;padding:2px 8px;margin-top:3px">🔓 Unblock</button>';
  return '<div class="muted" style="font-size:11px">No photo for 15+ days</div>'+(s.ask?ask:'<button class="pd-btn" data-pd="unblockask" data-key="'+esc(s.key)+'" data-code="'+esc(s.code)+'" style="font-size:12px;padding:2px 8px;margin-top:3px">Ask admin to unblock</button>'); }
async function unblockAct(b){ const ask=b.dataset.pd==='unblockask'; let reason='';
  if(ask){ reason=prompt('Why does '+b.dataset.code+' need more time? Its 6-month folder validity is over. (e.g. waiting for material, site closed)'); if(reason==null) return; }
  else if(!confirm('Unblock '+b.dataset.code+'? The folder will be valid for 6 more months from today.')) return;
  b.disabled=true;
  try{ const r=await fetch('/api/dash',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action:ask?'unblockAsk':'unblock',key:b.dataset.key,code:b.dataset.code,reason})}); const j=await r.json(); if(!j.ok) throw new Error(j.error||'Failed');
    b.textContent=ask?'✅ Sent to admin':'✅ Unblocked'; lastSig=''; setTimeout(load,800); }
  catch(e){ alert(e.message); b.disabled=false; } }
function siteTable(list,short,pick){
  if(!list.length) return '<div class="muted">No sites.</div>';
  return '<table><tr>'+(pick?'<th></th>':'')+'<th>Site</th>'+(short?'':'<th>Type</th><th>Zone</th>')+'<th>Progress</th><th>Status</th>'+(short?'':'<th>Last photo</th>')+'</tr>'+list.map(s=>
   '<tr>'+(pick?'<td>'+(s.ppt?'<input type="checkbox" class="pd-pick" value="'+esc(s.key)+'" data-code="'+esc(s.code)+'" aria-label="Select '+esc(s.code)+'">':'')+'</td>':'')+'<td><a href="'+esc(LINK)+'#site='+encodeURIComponent(s.code)+'">'+esc(s.code)+'</a> '+esc(s.name)+'</td>'+(short?'':'<td>'+esc(s.kind)+'</td><td>'+esc(s.zone)+'</td>')+
   '<td><div class="bar" title="'+s.filled+' of '+s.folders+' folders"><i style="width:'+s.pct+'%"></i></div><span class="muted">'+s.pct+'% · '+s.photos+' photos</span></td>'+
   '<td><span class="pill s-'+s.status+'">'+({completed:'Completed',pending:'Pending',blocked:'Blocked'}[s.status])+'</span>'+ubCell(s)+'</td>'+(short?'':'<td class="muted">'+ago(s.last)+'</td>')+'</tr>').join('')+'</table>'; }
function drawCharts(){
  const el=root.querySelector('canvas'); if(!el) return;
  if('IntersectionObserver' in window && !drawCharts.seen){ const io=new IntersectionObserver(es=>{ if(es.some(e=>e.isIntersecting)){ io.disconnect(); drawCharts.seen=1; drawCharts(); } }); io.observe(el); return; }
  loadChart().then(()=>{ if(!data||data.error||!st.open) return; const C=window.Chart, mk=(id,cfg)=>{ const el=document.getElementById(id); if(el) charts.push(new C(el,cfg)); };
    const opt={responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{y:{beginAtZero:true,ticks:{precision:0}}}};
    document.querySelectorAll('#pdash canvas').forEach(c=>{ c.parentNode.style.height='260px'; });
    mk('pd-c1',{type:'line',data:{labels:data.photos.daily.map(x=>x.d.slice(5).split('-').reverse().join('/')),datasets:[{data:data.photos.daily.map(x=>x.n),borderColor:'#1976d2',backgroundColor:'rgba(25,118,210,.15)',fill:true,tension:.3}]},options:opt});
    const top=data.engineers.top.slice(0,10);
    mk('pd-c2',{type:'bar',data:{labels:top.map(x=>x.name),datasets:[{data:top.map(x=>x.thisWeek),backgroundColor:'#43a047'}]},options:{responsive:true,maintainAspectRatio:false,indexAxis:'y',plugins:{legend:{display:false}},scales:{x:{beginAtZero:true,ticks:{precision:0}}}}});
    const stack=g=>({type:'bar',data:{labels:g.map(x=>x.name),datasets:[{label:'Completed',data:g.map(x=>x.completed),backgroundColor:'#66bb6a'},{label:'Pending',data:g.map(x=>x.pending),backgroundColor:'#ffca28'},{label:'Blocked',data:g.map(x=>x.blocked),backgroundColor:'#ef5350'}]},
      options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:true,position:'bottom'}},scales:{x:{stacked:true},y:{stacked:true,beginAtZero:true,ticks:{precision:0}}}}});
    mk('pd-c3',stack(data.byZone)); mk('pd-c4',stack(data.byKind));
    mk('pd-c5',{type:'bar',data:{labels:data.weeks.labels,datasets:[{data:data.weeks.total,backgroundColor:'#7e57c2'}]},options:opt});
  }).catch(()=>{}); }
root.addEventListener('change',e=>{ const k=e.target.dataset.pd; if(k==='zone'||k==='kind'){ st[k]=e.target.value; if(k==='zone'){ try{ localStorage.setItem('sph-region',st.zone); }catch(x){} } save(); data=null; render(); load(); } });
root.addEventListener('click',e=>{ const b=e.target.closest('[data-pd],[data-pd-show]'); if(!b) return;
  if(b.dataset.pdShow){ st.show= st.show===b.dataset.pdShow? '' : b.dataset.pdShow; render(); return; }
  if(b.dataset.pd==='toggle'){ st.open=!st.open; try{ localStorage.setItem('pdash:userset','1'); }catch(e){} save(); render(); if(st.open) load(); }
  if(b.dataset.pd==='refresh'){ load(); }
  if(b.dataset.pd==='selall'){ const cs=[...root.querySelectorAll('.pd-pick')]; const on=cs.some(c=>!c.checked); cs.forEach(c=>c.checked=on); }
  if(b.dataset.pd==='zip'){ zipPpts(b); }
  if(b.dataset.pd==='weekly'){ weekly(b); }
  if(b.dataset.pd==='unblock'||b.dataset.pd==='unblockask'){ unblockAct(b); return; }
  if(/^p7/.test(b.dataset.pd||'')){ p7Act(b.dataset.pd,b); return; }
  if(b.dataset.pd==='monthly'||b.dataset.pd==='monthlysend'){ monthly(b,b.dataset.pd==='monthlysend'); }
  if(b.dataset.pd==='tgall'){ const cs=[...root.querySelectorAll('.pd-tg')]; const on=cs.some(c=>!c.checked); cs.forEach(c=>c.checked=on); }
  if(b.dataset.pd==='tgset'){ const msg=root.querySelector('#pd-tgmsg'), d=(root.querySelector('#pd-tgdate')||{}).value, ks=[...root.querySelectorAll('.pd-tg:checked')].map(c=>c.value);
    if(!d){ msg.textContent='Choose a date first'; return; } if(!ks.length){ msg.textContent='Tick at least one site'; return; } msg.textContent='Saving…'; setTarget(ks,d,msg); } });
root.addEventListener('change',e=>{ const k=e.target.dataset&&e.target.dataset.pdt; if(k) setTarget([k],e.target.value||null,null); });
async function zipPpts(btn){
  const picks=[...root.querySelectorAll('.pd-pick:checked')], msg=root.querySelector('#pd-zipmsg'); const say=t=>{ if(msg) msg.textContent=t; };
  if(!picks.length){ say('Tick the sites first.'); return; }
  btn.disabled=true; say('Getting '+picks.length+' PPTs…');
  try{
    const r=await fetch('/api/dash',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action:'ppts',keys:picks.map(c=>c.value)})});
    const j=await r.json(); if(!j.ok) throw new Error(j.error||'Failed');
    if(!window.JSZip) await new Promise((ok,no)=>{ const sc=document.createElement('script'); sc.src='https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js'; sc.onload=ok; sc.onerror=()=>no(new Error('Could not load the zip tool')); document.head.appendChild(sc); });
    const zip=new JSZip(), code={}; picks.forEach(c=>code[c.value]=c.dataset.code); let n=0, miss=[];
    for(const f of j.files){ if(!f.url){ miss.push(code[f.key]); continue; } say('Downloading '+(++n)+' of '+picks.length+'…');
      const res=await fetch(f.url); if(!res.ok){ miss.push(code[f.key]); continue; } zip.file((code[f.key]||f.key)+'.pptx',await res.blob()); }
    if(!Object.keys(zip.files).length) throw new Error('No saved PPT found for these sites');
    say('Making the zip…'); const blob=await zip.generateAsync({type:'blob',compression:'STORE'});
    const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='PPTs_'+new Date().toISOString().slice(0,10)+'.zip'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    say('✅ Downloaded '+Object.keys(zip.files).length+' PPTs'+(miss.length?' · no saved PPT for: '+miss.join(', '):''));
  }catch(e){ say('❌ '+e.message); }
  btn.disabled=false; }
setInterval(()=>{ if(!document.hidden&&st.open) load(); },300000);
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',mount); else mount();
})();
/* Refresh button + automatic update: reloads the page when a new version of the site is published,
   and refreshes data when the tab comes back into view. Never reloads while someone is typing or uploading. */
(function(){
if(window.__plive) return; window.__plive=1;
const b=document.createElement('button'); b.id='p-refresh'; b.type='button'; b.title='Refresh: load the latest data'; b.textContent='🔄 Refresh';
b.style.cssText='position:fixed;right:14px;bottom:14px;z-index:99998;font:600 14px system-ui,sans-serif;padding:9px 14px;border-radius:22px;border:0;background:#0d47a1;color:#fff;box-shadow:0 2px 8px rgba(0,0,0,.25);cursor:pointer';
b.onclick=()=>{ b.textContent='⏳ Loading…'; try{ Object.keys(sessionStorage).filter(k=>k.startsWith('pdash:data:')).forEach(k=>sessionStorage.removeItem(k)); }catch(e){} location.reload(); };
const add=()=>document.body&&!document.getElementById('p-refresh')&&document.body.appendChild(b);
if(document.body) add(); else document.addEventListener('DOMContentLoaded',add);
const busy=()=>{ const a=document.activeElement; if(a&&(/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)||a.isContentEditable)) return true;
  return !!document.querySelector('progress:not([value="100"]), .uploading, [data-uploading="1"], dialog[open], .modal.show'); };
let ver=null, pending=false;
async function check(){ try{ const r=await fetch(location.pathname,{method:'HEAD',cache:'no-store'}); const v=r.headers.get('etag')||r.headers.get('last-modified'); if(!v) return;
  if(ver===null){ ver=v; return; } if(v!==ver){ pending=true; b.textContent='✨ New update – tap to load'; b.style.background='#2e7d32'; } }catch(e){} }
setInterval(()=>{ if(!document.hidden) check(); },60000); setTimeout(check,8000);
setInterval(()=>{ if(pending && !busy() && document.visibilityState==='visible') location.reload(); },15000);
document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible'){ check(); try{ document.querySelector('#pdash [data-pd="refresh"]')?.click(); }catch(e){} } });
})();
