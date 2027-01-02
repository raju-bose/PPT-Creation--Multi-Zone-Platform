/* 🎥 Site videos on the Material Reconciliation sheet.
   The video is shrunk on the phone before upload (about 640 px wide, ~0.7 Mbps) so it uses little mobile data,
   then goes straight to storage (bucket mat-videos) and is recorded in table mat_videos. */
(function(){
const MAXW=640,VBPS=700000,ABPS=64000,MAX_SECS=300,MAX_BYTES=50*1024*1024;
const mb=b=>(b/1048576).toFixed(b<10485760?1:0)+' MB';
const e=v=>String(v==null?'':v).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
async function mapi(action,p){const r=await fetch('/api/materials',{method:'POST',headers:{'content-type':'application/json'},credentials:'same-origin',body:JSON.stringify({action,...p})});const j=await r.json().catch(()=>({ok:false,error:'Server error'}));if(!j.ok)throw new Error(j.error||'Error');return j}
function pickMime(){if(!window.MediaRecorder)return'';for(const m of['video/mp4;codecs=avc1,mp4a','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm','video/mp4'])if(MediaRecorder.isTypeSupported(m))return m;return''}
/* Re-encode a video file in the browser. It plays once (muted to the speaker) while being recorded smaller. */
function compress(file,onp){return new Promise((res,rej)=>{
  const mime=pickMime();if(!mime)return rej(new Error('nocompress'));
  const v=document.createElement('video');v.playsInline=true;v.preload='auto';v.src=URL.createObjectURL(file);
  let done=false;const fail=err=>{if(done)return;done=true;URL.revokeObjectURL(v.src);rej(err)};
  v.onerror=()=>fail(new Error('nocompress'));
  v.onloadedmetadata=async()=>{
    try{
      const dur=v.duration||0;if(dur>MAX_SECS)return fail(new Error('The video is longer than 5 minutes. Please record a shorter video.'));
      const w=Math.max(2,Math.round(v.videoWidth*Math.min(1,MAXW/v.videoWidth)/2)*2),h=Math.max(2,Math.round(v.videoHeight*Math.min(1,MAXW/v.videoWidth)/2)*2);
      const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');
      const stream=c.captureStream(24);
      let ac=null;try{ac=new (window.AudioContext||window.webkitAudioContext)();const src=ac.createMediaElementSource(v);const dst=ac.createMediaStreamDestination();src.connect(dst);dst.stream.getAudioTracks().forEach(t=>stream.addTrack(t))}catch(_){}
      const rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:VBPS,audioBitsPerSecond:ABPS});const parts=[];
      rec.ondataavailable=x=>{if(x.data&&x.data.size)parts.push(x.data)};
      rec.onstop=()=>{if(done)return;done=true;URL.revokeObjectURL(v.src);try{ac&&ac.close()}catch(_){}res({blob:new Blob(parts,{type:mime.split(';')[0]}),secs:dur})};
      const draw=()=>{if(v.ended||v.paused)return;g.drawImage(v,0,0,w,h);onp&&dur&&onp(Math.min(99,Math.round(v.currentTime*100/dur)));(v.requestVideoFrameCallback?v.requestVideoFrameCallback(draw):requestAnimationFrame(draw))};
      v.onended=()=>{try{rec.stop()}catch(_){}};
      rec.start(1000);await v.play();draw();
    }catch(err){fail(new Error('nocompress'))}
  };
})}
function durOf(file){return new Promise(r=>{const v=document.createElement('video');v.preload='metadata';v.onloadedmetadata=()=>{r(v.duration||0);URL.revokeObjectURL(v.src)};v.onerror=()=>r(0);v.src=URL.createObjectURL(file)})}
async function upload(ro,file,note,st){
  const orig=file.size;let blob=file,secs=0;
  st('🗜 Making the video smaller to save mobile data… keep this screen open.');
  try{const out=await compress(file,p=>st('🗜 Making the video smaller… '+p+'%'));if(out.blob.size>20000&&out.blob.size<orig){blob=out.blob;secs=out.secs}else secs=out.secs}
  catch(err){if(err.message!=='nocompress')throw err;secs=await durOf(file);if(secs>MAX_SECS)throw new Error('The video is longer than 5 minutes. Please record a shorter video.')}
  if(blob.size>MAX_BYTES)throw new Error('The video is still '+mb(blob.size)+' after shrinking. The limit is 50 MB. Please record a shorter video.');
  const mime=blob.type||file.type||'video/mp4';
  st('⬆ Uploading '+mb(blob.size)+(blob!==file?' (was '+mb(orig)+')':'')+'…');
  const u=await mapi('videoUrl',{ro,size:blob.size,mime});
  let r;try{r=await fetch(u.url,{method:'PUT',headers:{'content-type':mime,'x-upsert':'true'},body:blob})}catch(_){throw new Error('Upload failed: no internet. Please try again.')}
  if(!r.ok)throw new Error('Upload failed ('+r.status+'). Please try again.');
  await mapi('videoDone',{ro,path:u.path,name:file.name,note,mime,size:blob.size,origSize:orig,secs});
  return {size:blob.size,orig};
}
async function list(ro,box){
  const l=box.querySelector('.mv-list');l.innerHTML='<i class="mut">Loading videos…</i>';
  try{const j=await mapi('videoList',{ro});
    l.innerHTML=j.videos.length?j.videos.map(v=>`<div style="border:1px solid var(--line);border-radius:8px;padding:8px;background:#fff;max-width:340px">
      <video src="${e(v.url)}" controls preload="metadata" playsinline style="width:100%;max-height:220px;background:#000;border-radius:6px"></video>
      <div style="font-size:12px;margin-top:4px">${v.note?'<b>'+e(v.note)+'</b><br>':''}<span class="mut">${e(v.by)} · ${new Date(v.at).toLocaleString('en-IN')} · ${mb(v.size)}${v.origSize>v.size?' (from '+mb(v.origSize)+')':''}${v.secs?' · '+Math.floor(v.secs/60)+':'+String(v.secs%60).padStart(2,'0'):''}</span></div>
      <div class="bar" style="gap:6px;margin-top:6px"><a class="btn o" href="${e(v.dl||v.url)}" data-mvdl="${e(v.dl||v.url)}" data-mvname="${e(v.name||"video.mp4")}" download>⬇ Download</a>${(typeof VIEWONLY!=="undefined"&&VIEWONLY)?'':`<button class="btn ro" data-mvdel="${e(v.id)}">🗑 Delete</button>`}</div></div>`).join(''):'<i class="mut">No videos yet.</i>';
  }catch(err){l.innerHTML='<span class="bad">⚠ '+e(err.message)+'</span>'}
}
function box(ro){
  const d=document.createElement('div');d.id='mv-box';d.dataset.ro=ro;d.className='noprint';d.style.cssText='margin-top:16px;border:1px solid var(--line);border-radius:8px;padding:12px;background:#fafbfc';
  const ro_=typeof VIEWONLY!=='undefined'&&VIEWONLY;
  d.innerHTML=`<h3 style="margin:0 0 6px">🎥 Site videos</h3>
  ${ro_?'':`<div class="bar" style="gap:6px;flex-wrap:wrap"><input class="mv-note" placeholder="What does the video show? (e.g. rack wiring, canopy camera)" style="flex:1;min-width:220px;padding:7px;border:1px solid var(--line);border-radius:6px">
  <button class="btn" data-mvpick="cam">🎥 Record video</button><button class="btn b" data-mvpick="file">📁 Choose video</button></div>
  <input type="file" class="mv-cam" accept="video/*" capture="environment" hidden><input type="file" class="mv-file" accept="video/*" hidden>
  <p class="mut" style="margin:6px 0"><small>Videos are made smaller on your phone before upload (about 5–10 MB a minute), so they use little mobile data. Up to 5 minutes per video.</small></p>
  <div class="mv-st" style="font-weight:600"></div>`}
  <div class="mv-list" style="display:flex;flex-wrap:wrap;gap:10px;margin-top:8px"></div>`;
  const st=t=>{const x=d.querySelector('.mv-st');if(x)x.textContent=t};
  d.addEventListener('click',async ev=>{
    const p=ev.target.closest('[data-mvpick]');if(p){d.querySelector(p.dataset.mvpick==='cam'?'.mv-cam':'.mv-file').click();return}
    const dl=ev.target.closest('[data-mvdl]');if(dl){ev.preventDefault();const t=dl.textContent;dl.textContent='⏳ Downloading…';
      try{const r=await fetch(dl.dataset.mvdl);if(!r.ok)throw 0;const b=await r.blob();const u=URL.createObjectURL(b);const a=document.createElement('a');a.href=u;
        let n=dl.dataset.mvname||'video';if(!/\.[a-z0-9]{2,4}$/i.test(n))n+=(/webm/.test(b.type)?'.webm':'.mp4');a.download=ro+'_'+n;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}
      catch(_){location.href=dl.dataset.mvdl}finally{dl.textContent=t}return}
    const del=ev.target.closest('[data-mvdel]');if(del){if(!confirm('Delete this video?'))return;try{await mapi('videoDel',{id:del.dataset.mvdel});list(ro,d)}catch(err){alert(err.message)}}
  });
  const onFile=async inp=>{const f=inp.files&&inp.files[0];inp.value='';if(!f)return;
    if(!/^video\//.test(f.type||'video/'))return st('⚠ Please choose a video file.');
    d.querySelectorAll('[data-mvpick]').forEach(b=>b.disabled=true);
    try{const r=await upload(ro,f,(d.querySelector('.mv-note')||{}).value||'',st);st('✔ Video saved ('+mb(r.size)+(r.orig>r.size?', saved '+mb(r.orig-r.size)+' of data':'')+').');const n=d.querySelector('.mv-note');if(n)n.value='';list(ro,d)}
    catch(err){st('⚠ '+err.message)}
    finally{d.querySelectorAll('[data-mvpick]').forEach(b=>b.disabled=false)}};
  d.querySelectorAll('.mv-cam,.mv-file').forEach(i=>i.onchange=()=>onFile(i));
  return d;
}
function ensure(){
  const site=document.getElementById('site');if(!site||site.hidden||typeof CUR==='undefined'||!CUR||!document.querySelector('#site .wrap'))return;
  const ex=document.getElementById('mv-box');
  if(ex&&ex.dataset.ro===CUR&&site.contains(ex))return;
  if(ex)ex.remove();
  if(window.__mvKeep&&window.__mvKeep.dataset.ro===CUR){site.appendChild(window.__mvKeep);return}
  const b=box(CUR);window.__mvKeep=b;site.appendChild(b);list(CUR,b);
}
window.vidShrink=compress;window.vidDur=durOf;
if(!/^\/materials/.test(location.pathname))return;
const site=document.getElementById('site');
if(site)new MutationObserver(()=>ensure()).observe(site,{childList:true,attributes:true,attributeFilter:['hidden']});
})();
