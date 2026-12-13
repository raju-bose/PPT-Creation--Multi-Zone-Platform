// Low-signal mode: on a slow connection (2G / data saver / under 0.7 Mbps) a small copy of each photo is uploaded at once
// so the photo place counts as done; the full photo is kept on the phone and replaces it when the signal is good.
// Inserted before `async function twoStepDlg(){`. Idempotent (marker __plus6).
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__plus6')) { console.log('[plus6] already applied'); process.exit(0); }
const anchor = 'async function twoStepDlg(){';
for (const a of [anchor, 'const API={', 'upsertLocal(']) if (!s.includes(a)) { console.log('[plus6] anchor missing: ' + a + '. Stopping the build.'); process.exit(1); }
const code = String.raw`/*__plus6*/
(function(){
  const LS={db:null,busy:false};
  const slow=()=>{ try{ if(localStorage.getItem("p6-lowsig")==="1") return true; const c=navigator.connection; return !!(c&&(c.saveData||/(^|-)2g$/.test(String(c.effectiveType||""))||(c.downlink&&c.downlink<0.7))); }catch(e){ return false; } };
  function db(){ if(LS.db) return LS.db; LS.db=new Promise((ok,no)=>{ const r=indexedDB.open("ppt-full",1); r.onupgradeneeded=()=>r.result.createObjectStore("q",{keyPath:"id"}); r.onsuccess=()=>ok(r.result); r.onerror=()=>no(r.error); }); return LS.db; }
  async function tx(mode,fn){ const d=await db(); return new Promise((ok,no)=>{ const t=d.transaction("q",mode), st=t.objectStore("q"); const out=fn(st); t.oncomplete=()=>ok(out&&out.result!==undefined?out.result:out); t.onerror=()=>no(t.error); }); }
  const all=async()=>{ try{ return (await tx("readonly",st=>st.getAll()))||[]; }catch(e){ return []; } };
  function badge(n){ let b=document.getElementById("p6-full");
    if(!n){ if(b) b.remove(); return; }
    if(!b){ b=document.createElement("button"); b.type="button"; b.id="p6-full"; b.style.cssText="position:fixed;left:10px;bottom:calc(var(--ux-dock-h,0px) + 116px);z-index:60;border:0;border-radius:18px;padding:8px 12px;background:#6a1b9a;color:#fff;font:600 13px system-ui;box-shadow:0 2px 8px #0004"; b.onclick=()=>flush(true); document.body.appendChild(b); }
    b.textContent="📶 "+n+" full-size photo"+(n>1?"s":"")+" to send on better signal"; }
  const count=async()=>{ const n=(await all()).length; badge(n); return n; };
  function small(blob){ return new Promise(ok=>{ const u=URL.createObjectURL(blob),i=new Image(); i.onload=()=>{ const k=Math.min(1,1024/Math.max(i.width,i.height)),c=document.createElement("canvas"); c.width=Math.round(i.width*k); c.height=Math.round(i.height*k); c.getContext("2d").drawImage(i,0,0,c.width,c.height); URL.revokeObjectURL(u); c.toBlob(b=>ok(b),"image/jpeg",0.6); }; i.onerror=()=>{ URL.revokeObjectURL(u); ok(null); }; i.src=u; }); }
  const up0=API.upload.bind(API);
  API.upload=async function(siteId,folderId,blob,type,fileName){
    if(!/^image\/(jpeg|png|webp)$/.test(type||"")||!blob||blob.size<350000||!slow()) return up0(siteId,folderId,blob,type,fileName);
    const lite=await small(blob); if(!lite||lite.size>=blob.size) return up0(siteId,folderId,blob,type,fileName);
    const before=new Set(S.photos.map(x=>x.id));
    const r=await up0(siteId,folderId,lite,"image/jpeg",fileName.replace(/\.\w+$/,"")+".jpg");
    const ph=S.photos.find(x=>!before.has(x.id)&&x.siteId===siteId&&x.folderId===folderId);
    if(ph){ try{ await tx("readwrite",st=>st.put({id:ph.id,blob,type,at:Date.now()})); count(); if(!LS.told){ LS.told=1; toast("📶 Weak signal: a small copy was saved. The full photo goes up when the signal is better."); } }catch(e){} }
    return r; };
  async function flush(manual){
    if(LS.busy||navigator.onLine===false) return; if(slow()&&!manual) return;
    LS.busy=true; let n=0;
    try{ for(const it of await all()){
        try{ const u=await call("replaceUrl",{id:it.id,size:it.blob.size});
          const r=await fetch(u.url,{method:"PUT",headers:{"content-type":it.type||"image/jpeg","x-upsert":"true"},body:it.blob});
          if(!r.ok) throw new Error("Upload failed ("+r.status+")");
          await call("replaceDone",{id:it.id,size:it.blob.size}); await tx("readwrite",st=>st.delete(it.id)); n++;
          const ph=S.photos.find(x=>x.id===it.id); if(ph) ph.sizeBytes=it.blob.size; }
        catch(e){ if(/no longer exists|Only the person|Only photos/i.test(String(e&&e.message))) await tx("readwrite",st=>st.delete(it.id)); else break; } } }
    finally{ LS.busy=false; }
    const left=await count(); if(n) toast("✓ "+n+" full-size photo"+(n>1?"s":"")+" sent"+(left?" · "+left+" waiting":""));
    else if(manual&&left) toast("Signal still weak – will retry automatically"); }
  try{ navigator.connection&&navigator.connection.addEventListener("change",()=>setTimeout(()=>flush(),2000)); }catch(e){}
  window.addEventListener("online",()=>setTimeout(()=>flush(),3000));
  setInterval(()=>flush(),90000); setTimeout(()=>count().then(n=>{ if(n) flush(); }),5000);
  /* manual switch in the camera: phones that do not report their signal (iPhone) can turn it on by hand */
  setInterval(()=>{ const pc=document.getElementById("pcam"); if(!pc||pc.hidden) return; let b=document.getElementById("p6-sw");
    if(!b){ b=document.createElement("button"); b.type="button"; b.id="p6-sw"; b.style.cssText="position:absolute;left:10px;top:64px;z-index:5;border:0;border-radius:16px;padding:6px 10px;font:600 12px system-ui;color:#fff;box-shadow:0 2px 8px #0006";
      b.onclick=()=>{ const on=localStorage.getItem("p6-lowsig")==="1"; localStorage.setItem("p6-lowsig",on?"0":"1"); toast(on?"Low-signal mode off":"Low-signal mode on: small copy now, full photo later"); }; pc.appendChild(b); }
    const on=localStorage.getItem("p6-lowsig")==="1", auto=!on&&slow(); b.textContent=on?"📶 Low-signal: ON":auto?"📶 Weak signal (auto)":"📶 Low-signal: off"; b.style.background=on||auto?"#6a1b9a":"#0008"; },1500);
})();
`;
s = s.replace(anchor, code + anchor);
fs.writeFileSync(p, s);
console.log('[plus6] applied');
