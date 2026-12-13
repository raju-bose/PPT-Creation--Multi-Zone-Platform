// Photo check before Save in the app camera (too dark / blurred / same as a photo already taken), and
// "Send to client" (e-mail the sign-off link, with automatic reminders) in the PPT versions window.
// Inserted before `async function twoStepDlg(){`. Idempotent (marker __plus4).
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__plus4')) { console.log('[plus4] already applied'); process.exit(0); }
const anchor = 'async function twoStepDlg(){';
if (!s.includes(anchor) || !s.includes('function pxVersions(') || !s.includes('function camSave(')) { console.log('[plus4] anchors missing. Stopping the build.'); process.exit(1); }
const code = String.raw`/*__plus4*/
(function(){
  /* ---- photo check before Save ---- */
  const P4={hashes:[],ok:null};
  function p4canvas(blob,max){ return new Promise(ok=>{ const u=URL.createObjectURL(blob),i=new Image(); i.onload=()=>{ const k=Math.min(1,max/Math.max(i.width,i.height)),c=document.createElement("canvas"); c.width=Math.max(9,Math.round(i.width*k)); c.height=Math.max(9,Math.round(i.height*k)); c.getContext("2d").drawImage(i,0,0,c.width,c.height); URL.revokeObjectURL(u); ok(c); }; i.onerror=()=>{ URL.revokeObjectURL(u); ok(null); }; i.src=u; }); }
  function p4quality(c){ const w=c.width,h=Math.round(c.height*0.8),d=c.getContext("2d").getImageData(0,0,w,h).data,g=new Float32Array(w*h); let sum=0;
    for(let i=0;i<w*h;i++){ const v=.299*d[i*4]+.587*d[i*4+1]+.114*d[i*4+2]; g[i]=v; sum+=v; }
    let lap=0,m=0,n=0; for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++){ const i=y*w+x,l=4*g[i]-g[i-1]-g[i+1]-g[i-w]-g[i+w]; lap+=l*l; m+=l; n++; }
    return {bright:sum/(w*h),sharp:n?lap/n-(m/n)*(m/n):0}; }
  /* difference hash of the top 80% (the bottom has the time stamp, which changes on every photo) */
  function p4hash(c){ const t=document.createElement("canvas"); t.width=9; t.height=8; t.getContext("2d").drawImage(c,0,0,c.width,Math.round(c.height*0.8),0,0,9,8);
    const d=t.getContext("2d").getImageData(0,0,9,8).data, b=[]; for(let y=0;y<8;y++) for(let x=0;x<8;x++){ const i=(y*9+x)*4,j=i+4; b.push((d[i]+d[i+1]+d[i+2])>(d[j]+d[j+1]+d[j+2])?1:0); } return b; }
  const p4dist=(a,b)=>a.reduce((n,v,i)=>n+(v!==b[i]?1:0),0);
  function p4ask(html,onSave){ let w=document.getElementById("p4-warn"); if(w) w.remove();
    w=document.createElement("div"); w.id="p4-warn"; w.setAttribute("role","alertdialog");
    w.style.cssText="position:fixed;left:12px;right:12px;bottom:110px;z-index:2147483000;max-width:460px;margin:auto;background:#fff8e1;border:2px solid #f9a825;border-radius:12px;padding:12px;font:15px system-ui;color:#222;box-shadow:0 4px 18px #0006";
    w.innerHTML=html+'<div style="display:flex;gap:8px;margin-top:10px"><button type="button" id="p4-re" style="flex:1.3;padding:12px;border:0;border-radius:8px;background:#0d47a1;color:#fff;font:600 15px system-ui">↺ Retake</button><button type="button" id="p4-keep" style="flex:1;padding:12px;border:1px solid #999;border-radius:8px;background:#fff;font:15px system-ui">Save anyway</button></div>';
    document.body.appendChild(w);
    w.querySelector("#p4-re").onclick=()=>{ w.remove(); const r=document.querySelector("#pcam #pc-re"); if(r) r.click(); };
    w.querySelector("#p4-keep").onclick=()=>{ w.remove(); onSave(); }; }
  document.addEventListener("click",async e=>{
    const b=e.target.closest&&e.target.closest("#pc-save"); if(!b||typeof CAM==="undefined"||!CAM.shot) return;
    if(P4.ok===CAM.shot){ return; }
    e.preventDefault(); e.stopImmediatePropagation();
    const shot=CAM.shot, key=(CAM.site&&CAM.site.id)||"", fname=(CAM.folder&&CAM.folder.name)||"";
    let probs=[], dup=null, h=null;
    try{ const c=await p4canvas(shot,320); if(c){ const q=p4quality(c); if(q.bright<45) probs.push("too dark"); if(q.sharp<25) probs.push("blurred / out of focus");
      h=p4hash(c); dup=P4.hashes.find(x=>x.site===key&&p4dist(x.h,h)<=5)||null; } }catch(err){}
    const save=()=>{ if(h) P4.hashes.push({site:key,folder:fname,h}); if(P4.hashes.length>300) P4.hashes.shift(); P4.ok=shot; b.click(); };
    if(CAM.shot!==shot) return;
    if(!probs.length&&!dup) return save();
    p4ask('<b>⚠ Check this photo</b><br>'+(probs.length?'It looks <b>'+probs.join(" and ")+'</b>. ':'')+(dup?'It looks the <b>same as a photo already saved</b>'+(dup.folder?' in “'+esc(dup.folder)+'”':'')+'. ':'')+'The client may reject it – please retake.',save);
  },true);

  /* ---- Send to client: e-mail the sign-off link (reminders every 3 days until the client signs) ---- */
  const pv0=pxVersions;
  pxVersions=async function(site){
    const r=pv0.apply(this,arguments);
    try{ const sl=document.getElementById("px-sl"); if(sl&&S.canPPT&&!document.getElementById("px-send")){
      const b=document.createElement("button"); b.type="button"; b.className="btn pri"; b.id="px-send"; b.textContent="📧 Send to client"; sl.parentNode.insertBefore(b,sl);
      b.onclick=()=>{ const box=document.getElementById("px-so"); if(!box) return; const last=localStorage.getItem("p4-client:"+site.code)||"";
        box.innerHTML='<div class="banner" style="display:block"><b>E-mail the sign-off link to the client</b><br><span class="muted">The zone coordinators get a copy. If the client has not signed, a reminder goes every 3 days (up to 3).</span>'+
          '<label style="display:block;margin-top:8px">Client e-mail<input id="p4-to" type="email" style="width:100%" value="'+esc(last)+'" placeholder="name@company.com"></label>'+
          '<label style="display:block;margin-top:6px">Extra copy to (optional)<input id="p4-cc" style="width:100%" placeholder="a@x.com, b@y.com"></label>'+
          '<div style="margin-top:8px;display:flex;gap:8px;align-items:center"><button type="button" class="btn pri" id="p4-go">Send</button><span id="p4-msg" class="muted"></span></div><div id="p4-hist" style="margin-top:8px"></div></div>';
        const hist=list=>{ const el=document.getElementById("p4-hist"); if(el) el.innerHTML=(list||[]).length?'<b>Sent before:</b><br>'+list.map(x=>esc(new Date(x.sent_at).toLocaleString("en-IN"))+" → "+esc(x.to_email)+" by "+esc(x.sent_by)+(x.reminders?" · "+x.reminders+" reminder"+(x.reminders>1?"s":""):"")+(x.done?" · closed":" · waiting for sign-off")).join("<br>"):""; };
        fetch("/api/signoff",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({action:"link",siteId:site.id})}).then(x=>x.json()).then(j=>{ if(j.ok) hist(j.sends); }).catch(()=>{});
        document.getElementById("p4-go").onclick=async()=>{ const msg=document.getElementById("p4-msg"), to=document.getElementById("p4-to").value.trim(), cc=document.getElementById("p4-cc").value.trim(), go=document.getElementById("p4-go");
          go.disabled=true; msg.textContent="Sending…";
          try{ const j=await fetch("/api/signoff",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({action:"send",siteId:site.id,to,cc})}).then(x=>x.json());
            if(!j.ok) throw new Error(j.error||"Server problem"); localStorage.setItem("p4-client:"+site.code,to);
            msg.textContent="✅ Sent to "+j.to+(j.cc&&j.cc.length?" (copy: "+j.cc.length+")":""); hist(j.sends); }
          catch(err){ msg.textContent="❌ "+errText(err); }
          go.disabled=false; }; };
    } }catch(e){}
    return r; };
})();
`;
s = s.replace(anchor, code + anchor);
fs.writeFileSync(p, s);
console.log('[plus4] applied');
