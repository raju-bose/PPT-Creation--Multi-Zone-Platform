/**
 * Runs after the other front-end steps. Adds work-status lights to every site folder card (Site folders and
 * Dashboard) and a LIVE strip on top of both pages.
 *  red    = not working (no status set; the default)
 *  green  = work going on (set by tapping green; kept fresh by photo uploads to that site)
 *  yellow = paused: green was set but nothing happened on the site for 30 minutes (automatic), or set by hand
 *  green or yellow with nothing on the site for 12 hours counts as not working, so old statuses leave the LIVE strip
 * Status is saved with the 'setWork' API action; the app's 20-second refresh keeps every viewer up to date.
 */
import fs from 'node:fs';
import path from 'node:path';

const p = path.join(process.cwd(), 'public', 'assets', 'app.js');
const log = (...a) => console.log('[work-status]', ...a);
let js = fs.readFileSync(p, 'utf8');
if (js.includes('function wkLive(')) { log('already applied'); process.exit(0); }
const A = 'function cardBtns(s,st){\n  return \'<div class="card-btns">';
if (!js.includes(A)) { log('cardBtns start not found. Stopping the build.'); process.exit(1); }
const B = '\'<div class="af-card-btns">';
if (!js.includes(B)) { log('dashboard card buttons not found. Stopping the build.'); process.exit(1); }

const CODE = String.raw`/* work status lights + live strip */
const WK={red:['Not working','#c62828'],yellow:['Paused','#f9a825'],green:['Work going on','#2e7d32']},WK_IDLE=30*60000,WK_STALE=12*3600000;
function wkAgo(t){if(!t)return'';const m=Math.round((Date.now()-t)/60000);return m<1?'just now':m<60?m+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' d ago'}
function wkLast(s){let t=Number(s.workAt)||0;for(const p of (S.photos||[]))if(p.siteId===s.id&&p.uploadedAt>t)t=p.uploadedAt;return t}
function wkEff(s){const k=s.workStatus,idle=Date.now()-wkLast(s);if((k==='green'||k==='yellow')&&idle>WK_STALE)return 'red';if(k==='green')return idle>WK_IDLE?'yellow':'green';return k==='yellow'?'yellow':'red'}
function wkBtns(s){const e=wkEff(s),auto=e==='yellow'&&s.workStatus==='green';return '<div class="wk-btns wk-on-'+e+'" style="display:flex;gap:10px;margin:8px 0 4px;align-items:center;flex-wrap:wrap">'+['red','yellow','green'].map(k=>{const on=e===k;return '<button type="button" data-wk="'+k+'" data-wk-site="'+esc(s.id)+'" title="'+WK[k][0]+'" aria-label="'+WK[k][0]+'" aria-pressed="'+on+'" class="wk-l wk-l-'+k+(on?' wk-l-on':'')+'" style="--c:'+WK[k][1]+'"></button>'}).join('')+'<span style="font-size:12px;font-weight:600;color:'+WK[e][1]+'">'+WK[e][0]+(auto?' · no work for 30 min':'')+'</span>'+(s.workStatus?'<span style="font-size:11px;color:var(--ink-3)">'+esc(s.workBy||'')+' · '+wkAgo(wkLast(s))+'</span>':'')+'</div>'}
window.wkBtns=wkBtns;
/* the account menu (tap the round initial) opens above the Zones bar, so Access history / Change my password are not hidden behind it */
(function(){const st=document.createElement('style');st.textContent='#umenu{position:fixed!important;top:70px!important;right:12px!important;left:auto!important;z-index:2147483000!important;max-height:80vh;overflow:auto}';document.head.appendChild(st)})();
(function(){const st=document.createElement('style');st.textContent='body.view-only [data-wk],body.view-only [data-act],body.view-only [data-card-del],body.view-only [data-af-ppt],body.view-only .btn.danger,body.view-only .btn.pri,body.view-only input[type=file],body.view-only a[href^=\"/site-certificate\"]{display:none!important}body.view-only::before{content:"👁 View only – you can look but not change anything";display:block;position:fixed;bottom:84px;left:50%;transform:translateX(-50%);z-index:9999;background:#263238;color:#fff;font:600 12px system-ui;padding:6px 12px;border-radius:14px;opacity:.9;pointer-events:none}';document.head.appendChild(st)})();
(function(){const st=document.createElement('style');st.textContent=['green','yellow','red'].map(k=>'.card:has(.wk-on-'+k+'),.af-card:has(.wk-on-'+k+'){box-shadow:0 0 0 3px '+WK[k][1]+'!important}').join('')+'.wk-btns{background:#1f2933;border-radius:22px;padding:5px 10px!important;max-width:100%;box-sizing:border-box}'+'.wk-l{width:30px;height:30px;border-radius:50%;padding:0;cursor:pointer;border:2px solid rgba(255,255,255,.55);background:radial-gradient(circle at 35% 30%,#fff9 0,#fff0 38%),var(--c);box-shadow:0 0 6px var(--c),inset 0 -3px 6px rgba(0,0,0,.3);transition:transform .15s,box-shadow .15s}'+'.wk-l:hover{transform:scale(1.18);box-shadow:0 0 14px var(--c),inset 0 -3px 6px rgba(0,0,0,.3)}'+'.wk-l:active{transform:scale(.92)}'+'.wk-l-on{border:3px solid #fff;transform:scale(1.2);box-shadow:0 0 0 4px var(--c),0 0 16px var(--c)}'+'@keyframes wkp{0%,100%{box-shadow:0 0 0 3px var(--c),0 0 10px var(--c)}50%{box-shadow:0 0 0 5px var(--c),0 0 24px var(--c)}}'+'.wk-btns>span{color:#fff!important}';document.head.appendChild(st)})();
function wkLastUpd(){const own=n=>/^raju\s*bose$/i.test(String(n||'').trim());
 const pick=wantOwn=>{let best=null;for(const p of (S.photos||[])){if(!p.uploadedBy||own(p.uploadedBy)!==wantOwn)continue;if(!best||p.uploadedAt>best.at)best={at:p.uploadedAt,by:p.uploadedBy,sid:p.siteId,what:'photo upload'}}
  for(const s of (S.sites||[])){const t=Number(s.workAt)||0;if(t&&s.workBy&&own(s.workBy)===wantOwn&&(!best||t>best.at))best={at:t,by:s.workBy,sid:s.id,what:'work light'}}return best};
 const line=(lbl,best)=>{if(!best)return '';const s=(S.sites||[]).find(x=>x.id===best.sid);const d=new Date(best.at);
  const when=d.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'})+' '+d.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'});
  return '<br>'+lbl+(s?'<button class="link" data-open-site="'+esc(s.id)+'">'+esc(s.code+' '+s.name)+'</button>':'')+' · <b>'+esc(best.by)+'</b> · '+esc(when)+' <span style="color:var(--ink-3)">('+best.what+', '+wkAgo(best.at)+')</span>'};
 return line('🕒 Last update: ',pick(false))+line('👤 Owner last update: ',pick(true))}
function wkLive(h){const host=document.getElementById(h);if(!host)return;let d=document.getElementById('wk-live');
 const ss=(S.sites||[]).slice().sort((a,b)=>wkLast(b)-wkLast(a)),on=ss.filter(s=>wkEff(s)==='green'),pa=ss.filter(s=>wkEff(s)==='yellow');
 if(!d){d=document.createElement('div');d.id='wk-live';d.style.cssText='margin:0 0 12px;padding:8px 12px;border-radius:10px;background:#f1f8e9;border:1px solid #2e7d32;font-size:13px'}
 if(host.firstChild!==d)host.insertBefore(d,host.firstChild);
 const lk=(s,c)=>'<button class="link" data-open-site="'+esc(s.id)+'">'+c+' '+esc(s.code+' '+s.name)+'</button> <span style="color:var(--ink-3)">('+esc(s.workBy||'')+', '+wkAgo(wkLast(s))+')</span>';
 const html='<b>🔴 LIVE</b> · '+(on.length?'Work going on: '+on.map(s=>lk(s,'🟢')).join(' · '):'No folder with work going on right now.')+(pa.length?'<br>Paused: '+pa.map(s=>lk(s,'🟡')).join(' · '):'')+wkLastUpd();
 if(d.__h!==html){d.innerHTML=html;d.__h=html}}
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-wk]');if(!b)return;e.preventDefault();e.stopPropagation();
 const s=(S.sites||[]).find(x=>x.id===b.dataset.wkSite);if(!s)return;const k=b.dataset.wk==='red'?'':b.dataset.wk;
 try{const r=await fetch('/api/app',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action:'setWork',payload:{id:s.id,status:k}})});const j=await r.json();if(!j.ok)throw new Error(j.error||'Failed');
  s.workStatus=k;s.workBy=j.by;s.workAt=j.at;renderAll()}catch(err){alert('Could not save status: '+err.message)}},true);
let wkTick=0;setInterval(()=>{try{if(S.view==='folders'&&!S.siteId)wkLive('folders-body');else if(S.view==='dash')wkLive('dash-main');if(++wkTick%30===0)renderAll()}catch(e){}},1000);
`;
// View-only logins: remember it, hide the controls that change things, show a small banner.
const C = 'S.canEdit = r.role==="admin";';
if (!js.includes(C)) { log('role line not found. Stopping the build.'); process.exit(1); }
js = js.replace(C, C + ' S.viewOnly = r.role==="viewer"; document.body.classList.toggle("view-only", S.viewOnly);');
js = js.replace(B, "(window.wkBtns?window.wkBtns(s):'')+" + B);
js = js.replace(A, CODE + A.replace("return '", "return wkBtns(s)+'"));
fs.writeFileSync(p, js);
log('added');
