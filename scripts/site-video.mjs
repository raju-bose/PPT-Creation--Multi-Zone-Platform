// 🎥 Videos in each site photo subfolder. Kept apart from the photos (table site_videos, bucket mat-videos),
// so they never go into the PPT, photo counts, ZIPs or AI checks. Videos are shrunk on the phone first
// (window.vidShrink from /assets/mat-video.js). Inserted before `async function twoStepDlg(){`. Marker __siteVideo.
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__siteVideo')) { console.log('[site-video] already applied'); process.exit(0); }
const anchor = 'async function twoStepDlg(){';
for (const a of [anchor, 'renderAll', 'async function call(']) if (!s.includes(a)) { console.log('[site-video] anchor missing: ' + a + '. Stopping the build.'); process.exit(1); }
const code = String.raw`/*__siteVideo*/
(function(){
  const MAX_SECS=300, MAX_BYTES=50*1024*1024;
  const mb=b=>(b/1048576).toFixed(b<10485760?1:0)+" MB";
  let keep=null;
  function loadShrink(){ return new Promise(res=>{ if(window.vidShrink) return res(true); const sc=document.createElement("script"); sc.src="/assets/mat-video.js?v=2"; sc.onload=()=>res(!!window.vidShrink); sc.onerror=()=>res(false); document.head.appendChild(sc); }); }
  async function upload(siteId,folderId,file,note,st){
    const orig=file.size; let blob=file, secs=0;
    await loadShrink();
    st("🗜 Making the video smaller to save mobile data… keep this screen open.");
    try{ if(!window.vidShrink) throw new Error("nocompress"); const out=await window.vidShrink(file,p=>st("🗜 Making the video smaller… "+p+"%")); secs=out.secs; if(out.blob.size>20000&&out.blob.size<orig) blob=out.blob; }
    catch(e){ if(e.message!=="nocompress") throw e; secs=window.vidDur? await window.vidDur(file):0; if(secs>MAX_SECS) throw new Error("The video is longer than 5 minutes. Please record a shorter video."); }
    if(blob.size>MAX_BYTES) throw new Error("The video is still "+mb(blob.size)+" after shrinking. The limit is 50 MB. Please record a shorter video.");
    const mime=blob.type||file.type||"video/mp4";
    st("⬆ Uploading "+mb(blob.size)+(blob!==file?" (was "+mb(orig)+")":"")+"…");
    const u=await call("videoUrl",{siteId,folderId,size:blob.size,mime});
    let r; try{ r=await fetch(u.url,{method:"PUT",headers:{"content-type":mime,"x-upsert":"true"},body:blob}); }catch(e){ throw new Error("Upload failed: no internet. Please try again."); }
    if(!r.ok) throw new Error("Upload failed ("+r.status+"). Please try again.");
    await call("videoDone",{siteId,folderId,path:u.path,name:file.name,note,mime,size:blob.size,origSize:orig,secs});
    return {size:blob.size,orig};
  }
  async function list(b){
    const l=b.querySelector(".sv-list"); l.innerHTML='<span class="muted">Loading videos…</span>';
    try{ const r=await call("videoList",{siteId:b.dataset.site,folderId:b.dataset.folder});
      l.innerHTML=r.videos.length? r.videos.map(v=>'<div style="border:1px solid var(--line,#ddd);border-radius:10px;padding:8px;max-width:340px;background:#fff">'+
        '<video src="'+esc(v.url)+'" controls preload="metadata" playsinline style="width:100%;max-height:220px;background:#000;border-radius:6px"></video>'+
        '<div style="font-size:12px;margin-top:4px">'+(v.note?'<b>'+esc(v.note)+'</b><br>':'')+'<span class="muted">'+esc(v.by)+' · '+new Date(v.at).toLocaleString("en-IN")+' · '+mb(v.size)+(v.origSize>v.size?' (from '+mb(v.origSize)+')':'')+(v.secs?' · '+Math.floor(v.secs/60)+':'+String(v.secs%60).padStart(2,"0"):'')+'</span></div>'+
        '<div style="display:flex;gap:6px;margin-top:6px"><a class="btn" href="'+esc(v.url)+'" download target="_blank" rel="noopener">⬇ Download</a>'+((S.canEdit||(S.myName&&String(v.by).toLowerCase()===String(S.myName).toLowerCase()))&&!S.viewOnly?'<button type="button" class="btn danger" data-sv-del="'+esc(v.id)+'">Delete</button>':'')+'</div></div>').join("")
        : '<span class="muted">No videos in this subfolder yet.</span>';
    }catch(e){ l.textContent="Could not load videos: "+errText(e); }
  }
  function box(siteId,folderId){
    const b=document.createElement("div"); b.id="sv-box"; b.dataset.site=siteId; b.dataset.folder=folderId;
    b.style.cssText="margin-top:18px;border:1px solid var(--line,#ddd);border-radius:12px;padding:12px";
    const canUp=!S.viewOnly&&S.db;
    b.innerHTML='<h3 style="margin:0 0 6px">🎥 Videos</h3>'+(canUp?
      '<div style="display:flex;gap:6px;flex-wrap:wrap"><input class="sv-note" placeholder="What does the video show? (optional)" style="flex:1;min-width:200px">'+
      '<button type="button" class="btn pri" data-sv-pick="cam">🎥 Record video</button><button type="button" class="btn" data-sv-pick="file">📁 Choose video</button></div>'+
      '<input type="file" class="sv-cam" accept="video/*" capture="environment" hidden><input type="file" class="sv-file" accept="video/*" hidden>'+
      '<p class="muted" style="margin:6px 0;font-size:12px">Videos are made smaller on your phone before upload, so they use little mobile data. Up to 5 minutes each. Videos are not added to the PPT.</p>'+
      '<div class="sv-st" style="font-weight:600"></div>' : '')+
      '<div class="sv-list" style="display:flex;flex-wrap:wrap;gap:10px;margin-top:8px"></div>';
    const st=t=>{ const x=b.querySelector(".sv-st"); if(x) x.textContent=t; };
    b.addEventListener("click",async ev=>{
      const pk=ev.target.closest("[data-sv-pick]"); if(pk){ b.querySelector(pk.dataset.svPick==="cam"?".sv-cam":".sv-file").click(); return; }
      const d=ev.target.closest("[data-sv-del]"); if(d){ if(!confirm("Delete this video?")) return; try{ await call("videoDel",{id:d.dataset.svDel}); list(b); }catch(e){ toast(errText(e)); } }
    });
    const onFile=async inp=>{ const f=inp.files&&inp.files[0]; inp.value=""; if(!f) return;
      if(f.type&&!/^video\//.test(f.type)) return st("⚠ Please choose a video file.");
      b.querySelectorAll("[data-sv-pick]").forEach(x=>x.disabled=true);
      try{ const r=await upload(siteId,folderId,f,(b.querySelector(".sv-note")||{}).value||"",st); st("✔ Video saved ("+mb(r.size)+(r.orig>r.size?", saved "+mb(r.orig-r.size)+" of data":"")+")."); const n=b.querySelector(".sv-note"); if(n) n.value=""; list(b); }
      catch(e){ st("⚠ "+errText(e)); }
      finally{ b.querySelectorAll("[data-sv-pick]").forEach(x=>x.disabled=false); } };
    b.querySelectorAll(".sv-cam,.sv-file").forEach(i=>i.onchange=()=>onFile(i));
    return b;
  }
  function ensure(){
    const host=document.getElementById("folders-body");
    if(!host||S.view!=="folders"||!S.siteId||!S.folderId){ return; }
    const ex=document.getElementById("sv-box");
    if(ex&&host.contains(ex)&&ex.dataset.site===S.siteId&&ex.dataset.folder===S.folderId) return;
    if(ex) ex.remove();
    if(keep&&keep.dataset.site===S.siteId&&keep.dataset.folder===S.folderId){ host.appendChild(keep); return; }
    keep=box(S.siteId,S.folderId); host.appendChild(keep); list(keep);
  }
  const fb=document.getElementById("folders-body"); if(fb) new MutationObserver(()=>{ try{ ensure(); }catch(e){} }).observe(fb,{childList:true});
  try{ const ra=renderAll; renderAll=function(){ const r=ra.apply(this,arguments); try{ ensure(); }catch(e){} return r; }; }catch(e){}
})();
`;
s = s.replace(anchor, code + anchor);
fs.writeFileSync(p, s);
console.log('[site-video] applied');
