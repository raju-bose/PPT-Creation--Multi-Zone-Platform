/* PPT Projects dashboard – CBG, MDU, C-Store, CCTV Refresh and project types the PPT team adds.
   Separate from NRO: own API (/api/projects), own tables and storage. Same sign-in as the NRO platform. */
(function(){
"use strict";
const LIB={zip:"https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js",
  pdf:"https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js",pdfw:"https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js"};
const BUILTIN=[
  {key:"CBG",name:"CBG Addition",color:"--c-cbg",url:"/templates/cbg.pptx",rules:[
    ["HRF078_MEERUT ROAD","{code}_{name}"],
    ["ADDRESS:MDR-17, KHASRA NO.40//5 NEAR ARYA SWATANTRA SENANI FUEL STATION,KARNAL-MEERUT ROAD, VILLAGE & POST NAGLA MEGHA, TEHSIL & DISTT KARNAL - 132001 HARYANA","ADDRESS: {address}"]]},
  {key:"MDU",name:"MDU Commissioning",color:"--c-mdu",url:"/templates/mdu.pptx",rules:[
    ["PROJECT : MDU / IT & AUTOMATION","PROJECT : MDU / IT & AUTOMATION – {code} {name}"],
    ["Lalitpur, Dist. Sagar, UP-284403","{address}"]]},
  {key:"CSTORE",name:"C-Store",color:"--c-cstore",url:"/templates/cstore.pptx",rules:[
    ["JHT001_BARWADDA","{code}_{name}"],["JHT001","{code}"],
    ["ADDRESS : VILL KOTALDIH,MOUZA NO.178,ANCHAL TOPCHANCHI,DIST DHANBAD-- 828402.","ADDRESS : {address}"]]},
  {key:"CCTV",name:"CCTV Refresh",color:"--c-cctv",url:"",rules:[]}
];
const STATES={east:["Odisha","West Bengal","Bihar","Jharkhand","Assam","Meghalaya","Tripura","Arunachal Pradesh","Nagaland","Manipur","Mizoram","Sikkim","Other"],
  north:["Punjab","Haryana","Himachal Pradesh","Jammu & Kashmir","Ladakh","Rajasthan","Uttar Pradesh","Uttarakhand","Delhi","Chandigarh","Madhya Pradesh","Other"]};
const S={me:null,zone:"east",project:"CBG",siteId:null,sites:[],photos:[],projects:BUILTIN.slice(),urls:{},q:""};
const $=q=>document.querySelector(q);
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const ls={get(k){ try{ return localStorage.getItem("prj-"+k); }catch(e){ return null; } },set(k,v){ try{ localStorage.setItem("prj-"+k,v); }catch(e){} }};
const fmt=t=>t? new Date(t).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"}) : "—";
const safe=s=>String(s).replace(/[\\/:*?"<>|]+/g,"-").trim();
const stamp=()=>{ const d=new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); };
let toastT=0;
function toast(m,ms){ const t=$("#toast"); t.textContent=m; t.hidden=false; clearTimeout(toastT); toastT=setTimeout(()=>t.hidden=true,ms||4500); }
async function api(action,payload){
  let r; try{ r=await fetch("/api/projects",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify(Object.assign({action},payload||{}))}); }
  catch(e){ throw new Error("Cannot reach the server. Check the internet connection."); }
  let j={}; try{ j=await r.json(); }catch(e){ throw new Error("Unexpected server response."); }
  if(r.status===401){ signedOut(); throw new Error("Please sign in again."); }
  if(!j.ok) throw new Error(j.error||"Something went wrong.");
  return j;
}
const LIBP={};
function lib(src,name){ if(window[name]) return Promise.resolve(); return LIBP[src]||(LIBP[src]=new Promise((res,rej)=>{ const s=document.createElement("script"); s.src=src; s.async=true;
  s.onload=()=>res(); s.onerror=()=>{ delete LIBP[src]; s.remove(); rej(new Error("Could not load a helper library. Check the internet connection.")); }; document.head.appendChild(s); })); }
function save(name,blob){ const u=URL.createObjectURL(blob), a=document.createElement("a"); a.href=u; a.download=name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(u),60000); }

/* ---------- data ---------- */
const proj=k=>S.projects.find(p=>p.key===k);
const pc=k=>{ const p=proj(k); return "var("+((p&&p.color)||"--c-x")+")"; };
const siteOf=id=>S.sites.find(s=>s.id===id);
const photosOf=(siteId,folderId)=>S.photos.filter(p=>p.siteId===siteId&&(!folderId||p.folderId===folderId));
function stats(site){ const f=site.subfolders||[]; const done=f.filter(x=>photosOf(site.id,x.id).length).length; return {total:f.length,done,photos:photosOf(site.id).length,pct:f.length?Math.round(done*100/f.length):0}; }
async function refresh(){
  const r=await api("list");
  S.sites=r.sites; S.photos=r.photos;
  const extra=(r.projects||[]).map(p=>({key:p.key,name:p.name,color:"--c-x",url:"/api/projects?f="+encodeURIComponent(p.fileId),rules:p.rules||[],custom:true}));
  S.projects=BUILTIN.map(b=>{ const o=extra.find(x=>x.key===b.key); return o? Object.assign({},b,{url:o.url,rules:o.rules.length?o.rules:b.rules,custom:true}) : b; })
    .concat(extra.filter(x=>!BUILTIN.some(b=>b.key===x.key)));
  if(!proj(S.project)) S.project=S.projects[0].key;
}
async function signedUrls(ids){
  const need=ids.filter(id=>!S.urls[id]||S.urls[id].t<Date.now()-600000);
  for(let i=0;i<need.length;i+=1000){ const r=await api("urls",{fileIds:need.slice(i,i+1000)}); Object.entries(r.urls||{}).forEach(([k,v])=>S.urls[k]={u:v,t:Date.now()}); }
  return id=>S.urls[id]&&S.urls[id].u;
}

/* ---------- PPT template engine ---------- */
const NS_P="http://schemas.openxmlformats.org/presentationml/2006/main", NS_A="http://schemas.openxmlformats.org/drawingml/2006/main",
  NS_R="http://schemas.openxmlformats.org/officeDocument/2006/relationships", NS_PKG="http://schemas.openxmlformats.org/package/2006/relationships",
  T_IMG="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image", EMU=914400;
const parse=t=>new DOMParser().parseFromString(t,"application/xml"), ser=d=>new XMLSerializer().serializeToString(d);
const dirOf=p=>p.slice(0,p.lastIndexOf("/")+1);
function resolve(base,target){ if(target.startsWith("/")) return target.slice(1); const out=[]; (dirOf(base)+target).split("/").forEach(x=>{ if(x==="..") out.pop(); else if(x&&x!==".") out.push(x); }); return out.join("/"); }
const relsPath=p=>dirOf(p)+"_rels/"+p.slice(p.lastIndexOf("/")+1)+".rels";
async function slidePaths(zip){
  const pres=parse(await zip.file("ppt/presentation.xml").async("string")), rels=parse(await zip.file("ppt/_rels/presentation.xml.rels").async("string")), by={};
  [...rels.getElementsByTagNameNS(NS_PKG,"Relationship")].forEach(r=>by[r.getAttribute("Id")]=r.getAttribute("Target"));
  return [...pres.getElementsByTagNameNS(NS_P,"sldId")].map(s=>resolve("ppt/presentation.xml",by[s.getAttributeNS(NS_R,"id")]||"")).filter(p=>zip.file(p));
}
function inFallback(el){ for(let n=el.parentNode;n;n=n.parentNode) if(n.localName==="Fallback") return true; return false; }
function slots(doc){   // photo places: bigger than a logo, not a banner or thin strip; top to bottom, left to right
  return [...doc.getElementsByTagNameNS(NS_P,"pic")].filter(p=>!inFallback(p)).map(pic=>{
    const sp=pic.getElementsByTagNameNS(NS_P,"spPr")[0], xf=sp&&sp.getElementsByTagNameNS(NS_A,"xfrm")[0];
    const off=xf&&xf.getElementsByTagNameNS(NS_A,"off")[0], ext=xf&&xf.getElementsByTagNameNS(NS_A,"ext")[0], blip=pic.getElementsByTagNameNS(NS_A,"blip")[0];
    if(!ext||!blip) return null;
    const cx=+ext.getAttribute("cx"), cy=+ext.getAttribute("cy"), x=off?+off.getAttribute("x"):0, y=off?+off.getAttribute("y"):0;
    if(!cx||!cy||cx*cy/EMU/EMU<1.6||y<EMU*0.45||cx/cy>4||cy/cx>4) return null;
    return {pic,blip,x,y,cx,cy,rid:blip.getAttributeNS(NS_R,"embed")};
  }).filter(Boolean).sort((a,b)=>(Math.abs(a.y-b.y)>EMU*0.4? a.y-b.y : a.x-b.x));
}
const paraText=p=>[...p.getElementsByTagNameNS(NS_A,"t")].map(t=>t.textContent).join("");
function heading(doc){
  const tx=[...doc.getElementsByTagNameNS(NS_A,"p")].map(p=>paraText(p).replace(/\s+/g," ").trim())
    .filter(t=>t.length>1&&!/^project\s*[:\-]/i.test(t)&&!/^page\s*no/i.test(t)&&!/^\d+$/.test(t));
  const sec=tx.find(t=>/^\d+(\s*\.\s*\d+)*\s*[.)\-]?\s*[A-Za-z]/.test(t));
  return String(sec||tx[0]||"").replace(/[\\\/:*?"<>|…]+/g," ").replace(/\s+/g," ").trim().slice(0,48).trim();
}
const T={};
async function tpl(p){
  if(T[p.key]) return T[p.key];
  if(!p.url) throw new Error("The "+p.name+" template has not been added yet.");
  await lib(LIB.zip,"JSZip");
  const r=await fetch(p.url,{credentials:"same-origin"}); if(!r.ok) throw new Error("The "+p.name+" template could not be loaded.");
  const buf=await r.arrayBuffer(), zip=await window.JSZip.loadAsync(buf), paths=await slidePaths(zip), pages=[], used={};
  for(let i=0;i<paths.length;i++){
    const doc=parse(await zip.file(paths[i]).async("string")), n=slots(doc).length; if(!n) continue;
    const h=i===0? "Cover Photo" : (heading(doc)||(pages.length? pages[pages.length-1].folder.replace(/^\d+\s+/,"").replace(/ \(cont\.\)$/,"")+" (cont.)" : "Page "+(i+1)));
    let nm=String(i+1).padStart(2,"0")+" "+h; if(used[nm]) nm+=" ("+(++used[nm])+")"; else used[nm]=1;
    pages.push({slide:i+1,slots:n,folder:nm});
  }
  return T[p.key]={buf,paths,pages};
}
const slideNo=n=>{ const m=/^(\d{1,3})\s/.exec(String(n||"")); return m? +m[1] : 0; };
function fill(t,site){ return t.replace(/\{code\}/g,site.code||"").replace(/\{name\}/g,site.name||"").replace(/\{address\}/g,(site.address||"").replace(/\s*\n\s*/g,", ")); }
function applyRules(doc,rules,site){
  let changed=false;
  const rs=rules.filter(r=>r[0]&&!(/\{address\}/.test(r[1])&&!String(site.address||"").trim())).sort((a,b)=>b[0].length-a[0].length);
  if(!rs.length) return false;
  [...doc.getElementsByTagNameNS(NS_A,"p")].forEach(p=>{
    const ts=[...p.getElementsByTagNameNS(NS_A,"t")]; if(!ts.length) return; const done=new Set();
    rs.forEach(([find,to])=>{
      if(done.has(find)) return; const full=ts.map(t=>t.textContent).join(""); if(!full.includes(find)) return;
      const val=fill(to,site); done.add(find); if(full.includes(val)&&val.includes(find)) return;
      const one=ts.find(t=>t.textContent.includes(find));
      if(one) one.textContent=one.textContent.split(find).join(val); else { ts[0].textContent=full.split(find).join(val); ts.slice(1).forEach(t=>t.textContent=""); }
      changed=true;
    });
  });
  return changed;
}
async function pdfCanvas(buf){
  await lib(LIB.pdf,"pdfjsLib"); const L=window.pdfjsLib; if(!L.GlobalWorkerOptions.workerSrc) L.GlobalWorkerOptions.workerSrc=LIB.pdfw;
  const pdf=await L.getDocument({data:buf}).promise, pg=await pdf.getPage(1), vp=pg.getViewport({scale:2});
  const c=document.createElement("canvas"); c.width=vp.width; c.height=vp.height; await pg.render({canvasContext:c.getContext("2d"),viewport:vp}).promise; return c;
}
async function cropJpeg(buf,isPdf,cx,cy){
  const src=isPdf? await pdfCanvas(buf) : await createImageBitmap(new Blob([buf]),{imageOrientation:"from-image"});
  const r=cx/cy; let sx=0, sy=0, sw=src.width, sh=src.height;
  if(sw/sh>r){ const nw=sh*r; sx=(sw-nw)/2; sw=nw; } else { const nh=sw/r; sy=(sh-nh)/2; sh=nh; }
  const W=Math.min(1600,Math.round(sw)), H=Math.max(1,Math.round(W/r)), c=document.createElement("canvas"); c.width=W; c.height=H;
  c.getContext("2d").drawImage(src,sx,sy,sw,sh,0,0,W,H); if(src.close) src.close();
  const b=await new Promise(res=>c.toBlob(res,"image/jpeg",0.85)); c.width=c.height=0; return new Uint8Array(await b.arrayBuffer());
}
const isPdf=p=>/\.pdf$/i.test(p.fileName)||p.mime==="application/pdf";
const isImg=p=>/^image\//.test(p.mime)||/\.(jpe?g|png|webp|gif|bmp)$/i.test(p.fileName);
async function generate(siteId){
  const site=siteOf(siteId), p=proj(site.project); if(!p) throw new Error("Unknown project.");
  const t0=Date.now(); toast("Reading the "+p.name+" template…",60000);
  const tp=await tpl(p), zip=await window.JSZip.loadAsync(tp.buf), bySlide={};
  (site.subfolders||[]).forEach(f=>{ const n=slideNo(f.name); if(!n) return; (bySlide[n]=bySlide[n]||[]).push(...photosOf(site.id,f.id).filter(x=>isImg(x)||isPdf(x))); });
  const url=await signedUrls(Object.values(bySlide).flat().map(x=>x.fileId));
  const ct=parse(await zip.file("[Content_Types].xml").async("string"));
  if(![...ct.getElementsByTagName("Default")].some(d=>d.getAttribute("Extension")==="jpeg")){
    const d=ct.createElementNS(ct.documentElement.namespaceURI,"Default"); d.setAttribute("Extension","jpeg"); d.setAttribute("ContentType","image/jpeg"); ct.documentElement.insertBefore(d,ct.documentElement.firstChild); zip.file("[Content_Types].xml",ser(ct));
  }
  const total=tp.pages.reduce((a,pg)=>a+Math.min(pg.slots,(bySlide[pg.slide]||[]).length),0); let n=0, miss=0, m=0;
  for(let i=0;i<tp.paths.length;i++){
    const path=tp.paths[i], doc=parse(await zip.file(path).async("string")); let changed=applyRules(doc,p.rules||[],site);
    const ph=bySlide[i+1];
    if(ph&&ph.length){
      const rp=relsPath(path), rels=parse(await zip.file(rp).async("string")), tasks=slots(doc).slice(0,ph.length).map((s,k)=>({s,ph:ph[k]})); let q=0;
      const run=async()=>{ while(q<tasks.length){ const t=tasks[q++];
        try{ const u=url(t.ph.fileId); if(!u) throw new Error("no link"); const res=await fetch(u); if(!res.ok) throw new Error(res.status);
          const jpg=await cropJpeg(await res.arrayBuffer(),isPdf(t.ph),t.s.cx,t.s.cy), k=++m, rid="rIdPrj"+k;
          zip.file("ppt/media/prj"+k+".jpeg",jpg);
          const rel=rels.createElementNS(NS_PKG,"Relationship"); rel.setAttribute("Id",rid); rel.setAttribute("Type",T_IMG); rel.setAttribute("Target","../media/prj"+k+".jpeg"); rels.documentElement.appendChild(rel);
          t.s.blip.setAttributeNS(NS_R,"r:embed",rid); [...t.s.pic.getElementsByTagNameNS(NS_A,"srcRect")].forEach(x=>x.parentNode.removeChild(x)); n++;
        }catch(e){ miss++; }
        toast("Building the PPT · photos "+(n+miss)+" of "+total,60000); } };
      await Promise.all([run(),run(),run(),run(),run(),run()]);
      zip.file(rp,ser(rels)); changed=true;
    }
    if(changed) zip.file(path,ser(doc));
  }
  const blob=await zip.generateAsync({type:"blob",compression:"DEFLATE",mimeType:"application/vnd.openxmlformats-officedocument.presentationml.presentation"});
  save(safe(site.code+" "+site.name+" "+p.name)+" "+stamp()+".pptx",blob);
  try{ await api("pptGenerated",{id:site.id}); site.pptBy=S.me.name; site.pptAt=Date.now(); }catch(e){}
  toast("PPT ready · "+n+" photos placed"+(miss?" · "+miss+" could not be read":"")+" · "+Math.max(1,Math.round((Date.now()-t0)/1000))+" s",8000);
  render();
}

/* ---------- ZIP of a site ---------- */
async function zipSite(siteId){
  const site=siteOf(siteId), ph=photosOf(siteId); if(!ph.length){ toast("No photos or files in this site yet."); return; }
  await lib(LIB.zip,"JSZip"); const t0=Date.now(); toast("Preparing ZIP · "+ph.length+" files…",60000);
  const url=await signedUrls(ph.map(p=>p.fileId)), zip=new window.JSZip(), fname={}, used={};
  (site.subfolders||[]).forEach(f=>fname[f.id]=safe(f.name));
  let q=0, n=0, miss=0;
  const run=async()=>{ while(q<ph.length){ const p=ph[q++]; const dir=fname[p.folderId]||"Other";
    let nm=safe(p.fileName||"file"); const k=dir+"/"+nm; if(used[k]) nm=nm.replace(/(\.[^.]+)?$/,"-"+(++used[k])+"$1"); else used[k]=1;
    try{ const r=await fetch(url(p.fileId)); if(!r.ok) throw 0; zip.file(dir+"/"+nm,await r.arrayBuffer(),{binary:true}); n++; }catch(e){ miss++; }
    toast("Downloading files · "+(n+miss)+" of "+ph.length,60000); } };
  await Promise.all(Array.from({length:Math.min(24,ph.length)},run));
  const blob=await zip.generateAsync({type:"blob",compression:"STORE"});
  save(safe(site.code+" "+site.name+" "+(proj(site.project)||{name:""}).name)+" Photos "+stamp()+".zip",blob);
  toast(n+" files downloaded in "+Math.max(1,Math.round((Date.now()-t0)/1000))+" s"+(miss?" · "+miss+" skipped":""),7000);
}

/* ---------- modals ---------- */
function closeModal(){ $("#overlay").innerHTML=""; }
function modal(html,onSubmit){
  $("#overlay").innerHTML='<div class="scrim" id="scrim"><form class="modal" id="mform" novalidate>'+html+'</form></div>';
  $("#scrim").addEventListener("click",e=>{ if(e.target.id==="scrim") closeModal(); });
  const c=$("#mform [data-close]"); if(c) c.onclick=closeModal;
  $("#mform").addEventListener("submit",async e=>{ e.preventDefault(); const b=$("#mform button[type=submit]"); if(b) b.disabled=true;
    try{ await onSubmit(new FormData(e.target)); }finally{ if(b) b.disabled=false; } });
}
const btnRow=(label)=>'<div class="err" id="m-err"></div><div class="btns" style="justify-content:flex-end"><button type="button" class="btn" data-close>Cancel</button><button type="submit" class="btn pri">'+label+'</button></div>';
async function newSite(){
  const p=proj(S.project);
  if(!p.url){ toast("Add the "+p.name+" template first (button “Add template” above)."); return; }
  let folders; try{ toast("Reading the "+p.name+" template…"); folders=(await tpl(p)).pages.map(x=>x.folder); }catch(e){ toast(e.message); return; }
  $("#toast").hidden=true;
  modal('<h3>New '+esc(p.name)+' site</h3><p>'+(S.zone==="north"?"North":"East")+' Zone. The site gets '+folders.length+' photo subfolders – one for every slide of the '+esc(p.name)+' template that has pictures.</p>'+
    '<div class="row2"><div class="fld"><label for="n-code">Site code</label><input id="n-code" name="code" required placeholder="e.g. HRF078" autocomplete="off"></div>'+
    '<div class="fld"><label for="n-state">State</label><select id="n-state" name="state">'+STATES[S.zone].map(s=>'<option>'+esc(s)+'</option>').join("")+'</select></div></div>'+
    '<div class="fld"><label for="n-name">Site name</label><input id="n-name" name="name" required placeholder="e.g. MEERUT ROAD" autocomplete="off"></div>'+
    '<div class="fld"><label for="n-addr">Address (cover page)</label><textarea id="n-addr" name="address"></textarea></div>'+btnRow("Create site"),
    async fd=>{ const err=$("#m-err"), code=String(fd.get("code")||"").trim(), name=String(fd.get("name")||"").trim();
      if(!code||!name){ err.textContent="Enter the site code and name."; return; }
      const now=Date.now().toString(36);
      try{ const r=await api("createSite",{project:p.key,code,name,state:fd.get("state"),address:fd.get("address"),region:S.zone,subfolders:folders.map((f,i)=>({id:"f"+String(i+1).padStart(2,"0")+now,name:f}))});
        S.sites.push(r.site); closeModal(); openSite(r.site.id); toast("Site "+r.site.code+" created with "+folders.length+" subfolders"); }
      catch(e){ err.textContent=e.message; } });
  setTimeout(()=>$("#n-code").focus(),30);
}
function editSite(site){
  modal('<h3>Edit '+esc(site.code)+'</h3>'+
    '<div class="row2"><div class="fld"><label for="e-zone">Zone</label><select id="e-zone" name="region"><option value="east"'+(site.region==="east"?" selected":"")+'>East Zone</option><option value="north"'+(site.region==="north"?" selected":"")+'>North Zone</option></select></div>'+
    '<div class="fld"><label for="e-state">State</label><input id="e-state" name="state" value="'+esc(site.state)+'"></div></div>'+
    '<div class="fld"><label for="e-name">Site name</label><input id="e-name" name="name" value="'+esc(site.name)+'"></div>'+
    '<div class="fld"><label for="e-addr">Address (cover page)</label><textarea id="e-addr" name="address">'+esc(site.address)+'</textarea></div>'+btnRow("Save"),
    async fd=>{ const d={id:site.id,name:fd.get("name"),state:fd.get("state"),address:fd.get("address"),region:fd.get("region")};
      try{ await api("updateSite",d); Object.assign(site,{name:String(d.name),state:String(d.state),address:String(d.address),region:String(d.region)}); closeModal(); render(); toast("Saved"); }
      catch(e){ $("#m-err").textContent=e.message; } });
}
function delSite(site){
  modal('<h3>Delete '+esc(site.code+" – "+site.name)+'?</h3><p>This deletes the site and all '+photosOf(site.id).length+' photos and files in it. It cannot be undone. Download the ZIP first if you need a copy.</p>'+btnRow("Delete site"),
    async()=>{ try{ await api("deleteSite",{id:site.id}); S.sites=S.sites.filter(s=>s.id!==site.id); S.photos=S.photos.filter(p=>p.siteId!==site.id); closeModal(); S.siteId=null; render(); toast("Site deleted"); }
      catch(e){ $("#m-err").textContent=e.message; } });
}
function genDialog(site){
  const f=(site.subfolders||[]).filter(x=>slideNo(x.name)), empty=f.filter(x=>!photosOf(site.id,x.id).length);
  modal('<h3>Generate PPT</h3><p><b>'+esc(site.code+" – "+site.name)+'</b> · '+esc(proj(site.project).name)+'. The template is kept as it is; its pictures are replaced by each subfolder’s photos (in upload order) and the site code, name and address are written in.</p>'+
    (empty.length? '<p style="color:var(--warn)">'+empty.length+' of '+f.length+' subfolders have no photo yet – their places keep a grey “Photo” box.</p>' : '<p style="color:var(--good)">Every subfolder has a photo.</p>')+
    '<p>Tables (serial numbers, IPs, dates) stay as editable text from the template – correct them in PowerPoint.</p>'+btnRow("Generate PPT"),
    async()=>{ closeModal(); try{ await generate(site.id); }catch(e){ toast("Could not build the PPT: "+e.message,9000); } });
}
const b64=u8=>{ let s=""; for(let i=0;i<u8.length;i+=0x8000) s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000)); return btoa(s); };
function placeholder(ext){ return new Promise(res=>{ const c=document.createElement("canvas"); c.width=400; c.height=300; const g=c.getContext("2d");
  g.fillStyle="#e2e6ec"; g.fillRect(0,0,400,300); g.strokeStyle="#a0a8b4"; g.lineWidth=4; g.strokeRect(4,4,392,292); g.fillStyle="#6e7682"; g.font="28px sans-serif"; g.textAlign="center"; g.fillText("Photo",200,160);
  c.toBlob(b=>b.arrayBuffer().then(a=>res(new Uint8Array(a))),ext==="png"?"image/png":"image/jpeg",0.8); }); }
async function cleanTemplate(buf){
  const zip=await window.JSZip.loadAsync(buf), paths=await slidePaths(zip), media=new Set();
  for(const sp of paths){ const rp=relsPath(sp); if(!zip.file(rp)) continue;
    const rels=parse(await zip.file(rp).async("string")), by={}; [...rels.getElementsByTagNameNS(NS_PKG,"Relationship")].forEach(r=>by[r.getAttribute("Id")]=r.getAttribute("Target"));
    slots(parse(await zip.file(sp).async("string"))).forEach(s=>{ if(by[s.rid]) media.add(resolve(sp,by[s.rid])); }); }
  if(zip.file("docProps/thumbnail.jpeg")) media.add("docProps/thumbnail.jpeg");
  for(const m of media){ const ext=m.split(".").pop().toLowerCase(); if(["png","jpeg","jpg"].includes(ext)) zip.file(m,await placeholder(ext)); }
  return {data:await zip.generateAsync({type:"uint8array",compression:"DEFLATE"}),slides:paths.length,photos:media.size};
}
function addProject(preset){
  const p=preset? proj(preset) : null;
  modal('<h3>'+(p? 'Add the '+esc(p.name)+' template' : 'Add a project type')+'</h3><p>Upload a finished PPT of one site of this project. It becomes the template: every picture becomes a photo place, and the pictures of one slide share one subfolder. The example site’s photos are removed before it is stored.</p>'+
    '<div class="fld"><label for="a-name">Project name</label><input id="a-name" name="name" required value="'+esc(p?p.name:"")+'"'+(p?" readonly":"")+' placeholder="e.g. EV Charger"></div>'+
    '<div class="fld"><label for="a-file">Template PPT (.pptx)</label><input id="a-file" name="file" type="file" accept=".pptx" required></div>'+
    '<p>Texts of the example site to replace for every new site – copy them exactly as written in the PPT (leave empty if not needed):</p>'+
    '<div class="fld"><label for="a-cn">Site code and name, e.g. HRF078_MEERUT ROAD</label><input id="a-cn" name="cn" autocomplete="off"></div>'+
    '<div class="fld"><label for="a-c">Site code alone, e.g. HRF078</label><input id="a-c" name="c" autocomplete="off"></div>'+
    '<div class="fld"><label for="a-a">Address on the cover page</label><textarea id="a-a" name="a"></textarea></div>'+btnRow("Add template"),
    async fd=>{ const err=$("#m-err"), name=String(fd.get("name")||"").trim(), file=fd.get("file");
      if(name.length<2){ err.textContent="Enter the project name."; return; }
      if(!file||!file.size||!/\.pptx$/i.test(file.name)){ err.textContent="Choose the template as a .pptx file."; return; }
      try{ err.textContent="Reading the template…"; await lib(LIB.zip,"JSZip");
        const c=await cleanTemplate(await file.arrayBuffer());
        if(c.data.length>3.9*1024*1024){ err.textContent="The template is still "+(c.data.length/1048576).toFixed(1)+" MB without the photos. Compress the remaining pictures in PowerPoint (File › Compress Pictures) and try again."; return; }
        const rules=[], cn=String(fd.get("cn")||"").trim(), cc=String(fd.get("c")||"").trim(), ad=String(fd.get("a")||"").trim();
        if(cn) rules.push([cn,"{code}_{name}"]); if(cc) rules.push([cc,"{code}"]); if(ad) rules.push([ad,"{address}"]);
        err.textContent="Saving…"; const r=await api("saveProject",{name:p?p.name:name,rules,data:b64(c.data)});
        delete T[r.project.key]; await refresh(); S.project=r.project.key; closeModal(); render();
        toast(r.project.name+" template added – "+c.photos+" photo places on "+c.slides+" slides.",8000);
      }catch(e){ err.textContent="Could not add the template: "+e.message; } });
}

/* ---------- upload ---------- */
async function shrink(file){
  if(!/^image\/(jpeg|png|webp)$/.test(file.type)) return {data:new Uint8Array(await file.arrayBuffer()),type:file.type||"application/octet-stream",name:file.name};
  try{ const bm=await createImageBitmap(file,{imageOrientation:"from-image"}); const k=Math.min(1,2400/Math.max(bm.width,bm.height));
    if(k===1&&file.size<2.5*1048576){ bm.close(); return {data:new Uint8Array(await file.arrayBuffer()),type:file.type,name:file.name}; }
    const c=document.createElement("canvas"); c.width=Math.round(bm.width*k); c.height=Math.round(bm.height*k); c.getContext("2d").drawImage(bm,0,0,c.width,c.height); bm.close();
    const b=await new Promise(r=>c.toBlob(r,"image/jpeg",0.87)); c.width=c.height=0;
    return {data:new Uint8Array(await b.arrayBuffer()),type:"image/jpeg",name:file.name.replace(/\.(png|webp)$/i,".jpg")};
  }catch(e){ return {data:new Uint8Array(await file.arrayBuffer()),type:file.type,name:file.name}; }
}
async function upload(site,folder,files,label){
  label.classList.add("busy"); let ok=0, bad=[];
  for(let i=0;i<files.length;i++){ const f=files[i]; label.firstChild.textContent="Uploading "+(i+1)+" of "+files.length+"…";
    try{ const s=await shrink(f); if(s.data.length>4*1048576) throw new Error(f.name+" is larger than 4 MB");
      const r=await api("upload",{siteId:site.id,folderId:folder.id,fileName:s.name,type:s.type,data:b64(s.data)}); S.photos.push(r.photo); ok++; }
    catch(e){ bad.push(e.message); } }
  render(); toast(ok+" file"+(ok===1?"":"s")+" uploaded"+(bad.length? " · "+bad.length+" failed: "+bad[0] : ""),bad.length?9000:4000);
}

/* ---------- views ---------- */
function openSite(id){ S.siteId=id; render(); window.scrollTo({top:0}); }
function renderTabs(){
  const counts={}; S.sites.filter(s=>s.region===S.zone).forEach(s=>counts[s.project]=(counts[s.project]||0)+1);
  $("#tabs").innerHTML=S.projects.map(p=>'<button type="button" class="tab" role="tab" data-prj="'+esc(p.key)+'" style="--pc:var('+(p.color||"--c-x")+')" aria-selected="'+(p.key===S.project)+'"><i></i>'+esc(p.name)+' <small>'+(counts[p.key]||0)+'</small></button>').join("")+
    (S.me&&S.me.ppt? '<button type="button" class="tab add" data-addprj="1">＋ Project type</button>' : '');
  document.querySelectorAll(".zones button").forEach(b=>b.setAttribute("aria-selected",String(b.dataset.zone===S.zone)));
}
function renderProject(){
  const p=proj(S.project), q=S.q.toLowerCase();
  const sites=S.sites.filter(s=>s.project===p.key&&s.region===S.zone);
  const shown=sites.filter(s=>!q||(s.code+" "+s.name+" "+s.state).toLowerCase().includes(q));
  const st=sites.map(stats), places=st.reduce((a,x)=>a+x.total,0), filled=st.reduce((a,x)=>a+x.done,0);
  const zone=S.zone==="north"?"North Zone":"East Zone";
  let h='<div class="head" style="--pc:'+pc(p.key)+'"><div class="grow"><h1>'+esc(p.name)+' <span class="pill">'+zone+'</span></h1><p>'+
    (p.url? 'Each site has one photo subfolder per template slide with pictures. Generate PPT fills the '+esc(p.name)+' template.' : '<b>The '+esc(p.name)+' template has not been added yet.</b> '+(S.me.ppt? 'Add it with “Add template”.' : 'Ask the PPT team to add it.'))+'</p></div>'+
    '<div class="btns"><input class="search" id="q" placeholder="Search sites" value="'+esc(S.q)+'">'+
    ((S.me.ppt&&(!p.url||p.custom))? '<button type="button" class="btn" data-addtpl="'+esc(p.key)+'">'+(p.url? 'Replace template' : 'Add template')+'</button>' : '')+
    (p.url? '<button type="button" class="btn pri" data-new="1">＋ New site</button>' : '')+'</div></div>'+
    '<div class="kpis"><div class="kpi"><div class="l">Sites</div><div class="v">'+sites.length+'</div></div>'+
    '<div class="kpi"><div class="l">Photos & files</div><div class="v">'+st.reduce((a,x)=>a+x.photos,0)+'</div></div>'+
    '<div class="kpi"><div class="l">Sites complete</div><div class="v">'+st.filter(x=>x.total&&x.done===x.total).length+'</div></div>'+
    '<div class="kpi"><div class="l">Subfolders filled</div><div class="v">'+(places?Math.round(filled*100/places):0)+'%</div></div></div>';
  h+= shown.length? '<div class="grid" style="--pc:'+pc(p.key)+'">'+shown.map(s=>{ const x=stats(s);
    return '<div class="card"><h3>'+esc(s.code)+'</h3><div class="sub">'+esc(s.name)+(s.state?' · '+esc(s.state):'')+'</div>'+
      '<div class="bar"><i style="width:'+x.pct+'%"></i></div><div class="row"><span>'+x.done+' / '+x.total+' subfolders</span><span>'+x.photos+' files</span></div>'+
      '<div class="row"><span>'+(s.pptAt? 'Last PPT '+fmt(s.pptAt)+' · '+esc(s.pptBy) : 'No PPT yet')+'</span></div>'+
      '<div class="btns"><button type="button" class="btn" data-open="'+esc(s.id)+'">Open</button>'+
      (S.me.ppt? '<button type="button" class="btn" data-zip="'+esc(s.id)+'">ZIP</button><button type="button" class="btn pri" data-gen="'+esc(s.id)+'">PPT</button>' : '')+'</div></div>'; }).join("")+'</div>'
    : '<div class="empty">'+(sites.length? 'No site matches that search.' : 'No '+esc(p.name)+' sites in the '+zone+' yet.'+(p.url? ' Create the first one with “New site”.' : ''))+'</div>';
  $("#main").innerHTML=h;
  const qi=$("#q"); if(qi) qi.oninput=()=>{ S.q=qi.value; const pos=qi.selectionStart; renderProject(); const n=$("#q"); n.focus(); n.setSelectionRange(pos,pos); };
}
async function renderSite(){
  const site=siteOf(S.siteId); if(!site){ S.siteId=null; return render(); }
  const p=proj(site.project)||{name:site.project}, x=stats(site);
  let h='<button type="button" class="back" data-back="1">‹ '+esc(p.name)+' · '+(site.region==="north"?"North":"East")+' Zone</button>'+
    '<div class="head" style="--pc:'+pc(site.project)+'"><div class="grow"><h1>'+esc(site.code)+' <span class="pill">'+esc(p.name)+'</span></h1><p>'+esc(site.name)+'</p></div><div class="btns">'+
    (S.me.ppt? '<button type="button" class="btn" data-edit="1">Edit</button><button type="button" class="btn danger" data-del="1">Delete</button><button type="button" class="btn" data-zip="'+esc(site.id)+'">Download ZIP</button><button type="button" class="btn pri" data-gen="'+esc(site.id)+'">Generate PPT</button>' : '')+'</div></div>'+
    '<div class="info"><span>State <b>'+esc(site.state||"—")+'</b></span><span>Subfolders <b>'+x.done+' / '+x.total+'</b></span><span>Files <b>'+x.photos+'</b></span><span>Created <b>'+fmt(site.createdAt)+'</b> by <b>'+esc(site.createdBy||"—")+'</b></span><span>Last PPT <b>'+(site.pptAt? fmt(site.pptAt)+' · '+esc(site.pptBy) : '—')+'</b></span>'+(site.address?'<span>Address <b>'+esc(site.address)+'</b></span>':'')+'</div>'+
    '<div class="folders">'+(site.subfolders||[]).map(f=>{ const ph=photosOf(site.id,f.id);
      return '<div class="folder'+(ph.length?' done':'')+'"><h4>'+esc(f.name)+'</h4><div class="meta"><span>'+(ph.length? '<span class="ok">✓ '+ph.length+' file'+(ph.length>1?'s':'')+'</span>' : '<span class="pend">Pending</span>')+'</span></div>'+
        (ph.length? '<div class="thumbs">'+ph.map(pp=>'<div class="th" data-ph="'+esc(pp.id)+'">'+(isImg(pp)? '<img alt="'+esc(pp.fileName)+'" data-view="'+esc(pp.id)+'">' : '<div class="doc" data-view="'+esc(pp.id)+'">'+esc(pp.fileName)+'</div>')+
          ((S.me.ppt||pp.by===S.me.name)? '<button type="button" title="Delete" aria-label="Delete '+esc(pp.fileName)+'" data-rm="'+esc(pp.id)+'">×</button>' : '')+'</div>').join("")+'</div>' : '')+
        '<label class="up">Upload photos or files<input type="file" multiple accept="image/*,.pdf,.xlsx,.xls,.doc,.docx" data-up="'+esc(f.id)+'"></label></div>'; }).join("")+'</div>';
  $("#main").innerHTML=h;
  const imgs=photosOf(site.id).filter(isImg); if(!imgs.length) return;
  try{ const url=await signedUrls(imgs.map(p=>p.fileId)); imgs.forEach(pp=>{ const el=document.querySelector('img[data-view="'+CSS.escape(pp.id)+'"]'); if(el) el.src=url(pp.fileId); }); }catch(e){}
}
function render(){ renderTabs(); if(S.siteId) renderSite(); else renderProject(); }
async function view(id){
  const pp=S.photos.find(p=>p.id===id); if(!pp) return; const u=(await signedUrls([pp.fileId]))(pp.fileId); if(!u) return;
  if(!isImg(pp)){ window.open(u,"_blank","noopener"); return; }
  modal('<div class="viewer"><img src="'+esc(u)+'" alt="'+esc(pp.fileName)+'"></div><p style="margin-top:8px">'+esc(pp.fileName)+' · uploaded by '+esc(pp.by)+' · '+fmt(pp.at)+'</p><div class="btns" style="justify-content:flex-end"><a class="btn" href="'+esc(u)+'" target="_blank" rel="noopener">Open full size</a><button type="button" class="btn pri" data-close>Close</button></div>',()=>{});
}

/* ---------- events ---------- */
document.addEventListener("click",async e=>{
  const t=e.target.closest("button, img[data-view], div[data-view]"); if(!t) return;
  const d=t.dataset;
  if(d.zone){ S.zone=d.zone; ls.set("zone",S.zone); S.siteId=null; render(); }
  else if(d.prj){ S.project=d.prj; ls.set("project",S.project); S.siteId=null; S.q=""; render(); }
  else if(d.addprj) addProject();
  else if(d.addtpl) addProject(d.addtpl);
  else if(d.new) newSite();
  else if(d.open) openSite(d.open);
  else if(d.back){ S.siteId=null; render(); }
  else if(d.edit) editSite(siteOf(S.siteId));
  else if(d.del) delSite(siteOf(S.siteId));
  else if(d.gen) genDialog(siteOf(d.gen));
  else if(d.zip){ t.disabled=true; try{ await zipSite(d.zip); }catch(err){ toast(err.message); } t.disabled=false; }
  else if(d.view) view(d.view);
  else if(d.rm){ const pp=S.photos.find(p=>p.id===d.rm); if(!pp||!confirm("Delete "+pp.fileName+"?")) return;
    try{ await api("deletePhoto",{id:pp.id}); S.photos=S.photos.filter(p=>p.id!==pp.id); render(); }catch(err){ toast(err.message); } }
});
document.addEventListener("change",e=>{ const i=e.target; if(!i.dataset||!i.dataset.up||!i.files.length) return;
  const site=siteOf(S.siteId), f=(site.subfolders||[]).find(x=>x.id===i.dataset.up); upload(site,f,[...i.files],i.closest("label")); });

function signedOut(){ $("#main").innerHTML='<div class="empty"><h3>Please sign in</h3><p>PPT Projects uses the same login as the NRO dashboard.</p><a class="btn pri" href="/">Sign in</a></div>'; $("#tabs").innerHTML=""; }
(async function start(){
  S.zone=ls.get("zone")==="north"?"north":"east"; S.project=ls.get("project")||"CBG";
  try{ const r=await api("me"); S.me=r.user; }catch(e){ signedOut(); return; }
  $("#me-name").textContent=S.me.name+(S.me.ppt?" · PPT team":"");
  try{ await refresh(); }catch(e){ $("#main").innerHTML='<div class="empty">'+esc(e.message)+'</div>'; return; }
  render();
  setTimeout(()=>lib(LIB.zip,"JSZip").catch(()=>{}),2000);
})();
})();
