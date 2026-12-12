/**
 * Field-engineer tools (mobile):
 *  1. Offline upload queue – photos taken without network are kept on the phone (IndexedDB) and upload by themselves.
 *  2. "📷 Shoot next empty" – one tap opens the camera in the next subfolder that still has no photos.
 *  3. Photo check – after each photo upload: blur / darkness check on the phone + AI check that it fits the folder.
 *  4. Voice caption – 🎤 in the caption box: speak in English, Hindi, Odia or Bengali, AI types it.
 */
import fs from 'node:fs';
const f = 'public/assets/app.js';
let s = fs.readFileSync(f, 'utf8');
if (s.includes('__fieldTools')) { console.log('[field-tools] already patched'); process.exit(0); }
const rep = (a, b) => { if (s.split(a).length !== 2) { console.error('[field-tools] anchor not found: ' + a.slice(0, 60)); process.exit(1); } s = s.replace(a, b); };
// an offline-saved file is not a failure
rep('      const c=e&&e.code;', '      if(e&&e.offline){ it.msg="📴 Saved on phone – uploads when online"; it.cls="ok"; renderQueue(); continue; }\n      const c=e&&e.code;');
const code = String.raw`
/* ===== __fieldTools ===== */
(function(){
const FT={db:null,busy:false};
function ftDb(){ if(FT.db) return FT.db; FT.db=new Promise((ok,no)=>{ const r=indexedDB.open("ppt-offline",1); r.onupgradeneeded=()=>r.result.createObjectStore("q",{keyPath:"id",autoIncrement:true}); r.onsuccess=()=>ok(r.result); r.onerror=()=>no(r.error); }); return FT.db; }
async function ftTx(mode,fn){ const db=await ftDb(); return new Promise((ok,no)=>{ const t=db.transaction("q",mode), st=t.objectStore("q"); const out=fn(st); t.oncomplete=()=>ok(out&&out.result!==undefined?out.result:out); t.onerror=()=>no(t.error); }); }
async function ftAll(){ try{ return (await ftTx("readonly",st=>st.getAll()))||[]; }catch(e){ return []; } }
const ftPage=()=>location.pathname.replace(/\/+$/,"")||"/";
const netErr=e=>/Cannot reach the platform server|Failed to fetch|NetworkError|Load failed|network|cannot reach storage/i.test(String(e&&e.message||e));
function ftBadge(n){ let b=document.getElementById("ft-off");
  if(!n){ if(b) b.remove(); return; }
  if(!b){ b=document.createElement("button"); b.id="ft-off"; b.type="button"; b.style.cssText="position:fixed;left:10px;bottom:calc(var(--ux-dock-h,0px) + 74px);z-index:60;border:0;border-radius:18px;padding:8px 12px;background:#e65100;color:#fff;font:600 13px system-ui;box-shadow:0 2px 8px #0004"; b.onclick=()=>ftFlush(true); document.body.appendChild(b); }
  b.textContent="📴 "+n+" photo"+(n>1?"s":"")+" waiting to upload"+(navigator.onLine?" – tap to retry":""); }
async function ftCount(){ const a=(await ftAll()).filter(x=>x.page===ftPage()); ftBadge(a.length); return a.length; }
const upOrig=API.upload.bind(API);
API.upload=async function(siteId,folderId,blob,type,fileName){
  const save=async()=>{ await ftTx("readwrite",st=>st.add({siteId,folderId,blob,type,fileName,page:ftPage(),at:Date.now()})); ftCount(); const e=new Error("Saved on phone – uploads when online"); e.offline=1; throw e; };
  if(navigator.onLine===false) return save();
  let r; try{ r=await upOrig(siteId,folderId,blob,type,fileName); }catch(e){ if(netErr(e)) return save(); throw e; }
  ftCheck(siteId,folderId,blob,type,fileName); return r; };
async function ftFlush(manual){ if(FT.busy||navigator.onLine===false) return; FT.busy=true; let n=0,bad=0;
  try{ for(const it of (await ftAll()).filter(x=>x.page===ftPage())){
      try{ await upOrig(it.siteId,it.folderId,it.blob,it.type,it.fileName); await ftTx("readwrite",st=>st.delete(it.id)); n++; ftCheck(it.siteId,it.folderId,it.blob,it.type,it.fileName); }
      catch(e){ if(netErr(e)) break; bad++; if(/not allowed|not your|access|no longer|not found/i.test(String(e.message))) await ftTx("readwrite",st=>st.delete(it.id)); } } }
  finally{ FT.busy=false; }
  const left=await ftCount(); if(n) toast("✓ "+n+" saved photo"+(n>1?"s":"")+" uploaded"+(left?" · "+left+" still waiting":""));
  else if(manual&&left) toast("Still no connection – will retry automatically"); }
window.addEventListener("online",()=>setTimeout(()=>ftFlush(),1500));
setInterval(()=>{ if(navigator.onLine!==false) ftFlush(); },60000);
setTimeout(()=>{ ftCount().then(n=>{ if(n) ftFlush(); }); },4000);

/* ---- 3. photo check ---- */
window.ftWarn=(h)=>ftWarn(h);
function ftWarn(html){ let w=document.getElementById("ft-warn"); if(!w){ w=document.createElement("div"); w.id="ft-warn"; w.style.cssText="position:fixed;right:10px;left:10px;top:10px;z-index:70;display:flex;flex-direction:column;gap:6px;max-width:460px;margin:auto"; document.body.appendChild(w); }
  const c=document.createElement("div"); c.style.cssText="background:#fff8e1;border:2px solid #f9a825;border-radius:10px;padding:8px 10px;font:13px system-ui;color:#333;display:flex;gap:8px;align-items:center;box-shadow:0 2px 10px #0003";
  c.innerHTML=html+'<button type="button" style="margin-left:auto;border:0;background:none;font-size:18px;cursor:pointer" aria-label="Close">×</button>'; c.querySelector("button:last-child").onclick=()=>c.remove(); w.appendChild(c); setTimeout(()=>c.remove(),20000); }
function ftImg(blob,max){ return new Promise(ok=>{ const u=URL.createObjectURL(blob),i=new Image(); i.onload=()=>{ const k=Math.min(1,max/Math.max(i.width,i.height)),c=document.createElement("canvas"); c.width=Math.max(1,Math.round(i.width*k)); c.height=Math.max(1,Math.round(i.height*k)); c.getContext("2d").drawImage(i,0,0,c.width,c.height); URL.revokeObjectURL(u); ok(c); }; i.onerror=()=>{ URL.revokeObjectURL(u); ok(null); }; i.src=u; }); }
function ftQuality(c){ const x=c.getContext("2d"),{width:w,height:h}=c,d=x.getImageData(0,0,w,h).data,g=new Float32Array(w*h); let sum=0;
  for(let i=0;i<w*h;i++){ const v=.299*d[i*4]+.587*d[i*4+1]+.114*d[i*4+2]; g[i]=v; sum+=v; }
  let lap=0,m=0,n=0; for(let y=1;y<h-1;y++) for(let X=1;X<w-1;X++){ const i=y*w+X, l=4*g[i]-g[i-1]-g[i+1]-g[i-w]-g[i+w]; lap+=l*l; m+=l; n++; }
  const varL=n?lap/n-(m/n)*(m/n):0; return {bright:sum/(w*h),sharp:varL}; }
async function ftCheck(siteId,folderId,blob,type,fileName){ try{
  if(!/^image\//.test(type||"")) return;
  const site=S.sites.find(x=>x.id===siteId), fo=site&&(site.subfolders||[]).find(x=>x.id===folderId); if(!fo) return;
  const c=await ftImg(blob,320); if(!c) return;
  const q=ftQuality(c), probs=[]; if(q.bright<45) probs.push("too dark"); if(q.sharp<25) probs.push("blurred / out of focus");
  const th=URL.createObjectURL(blob), head='<img src="'+th+'" style="width:54px;height:54px;object-fit:cover;border-radius:6px"><div><b>⚠ Check photo – '+esc(fo.name)+'</b><br>';
  if(probs.length){ ftWarn(head+'This photo looks '+probs.join(" and ")+'. Please retake it before leaving the site.</div>'); return; }
  if(navigator.onLine===false) return;
  const big=await ftImg(blob,640); if(!big) return;
  const r=await call("photoCheck",{image:big.toDataURL("image/jpeg",.7),folder:fo.name});
  if(r&&r.good===false) ftWarn(head+esc(r.issue||"May not fit this folder")+(r.shows?'<br><span style="color:#666">Photo shows: '+esc(r.shows)+'</span>':'')+'</div>');
 }catch(e){} }

/* ---- 2. shoot next empty folder ---- */
document.addEventListener("click",e=>{ const b=e.target.closest&&e.target.closest("[data-ft-shoot]"); if(!b) return; e.preventDefault();
  const site=S.sites.find(x=>x.id===S.siteId); const n=site&&uxNextPending(site,S.folderId); if(!n) return toast("Every photo subfolder already has photos 🎉");
  uxGo(n.id); setTimeout(()=>{ const c=document.querySelector("[data-cam-open]"); if(c) c.click(); else toast("Opened "+n.name+" – this folder takes files, not camera photos"); },350); });
try{ const us=uxSite; uxSite=function(body,site){ const r=us.apply(this,arguments); try{ const p=uxPending(site), pr=body.querySelector(".ux-prog");
   if(pr&&p.length){ pr.insertAdjacentHTML("beforeend",'<button type="button" class="btn" data-ft-shoot="1" style="background:#2e7d32;color:#fff">📷 Shoot next empty</button>');
     pr.insertAdjacentHTML("afterend",'<details class="ft-miss" style="margin:6px 0 10px;font-size:13px"><summary style="cursor:pointer;font-weight:600">📋 Missing photos: '+p.length+' of '+(site.subfolders||[]).length+' folders still empty</summary><ol style="margin:6px 0 0 18px;padding:0">'+p.map(f=>'<li><a href="#" data-ft-go="'+esc(f.id)+'">'+esc(f.name)+'</a></li>').join("")+'</ol></details>'); } }catch(e){} return r; }; }catch(e){}
document.addEventListener("click",e=>{ const a=e.target.closest&&e.target.closest("[data-ft-go]"); if(a){ e.preventDefault(); uxGo(a.dataset.ftGo); } });

/* ---- 4. voice caption ---- */
const LANGS=[["en","English"],["hi","हिन्दी"],["or","ଓଡ଼ିଆ"],["bn","বাংলা"],["tr","Any → English"]];
try{ const cm=captionModal; captionModal=function(){ const r=cm.apply(this,arguments); try{ const inp=document.getElementById("c-cap"); if(!inp||!navigator.mediaDevices||!window.MediaRecorder) return r;
  let lang="en"; try{ lang=localStorage.getItem("ft_lang")||"en"; }catch(e){}
  const box=document.createElement("div"); box.style.cssText="display:flex;gap:6px;align-items:center;margin-top:6px;flex-wrap:wrap";
  box.innerHTML='<button type="button" class="btn" id="ft-mic">🎤 Speak caption</button><select id="ft-lang" aria-label="Language">'+LANGS.map(([k,l])=>'<option value="'+k+'"'+(k===lang?' selected':'')+'>'+l+'</option>').join("")+'</select><span id="ft-mst" style="font-size:12px;color:var(--ink-2)"></span>';
  inp.parentNode.appendChild(box);
  const btn=box.querySelector("#ft-mic"), st=box.querySelector("#ft-mst"), sel=box.querySelector("#ft-lang"); let rec=null,chunks=[],tm=null;
  sel.onchange=()=>{ try{ localStorage.setItem("ft_lang",sel.value); }catch(e){} };
  btn.onclick=async()=>{ if(rec){ rec.stop(); return; }
    try{ const stream=await navigator.mediaDevices.getUserMedia({audio:true}); chunks=[]; rec=new MediaRecorder(stream);
      rec.ondataavailable=e=>e.data.size&&chunks.push(e.data);
      rec.onstop=async()=>{ clearTimeout(tm); stream.getTracks().forEach(t=>t.stop()); const mime=rec.mimeType||"audio/webm"; rec=null; btn.textContent="🎤 Speak caption";
        if(navigator.onLine===false){ st.textContent="No network – type the caption instead."; return; }
        st.textContent="✍ Typing…"; try{ const b=new Blob(chunks,{type:mime}); const j=await call("transcribe",{audio:await blobToBase64(b),mime,lang:sel.value}); if(j.text){ inp.value=j.text; inp.focus(); st.textContent="✓ Check and save"; } else st.textContent="Could not hear it – try again."; }catch(e){ st.textContent=errText(e); } };
      rec.start(); btn.textContent="⏹ Stop"; st.textContent="🔴 Listening… tap Stop when done"; tm=setTimeout(()=>rec&&rec.stop(),20000);
    }catch(e){ st.textContent="Microphone not allowed – allow it in the browser settings."; } };
 }catch(e){} return r; }; }catch(e){}
})();
`;
const i = s.lastIndexOf('\n})();');
if (i < 0) { console.error('[field-tools] end of app not found'); process.exit(1); }
s = s.slice(0, i) + '\n' + code + s.slice(i);
fs.writeFileSync(f, s);
console.log('[field-tools] offline queue, shoot-next, photo check, voice caption');
