/**
 * Runs last in the front end build. Every photo subfolder gets a "Take photo" button that opens the
 * phone's live camera inside the app. Each photo is stamped with site, subfolder, GPS location,
 * date/time (IST) and the engineer's name, resized to max 1600 px, and uploaded into that subfolder.
 * The shutter only works once the phone has a GPS fix.
 */
import fs from 'node:fs';
import path from 'node:path';

const appPath = path.join(process.cwd(), 'public', 'assets', 'app.js');
const log = (...a) => console.log('[site-camera]', ...a);
let app = fs.readFileSync(appPath, 'utf8');
if (app.includes('function camBtn(')) { log('already applied'); process.exit(0); }

const from = `(canUp? '<div class="drop" id="drop"`;
const n = app.split(from).length - 1;
if (n !== 1) { log('NOT applied (found ' + n + ' times). Stopping the build.'); process.exit(1); }
app = app.replace(from, () => `(canUp? camBtn(folder)+'<div class="drop" id="drop"`);

const helpers = String.raw`
/* ---------- live camera with GPS stamp, one per photo subfolder ---------- */
function camBtn(folder){
  const t=tplFor(folder.name); if(t&&(t.doc||t.table)) return '';
  return '<button type="button" class="btn pri" data-cam-open="1" style="width:100%;justify-content:center;padding:16px;font-size:17px;margin:0 0 10px">📷 Take photo with camera (GPS)</button>';
}
const CAM={stream:null,gps:null,watch:null,shot:null,saved:0};
const camIst=d=>new Date(d).toLocaleString("en-GB",{timeZone:"Asia/Kolkata",day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",hour12:false}).replace(",","");
function camEl(){
  let c=document.getElementById("pcam"); if(c) return c;
  const st=document.createElement("style"); st.textContent=
   "#pcam{position:fixed;inset:0;background:#000;z-index:9999;display:flex;flex-direction:column;color:#fff;font-family:system-ui,sans-serif}"+
   "#pcam .w{position:relative;flex:1;min-height:0;display:flex}#pcam video,#pcam img{flex:1;width:100%;min-height:0;object-fit:contain;background:#000}"+
   "#pcam .tp{position:absolute;top:0;left:0;right:0;padding:12px;padding-top:max(12px,env(safe-area-inset-top));display:flex;gap:8px;align-items:center;background:linear-gradient(rgba(0,0,0,.65),transparent);z-index:2;font-size:13px;line-height:1.35}"+
   "#pcam .tp div{flex:1}#pcam .cb{background:rgba(255,255,255,.18);color:#fff;border:0;border-radius:10px;padding:10px 14px;font-size:14px;min-width:80px}"+
   "#pcam .bar{padding:14px 20px calc(18px + env(safe-area-inset-bottom));display:flex;align-items:center;justify-content:space-between}"+
   "#pcam .sh{width:76px;height:76px;border-radius:50%;border:5px solid #fff;background:#fff;box-shadow:inset 0 0 0 4px #000}#pcam .sh:disabled{opacity:.35}"+
   "#pcam .ok{background:#16a34a;color:#fff;border:0;border-radius:12px;padding:14px 26px;font-size:16px;font-weight:700}"+
   "#pcam .gr{position:absolute;inset:0;pointer-events:none;background:linear-gradient(to right,transparent 33.2%,rgba(255,255,255,.35) 33.3%,transparent 33.5%,transparent 66.5%,rgba(255,255,255,.35) 66.6%,transparent 66.8%),linear-gradient(to bottom,transparent 33.2%,rgba(255,255,255,.35) 33.3%,transparent 33.5%,transparent 66.5%,rgba(255,255,255,.35) 66.6%,transparent 66.8%)}"+
   "#pcam .msg{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);text-align:center;max-width:90%;font-size:15px}";
  document.head.appendChild(st);
  c=document.createElement("div"); c.id="pcam"; c.hidden=true;
  c.innerHTML='<div class="tp"><div><b id="pc-where"></b><br><span id="pc-gps">Waiting for GPS…</span></div><button class="cb" id="pc-flip" style="min-width:auto" title="Switch front / back camera">🔄</button><button class="cb" id="pc-grid" style="min-width:auto">▦</button><button class="cb" id="pc-x" style="min-width:auto">✕</button></div>'+
   '<div class="w"><video id="pc-v" playsinline autoplay muted></video><img id="pc-i" hidden alt=""><div class="gr" id="pc-g"></div><div class="msg" id="pc-m" hidden></div></div>'+
   '<div class="bar" id="pc-live"><span class="cb" id="pc-n" style="text-align:center">0 saved</span><button class="sh" id="pc-sh" disabled aria-label="Take photo"></button><button class="cb" id="pc-done">Done</button></div>'+
   '<div class="bar" id="pc-rev" hidden><button class="cb" id="pc-re">↺ Retake</button><button class="ok" id="pc-save">✓ Save</button><button class="cb" id="pc-rot" title="Rotate photo">⟳ Rotate</button></div>'+
   '<input type="file" id="pc-f" accept="image/*" capture="environment" hidden>';
  document.body.appendChild(c);
  c.querySelector("#pc-x").onclick=camClose; c.querySelector("#pc-done").onclick=camClose;
  c.querySelector("#pc-grid").onclick=()=>{ const g=c.querySelector("#pc-g"); g.hidden=!g.hidden; try{localStorage.setItem("pc_grid",g.hidden?"0":"1");}catch(e){} };
  c.querySelector("#pc-sh").onclick=()=>{ const v=c.querySelector("#pc-v"); if(!v.videoWidth) return toast("Camera not ready yet."); if(!CAM.gps) return toast("Waiting for GPS location…"); camRaw(v,v.videoWidth,v.videoHeight); };
  c.querySelector("#pc-flip").onclick=()=>{ CAM.face=CAM.face==="user"?"environment":"user"; camStart(); };
  c.querySelector("#pc-rot").onclick=()=>{ if(!CAM.raw) return; CAM.rot=((CAM.rot||0)+90)%360; camProcess(CAM.raw,CAM.raw.width,CAM.raw.height); };
  c.querySelector("#pc-re").onclick=camLive; c.querySelector("#pc-save").onclick=camSave;
  c.querySelector("#pc-f").onchange=async e=>{ const f=e.target.files[0]; e.target.value=""; if(!f) return;
    if(Date.now()-f.lastModified>3*60e3) return toast("Only a photo taken just now is allowed. Please take a new photo.");
    if(!CAM.gps) return toast("Waiting for GPS location…");
    try{ const b=await createImageBitmap(f,{imageOrientation:"from-image"}); camRaw(b,b.width,b.height); }catch(err){ toast("Could not read the photo."); } };
  return c;
}
function camGps(){
  const c=camEl(), set=(g,m)=>{ CAM.gps=g; c.querySelector("#pc-gps").textContent=g? "📍 "+g.lat.toFixed(6)+", "+g.lng.toFixed(6)+"  ±"+g.acc+" m" : m; c.querySelector("#pc-sh").disabled=!g||!CAM.stream; };
  if(!navigator.geolocation) return set(null,"No GPS on this device");
  if(CAM.watch!=null){ set(CAM.gps,"Waiting for GPS…"); return; }
  CAM.watch=navigator.geolocation.watchPosition(p=>set({lat:p.coords.latitude,lng:p.coords.longitude,acc:Math.round(p.coords.accuracy)}),
    e=>set(null,e.code===1?"Location blocked – allow Location for this site in browser settings":"Searching GPS…"),{enableHighAccuracy:true,maximumAge:5000,timeout:30000});
}
async function camOpen(){
  const site=S.sites.find(s=>s.id===S.siteId), f=site&&(site.subfolders||[]).find(x=>x.id===S.folderId); if(!f) return;
  const c=camEl(); CAM.site=site; CAM.folder=f; CAM.saved=0; c.querySelector("#pc-n").textContent="0 saved";
  c.querySelector("#pc-where").textContent=site.code+" › "+f.name; c.hidden=false; document.body.style.overflow="hidden";
  try{ c.querySelector("#pc-g").hidden=localStorage.getItem("pc_grid")==="0"; }catch(e){}
  camLive(); camGps();
  const m=c.querySelector("#pc-m");
  const fb=why=>{ m.innerHTML=esc(why)+'<br><br><button class="ok" id="pc-fb">📷 Open phone camera</button><br><br><span style="font-size:12px;opacity:.8">Only a photo taken now is accepted.</span>'; m.hidden=false; m.querySelector("#pc-fb").onclick=()=>c.querySelector("#pc-f").click(); };
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia) return fb("This browser cannot open the camera inside the page.");
  CAM.fb=fb; await camStart();
}
async function camStart(){
  const c=camEl(), m=c.querySelector("#pc-m"), v=c.querySelector("#pc-v");
  if(CAM.stream){ CAM.stream.getTracks().forEach(t=>t.stop()); CAM.stream=null; }
  const face=CAM.face||"environment"; v.style.transform=face==="user"?"scaleX(-1)":"";
  try{ CAM.stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:face},width:{ideal:1920},height:{ideal:1440}}});
    v.srcObject=CAM.stream; await v.play().catch(()=>{}); m.hidden=true;
  }catch(e){ CAM.fb&&CAM.fb(e&&e.name==="NotAllowedError"?"Camera permission was blocked.":"Could not open the camera."); }
  camGps();
}
function camRaw(src,w,h){
  const k=Math.min(1,1600/Math.max(w,h)), cv=document.createElement("canvas"); cv.width=Math.round(w*k); cv.height=Math.round(h*k);
  const x=cv.getContext("2d"); if(src.tagName==="VIDEO"&&CAM.face==="user"){ x.translate(cv.width,0); x.scale(-1,1); } x.drawImage(src,0,0,cv.width,cv.height);
  CAM.raw=cv; CAM.rot=0; camProcess(cv,cv.width,cv.height);
}
function camLive(){ const c=camEl(); CAM.shot=null; c.querySelector("#pc-v").hidden=false; c.querySelector("#pc-i").hidden=true; c.querySelector("#pc-live").hidden=false; c.querySelector("#pc-rev").hidden=true; c.querySelector("#pc-g").style.display=""; if(!CAM.stream&&c.querySelector("#pc-m").innerHTML) c.querySelector("#pc-m").hidden=false; }
function camClose(){ const c=camEl(); if(CAM.stream) CAM.stream.getTracks().forEach(t=>t.stop()); CAM.stream=null; CAM.shot=null; c.querySelector("#pc-v").srcObject=null; c.hidden=true; document.body.style.overflow=""; }
function camFit(x,t,px,py,mw){ while(x.measureText(t).width>mw&&t.length>10) t=t.slice(0,-2); x.fillText(t,px,py); }
function camProcess(src,w,h){
  if(CAM.rot){ const r=CAM.rot, t=document.createElement("canvas"), sw=r%180?h:w, sh=r%180?w:h; t.width=sw; t.height=sh;
    const tx=t.getContext("2d"); tx.translate(sw/2,sh/2); tx.rotate(r*Math.PI/180); tx.drawImage(src,-w/2,-h/2); src=t; w=sw; h=sh; }
  const k=Math.min(1,1600/Math.max(w,h)), W=Math.round(w*k), H=Math.round(h*k);
  const cv=document.createElement("canvas"); cv.width=W; cv.height=H; const x=cv.getContext("2d");
  x.imageSmoothingEnabled=true; x.imageSmoothingQuality="high"; x.filter="contrast(1.04) saturate(1.05)"; x.drawImage(src,0,0,W,H); x.filter="none";
  const g=CAM.gps, fs=Math.max(13,Math.round(Math.min(W,H)*0.026)), pad=Math.round(fs*0.7), bh=fs*2+pad*2+Math.round(fs*0.35);
  const gr=x.createLinearGradient(0,H-bh-fs,0,H); gr.addColorStop(0,"rgba(0,0,0,0)"); gr.addColorStop(0.35,"rgba(0,0,0,.55)"); gr.addColorStop(1,"rgba(0,0,0,.7)");
  x.fillStyle=gr; x.fillRect(0,H-bh-fs,W,bh+fs); x.fillStyle="#fff"; x.shadowColor="rgba(0,0,0,.6)"; x.shadowBlur=2;
  const ff="system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif";
  x.font="600 "+fs+"px "+ff; camFit(x,CAM.site.code+" "+CAM.site.name+"  ›  "+CAM.folder.name,pad,H-pad-fs-Math.round(fs*0.35),W-pad*2);
  x.font="400 "+Math.round(fs*0.86)+"px "+ff; camFit(x,"📍 "+g.lat.toFixed(6)+", "+g.lng.toFixed(6)+" ±"+g.acc+"m   🕒 "+camIst(new Date())+" IST   👷 "+(S.myName||""),pad,H-pad,W-pad*2);
  cv.toBlob(b=>{ if(!b) return toast("Could not process this photo.");
    const c=camEl(); CAM.shot=b; const im=c.querySelector("#pc-i"); if(im.src) URL.revokeObjectURL(im.src); im.src=URL.createObjectURL(b);
    c.querySelector("#pc-v").hidden=true; im.hidden=false; c.querySelector("#pc-live").hidden=true; c.querySelector("#pc-rev").hidden=false; c.querySelector("#pc-m").hidden=true; c.querySelector("#pc-g").style.display="none";
  },"image/jpeg",0.86);
}
async function camSave(){
  if(!CAM.shot) return; const c=camEl(), b=c.querySelector("#pc-save"); b.disabled=true; b.textContent="Saving…";
  const d=new Date(Date.now()+5.5*3600e3).toISOString().replace(/[-:]/g,"").replace("T","_").slice(0,15);
  const file=new File([CAM.shot],CAM.site.code+"_"+String(CAM.folder.name).replace(/[^\w]+/g,"_")+"_"+d+".jpg",{type:"image/jpeg",lastModified:Date.now()});
  try{ await uploadFiles([file]); const q=(S.queue||[]).filter(x=>x.name===file.name).pop();
    if(q&&q.cls==="err"){ toast(q.msg); return; } CAM.saved++; c.querySelector("#pc-n").textContent=CAM.saved+" saved"; toast("✓ Photo saved"); camLive(); }
  finally{ b.disabled=false; b.textContent="✓ Save"; }
}
document.addEventListener("click",e=>{ const b=e.target.closest&&e.target.closest("[data-cam-open]"); if(b){ e.preventDefault(); camOpen(); } });
`;
const end = app.lastIndexOf('})();');
app = app.slice(0, end) + helpers + app.slice(end);
fs.writeFileSync(appPath, app);
log('camera added to photo subfolders');
