// Interactive pack 1 on the site page: 💬 site chat, 🤖 ask AI about this site, 🔳 QR code,
// 🆚 before/after slider, ✏️ draw on a photo, 🎤 voice commands (English / Hindi).
import fs from "fs";
const F = "public/assets/app.js";
let s = fs.readFileSync(F, "utf8");
if (s.includes("__interact1")) process.exit(0);
const rep = (a, b) => { if (!s.includes(a)) throw new Error("interact1: anchor not found: " + a.slice(0, 60)); s = s.replace(a, b); };
rep(`'<button class="btn" data-act="ip-scheme" style="border-color:#1565c0;color:#1565c0">🌐 IP Scheme</button>'+`,
  `'<button class="btn" data-act="ix-chat" style="border-color:#00A44F;color:#00843f">💬 Chat<span class="ix-n" data-ix-n></span></button><button class="btn" data-act="ix-ai">🤖 Ask AI</button><button class="btn" data-act="ix-cmp">🆚 Before / after</button><button class="btn" data-act="ix-draw">✏️ Mark up photo</button><button class="btn" data-act="ix-qr">🔳 QR code</button><button class="btn" data-act="ix-voice">🎤 Voice</button>'+'<button class="btn" data-act="ip-scheme" style="border-color:#1565c0;color:#1565c0">🌐 IP Scheme</button>'+`);
rep(`if(act==="add-tpl") addTemplateFolders();`,
  `if(act&&act.startsWith("ix-")){ IX[act.slice(3)](); return; } /* __interact1 */ if(act==="add-tpl") addTemplateFolders();`);
rep("async function twoStepDlg(){", String.raw`const IX={
  site(){ return S.sites.find(x=>x.id===S.siteId); },
  folders(st){ return (st.subfolders||[]).filter(f=>!String(f.name).startsWith("~NR~")); },
  imgs(st,fid){ return photosOf(st.id).filter(p=>!isPdf(p)&&!isOffice(p)&&(!fid||p.folderId===fid)).sort((a,b)=>(b.uploadedAt||0)-(a.uploadedAt||0)); },
  fname(st,id){ const f=(st.subfolders||[]).find(x=>x.id===id); return f? f.name : ""; },
  /* 💬 site chat */
  async chat(){ const st=IX.site(); if(!st) return;
    modal('<h3>💬 Chat – '+esc(st.code+" "+st.name)+'</h3><div id="ix-msgs" style="max-height:50vh;overflow:auto;border:1px solid var(--line,#ddd);border-radius:8px;padding:8px;margin:0 0 10px;background:var(--bg,#fafafa)">Loading…</div>'+
      '<div class="fld"><label for="ix-f">About folder (optional)</label><select id="ix-f" name="f"><option value="">Whole site</option>'+IX.folders(st).map(f=>'<option value="'+esc(f.id)+'"'+(f.id===S.folderId?' selected':'')+'>'+esc(f.name)+'</option>').join("")+'</select></div>'+
      '<div class="fld"><textarea id="ix-t" name="t" rows="2" placeholder="Message – e.g. Please reshoot the NVR label, it is blurred"></textarea></div><div class="btns" style="justify-content:flex-end"><button type="button" class="btn" id="m-cancel">Close</button><button type="submit" class="btn pri">Send</button></div>',
      async fd=>{ const t=String(fd.get("t")||"").trim(); if(!t) return; try{ await call("comment",{siteId:st.id,folderId:fd.get("f")||"",text:t}); document.getElementById("ix-t").value=""; draw(); }catch(e){ toast(errText(e)); } });
    $("#m-cancel").onclick=closeModal;
    const draw=async()=>{ const box=document.getElementById("ix-msgs"); if(!box) return; try{ const r=await call("comments",{siteId:st.id}); const c=r.comments||[];
      box.innerHTML=c.length? c.map(m=>'<div style="margin:6px 0;'+(m.by_name===S.myName?'text-align:right':'')+'"><div style="display:inline-block;max-width:85%;text-align:left;background:'+(m.by_name===S.myName?'#dff5e7':'#fff')+';border:1px solid #d6e4dc;border-radius:10px;padding:6px 10px"><b>'+esc(m.by_name)+'</b> <span style="font-size:11px;color:#777">'+esc(new Date(+m.at).toLocaleString("en-IN"))+(m.folder_id?' · 📁 '+esc(IX.fname(st,m.folder_id)):'')+'</span><br>'+esc(m.body).replace(/\n/g,"<br>")+'</div></div>').join("") : '<p style="color:#777">No messages yet. Write the first one below.</p>';
      box.scrollTop=box.scrollHeight; lsSet("ix-seen-"+st.id,String(Date.now())); IX.badge(); }catch(e){ box.textContent=errText(e); } };
    draw(); clearInterval(IX.t); IX.t=setInterval(()=>{ if(!document.getElementById("ix-msgs")) return clearInterval(IX.t); draw(); },15000); },
  async badge(){ try{ const since=Number(localStorage.getItem("ix-feed")||0)||Date.now()-7*864e5; const r=await call("commentFeed",{since}); IX.feed=r.feed||[]; }catch(e){ IX.feed=IX.feed||[]; }
    document.querySelectorAll("[data-ix-n]").forEach(el=>{ const st=IX.site(); const seen=st? Number(localStorage.getItem("ix-seen-"+st.id)||0) : 0; const n=st? IX.feed.filter(c=>String(c.site_id)===st.id&&+c.at>seen).length : 0; el.textContent=n? " ("+n+" new)" : ""; }); },
  /* 🤖 AI chat about this site */
  ai(){ const st=IX.site(); if(!st) return; const log=[];
    modal('<h3>🤖 Ask AI – '+esc(st.code+" "+st.name)+'</h3><p style="font-size:13px">Answers come only from this site\'s folders, photos, serial numbers, captions, IP scheme, clearance and material data.</p><div id="ix-ai" style="max-height:45vh;overflow:auto"></div>'+
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0">'+["What is pending at this site?","Show the NVR serial number","Which folders are empty?","Who uploaded the last photos?","What is the IP of the router?"].map(q=>'<button type="button" class="btn" data-ixq="'+esc(q)+'" style="font-size:12px;padding:4px 9px">'+esc(q)+'</button>').join("")+'</div>'+
      '<div class="fld"><input id="ix-q" name="q" placeholder="Type your question…" autocomplete="off"></div><div class="btns" style="justify-content:flex-end"><button type="button" class="btn" id="m-cancel">Close</button><button type="submit" class="btn pri">Ask</button></div>',
      async fd=>{ const q=String(fd.get("q")||"").trim(); if(q) ask(q); });
    $("#m-cancel").onclick=closeModal;
    const box=document.getElementById("ix-ai"), show=()=>{ box.innerHTML=log.map(x=>'<p style="margin:6px 0"><b>'+(x.me?"You":"🤖 AI")+':</b> '+esc(x.t).replace(/\n/g,"<br>")+'</p>').join(""); box.scrollTop=box.scrollHeight; };
    const ask=async q=>{ log.push({me:1,t:q},{t:"…"}); show(); document.getElementById("ix-q").value=""; try{ const r=await call("siteAsk",{siteId:st.id,q}); log[log.length-1].t=r.answer; }catch(e){ log[log.length-1].t="Could not answer: "+errText(e); } show(); };
    document.querySelectorAll("[data-ixq]").forEach(b=>b.onclick=()=>ask(b.dataset.ixq)); document.getElementById("ix-q").focus(); },
  /* 🔳 QR code to open this site */
  async qr(){ const st=IX.site(); if(!st) return; const url=location.origin+location.pathname+"#site="+encodeURIComponent(st.code);
    modal('<h3>🔳 QR code – '+esc(st.code+" "+st.name)+'</h3><p style="font-size:13px">Print it and stick it at the site. Scanning opens this site folder on the platform (after sign-in).</p><div id="ix-qr" style="text-align:center;margin:10px 0"></div><p style="text-align:center;font-size:12px;word-break:break-all">'+esc(url)+'</p><div class="btns" style="justify-content:flex-end"><button type="button" class="btn" id="m-cancel">Close</button><button type="button" class="btn pri" id="ix-pr">🖨 Print</button></div>',()=>{});
    $("#m-cancel").onclick=closeModal;
    try{ await loadScript("https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js"); const q=window.qrcode(0,"M"); q.addData(url); q.make(); document.getElementById("ix-qr").innerHTML=q.createImgTag(7,10); }catch(e){ toast(errText(e)); }
    $("#ix-pr").onclick=()=>{ const w=window.open("","_blank"); if(!w) return; w.document.write('<html><body style="font-family:Arial;text-align:center;padding:40px"><h1>'+esc(st.code)+'</h1><h2>'+esc(st.name)+'</h2>'+document.getElementById("ix-qr").innerHTML.replace(/width="\d+"/,'width="360"').replace(/height="\d+"/,'height="360"')+'<p>Scan to open this site on the platform</p></body></html>'); w.document.close(); setTimeout(()=>w.print(),400); }; },
  /* 🆚 before / after slider */
  cmp(){ const st=IX.site(); if(!st) return; const ims=IX.imgs(st,S.folderId); if(ims.length<2){ toast("Open a folder with at least 2 photos to compare (or the site, if it has 2+ photos)."); if(IX.imgs(st).length<2) return; }
    const L=ims.length>=2? ims : IX.imgs(st); const opt=sel=>L.map((p,i)=>'<option value="'+i+'"'+(i===sel?' selected':'')+'>'+esc((IX.fname(st,p.folderId)||"")+" · "+new Date(p.uploadedAt||0).toLocaleString("en-IN")+" · "+(p.uploadedBy||""))+'</option>').join("");
    modal('<h3>🆚 Before / after</h3><div style="display:flex;gap:6px;flex-wrap:wrap;margin:0 0 8px"><label style="flex:1;min-width:200px">Before <select id="ix-a">'+opt(1)+'</select></label><label style="flex:1;min-width:200px">After <select id="ix-b">'+opt(0)+'</select></label></div>'+
      '<div id="ix-cv" style="position:relative;width:100%;aspect-ratio:4/3;overflow:hidden;border-radius:8px;background:#111;touch-action:none;user-select:none"><img id="ix-ia" style="position:absolute;inset:0;width:100%;height:100%;object-fit:contain"><div id="ix-cl" style="position:absolute;inset:0;overflow:hidden;width:50%"><img id="ix-ib" style="position:absolute;left:0;top:0;height:100%;object-fit:contain"></div><div id="ix-ln" style="position:absolute;top:0;bottom:0;left:50%;width:3px;background:#00A44F;box-shadow:0 0 6px #000"><span style="position:absolute;top:50%;left:-14px;width:30px;height:30px;margin-top:-15px;border-radius:50%;background:#00A44F;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700">⇆</span></div><span style="position:absolute;left:8px;top:8px;background:#000a;color:#fff;padding:2px 8px;border-radius:6px;font-size:12px">AFTER</span><span style="position:absolute;right:8px;top:8px;background:#000a;color:#fff;padding:2px 8px;border-radius:6px;font-size:12px">BEFORE</span></div>'+
      '<p style="font-size:12px">Drag across the picture.</p><div class="btns" style="justify-content:flex-end"><button type="button" class="btn" id="m-cancel">Close</button></div>',()=>{});
    $("#m-cancel").onclick=closeModal;
    const cv=document.getElementById("ix-cv"), cl=document.getElementById("ix-cl"), ln=document.getElementById("ix-ln"), ia=document.getElementById("ix-ia"), ib=document.getElementById("ix-ib");
    const set=()=>{ ia.src=photoUrl(L[+document.getElementById("ix-a").value].assetId); ib.src=photoUrl(L[+document.getElementById("ix-b").value].assetId); ib.style.width=cv.clientWidth+"px"; };
    document.getElementById("ix-a").onchange=set; document.getElementById("ix-b").onchange=set; set();
    const mv=e=>{ const r=cv.getBoundingClientRect(); const x=Math.max(0,Math.min(1,((e.touches?e.touches[0].clientX:e.clientX)-r.left)/r.width)); cl.style.width=(x*100)+"%"; ln.style.left=(x*100)+"%"; };
    let down=false; cv.onpointerdown=e=>{ down=true; mv(e); }; window.addEventListener("pointerup",()=>down=false); cv.onpointermove=e=>{ if(down) mv(e); }; },
  /* ✏️ draw on a photo, save it as a new photo in the same folder */
  draw(){ const st=IX.site(); if(!st) return; const L=IX.imgs(st,S.folderId); if(!L.length){ toast("Open a folder with photos first."); return; }
    modal('<h3>✏️ Mark up photo</h3><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:0 0 8px"><select id="ix-p" style="flex:1;min-width:180px">'+L.map((p,i)=>'<option value="'+i+'">'+esc((IX.fname(st,p.folderId)||"")+" · "+new Date(p.uploadedAt||0).toLocaleString("en-IN"))+'</option>').join("")+'</select>'+
      ['pen:✏️ Pen','circle:⭕ Circle','arrow:➡️ Arrow','text:🔤 Text'].map(x=>{ const [k,l]=x.split(":"); return '<button type="button" class="btn" data-ixt="'+k+'" style="padding:4px 9px">'+l+'</button>'; }).join("")+'<input type="color" id="ix-c" value="#ff1e1e" style="width:38px;height:32px;padding:0;border:0"><button type="button" class="btn" id="ix-u">↶ Undo</button></div>'+
      '<canvas id="ix-cnv" style="width:100%;border-radius:8px;touch-action:none;background:#111"></canvas><div class="btns" style="justify-content:flex-end"><button type="button" class="btn" id="m-cancel">Cancel</button><button type="button" class="btn pri" id="ix-sv">💾 Save as new photo</button></div>',()=>{});
    $("#m-cancel").onclick=closeModal;
    const cnv=document.getElementById("ix-cnv"), g=cnv.getContext("2d"); let img=new Image(), tool="circle", ops=[], cur=null;
    const load=()=>{ img=new Image(); img.onload=()=>{ const k=Math.min(1,1600/Math.max(img.width,img.height)); cnv.width=Math.round(img.width*k); cnv.height=Math.round(img.height*k); ops=[]; paint(); }; img.src=photoUrl(L[+document.getElementById("ix-p").value].assetId); };
    const lw=()=>Math.max(4,cnv.width/180);
    const one=(o)=>{ g.strokeStyle=g.fillStyle=o.c; g.lineWidth=lw(); g.lineCap=g.lineJoin="round";
      if(o.t==="pen"){ g.beginPath(); o.p.forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1])); g.stroke(); }
      if(o.t==="circle"){ g.beginPath(); g.ellipse((o.a[0]+o.b[0])/2,(o.a[1]+o.b[1])/2,Math.abs(o.b[0]-o.a[0])/2||1,Math.abs(o.b[1]-o.a[1])/2||1,0,0,7); g.stroke(); }
      if(o.t==="arrow"){ const [x1,y1]=o.a,[x2,y2]=o.b, an=Math.atan2(y2-y1,x2-x1), h=lw()*4; g.beginPath(); g.moveTo(x1,y1); g.lineTo(x2,y2); g.stroke(); g.beginPath(); g.moveTo(x2,y2); g.lineTo(x2-h*Math.cos(an-0.45),y2-h*Math.sin(an-0.45)); g.lineTo(x2-h*Math.cos(an+0.45),y2-h*Math.sin(an+0.45)); g.closePath(); g.fill(); }
      if(o.t==="text"){ const fs=Math.round(cnv.width/22); g.font="bold "+fs+"px Arial"; g.lineWidth=fs/6; g.strokeStyle="#fff"; g.strokeText(o.s,o.a[0],o.a[1]); g.fillText(o.s,o.a[0],o.a[1]); } };
    const paint=()=>{ g.drawImage(img,0,0,cnv.width,cnv.height); ops.forEach(one); if(cur) one(cur); };
    const pt=e=>{ const r=cnv.getBoundingClientRect(); return [(e.clientX-r.left)*cnv.width/r.width,(e.clientY-r.top)*cnv.height/r.height]; };
    cnv.onpointerdown=e=>{ const p=pt(e), c=document.getElementById("ix-c").value; if(tool==="text"){ const t=prompt("Text to write on the photo:"); if(t){ ops.push({t:"text",a:p,s:t,c}); paint(); } return; } cur=tool==="pen"?{t:"pen",p:[p],c}:{t:tool,a:p,b:p,c}; cnv.setPointerCapture(e.pointerId); };
    cnv.onpointermove=e=>{ if(!cur) return; const p=pt(e); if(cur.t==="pen") cur.p.push(p); else cur.b=p; paint(); };
    cnv.onpointerup=()=>{ if(cur){ ops.push(cur); cur=null; paint(); } };
    document.querySelectorAll("[data-ixt]").forEach(b=>b.onclick=()=>{ tool=b.dataset.ixt; document.querySelectorAll("[data-ixt]").forEach(x=>x.classList.toggle("pri",x===b)); });
    document.querySelector('[data-ixt="circle"]').classList.add("pri");
    document.getElementById("ix-u").onclick=()=>{ ops.pop(); paint(); }; document.getElementById("ix-p").onchange=load; load();
    document.getElementById("ix-sv").onclick=async()=>{ if(!ops.length){ toast("Draw something first."); return; } const p=L[+document.getElementById("ix-p").value];
      cnv.toBlob(async b=>{ try{ const keep=S.folderId; S.folderId=p.folderId; closeModal(); await uploadFiles([new File([b],"markup_"+String(p.fileName||"photo").replace(/\.\w+$/,"")+".jpg",{type:"image/jpeg",lastModified:Date.now()})]); S.folderId=keep; toast("✔ Marked-up photo saved in “"+IX.fname(st,p.folderId)+"”"); }catch(e){ toast(errText(e)); } },"image/jpeg",0.9); }; },
  /* 🎤 voice commands */
  voice(){ const SR=window.SpeechRecognition||window.webkitSpeechRecognition; if(!SR){ toast("Voice commands need Chrome on Android or desktop."); return; }
    const hi=(localStorage.getItem("ui_lang")||"")==="hi"; const r=new SR(); r.lang=hi?"hi-IN":"en-IN"; r.interimResults=false; r.maxAlternatives=3;
    toast("🎤 Listening… say “next empty”, “open ATG console”, “take photo”, “chat”, “back”"+(hi?" (हिंदी भी)":""));
    r.onresult=e=>{ const alts=[...e.results[0]].map(a=>a.transcript.toLowerCase().trim()); IX.cmd(alts); };
    r.onerror=e=>toast("Voice: "+(e.error==="not-allowed"?"allow the microphone for this site":e.error)); r.start(); },
  cmd(alts){ const t=alts[0]||"", st=IX.site(), has=re=>alts.some(a=>re.test(a));
    if(has(/^(back|go back|वापस|पीछे)/)){ if(S.folderId){ S.folderId=null; } else S.siteId=null; renderAll(); return toast("🎤 "+t); }
    if(has(/chat|message|चैट|संदेश/)) return IX.chat();
    if(has(/photo|camera|picture|फोटो|फ़ोटो|कैमरा|तस्वीर/)){ const b=document.querySelector("[data-cam-open]"); if(b){ b.click(); return toast("🎤 Opening camera"); } }
    if(!st){ const m=S.sites.find(x=>alts.some(a=>a.replace(/\s+/g,"").includes(String(x.code).toLowerCase()))); if(m){ S.siteId=m.id; S.folderId=null; renderAll(); return toast("🎤 Opened "+m.code); } return toast("🎤 Open a site first (say its code)"); }
    if(has(/next|empty|अगला|खाली/)){ const have=new Set(photosOf(st.id).map(p=>p.folderId)); const f=IX.folders(st).find(x=>!have.has(x.id)); if(f){ S.folderId=f.id; renderAll(); return toast("🎤 Next empty: "+f.name); } return toast("🎤 No empty folder left 👍"); }
    const norm=x=>String(x).toLowerCase().replace(/[^a-z0-9ऀ-ॿ ]/g," ").replace(/\b(open|folder|go to|show|खोलो|फोल्डर)\b/g," ").trim();
    let best=null, sc=0; IX.folders(st).forEach(f=>{ const w=norm(f.name).split(/\s+/).filter(x=>x.length>1&&!/^\d+$/.test(x)); alts.forEach(a=>{ const q=norm(a); const n=w.filter(x=>q.includes(x)).length/Math.max(1,w.length); if(n>sc){ sc=n; best=f; } }); });
    if(best&&sc>=0.5){ S.folderId=best.id; renderAll(); return toast("🎤 Opened "+best.name); }
    toast("🎤 Not understood: “"+t+"”"); }
};
/* QR / links: #site=CODE opens that site */
function ixHash(){ const m=location.hash.match(/site=([^&]+)/); if(!m) return; const code=decodeURIComponent(m[1]).toUpperCase(); const go=()=>{ const st=S.sites.find(x=>String(x.code).toUpperCase()===code); if(st){ S.siteId=st.id; S.folderId=null; renderAll(); history.replaceState(null,"",location.pathname); return true; } return false; };
  if(!go()){ let n=0; const t=setInterval(()=>{ if(go()||++n>60) clearInterval(t); },1000); } }
window.addEventListener("hashchange",ixHash); setTimeout(ixHash,500);
setInterval(()=>{ if(S.siteId&&document.querySelector("[data-ix-n]")) IX.badge(); },60000); setTimeout(()=>IX.badge(),3000);
async function twoStepDlg(){`);
fs.writeFileSync(F, s);
