// Generate PPT dialog extras:
//  - "Download PDF": the same pages as the PPT, printed to PDF (8.5 x 11 in, one page per slide)
//  - every generated PPT is kept on the server (version history) and can be opened again
//  - "Share": on phones, send the finished PPT to WhatsApp / e-mail in one tap
import fs from "fs";
const F = "public/assets/app.js";
let s = fs.readFileSync(F, "utf8");
if (s.includes("__pptExtras")) process.exit(0);
const rep = (a, b) => { if (!s.includes(a)) throw new Error("ppt-extras: anchor not found: " + a.slice(0, 60)); s = s.replace(a, b); };

// 1) buttons in the Generate PPT dialog
rep('<button type="button" class="btn" id="m-cancel">Cancel</button><button type="submit" class="btn pri">Download PPT</button></div>\',',
  '<button type="button" class="btn" id="m-cancel">Cancel</button><button type="button" class="btn" id="m-ver">🕘 Earlier versions</button><button type="button" class="btn" id="m-pdf">📄 Download PDF</button><button type="submit" class="btn pri">Download PPT</button></div>\',');
rep('closeModal(); try{ await exportPPT(siteId,{pending:!!fd.get("pend"),dpr:dprDate}); }catch(e){ toast("Could not build the PPT: "+errText(e)); } });\n  $("#m-cancel").onclick=closeModal;',
  'closeModal(); try{ await exportPPT(siteId,{pending:!!fd.get("pend"),dpr:dprDate}); }catch(e){ toast("Could not build the PPT: "+errText(e)); } });\n  $("#m-cancel").onclick=closeModal; /* __pptExtras */\n' +
  '  $("#m-ver").onclick=()=>{ closeModal(); pxVersions(site); };\n' +
  '  $("#m-pdf").onclick=async()=>{ const f=$("#m-pdf").closest("form"), fd=new FormData(f); const win=window.open("","_blank"); if(win) win.document.write("<p style=\\"font:16px Arial;padding:30px\\">Building the PDF… keep this tab open.</p>"); closeModal(); try{ await exportPPT(siteId,{pending:!!fd.get("pend"),dpr:String(fd.get("dpr")||""),pdf:win||true}); }catch(e){ if(win) win.close(); toast("Could not build the PDF: "+errText(e)); } };');

// 2) PDF instead of PPT: print the same pages
rep('  const deck=buildDeck(site,Object.assign({},opts,{docPages}));\n',
  '  const deck=buildDeck(site,Object.assign({},opts,{docPages}));\n  if(opts&&opts.pdf){ await pxPrint(site,deck,opts.pdf); return; }\n');

// 3) after the PPT is saved: keep the version, offer Share
rep('  await save(safe(site.code+" "+site.name)+" - Installation & Certification Document "+stamp()+".pptx", blob);\n',
  '  await save(safe(site.code+" "+site.name)+" - Installation & Certification Document "+stamp()+".pptx", blob);\n  pxKeep(site,blob,"pptx"); pxShare(safe(site.code+" "+site.name)+" - Installation & Certification Document "+stamp()+".pptx",blob);\n');

rep("async function exportPPT(siteId,opts){ if(prjIs(siteId))", `
async function pxPrint(site,deck,win){
  if(!win||win===true){ win=window.open("","_blank"); }
  if(!win){ toast("Allow pop-ups for this site to download the PDF."); return; }
  toast("Preparing the PDF… "+deck.pages.length+" pages");
  const pages=deck.pages.map(pg=>htmlPage(pg,4/3)).join("").replace(/loading="lazy" /g,"");
  const title=safe(site.code+" "+site.name)+" - Installation & Certification Document "+stamp();
  const d=win.document; d.open();
  d.write('<!doctype html><html><head><meta charset="utf-8"><title>'+esc(title)+'</title><style>@page{size:8.5in 11in;margin:0}html,body{margin:0;padding:0;background:#fff}'+
    '.pg{position:relative;overflow:hidden;page-break-after:always;break-after:page;font-family:Calibri,Carlito,Arial,sans-serif}.pg:last-child{page-break-after:auto;break-after:auto}'+
    '.pg-in{position:absolute;left:0;top:0;width:612px;height:792px;transform-origin:0 0}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}'+
    '#bar{position:fixed;top:0;left:0;right:0;background:#00A44F;color:#fff;font:15px Arial;padding:10px 16px;z-index:9}@media print{#bar{display:none}}</style></head><body>'+
    '<div id="bar">Loading photos… the Save-as-PDF window opens by itself. Choose <b>Save as PDF</b> as the printer.</div>'+pages+'</body></html>');
  d.close();
  const imgs=[...d.images]; let left=imgs.length;
  await new Promise(ok=>{ if(!left) return ok(); const t=setTimeout(ok,60000); imgs.forEach(im=>{ const f=()=>{ if(--left<=0){ clearTimeout(t); ok(); } }; if(im.complete) f(); else { im.onload=f; im.onerror=f; } }); });
  d.getElementById("bar").textContent="Ready – choose “Save as PDF” in the print window. Close this tab when done.";
  setTimeout(()=>{ try{ win.focus(); win.print(); }catch(e){} },300);
  toast("PDF ready – choose “Save as PDF” in the print window");
}
async function pxKeep(site,blob,ext){
  try{ const r=await call("pptVersionUrl",{siteId:site.id,ext});
    const res=await fetch(r.url,{method:"PUT",headers:{"content-type":blob.type||"application/octet-stream","x-upsert":"false"},body:blob});
    if(!res.ok) throw new Error("HTTP "+res.status); }
  catch(e){ console.warn("version not kept",e); }
}
function pxShare(name,blob){
  try{ const file=new File([blob],name,{type:blob.type||"application/vnd.openxmlformats-officedocument.presentationml.presentation"});
    if(!(navigator.canShare&&navigator.canShare({files:[file]}))) return;
    let b=document.getElementById("px-share"); if(b) b.remove();
    b=document.createElement("button"); b.id="px-share"; b.type="button"; b.textContent="📤 Share PPT (WhatsApp / e-mail)";
    b.style.cssText="position:fixed;left:50%;bottom:76px;transform:translateX(-50%);z-index:9999;background:#00A44F;color:#fff;border:0;border-radius:24px;padding:12px 20px;font:600 15px Arial;box-shadow:0 4px 14px rgba(0,0,0,.25)";
    b.onclick=async()=>{ try{ await navigator.share({files:[file],title:name}); }catch(e){} b.remove(); };
    document.body.appendChild(b); setTimeout(()=>b.remove(),120000);
  }catch(e){}
}
async function pxVersions(site){
  modal('<h3>Earlier versions</h3><p>'+esc(site.code+" "+site.name)+'</p><div id="px-v">Loading…</div><div id="px-so" style="margin-top:12px"></div><div class="btns" style="justify-content:flex-end"><button type="button" class="btn" id="px-sl">✍ Client sign-off link</button><button type="button" class="btn" id="m-cancel">Close</button></div>',()=>{});
  $("#m-cancel").onclick=closeModal;
  $("#px-sl").onclick=async()=>{ const box=document.getElementById("px-so"); box.textContent="Making the link…";
    try{ const r=await fetch("/api/signoff",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({action:"link",siteId:site.id})}).then(x=>x.json()); if(!r.ok) throw new Error(r.error||"Server problem");
      const msg="Please review and sign off the Installation & Certification Document for "+site.code+" "+site.name+": "+r.url;
      box.innerHTML='<div class="banner"><div><b>Send this link to the client</b> (valid '+r.days+' days, no login needed):<br><input readonly style="width:100%;margin:6px 0" value="'+esc(r.url)+'"><br>'+
        '<a class="btn" target="_blank" href="https://wa.me/?text='+encodeURIComponent(msg)+'">🟢 WhatsApp</a> <a class="btn" href="mailto:?subject='+encodeURIComponent("Sign-off: "+site.code+" "+site.name)+'&body='+encodeURIComponent(msg)+'">✉ E-mail</a>'+
        (r.history.length? '<p style="margin:8px 0 0"><b>Sign-offs:</b><br>'+r.history.map(x=>(x.decision==="approved"?"✔ Approved":"✎ Changes asked")+" by "+esc(x.client_name)+(x.designation?" ("+esc(x.designation)+")":"")+" · "+esc(new Date(x.at).toLocaleString("en-IN"))+(x.comment?" – "+esc(x.comment):"")).join("<br>")+'</p>' : '<p style="margin:8px 0 0">No sign-off yet.</p>')+'</div></div>'; }
    catch(e){ box.textContent="Could not make the link: "+errText(e); } };
  try{ const r=await call("pptVersions",{siteId:site.id}); const v=r.versions||[]; const box=document.getElementById("px-v"); if(!box) return;
    box.innerHTML=v.length? '<table style="width:100%;border-collapse:collapse;font-size:14px">'+v.map((x,i)=>'<tr style="border-bottom:1px solid #e3e3e3"><td style="padding:6px 4px">'+(i===0?'<b>Latest</b> · ':'')+esc(new Date(x.at).toLocaleString("en-IN"))+'</td><td>'+esc(x.by)+'</td><td>'+(x.size/1048576).toFixed(1)+' MB</td><td style="text-align:right"><a class="btn" href="'+esc(x.url)+'" download>⬇ '+x.kind.toUpperCase()+'</a></td></tr>').join("")+'</table>'
      : '<p class="muted">No saved versions yet. Every PPT generated from now on is kept here.</p>'; }
  catch(e){ const box=document.getElementById("px-v"); if(box) box.textContent="Could not load the versions: "+errText(e); }
}
async function exportPPT(siteId,opts){ if(prjIs(siteId))`);
fs.writeFileSync(F, s);
