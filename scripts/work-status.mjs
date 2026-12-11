/**
 * Runs after the other front-end steps. Adds green / yellow / red work-status buttons to every site folder card
 * and a LIVE strip at the top of "Site folders" listing the sites where work is going on (yellow).
 * Status is saved with the 'setWork' API action; the app's 20-second refresh keeps every viewer up to date.
 */
import fs from 'node:fs';
import path from 'node:path';

const p = path.join(process.cwd(), 'public', 'assets', 'app.js');
const log = (...a) => console.log('[work-status]', ...a);
let js = fs.readFileSync(p, 'utf8');
if (js.includes('function wkLive(')) { log('already applied'); process.exit(0); }
if (!/function cardBtns\(/.test(js)) { log('cardBtns not found. Stopping the build.'); process.exit(1); }
const A = 'function cardBtns(s,st){\n  return \'<div class="card-btns">';
if (!js.includes(A)) { log('cardBtns start not found. Stopping the build.'); process.exit(1); }
const CODE = "const WK={green:['\ud83d\udfe2','Done','#2e7d32'],yellow:['\ud83d\udfe1','Work going on','#f9a825'],red:['\ud83d\udd34','Stopped / issue','#c62828']};\nfunction wkAgo(t){if(!t)return'';const m=Math.round((Date.now()-t)/60000);return m<1?'just now':m<60?m+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' d ago'}\nfunction wkBtns(s){return '<div class=\"wk-btns\" style=\"display:flex;gap:6px;margin:6px 0 2px;align-items:center;flex-wrap:wrap\">'+['green','yellow','red'].map(k=>'<button type=\"button\" data-wk=\"'+k+'\" data-wk-site=\"'+esc(s.id)+'\" title=\"'+WK[k][1]+'\" style=\"border:2px solid '+(s.workStatus===k?'#111':'transparent')+';background:'+WK[k][2]+';color:#fff;border-radius:14px;padding:3px 10px;font-size:12px;cursor:pointer;opacity:'+(s.workStatus&&s.workStatus!==k?.45:1)+'\">'+WK[k][1]+'</button>').join('')+(s.workStatus?'<span style=\"font-size:11px;color:var(--ink-3)\">'+esc(s.workBy||'')+' \u00b7 '+wkAgo(s.workAt)+'</span>':'')+'</div>'}\nfunction wkLive(){let d=document.getElementById('wk-live');const host=document.getElementById('folders-body');if(!host)return;\n const on=(S.sites||[]).filter(s=>s.workStatus==='yellow').sort((a,b)=>(b.workAt||0)-(a.workAt||0)),red=(S.sites||[]).filter(s=>s.workStatus==='red');\n if(!d){d=document.createElement('div');d.id='wk-live';d.style.cssText='margin:0 0 12px;padding:8px 12px;border-radius:10px;background:#fff8e1;border:1px solid #f9a825;font-size:13px'}\n if(host.firstChild!==d)host.insertBefore(d,host.firstChild);\n d.innerHTML='<b>\ud83d\udd34 LIVE</b> \u00b7 '+(on.length?'Work going on: '+on.map(s=>'<button class=\"link\" data-open-site=\"'+esc(s.id)+'\">\ud83d\udfe1 '+esc(s.code+' '+s.name)+'</button> <span style=\"color:var(--ink-3)\">('+esc(s.workBy||'')+', '+wkAgo(s.workAt)+')</span>').join(' \u00b7 '):'No folder marked \u201cwork going on\u201d right now.')+(red.length?'<br>Stopped / issue: '+red.map(s=>'<button class=\"link\" data-open-site=\"'+esc(s.id)+'\">\ud83d\udd34 '+esc(s.code)+'</button>').join(' '):'')}\ndocument.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-wk]');if(!b)return;e.preventDefault();e.stopPropagation();\n const s=(S.sites||[]).find(x=>x.id===b.dataset.wkSite);if(!s)return;const k=s.workStatus===b.dataset.wk?'':b.dataset.wk;\n try{const r=await fetch('/api/app',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action:'setWork',payload:{id:s.id,status:k}})});const j=await r.json();if(!j.ok)throw new Error(j.error||'Failed');\n  s.workStatus=k;s.workBy=j.by;s.workAt=j.at;renderAll()}catch(err){alert('Could not save status: '+err.message)}},true);\nsetInterval(()=>{try{if(S.view==='folders'&&!S.siteId)wkLive()}catch(e){}},1000);\n";
// Dashboard: the same buttons on each "PPT status by site" card, and the LIVE strip on top of the Dashboard.
const B = '\'<div class="af-card-btns">';
if (!js.includes(B)) { log('dashboard card buttons not found. Stopping the build.'); process.exit(1); }
js = js.replace(B, "(window.wkBtns?window.wkBtns(s):'')+" + B);
js = js.replace(A, '/* work status (green / yellow / red) + live strip */\n' + CODE + A.replace("return '", "return wkBtns(s)+'"));
js = js.replace("setInterval(()=>{try{if(S.view==='folders'&&!S.siteId)wkLive()}catch(e){}},1000);",
  "window.wkBtns=wkBtns;\nsetInterval(()=>{try{if(S.view==='folders'&&!S.siteId)wkLive('folders-body');else if(S.view==='dash')wkLive('dash-main')}catch(e){}},1000);");
js = js.replace("function wkLive(){let d=document.getElementById('wk-live');const host=document.getElementById('folders-body');",
  "function wkLive(h){const host=document.getElementById(h||'folders-body');let d=document.getElementById('wk-live');");
if (!js.includes("wkLive('dash-main')") || !js.includes('function wkLive(h)')) { log('dashboard LIVE strip not wired. Stopping the build.'); process.exit(1); }
fs.writeFileSync(p, js);
log('added');
