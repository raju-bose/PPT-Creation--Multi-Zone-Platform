/**
 * Full Hindi interface (runs after every other front-end patch, before speed2/speed):
 *  - collects the UI texts again from the finished app.js and platform.html (so newer features are included)
 *  - numbers inside texts are kept: "12 photos" uses the translation of "{n} photos"
 *  - any English text still visible on screen is sent for translation (once, then cached for everybody)
 *  - pop-ups (alert / confirm / prompt), buttons, tool-tips, placeholders and drop-down options are translated
 *  - a हिंदी / English switch is always visible, also on the sign-in screen
 * Replaces the older Hindi block from field-pack.mjs (that block is switched off here).
 */
import fs from 'node:fs';
const f = 'public/assets/app.js';
let s = fs.readFileSync(f, 'utf8');
if (s.includes('__hindi2')) { console.log('[hindi2] already patched'); process.exit(0); }
const old = '(async function(){ let lang="en"; try{ lang=localStorage.getItem("ui_lang")||"en"; }catch(e){} if(lang!=="hi") return;';
if (s.split(old).length !== 2) { console.error('[hindi2] old Hindi block not found'); process.exit(1); }
s = s.replace(old, () => '(async function(){ return; /* replaced by __hindi2 */');

const NUM = /\d+(?:[.,:]\d+)*/g;
const set = new Set();
const add = (t) => { t = t.replace(/\s+/g, ' ').trim().replace(NUM, '{n}');
  if (t.length >= 2 && t.length <= 160 && /[a-z]{3}/.test(t) && !/[;\\]|=>|^\w+\(|^[a-z-]+$|^[#.\/]|https?:|\.(js|css|png|jpg|json)\b/.test(t)) set.add(t); };
const html = fs.readFileSync('public/platform.html', 'utf8');
for (const src of [s, html]) {
  for (const m of src.matchAll(/>([^<>"'{}+]{2,160})</g)) add(m[1]);
  for (const m of src.matchAll(/(?:toast|alert|confirm|prompt|ftWarn)\(\s*["']([^"'\\]{3,160})["']/g)) add(m[1]);
  for (const m of src.matchAll(/(?:placeholder|title|aria-label)=["']([^"'<>{}+]{3,160})["']/g)) add(m[1]);
  for (const m of src.matchAll(/textContent\s*=\s*["']([^"'\\]{3,160})["']/g)) add(m[1]);
}
fs.writeFileSync('public/assets/ui-strings.json', JSON.stringify([...set]));

const code = String.raw`
/* ===== __hindi2: full Hindi interface ===== */
(function(){
let lang="en"; try{ lang=localStorage.getItem("ui_lang")||"en"; }catch(e){}
/* switch button, always visible */
const sw=document.createElement("button"); sw.type="button"; sw.id="hi-switch"; sw.setAttribute("data-no-tr","1");
sw.textContent= lang==="hi"? "🌐 English" : "🌐 Hindi";
sw.style.cssText="position:fixed;left:10px;bottom:10px;z-index:99999;padding:8px 14px;border-radius:20px;border:1px solid #1565c0;background:#e3f2fd;color:#0d47a1;font:600 14px system-ui;box-shadow:0 2px 6px rgba(0,0,0,.2);cursor:pointer";
sw.onclick=()=>{ try{ localStorage.setItem("ui_lang", lang==="hi"?"en":"hi"); }catch(e){} location.reload(); };
const addSw=()=>{ if(!document.getElementById("hi-switch")) document.body.appendChild(sw); };
if(document.body) addSw(); else document.addEventListener("DOMContentLoaded",addSw);
if(lang!=="hi"){
  /* English mode: stop the browser's own auto-translate from turning the page into Hindi */
  document.documentElement.lang="en"; document.documentElement.setAttribute("translate","no");
  if(!document.querySelector('meta[name="google"]')){ const m=document.createElement("meta"); m.name="google"; m.content="notranslate"; document.head.appendChild(m); }
  return;
}
document.documentElement.lang="hi";
const NUM=/\d+(?:[.,:]\d+)*/g;
let map={}; try{ map=JSON.parse(localStorage.getItem("ui_hi")||"{}"); }catch(e){}
const asked=new Set(), queue=new Set(), vis=new Set(); const done=new Set(Object.values(map));
const keyOf=t=>t.replace(/\s+/g," ").trim().replace(NUM,"{n}");
const worth=k=>k.length>=2&&k.length<=300&&(/[a-z]{3}/.test(k)||/[A-Za-z]{5,}/.test(k))&&!/https?:|@|\.(jpe?g|png|pdf|xlsx?|pptx?|docx?)\b/.test(k);
function trText(t){ const raw=String(t==null?"":t); const k=keyOf(raw); if(!k||done.has(k)) return raw;
  const h=map[k]; if(!h){ if(worth(k)&&!asked.has(k)){ vis.add(k); queue.add(k); kick(); } return raw; }
  const nums=raw.match(NUM)||[]; let i=0; const out=h.replace(/\{n\}/g,()=>nums[i++]??"");
  const lead=raw.match(/^\s*/)[0], tail=raw.match(/\s*$/)[0]; return lead+out+tail; }
window.hiT=trText;
const SKIP={SCRIPT:1,STYLE:1,TEXTAREA:1,CODE:1,PRE:1,NOSCRIPT:1};
const ATTR=["placeholder","title","aria-label"];
function tr(root){
  if(!root) return;
  const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT); let n;
  while((n=w.nextNode())){ const p=n.parentNode; if(!p||SKIP[p.nodeName]||(p.closest&&p.closest("[contenteditable],.mono,[data-no-tr]"))) continue;
    const v=n.nodeValue; if(!v||!/[A-Za-z]/.test(v)) continue; const o=trText(v); if(o!==v) n.nodeValue=o; }
  const els=root.querySelectorAll? root.querySelectorAll("[placeholder],[title],[aria-label],input[type=button],input[type=submit]") : [];
  els.forEach(el=>{ if(el.closest("[data-no-tr]")) return; ATTR.forEach(a=>{ const v=el.getAttribute(a); if(v&&/[A-Za-z]/.test(v)){ const o=trText(v); if(o!==v) el.setAttribute(a,o); } });
    if((el.type==="button"||el.type==="submit")&&el.value&&/[A-Za-z]/.test(el.value)){ const o=trText(el.value); if(o!==el.value) el.value=o; } });
}
let busy=false; const OPT={childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:ATTR};
const mo=new MutationObserver(()=>{ if(busy) return; busy=true; requestAnimationFrame(()=>{ mo.disconnect(); try{ tr(document.body); }catch(e){} mo.observe(document.body,OPT); busy=false; }); });
const redo=()=>{ mo.disconnect(); try{ tr(document.body); }catch(e){} mo.observe(document.body,OPT); };
/* pop-ups */
const A=window.alert.bind(window), C=window.confirm.bind(window), P=window.prompt.bind(window);
window.alert=m=>A(trText(m)); window.confirm=m=>C(trText(m)); window.prompt=(m,d)=>P(trText(m),d);
/* translation fetch: cached for everybody on the server; new texts are translated once */
let timer=null, running=false;
function kick(){ if(timer||running) return; timer=setTimeout(fetchMore,1200); }
async function ask(texts){ const r=await fetch("/api/app",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({action:"i18n",payload:{lang:"hi",texts}})}); return r.json(); }
async function fetchMore(){ timer=null; if(running) return; running=true;
  try{ for(let round=0;round<200;round++){ const need=[...[...queue].filter(k=>vis.has(k)),...[...queue].filter(k=>!vis.has(k))].slice(0,40); /* what is on screen first, small batches */ if(!need.length) break; need.forEach(k=>{ queue.delete(k); asked.add(k); });
      const j=await ask(need); if(!j||!j.ok) break; Object.assign(map,j.map||{}); Object.values(j.map||{}).forEach(v=>done.add(v)); try{ localStorage.setItem("ui_hi",JSON.stringify(map)); }catch(e){}
      redo(); if(j.more){ need.filter(k=>!(k in map)).forEach(k=>{ asked.delete(k); queue.add(k); }); if(!j.ai) break; } }
  }catch(e){} running=false; if(queue.size) timer=setTimeout(fetchMore,15000); }
const go=()=>{ addSw(); tr(document.body); mo.observe(document.body,OPT);
  /* all saved translations in one request: Hindi appears at once */
  const pre=fetch("/api/i18n",{credentials:"same-origin"}).then(r=>r.ok?r.json():null).then(j=>{ if(j&&j.ok&&j.map){ Object.assign(map,j.map); Object.values(j.map).forEach(v=>done.add(v)); try{ localStorage.setItem("ui_hi",JSON.stringify(map)); }catch(e){} redo(); } }).catch(()=>{});
  pre.then(()=>fetch("/assets/ui-strings.json")).then(r=>r.json()).then(all=>{ all.forEach(k=>{ if(!(k in map)) queue.add(k); }); kick(); }).catch(()=>{}); };
if(document.body) go(); else document.addEventListener("DOMContentLoaded",go);
})();
`;
const i = s.lastIndexOf('\n})();');
s = s.slice(0, i) + '\n' + code + s.slice(i);
fs.writeFileSync(f, s);
console.log('[hindi2] full Hindi interface (' + set.size + ' UI texts)');
