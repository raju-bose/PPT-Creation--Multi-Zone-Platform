/* ===== PPT Projects mode =====
   /projects runs this same app with window.PRJ_MODE set: same dashboard, site folders, checklist, history, ZIP and
   PPT status as NRO, but every call carries scope "projects" (tables prj_sites / prj_photos, bucket project-photos),
   so NRO and the projects never mix. On the NRO page this module does nothing.
   Every project (CBG, MDU, C-Store, CCTV Refresh, and any project the PPT team adds)
   uses its own PowerPoint file as the template:
     - every photo place in the template (a picture bigger than a logo) becomes an upload place;
       the pictures of one slide share one subfolder named "<slide no> <slide heading>"
     - Generate PPT keeps the template exactly as it is and only swaps the pictures for the site's photos
       (cropped to the same box) and the site code / name / address texts.
   This file is appended to public/assets/app.js by scripts/projects.mjs. */
const PRJ=(function(){
"use strict";
const ON=!!window.PRJ_MODE;
const NS_P="http://schemas.openxmlformats.org/presentationml/2006/main", NS_A="http://schemas.openxmlformats.org/drawingml/2006/main",
  NS_R="http://schemas.openxmlformats.org/officeDocument/2006/relationships", NS_PKG="http://schemas.openxmlformats.org/package/2006/relationships",
  T_IMG="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image", EMU=914400, MIN_AREA=1.6;
const BUILTIN=[
  {key:"CBG",name:"CBG Addition",url:"/templates/cbg.pptx",builtin:true,rules:[
    ["HRF078_MEERUT ROAD","{code}_{name}"],
    ["ADDRESS:MDR-17, KHASRA NO.40//5 NEAR ARYA SWATANTRA SENANI FUEL STATION,KARNAL-MEERUT ROAD, VILLAGE & POST NAGLA MEGHA, TEHSIL & DISTT KARNAL - 132001 HARYANA","ADDRESS: {address}"]]},
  {key:"MDU",name:"MDU Commissioning",url:"/templates/mdu.pptx",builtin:true,rules:[
    ["PROJECT : MDU / IT & AUTOMATION","PROJECT : MDU / IT & AUTOMATION – {code} {name}"],
    ["Lalitpur, Dist. Sagar, UP-284403","{address}"]]},
  {key:"CSTORE",name:"C-Store",url:"/templates/cstore.pptx",builtin:true,rules:[
    ["JHT001_BARWADDA","{code}_{name}"],["JHT001","{code}"],
    ["ADDRESS : VILL KOTALDIH,MOUZA NO.178,ANCHAL TOPCHANCHI,DIST DHANBAD-- 828402.","ADDRESS : {address}"]]},
  {key:"CCTV",name:"CCTV Refresh",url:"/templates/cctv.pptx?v=2",builtin:true,rules:[
    ["UWT008 AGRA-2","{code} {name}"],["RO Code-UWT008","RO Code-{code}"],
    ["M/S. SHYAMA FUELS PROP.ROHIT YADAV. NH-2,AGRA KANPUR ROAD,NEAR MILESTONE 287,VILL BACHELA BACHELI,KATHPORI,DISTT: FIROZABAD, UTTAR PRADESH","{address}"]]},
  {key:"AUG",name:"Augmentation / IT & Automation",url:"/templates/augmentation.pptx",builtin:true,rules:[
    ["ORF031_JHARSUGUDA","{code}_{name}"],["ORF031","{code}"],
    ["KHATA NO. 117/79, PLOT NO. 215/943, 216/944, KHATA NO.117/13 PLOT NO. 212/826, (P), 214(P), 215(P), 216 (P) CORRESPONDING TO PLAO NO. 212/1133, 214/1130, 215/1131, 216/1132, UNDER KHATA NO. 117/141 SITUATED AT VILLAGE/MOUZA : BEHERAPAT, P.S JHARSUGUDA, TEHSIL: JHARSUGUDA, ORISSA-768202  768202","{address}"]]}
];
/* the requirement of a project: which slide gets which photo subfolder and how many photos.
   The PPT team can change it (Requirement button); these are the defaults from the reference reports. */
const R=(slide,name,photos)=>({slide,name,photos});
const REQ={
  AUG:[R(1,"Cover Photo",1),R(4,"1.1 DU Photo & DU JB Photos",4),R(5,"1.2 DU Photo & DU JB Photos",4),R(6,"2 Tank 1 HSD Photo",2),R(7,"2 Tank 2 MS Photo",2),
    R(8,"3 Probe Photo",2),R(9,"4.1 Online Status from FCC",1),R(10,"4.2 Inventory Status",1),R(11,"4.3 Tank Status",1),R(12,"5.1 ATG Clearance Mail",1),
    R(13,"5.2 Automation Clearance Mail",1),R(14,"5.3 OPT Clearance Mail",1),R(16,"7.1 Field Visit Report",1),R(17,"7.2 Field Visit Report",1),
    R(18,"8.1 Checklist",1),R(19,"8.2 Checklist",1),R(20,"8.3 Checklist",1)],
  CBG:[R(5,"3 Online Status from FCC",1),R(6,"4 WAP & POS Connection",2),R(7,"5.1 Installation of CBG EPS",2),R(8,"5.2 Installation of CBG EPS",3),
    R(9,"6.1 CCTV Camera & Cabling CCTV-1",1),R(10,"6.2 CCTV Camera & Cabling CCTV-2-3",1),R(11,"6.3 CCTV Camera & Cabling CCTV-4-5",1),R(12,"6.4 CCTV Camera & Cabling",4),
    R(15,"7.1 CCTV View on Boss PC",1),R(16,"7.2 CCTV View on Boss PC",1),R(17,"7.3 CCTV View on Boss PC",1),R(18,"7.4 CCTV View on Boss PC",1),R(19,"7.5 CCTV View on Boss PC",1),
    R(20,"10 SCADA EM Work & PLC Connection",5),R(21,"8 CBG DU Connections",3),R(22,"9 NVR and HDD Product Details",1),R(24,"11.1 CCTV Details and IP Schema",1),
    R(26,"13.1 Automation & 13.3 EPS Clearances",2),R(27,"13.2 CCTV 13.4 SCADA 13.5 WAP & POS Clearances",3),
    R(29,"15.1 Field Visit Reports & Checklist",1),R(30,"15.2 Field Visit Reports & Checklist",1),R(31,"15.3 Field Visit Reports & Checklist",1),
    R(32,"15.4 Field Visit Reports & Checklist",6),R(33,"15.5 Field Visit & 15.6 Material Reconciliation",3)],
  CSTORE:[R(1,"Cover Photo",1),R(5,"2 IT Network Rack",1),R(6,"3 NVR with HDD",1),R(7,"4 CCTV Installation Pic",2),R(8,"4 CCTV Installation Pic",3),
    R(9,"CCTV Views 1-2",2),R(10,"CCTV Views 3-4",2),R(11,"CCTV Views 5",1),R(13,"6 Desktop POS",1),R(14,"7 RPOS",1),R(15,"8 Digital Display-1",2),
    R(16,"9 Digital Display-2",2),R(17,"10 M POS",1),R(18,"11 Wireless Access Points",1),R(21,"14 R POS and M POS Bill",2),R(23,"16 CCTV Clearance",1),
    R(25,"18 Field Visit Report",4)],
  CCTV:[R(1,"Cover Photo",2),R(5,"2 CCTV Installation CCTV-1 to 4",4),R(6,"2 CCTV Installation CCTV-5 to 9",4),R(7,"2 CCTV Installation CCTV-10 to 14",4),
    R(8,"2 CCTV Installation CCTV-15 to 18",3),R(9,"2 CCTV View CCTV-1 & 2",2),R(10,"2 CCTV View CCTV-3 & 4",2),R(11,"2 CCTV View CCTV-5 & 6",2),
    R(12,"2 CCTV View CCTV-7 & 8",2),R(13,"2 CCTV View CCTV-9 & 10",2),R(14,"2 CCTV View CCTV-11 & 12",2),R(15,"2 CCTV View CCTV-13 & 14",2),
    R(16,"2 CCTV View CCTV-15 & 16",2),R(17,"2 CCTV View CCTV-17 & 18",2),R(18,"3.1 BOS PC View",2),R(19,"3.2 BOS PC View",2),R(20,"3.3 BOS PC View",1),
    R(21,"4 NVR with HDD",2),R(22,"5 IT Rack",1),R(23,"5.1 Jack Panel and POE Switch",1),R(24,"6 RO User ID",2),
    R(25,"6.1 CCTV Camera Configuration",2),R(26,"6.2 CCTV Camera Configuration",2),R(29,"9 Report",1),R(30,"9.1 Checklist",1)]
};
const reqFolder=r=>String(r.slide).padStart(2,"0")+" "+r.name;
async function papi(action,payload){
  const r=await fetch("/api/projects",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify(Object.assign({action},payload||{}))});
  const j=await r.json().catch(()=>({ok:false,error:"Unexpected server response."})); if(!j.ok) throw new Error(j.error||"Request failed"); return j;
}
let list=null, listP=null; const T={};
const keyOf=site=>{ const m=/^PRJ:(.+)$/.exec(String((site&&site.layout)||"")); return m? m[1] : ""; };
const siteOf=id=>S.sites.find(s=>s.id===id);
function is(siteId){ return ON && !!keyOf(siteOf(siteId)); }
function load(force){
  if(list && !force) return Promise.resolve(list);
  if(listP) return listP;
  return listP=(async()=>{ let db=[], rq={}; try{ const [r,q]=await Promise.all([papi("projects"),papi("reqs").catch(()=>({reqs:{}}))]); db=r.projects||[]; rq=q.reqs||{}; }catch(e){}
    const ext=db.map(p=>({key:p.key,name:p.name,url:"/api/projects?f="+encodeURIComponent(p.fileId),rules:p.rules||[]}));
    list=BUILTIN.map(b=>{ const o=ext.find(x=>x.key===b.key); return o? Object.assign({},b,{url:o.url,rules:o.rules.length?o.rules:b.rules,custom:true}) : b; })
      .concat(ext.filter(p=>!BUILTIN.some(b=>b.key===p.key)));
    list.forEach(p=>{ const o=rq[p.key]; p.req=o&&o.req&&o.req.length? o.req : (REQ[p.key]||null); p.reqCustom=!!(o&&o.req&&o.req.length); p.reqBy=o?o.by:""; p.reqAt=o?o.at:0; });
    listP=null; return list; })();
}
const projOf=key=>(list||BUILTIN).find(p=>p.key===key);
const nameOf=site=>{ const p=projOf(keyOf(site)); return p? p.name : keyOf(site); };
function tag(site){ if(!ON) return ""; const k=keyOf(site); return ' <span class="prj-tag'+(k?' prj-'+esc(k.toLowerCase()):'')+'" title="Project">'+esc(k? nameOf(site) : "NRO")+'</span>'; }
/* project pills next to the zone pills: All projects · CBG · MDU · C-Store · CCTV Refresh … */
function keep(site){ return !ON || !S.prjF || keyOf(site)===S.prjF; }
function bar(){
  if(!ON) return; const zb=document.getElementById("zonebar"); if(!zb) return;
  let g=document.getElementById("prj-pills");
  if(!g){ g=document.createElement("span"); g.id="prj-pills"; g.className="zb-pills prj-pills"; const inner=zb.querySelector(".zb-inner")||zb; const cnt=document.getElementById("zb-count"); inner.insertBefore(g,cnt||null);
    g.addEventListener("click",e=>{ const b=e.target.closest("[data-prjf]"); if(!b) return; S.prjF=b.getAttribute("data-prjf"); try{ localStorage.setItem("prj-filter",S.prjF); }catch(x){} bar(); try{ renderAll(); }catch(x){} }); }
  const items=[["","All projects"]].concat((list||BUILTIN).map(p=>[p.key,p.name]));
  g.innerHTML=items.map(([k,n])=>'<button type="button" class="zb-pill'+((S.prjF||"")===k?' on':'')+'" data-prjf="'+esc(k)+'">'+esc(n)+'</button>').join("");
}
if(ON){
  try{ S.prjF=localStorage.getItem("prj-filter")||""; }catch(e){ S.prjF=""; }
  document.documentElement.classList.add("prj-mode");
  load().then(()=>{ bar(); try{ renderAll(); }catch(e){} });
  setInterval(()=>{ try{ if(S.loaded&&S.loaded.sites) ensureAnnex(); }catch(e){} },4000);
  const t=setInterval(()=>{ if(document.getElementById("zonebar")){ bar(); clearInterval(t); } },300); setTimeout(()=>clearInterval(t),30000);
}

/* ---------- read a template ---------- */
const parse=t=>new DOMParser().parseFromString(t,"application/xml");
const ser=d=>new XMLSerializer().serializeToString(d);
const dirOf=p=>p.slice(0,p.lastIndexOf("/")+1);
function resolve(base,target){ if(target.startsWith("/")) return target.slice(1); const parts=(dirOf(base)+target).split("/"), out=[]; parts.forEach(x=>{ if(x==="..") out.pop(); else if(x&&x!==".") out.push(x); }); return out.join("/"); }
const relsPath=p=>dirOf(p)+"_rels/"+p.slice(p.lastIndexOf("/")+1)+".rels";
async function slidePaths(zip){
  const pres=parse(await zip.file("ppt/presentation.xml").async("string")), rels=parse(await zip.file("ppt/_rels/presentation.xml.rels").async("string"));
  const byId={}; [...rels.getElementsByTagNameNS(NS_PKG,"Relationship")].forEach(r=>byId[r.getAttribute("Id")]=r.getAttribute("Target"));
  return [...pres.getElementsByTagNameNS(NS_P,"sldId")].map(s=>resolve("ppt/presentation.xml",byId[s.getAttributeNS(NS_R,"id")]||"")).filter(p=>zip.file(p));
}
function inFallback(el){ for(let n=el.parentNode;n;n=n.parentNode) if(n.localName==="Fallback") return true; return false; }
/* the photo places of a slide, top to bottom, left to right */
function slots(doc){
  return [...doc.getElementsByTagNameNS(NS_P,"pic")].filter(p=>!inFallback(p)).map(pic=>{
    const sp=pic.getElementsByTagNameNS(NS_P,"spPr")[0], xf=sp&&sp.getElementsByTagNameNS(NS_A,"xfrm")[0];
    const off=xf&&xf.getElementsByTagNameNS(NS_A,"off")[0], ext=xf&&xf.getElementsByTagNameNS(NS_A,"ext")[0], blip=pic.getElementsByTagNameNS(NS_A,"blip")[0];
    if(!ext||!blip) return null;
    const cx=+ext.getAttribute("cx"), cy=+ext.getAttribute("cy");
    const x=off?+off.getAttribute("x"):0, y=off?+off.getAttribute("y"):0;
    if(!cx||!cy||cx*cy/EMU/EMU<MIN_AREA||y<EMU*0.45||cx/cy>4||cy/cx>4) return null;   // logos, banners and thin strips stay
    return {pic,blip,x,y,cx,cy,rid:blip.getAttributeNS(NS_R,"embed")};
  }).filter(Boolean).sort((a,b)=>(Math.abs(a.y-b.y)>EMU*0.4? a.y-b.y : a.x-b.x));
}
const paraText=p=>[...p.getElementsByTagNameNS(NS_A,"t")].map(t=>t.textContent).join("");
function heading(doc){
  const tx=[...doc.getElementsByTagNameNS(NS_A,"p")].map(p=>paraText(p).replace(/\s+/g," ").trim())
    .filter(t=>t.length>1 && !/^project\s*[:\-]/i.test(t) && !/^page\s*no/i.test(t) && !/^\d+$/.test(t));
  const sec=tx.find(t=>/^\d+(\s*\.\s*\d+)*\s*[.)\-]?\s*[A-Za-z]/.test(t));
  return String(sec||tx[0]||"").replace(/[\\\/:*?"<>|…]+/g," ").replace(/\s+/g," ").trim().slice(0,48).trim();
}
async function tpl(p){
  if(T[p.key]) return T[p.key];
  if(!p.url) throw new Error("The "+p.name+" template has not been added yet.");
  await zipLib(LIB.zip,"JSZip");
  const r=await fetch(p.url,{credentials:"same-origin"}); if(!r.ok) throw new Error("The "+p.name+" template could not be loaded.");
  const buf=await r.arrayBuffer(); const zip=await window.JSZip.loadAsync(buf);
  const paths=await slidePaths(zip), pages=[], used={}, tables=[], info=[];
  for(let i=0;i<paths.length;i++){
    const doc=parse(await zip.file(paths[i]).async("string"));
    tblsOf(doc).forEach((t,k)=>tables.push({slide:i+1,k,sheet:sheetName(i+1,k,heading(doc)),rows:t.rows.map(r=>r.map(cellText))}));
    { const all=[...doc.getElementsByTagNameNS(NS_A,"p")].map(paraText).join(" "); const cams=(all.match(/CCTV\s*-?\s*(\d+)/gi)||[]).map(m=>+m.replace(/\D+/g,"")).filter(x=>x>0&&x<100);
      info.push({n:i+1,head:i===0?"Cover":(heading(doc)||"Slide "+(i+1)),cctv:/cctv|camera/i.test(all)&&cams.length>0,first:cams.length?Math.min(...cams):0}); }
    const n=slots(doc).length; if(!n) continue;
    const h=i===0? "Cover Photo" : (heading(doc)||(pages.length? pages[pages.length-1].folder.replace(/^\d+\s+/,"").replace(/ \(cont\.\)$/,"")+" (cont.)" : "Page "+(i+1)));
    let nm=String(i+1).padStart(2,"0")+" "+h; if(used[nm]) nm+=" ("+(++used[nm])+")"; else used[nm]=1;
    pages.push({slide:i+1,path:paths[i],slots:n,folder:nm});
  }
  return T[p.key]={buf,paths,pages,tables,info};
}
async function folders(key){ const p=projOf(key)||(await load(),projOf(key)); if(!p) throw new Error("Unknown project "+key); const t=await tpl(p); return (t.tables.length? [ANNEX_F] : []).concat(p.req? p.req.filter(r=>r.slide<=t.paths.length).map(reqFolder) : t.pages.map(x=>x.folder)); }
/* photos wanted on a slide: the requirement's count, else the template's photo places */
function wantOf(p,tp,n){ if(p.req){ const rs=p.req.filter(r=>r.slide===n); return rs.length? rs.reduce((a,r)=>a+(+r.photos||1),0) : 0; } const pg=tp.pages.find(x=>x.slide===n); return pg? pg.slots : 0; }
/* the free content area of a slide: below the heading block, above the footer, inside the page frame */
function area(doc,W,H){
  const IN=EMU, boxes=[]; const tree=doc.getElementsByTagNameNS(NS_P,"spTree")[0]; if(!tree) return null;
  [...tree.children].forEach(el=>{ if(!/^(sp|pic|graphicFrame|grpSp|cxnSp)$/.test(el.localName)) return;
    const xf=el.getElementsByTagNameNS(NS_A,"xfrm")[0]||el.getElementsByTagNameNS(NS_P,"xfrm")[0]; if(!xf) return;
    const o=xf.getElementsByTagNameNS(NS_A,"off")[0], e=xf.getElementsByTagNameNS(NS_A,"ext")[0]; if(!o||!e) return;
    const b={x:+o.getAttribute("x"),y:+o.getAttribute("y"),w:+e.getAttribute("cx"),h:+e.getAttribute("cy"),k:el.localName};
    if(b.w*b.h>W*H*0.4) return; boxes.push(b); });
  let top=IN*1.2, bot=H-IN*0.7;
  boxes.forEach(b=>{ if(b.y<IN*2.4 && b.h<IN*2.5) top=Math.max(top,b.y+b.h); });
  boxes.forEach(b=>{ if(b.y>H-IN*1.6 && b.y>top) bot=Math.min(bot,b.y); });
  boxes.forEach(b=>{ if(b.k==="graphicFrame" && b.y>=top-IN*0.1 && b.y+b.h<bot && b.h>IN*0.5) top=Math.max(top,b.y+b.h); });   // tables stay visible, photos go below
  top+=IN*0.15; bot-=IN*0.15; const x=IN*0.95, w=W-IN*1.9;
  return bot-top>IN*1.2? {x,y:top,w,h:bot-top} : null;
}
/* k photo boxes in a grid that fills the area with the biggest photos (each between 3:4 and 4:3) */
function grid(a,k,ar){
  const g=EMU*0.12; let best=null;
  for(let c=1;c<=k;c++){ const r=Math.ceil(k/c), cw=(a.w-(c-1)*g)/c, ch=(a.h-(r-1)*g)/r; if(cw<=0||ch<=0) continue;
    let w=cw, h=ch;
    if(ar>0){ if(w/h>ar) w=h*ar; else h=w/ar; }   // the photos' own shape: the grid that shows them biggest
    else { if(w/h>4/3) w=h*4/3; if(h/w>4/3) h=w*4/3; }
    if(!best||w*h>best.w*best.h) best={c,r,w,h,cw,ch}; }
  const out=[], {c,r,w,h,cw,ch}=best, oy=(a.h-(r*ch+(r-1)*g))/2;
  for(let i=0;i<k;i++){ const row=Math.floor(i/c), inRow=Math.min(c,k-row*c), ox=(a.w-(inRow*cw+(inRow-1)*g))/2, col=i-row*c;
    out.push({x:Math.round(a.x+ox+col*(cw+g)+(cw-w)/2),y:Math.round(a.y+oy+row*(ch+g)+(ch-h)/2),cx:Math.round(w),cy:Math.round(h)}); }
  return out;
}
function addPic(doc,b,no){
  const tree=doc.getElementsByTagNameNS(NS_P,"spTree")[0];
  const ids=[...doc.getElementsByTagNameNS(NS_P,"cNvPr")].map(e=>+e.getAttribute("id")||0); const id=Math.max(100,...ids)+1;
  const x='<p:pic xmlns:p="'+NS_P+'" xmlns:a="'+NS_A+'" xmlns:r="'+NS_R+'"><p:nvPicPr><p:cNvPr id="'+id+'" name="Site Photo '+no+'"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>'+
    '<p:blipFill><a:blip r:embed=""/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="'+b.x+'" y="'+b.y+'"/><a:ext cx="'+b.cx+'" cy="'+b.cy+'"/></a:xfrm>'+
    '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:ln w="9525"><a:solidFill><a:srgbClr val="7F7F7F"/></a:solidFill></a:ln></p:spPr></p:pic>';
  const pic=doc.importNode(parse(x).documentElement,true); tree.appendChild(pic);
  return {pic,blip:pic.getElementsByTagNameNS(NS_A,"blip")[0],x:b.x,y:b.y,cx:b.cx,cy:b.cy};
}
async function slideSize(zip){ const d=parse(await zip.file("ppt/presentation.xml").async("string")); const s=d.getElementsByTagNameNS(NS_P,"sldSz")[0]; return s? {W:+s.getAttribute("cx"),H:+s.getAttribute("cy")} : {W:EMU*8.5,H:EMU*11}; }

/* ---------- annexure Excel: one sheet per table of the template, cell for cell ---------- */
const ANNEX_F="00 Annexure Excel";
/* device details that the template shows as loose labels instead of a table: the annexure Excel has one sheet per
   form (header row + one row per device) and Generate PPT writes them as a table on that slide */
const CBG_FORMS=[
  {sheet:"OPT",slide:6,cols:["Name of Device","Make","Model No.","Serial No.","OPT IP","Gateway"],x:0.6,y:5.5,w:7.2,
    sample:["OPT","","","","",""],removeIf:["OPT NOT INSTALLED","Note"]},
  {sheet:"EPS",slide:7,cols:["Name of Device","Make","Model No.","Serial No."],x:0.9,y:9.62,w:6.7,maxH:0.6,sample:["EPS","","",""]}];
const FORMS={CBG:CBG_FORMS,CCTV:CBG_FORMS};
const formsOf=key=>FORMS[key]||[];
const xmlEsc=v=>String(v==null?"":v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
/* a table (header + rows) as a slide graphic frame, styled like the template tables */
function formTable(doc,f,rows){
  const E=n=>Math.round(n*EMU), n=rows.length+1, rowH=Math.min(0.27,(f.maxH||0.27*n)/n), sz=rowH<0.24?700:800;
  const ids=[...doc.getElementsByTagNameNS(NS_P,"cNvPr")].map(x=>+x.getAttribute("id")||0), id=Math.max(1000,...ids)+1;
  const ln=t=>'<a:'+t+' w="6350"><a:solidFill><a:srgbClr val="7F7F7F"/></a:solidFill></a:'+t+'>';
  const cell=(v,head)=>'<a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:pPr algn="ctr"/><a:r><a:rPr lang="en-US" sz="'+sz+'"'+(head?' b="1"':'')+' dirty="0"><a:solidFill><a:srgbClr val="'+(head?'FFFFFF':'000000')+'"/></a:solidFill><a:latin typeface="Arial"/><a:cs typeface="Arial"/></a:rPr><a:t>'+xmlEsc(v)+'</a:t></a:r></a:p></a:txBody>'+
    '<a:tcPr marL="36000" marR="36000" marT="18000" marB="18000" anchor="ctr">'+ln("lnL")+ln("lnR")+ln("lnT")+ln("lnB")+'<a:solidFill><a:srgbClr val="'+(head?'00A44F':'FFFFFF')+'"/></a:solidFill></a:tcPr></a:tc>';
  const cw=E(f.w)/f.cols.length|0;
  const xml='<p:graphicFrame xmlns:p="'+NS_P+'" xmlns:a="'+NS_A+'" xmlns:r="'+NS_R+'"><p:nvGraphicFramePr><p:cNvPr id="'+id+'" name="Annexure '+xmlEsc(f.sheet)+'"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>'+
    '<p:xfrm><a:off x="'+E(f.x)+'" y="'+E(f.y)+'"/><a:ext cx="'+E(f.w)+'" cy="'+E(rowH*n)+'"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1" bandRow="1"/><a:tblGrid>'+
    f.cols.map(()=>'<a:gridCol w="'+cw+'"/>').join("")+'</a:tblGrid>'+
    [f.cols].concat(rows).map((r,i)=>'<a:tr h="'+E(rowH)+'">'+f.cols.map((_,c)=>cell(r[c]==null?"":r[c],i===0)).join("")+'</a:tr>').join("")+
    '</a:tbl></a:graphicData></a:graphic></p:graphicFrame>';
  return doc.importNode(parse(xml).documentElement,true);
}
function applyForm(doc,f,data){
  const rows=(data||[]).slice(1).map(r=>f.cols.map((_,c)=>String(r[c]==null?"":r[c]).trim())).filter(r=>r.some(Boolean));
  if(!rows.length) return 0;
  const tree=doc.getElementsByTagNameNS(NS_P,"spTree")[0]; if(!tree) return 0;
  (f.removeIf||[]).forEach(t=>[...doc.getElementsByTagNameNS(NS_P,"sp")].forEach(sp=>{ const tx=[...sp.getElementsByTagNameNS(NS_A,"p")].map(paraText).join(" ").trim(); if(tx && tx.toUpperCase().startsWith(t.toUpperCase())) sp.parentNode.removeChild(sp); }));
  tree.appendChild(formTable(doc,f,rows));
  return rows.length;
}
const isAnnexF=n=>/^00\s+annexure/i.test(String(n||"").trim());
/* the tables of a slide, each as rows of cells (a:tc elements), in slide order */
function tblsOf(doc){ return [...doc.getElementsByTagNameNS(NS_A,"tbl")].map(t=>({el:t,rows:[...t.getElementsByTagNameNS(NS_A,"tr")].map(tr=>[...tr.childNodes].filter(c=>c.localName==="tc"))})); }
const cellText=tc=>[...tc.getElementsByTagNameNS(NS_A,"p")].map(paraText).join("\n").replace(/[ \t]+/g," ").trim();
function sheetName(slide,k,h){ return ("S"+slide+"-T"+(k+1)+" "+String(h||"").replace(/[\\\/?*\[\]:]+/g," ")).replace(/\s+/g," ").trim().slice(0,31); }
const sheetKey=n=>{ const m=/^S(\d+)-T(\d+)/i.exec(String(n||"").trim()); return m? m[1]+"-"+(+m[2]-1) : ""; };
/* write a value into a table cell, keeping the cell's first run formatting */
function setCell(tc,val){
  const ps=[...tc.getElementsByTagNameNS(NS_A,"p")]; if(!ps.length) return false;
  const lines=String(val==null?"":val).replace(/\r/g,"").split("\n");
  const cur=ps.map(paraText).join("\n").replace(/[ \t]+/g," ").trim(); if(cur===lines.join("\n").replace(/[ \t]+/g," ").trim()) return false;
  const p0=ps[0], tb=p0.parentNode, doc=tc.ownerDocument;
  ps.slice(1).forEach(x=>tb.removeChild(x));
  const runs=[...p0.childNodes].filter(n=>n.localName==="r"), rPr=runs[0]&&[...runs[0].childNodes].find(n=>n.localName==="rPr");
  const endRPr=[...p0.childNodes].find(n=>n.localName==="endParaRPr");
  [...p0.childNodes].filter(n=>n.localName==="r"||n.localName==="br"||n.localName==="fld").forEach(n=>p0.removeChild(n));
  const pPr=[...p0.childNodes].find(n=>n.localName==="pPr");
  lines.forEach((ln,i)=>{
    const p=i===0? p0 : (()=>{ const np=doc.createElementNS(NS_A,"a:p"); if(pPr) np.appendChild(pPr.cloneNode(true)); tb.appendChild(np); return np; })();
    const r=doc.createElementNS(NS_A,"a:r"); const rp=rPr? rPr.cloneNode(true) : (endRPr? (()=>{ const x=doc.createElementNS(NS_A,"a:rPr"); [...endRPr.attributes].forEach(a=>x.setAttribute(a.name,a.value)); [...endRPr.childNodes].forEach(c=>x.appendChild(c.cloneNode(true))); return x; })() : null);
    if(rp) r.appendChild(rp); const t=doc.createElementNS(NS_A,"a:t"); t.textContent=ln; r.appendChild(t);
    const end=[...p.childNodes].find(n=>n.localName==="endParaRPr"); p.insertBefore(r,end||null);
  });
  return true;
}
/* the Excel to fill in: one sheet per table, laid out like the table, filled with the template values */
async function annexTemplate(siteId){
  const site=siteOf(siteId); await load(); const p=projOf(keyOf(site)); if(!p) return;
  const tp=await tpl(p); if(!tp.tables.length){ toast("The "+p.name+" template has no tables."); return; }
  await zipLib(LIB.xlsx,"XLSX"); const X=window.XLSX, wb=X.utils.book_new();
  const read=[["Annexure details – "+p.name],["Site: "+site.code+" – "+site.name],[""],
    ["Fill in the sheets below. Each sheet is one table of the PPT (S = slide number, T = table on that slide), with the same rows and columns."],
    ["Change the values only – do not add, remove or move rows, columns or sheets."],
    ["Upload the file into the subfolder “"+ANNEX_F+"” of the site. Generate PPT writes every cell into the same cell of the PPT table."],[""],
    ["Sheet","Slide","Rows","Columns"]].concat(tp.tables.map(t=>[t.sheet,t.slide,t.rows.length,Math.max(...t.rows.map(r=>r.length))]));
  const ws0=X.utils.aoa_to_sheet(read); ws0["!cols"]=[{wch:34},{wch:8},{wch:8},{wch:9}]; X.utils.book_append_sheet(wb,ws0,"Read me");
  formsOf(p.key).forEach(f=>{ const ws=X.utils.aoa_to_sheet([f.cols,f.sample]); ws["!cols"]=f.cols.map(c=>({wch:Math.max(14,c.length+4)})); X.utils.book_append_sheet(wb,ws,f.sheet); read.push([f.sheet+" (slide "+f.slide+")","one row per device – the header row stays as it is"]); });
  wb.Sheets["Read me"]=X.utils.aoa_to_sheet(read); wb.Sheets["Read me"]["!cols"]=[{wch:34},{wch:8},{wch:8},{wch:9}];
  tp.tables.forEach(t=>{
    const rows=t.rows.map(r=>r.map(v=>{ const d=parse('<a:p xmlns:a="'+NS_A+'"><a:r><a:t></a:t></a:r></a:p>'); d.getElementsByTagNameNS(NS_A,"t")[0].textContent=v; applyRules(d,p.rules||[],site); return paraText(d.documentElement); }));
    const ws=X.utils.aoa_to_sheet(rows); ws["!cols"]=Array.from({length:Math.max(...rows.map(r=>r.length))},(_,c)=>({wch:Math.min(40,Math.max(10,...rows.map(r=>String(r[c]||"").length+2)))}));
    X.utils.book_append_sheet(wb,ws,t.sheet);
  });
  const out=X.write(wb,{bookType:"xlsx",type:"array"});
  await save(safe(site.code+" "+site.name+" "+p.name)+" Annexure.xlsx", new Blob([out],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
  toast("Annexure Excel downloaded – fill it in and upload it to “"+ANNEX_F+"”.");
}
/* the newest Excel in the site's annexure subfolder, read into {"slide-table": rows} */
async function annexData(site){
  const f=(site.subfolders||[]).find(x=>isAnnexF(x.name)); if(!f) return null;
  const xs=photosOf(site.id,f.id).filter(x=>/\.xlsx?$/i.test(x.fileName||"")).sort((a,b)=>(b.uploadedAt||0)-(a.uploadedAt||0));
  if(!xs.length) return null;
  await zipLib(LIB.xlsx,"XLSX"); const X=window.XLSX;
  const buf=await (await fetchBlob(xs[0].assetId)).arrayBuffer(), wb=X.read(new Uint8Array(buf),{type:"array"}), out={};
  const forms={};
  wb.SheetNames.forEach(n=>{ const rows=X.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:false,defval:""}); const k=sheetKey(n); if(k) out[k]=rows; else forms[n.trim().toUpperCase()]=rows; });
  return {file:xs[0].fileName,tables:out,forms};
}
/* existing project sites get the annexure subfolder */
const ANNEX_DONE={};
async function ensureAnnex(){
  if(!ON||!S.canWrite) return;
  for(const s of S.sites){ if(!keyOf(s)||ANNEX_DONE[s.id]||(s.subfolders||[]).some(f=>isAnnexF(f.name))) continue; ANNEX_DONE[s.id]=1;
    try{ const p=projOf(keyOf(s)); if(!p||!p.url) continue; const t=await tpl(p); if(!t.tables.length) continue;
      await API.setSubfolders(s.id,[{id:"fa"+Date.now().toString(36),name:ANNEX_F}].concat(s.subfolders||[])); }catch(e){} }
}
const slideNo=name=>{ const m=/^(\d{1,3})\s/.exec(String(name||"")); return m&&+m[1]>0? +m[1] : 0; };

/* ---------- new site form: choose the project ---------- */
function field(p){
  if(!ON) return "";
  const cur=S.prjF||"";
  const opts=(list||BUILTIN).map(x=>'<option value="'+esc(x.key)+'"'+(x.key===cur?' selected':'')+(x.url?'':' disabled')+'>'+esc(x.name)+(x.url?'':' – template not added yet')+'</option>').join("");
  return '<div class="fld"><label for="'+p+'-prj">Project</label><select id="'+p+'-prj" name="prj">'+opts+
    (S.canPPT? '<option value="__add">＋ Add a new project type…</option><option value="__req">✎ Requirement of the chosen project…</option>' : '')+'</select><span class="hint" id="'+p+'-prjh" style="font-size:12px;color:var(--ink-2)"></span></div>';
}
function layoutValue(fd){ if(!ON) return ""; const k=String(fd.get("prj")||""); return k&&k!=="__add"&&k!=="__req"? "PRJ:"+k : ""; }
function bind(p,reset){
  if(!ON) return;
  const sel=document.getElementById(p+"-prj"); if(!sel) return;
  const intro=sel.closest("form")&&sel.closest("form").querySelector("p");
  if(intro) intro.innerHTML='Creates the site with <b>one photo subfolder for every slide of the project template that has pictures</b>. Generate PPT fills that project’s own template.';
  load().then(()=>{ const cur=sel.value;
    sel.innerHTML=(list||BUILTIN).map(x=>'<option value="'+esc(x.key)+'"'+(x.url?'':' disabled')+'>'+esc(x.name)+(x.url?'':' – template not added yet')+'</option>').join("")+(S.canPPT? '<option value="__add">＋ Add a new project type…</option><option value="__req">✎ Requirement of the chosen project…</option>' : '');
    sel.value=cur; if(!sel.value||sel.selectedOptions[0].disabled||sel.value==="__add"||sel.value==="__req"){ const o=[...sel.options].find(x=>!x.disabled&&x.value!=="__add"); if(o) sel.value=o.value; }
    if(sel.onchange) sel.onchange(); }).catch(()=>{});
  const lay=document.getElementById(p+"-lay"), tanks=document.getElementById(p+"-t1w"), subs=document.getElementById(p+"-subs"), hint=document.getElementById(p+"-prjh");
  sel.onchange=async()=>{
    const k=sel.value;
    if(k==="__add"){ sel.value=""; addModal(); return; }
    if(k==="__req"){ const last=sel.dataset.last||""; sel.value=last; if(!last){ toast("Choose a project first."); return; } reqModal(last); return; }
    sel.dataset.last=k;
    if(lay) lay.closest(".fld").hidden=!!k; if(tanks) tanks.parentElement.hidden=!!k;
    if(!k){ hint.textContent=""; return; }
    hint.textContent="Reading the "+(projOf(k)||{name:k}).name+" template…";
    try{ const f=await folders(k); if(sel.value!==k) return; subs.value=f.join("\n"); hint.textContent=f.length+" photo subfolders from the template – one per slide with pictures."; }
    catch(e){ hint.textContent=e.message; }
  };
}

/* ---------- add a project type (PPT team) ---------- */
const b64=u8=>{ let s=""; for(let i=0;i<u8.length;i+=0x8000) s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000)); return btoa(s); };
function placeholder(ext){ return new Promise(res=>{ const c=document.createElement("canvas"); c.width=400; c.height=300; const g=c.getContext("2d");
  g.fillStyle="#e2e6ec"; g.fillRect(0,0,400,300); g.strokeStyle="#a0a8b4"; g.lineWidth=4; g.strokeRect(4,4,392,292); g.fillStyle="#6e7682"; g.font="28px sans-serif"; g.textAlign="center"; g.fillText("Photo",200,160);
  c.toBlob(b=>b.arrayBuffer().then(a=>res(new Uint8Array(a))), ext==="png"?"image/png":"image/jpeg",0.8); }); }
/* the photos of the example site are replaced by grey boxes before the template is stored */
async function clean(buf){
  const zip=await window.JSZip.loadAsync(buf), paths=await slidePaths(zip), media=new Set();
  for(const sp of paths){ const rp=relsPath(sp); if(!zip.file(rp)) continue;
    const rels=parse(await zip.file(rp).async("string")), by={}; [...rels.getElementsByTagNameNS(NS_PKG,"Relationship")].forEach(r=>by[r.getAttribute("Id")]=r.getAttribute("Target"));
    slots(parse(await zip.file(sp).async("string"))).forEach(s=>{ if(by[s.rid]) media.add(resolve(sp,by[s.rid])); }); }
  if(zip.file("docProps/thumbnail.jpeg")) media.add("docProps/thumbnail.jpeg");
  for(const m of media){ const ext=m.split(".").pop().toLowerCase(); if(["png","jpeg","jpg"].includes(ext)) zip.file(m,await placeholder(ext)); }
  return {data:await zip.generateAsync({type:"uint8array",compression:"DEFLATE"}),slides:paths.length,photos:media.size};
}
function addModal(){
  if(!S.canPPT){ toast("Only the PPT team can add a project type."); return; }
  modal('<h3>Add a project type</h3><p>Upload a finished PPT of one site of this project (for example a CBG or C-Store PPT). It becomes the template: every picture in it becomes a photo place, and the pictures of one slide share one subfolder. The example site’s photos are removed before the template is stored.</p>'+
    '<div class="fld"><label for="pa-name">Project name</label><input id="pa-name" name="name" placeholder="e.g. CCTV Refresh" required autocomplete="off"></div>'+
    '<div class="fld"><label for="pa-file">Template PPT (.pptx)</label><input id="pa-file" name="file" type="file" accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation" required></div>'+
    '<p style="font-size:12px">Texts of the example site that are replaced for every new site (copy them exactly as they are written in the PPT; leave empty if not needed):</p>'+
    '<div class="fld"><label for="pa-cn">Site code and name, e.g. HRF078_MEERUT ROAD</label><input id="pa-cn" name="cn" autocomplete="off"></div>'+
    '<div class="fld"><label for="pa-c">Site code alone, e.g. HRF078</label><input id="pa-c" name="c" autocomplete="off"></div>'+
    '<div class="fld"><label for="pa-a">Address on the cover page</label><textarea id="pa-a" name="a" style="min-height:56px"></textarea></div>'+
    '<div class="fld"><span class="err" id="pa-err"></span></div>'+
    '<div class="btns" style="justify-content:flex-end"><button type="button" class="btn" id="pa-cancel">Cancel</button><button type="submit" class="btn pri">Add project</button></div>',
    async fd=>{
      const err=$("#pa-err"), name=String(fd.get("name")||"").trim(), file=fd.get("file");
      if(name.length<2){ err.textContent="Enter the project name."; return; }
      if(!file||!file.size||!/\.pptx$/i.test(file.name)){ err.textContent="Choose the template as a .pptx file."; return; }
      try{
        err.textContent="Reading the template…"; await zipLib(LIB.zip,"JSZip");
        const c=await clean(await file.arrayBuffer());
        if(c.data.length>3.8*1024*1024){ err.textContent="The template is still "+(c.data.length/1048576).toFixed(1)+" MB without the photos. Compress the remaining pictures in PowerPoint (File › Compress Pictures) and try again."; return; }
        const rules=[];
        const cn=String(fd.get("cn")||"").trim(), cc=String(fd.get("c")||"").trim(), ad=String(fd.get("a")||"").trim();
        if(cn) rules.push([cn,"{code}_{name}"]); if(cc) rules.push([cc,"{code}"]); if(ad) rules.push([ad,"{address}"]);
        err.textContent="Saving…";
        const r=await papi("saveProject",{name,rules,data:b64(c.data)});
        delete T[r.project.key]; listP=null; await load(true); bar();
        closeModal(); toast(r.project.name+" added – "+c.photos+" photo places on "+c.slides+" slides. Choose it under Project when you create a site folder.");
      }catch(e){ err.textContent="Could not add the project: "+(e&&e.message||e); }
    });
  $("#pa-cancel").onclick=closeModal;
}

/* ---------- requirement editor (PPT team) ---------- */
async function reqModal(key){
  if(!S.canPPT){ toast("Only the PPT team can change a requirement."); return; }
  await load(); const p=projOf(key); if(!p){ toast("Choose a project first."); return; }
  let t; try{ t=await tpl(p); }catch(e){ toast(e.message); return; }
  const rows=(p.req||t.pages.map(x=>({slide:x.slide,name:x.folder.replace(/^\d+\s+/,""),photos:x.slots}))).map(r=>Object.assign({},r));
  const opt=n=>t.info.map(x=>'<option value="'+x.n+'"'+(x.n===n?' selected':'')+'>'+x.n+' – '+esc(String(x.head).slice(0,34))+'</option>').join("");
  const row=(r,i)=>'<tr data-i="'+i+'"><td><select name="s'+i+'" style="max-width:190px">'+opt(r.slide)+'</select></td><td><input name="n'+i+'" value="'+esc(r.name)+'" style="width:100%" maxlength="60"></td>'+
    '<td><input name="c'+i+'" type="number" min="1" max="12" value="'+(r.photos||1)+'" style="width:56px"></td><td><button type="button" class="btn" data-del="'+i+'" title="Remove">✕</button></td></tr>';
  const draw=()=>{ const tb=document.getElementById("rq-body"); if(tb) tb.innerHTML=rows.map(row).join(""); };
  modal('<h3>Requirement – '+esc(p.name)+'</h3><p style="font-size:13px">One row per photo subfolder: the template slide it goes on, the folder name and how many photos the slide takes. '+
    'No slide is added: when a slide has fewer picture places than photos, the photos are laid out in the slide’s free space. New site folders get these subfolders.'+
    (p.reqCustom? '<br><span style="color:var(--ink-3)">Changed by '+esc(p.reqBy||"PPT team")+(p.reqAt?' on '+new Date(p.reqAt).toLocaleDateString():'')+'</span>':'')+'</p>'+
    '<div style="max-height:52vh;overflow:auto"><table style="width:100%;font-size:13px"><thead><tr><th>Slide</th><th>Folder name</th><th>Photos</th><th></th></tr></thead><tbody id="rq-body"></tbody></table></div>'+
    '<div class="btns"><button type="button" class="btn" id="rq-add">＋ Add row</button><button type="button" class="btn" id="rq-reset">Back to default</button></div>'+
    '<div class="fld"><span class="err" id="rq-err"></span></div>'+
    '<div class="btns" style="justify-content:flex-end"><button type="button" class="btn" id="rq-cancel">Cancel</button><button type="submit" class="btn pri">Save requirement</button></div>',
    async fd=>{
      const err=$("#rq-err"); const out=rows.map((r,i)=>({slide:+fd.get("s"+i),name:String(fd.get("n"+i)||"").trim(),photos:+fd.get("c"+i)||1})).filter(r=>r.name.length>=2);
      if(!out.length){ err.textContent="Add at least one row with a folder name."; return; }
      try{ err.textContent="Saving…"; await papi("saveReq",{key,req:out.sort((a,b)=>a.slide-b.slide)}); listP=null; await load(true); closeModal(); toast("Requirement of "+p.name+" saved – "+out.length+" subfolders. New site folders use it."); }
      catch(e){ err.textContent=e.message; }
    });
  draw();
  const sync=()=>rows.forEach((r,i)=>{ const f=n=>document.querySelector('[name="'+n+i+'"]'); if(f("s")){ r.slide=+f("s").value; r.name=f("n").value; r.photos=+f("c").value||1; } });
  document.getElementById("rq-body").onclick=e=>{ const b=e.target.closest("[data-del]"); if(!b) return; sync(); rows.splice(+b.getAttribute("data-del"),1); draw(); };
  $("#rq-add").onclick=()=>{ sync(); const last=rows[rows.length-1]; rows.push({slide:last?last.slide:1,name:"",photos:1}); draw(); };
  $("#rq-reset").onclick=async()=>{ if(!confirm("Use the default requirement of "+p.name+" again?")) return;
    try{ await papi("saveReq",{key,reset:true}); listP=null; await load(true); closeModal(); toast("Requirement of "+p.name+" set back to default."); }catch(e){ $("#rq-err").textContent=e.message; } };
  $("#rq-cancel").onclick=closeModal;
}

/* ---------- Generate PPT ---------- */
function dialog(siteId){
  const site=siteOf(siteId); if(!site) return;
  if(!S.canPPT){ toast("Only the PPT team can generate the PPT."); return; }
  const subs=site.subfolders||[], withNo=subs.filter(f=>slideNo(f.name));
  const empty=withNo.filter(f=>!photosOf(site.id,f.id).length);
  modal('<h3>Generate PPT</h3><p><b>'+esc(site.code+" – "+site.name)+'</b> · project <b>'+esc(nameOf(site))+'</b>. The project template is kept as it is; its pictures are replaced by the photos of each subfolder (in upload order, top to bottom on the slide), and the site code, name and address are written in.</p>'+
    (empty.length? '<p style="color:var(--warn)">'+empty.length+' of '+withNo.length+' subfolders have no photo yet – their places keep a grey “Photo” box:<br><span style="font-size:12px">'+empty.slice(0,12).map(f=>esc(f.name)).join(" · ")+(empty.length>12?" …":"")+'</span></p>' : '<p style="color:var(--good)">Every photo place has a photo.</p>')+
    annexLine(site)+
    '<div class="btns" style="justify-content:flex-end"><button type="button" class="btn" id="pd-cancel">Cancel</button><button type="submit" class="btn pri">Generate PPT</button></div>',
    async()=>{ closeModal(); try{ await exportPPT(siteId); }catch(e){ toast("Could not build the PPT: "+(e&&e.message||e)); } });
  $("#pd-cancel").onclick=closeModal;
  const ab=document.getElementById("pd-annex"); if(ab) ab.onclick=async()=>{ ab.disabled=true; try{ await annexTemplate(siteId); }catch(e){ toast(e.message); } ab.disabled=false; };
}
function annexLine(site){
  const f=(site.subfolders||[]).find(x=>isAnnexF(x.name)), xs=f? photosOf(site.id,f.id).filter(x=>/\.xlsx?$/i.test(x.fileName||"")) : [];
  return '<div style="border:1px solid var(--line);border-radius:10px;padding:10px 12px;margin:0 0 12px;font-size:13px"><b>Tables of the PPT</b> – '+
    (xs.length? '<span style="color:var(--good)">filled from the annexure Excel “'+esc(xs.sort((a,b)=>(b.uploadedAt||0)-(a.uploadedAt||0))[0].fileName)+'”.</span>'
      : '<span style="color:var(--warn)">no annexure Excel in “'+esc(ANNEX_F)+'” yet, so they stay as in the template.</span>')+
    '<br><button type="button" class="btn" id="pd-annex" style="margin-top:8px">Download annexure Excel</button> <span style="font-size:12px;color:var(--ink-3)">one sheet per PPT table – fill it in and upload it to “'+esc(ANNEX_F)+'”</span></div>';
}
function fill(tplS,site){ return tplS.replace(/\{code\}/g,site.code||"").replace(/\{name\}/g,site.name||"").replace(/\{address\}/g,(site.address||"").replace(/\s*\n\s*/g,", ")); }
function applyRules(doc,rules,site){
  let changed=false;
  const rs=rules.filter(r=>r[0] && !(/\{address\}/.test(r[1]) && !String(site.address||"").trim())).sort((a,b)=>b[0].length-a[0].length);
  if(!rs.length) return false;
  [...doc.getElementsByTagNameNS(NS_A,"p")].forEach(p=>{
    const ts=[...p.getElementsByTagNameNS(NS_A,"t")]; if(!ts.length) return;
    const done=new Set();
    rs.forEach(([find,to])=>{
      if(done.has(find)) return; const full=ts.map(t=>t.textContent).join(""); if(!full.includes(find)) return;
      const val=fill(to,site); done.add(find); if(full.includes(val) && val.includes(find)) return;   // already written
      const one=ts.find(t=>t.textContent.includes(find));
      if(one) one.textContent=one.textContent.split(find).join(val);
      else { ts[0].textContent=full.split(find).join(val); ts.slice(1).forEach(t=>t.textContent=""); }
      changed=true;
    });
  });
  return changed;
}
async function pdfImage(buf){
  await zipLib(LIB.pdf,"pdfjsLib"); const L=window.pdfjsLib; if(L.GlobalWorkerOptions && !L.GlobalWorkerOptions.workerSrc) L.GlobalWorkerOptions.workerSrc=LIB.pdfw;
  const pdf=await L.getDocument({data:buf}).promise, pg=await pdf.getPage(1), vp=pg.getViewport({scale:2});
  const c=document.createElement("canvas"); c.width=vp.width; c.height=vp.height; await pg.render({canvasContext:c.getContext("2d"),viewport:vp,intent:"print"}).promise;
  return c;
}
/* every PPT stays under 10 MB: each photo gets a share of the budget and is made smaller until it fits */
const PPT_MAX=9.5*1024*1024;
const SIZE_STEPS=[[1600,0.85],[1400,0.78],[1200,0.72],[1024,0.66],[880,0.6],[760,0.55],[640,0.5],[520,0.45],[420,0.42]];
async function photoJpeg(buf,isPdf,cx,cy,maxBytes,fillBox){
  let src;
  if(isPdf) src=await pdfImage(buf);
  else src=await createImageBitmap(new Blob([buf]),{imageOrientation:"from-image"});
  // fit to page: the WHOLE photo at its own shape (the box is fitted to it afterwards, no white bars, no stretching);
  // the cover photo fills its box (cropped to the box shape)
  const sw=src.width, sh=src.height, r=cx/cy, ir=sw/sh;
  let sx=0, sy=0, cw=sw, chh=sh;
  if(fillBox){ if(ir>r){ cw=sh*r; sx=(sw-cw)/2; } else { chh=sw/r; sy=(sh-chh)/2; } }
  const ar=cw/chh;
  let out=null, W=1, H=1;
  for(const [mw,q] of SIZE_STEPS){
    W=Math.max(1,Math.round(ar>=1? Math.min(mw,cw) : Math.min(mw,chh)*ar)); H=Math.max(1,Math.round(W/ar));
    const c=document.createElement("canvas"); c.width=W; c.height=H; const g=c.getContext("2d"); g.fillStyle="#fff"; g.fillRect(0,0,W,H);
    g.drawImage(src,sx,sy,cw,chh,0,0,W,H);
    const b=await new Promise(res=>c.toBlob(res,"image/jpeg",q)); c.width=c.height=0;
    out=new Uint8Array(await b.arrayBuffer());
    if(!maxBytes||out.length<=maxBytes) break;
  }
  if(src.close) src.close();
  return {jpg:out,w:W,h:H};
}
/* the picture box: no rotation / flip (photos never come out sideways); the photo's own shape, as big as the box allows, centred */
function placeBox(s,w,h,fillBox){
  const sp=s.pic.getElementsByTagNameNS(NS_P,"spPr")[0], xf=sp&&sp.getElementsByTagNameNS(NS_A,"xfrm")[0]; if(!xf) return;
  ["rot","flipH","flipV"].forEach(a=>xf.removeAttribute(a));
  let bw=s.cx, bh=s.cy, x=s.x, y=s.y;
  if(!fillBox && w>0 && h>0){ const ir=w/h; if(bw/bh>ir){ const nw=Math.round(bh*ir); x+=Math.round((bw-nw)/2); bw=nw; } else { const nh=Math.round(bw/ir); y+=Math.round((bh-nh)/2); bh=nh; } }
  let off=xf.getElementsByTagNameNS(NS_A,"off")[0], ext=xf.getElementsByTagNameNS(NS_A,"ext")[0];
  if(off){ off.setAttribute("x",String(Math.round(x))); off.setAttribute("y",String(Math.round(y))); }
  if(ext){ ext.setAttribute("cx",String(Math.round(bw))); ext.setAttribute("cy",String(Math.round(bh))); }
  const pl=s.pic.getElementsByTagNameNS(NS_A,"picLocks")[0]; if(pl) pl.setAttribute("noChangeAspect","1");
}
/* the free page area of a slide for photos: below the heading, above the footer, clear of the slide's texts and tables;
   with "keep" (the template's photo box) texts beside the box are ignored and the box itself always fits */
function freeArea(doc,W,H,keep){
  const a=area(doc,W,H); if(!a) return null;
  const IN=EMU, gap=IN*0.12; let top=a.y, bot=a.y+a.h;
  const tree=doc.getElementsByTagNameNS(NS_P,"spTree")[0];
  [...tree.children].forEach(el=>{
    if(el.localName!=="sp"&&el.localName!=="graphicFrame"&&el.localName!=="grpSp") return;
    if(el.localName==="sp" && !paraTextAll(el).trim()) return;
    const xf=el.getElementsByTagNameNS(NS_A,"xfrm")[0]||el.getElementsByTagNameNS(NS_P,"xfrm")[0]; if(!xf) return;
    const o=xf.getElementsByTagNameNS(NS_A,"off")[0], e=xf.getElementsByTagNameNS(NS_A,"ext")[0]; if(!o||!e) return;
    const b={x:+o.getAttribute("x"),y:+o.getAttribute("y"),w:+e.getAttribute("cx"),h:+e.getAttribute("cy")};
    if(b.w*b.h>W*H*0.4) return;
    if(b.y+b.h<=top || b.y>=bot) return;
    if(b.x+b.w<=a.x || b.x>=a.x+a.w) return;
    const mid=b.y+b.h/2, ref=keep? keep.y+keep.cy/2 : (top+bot)/2;
    if(keep && b.y<keep.y+keep.cy && b.y+b.h>keep.y) return;   // beside the template's photo box: leave it
    if(mid<ref) top=Math.max(top,b.y+b.h+gap); else bot=Math.min(bot,b.y-gap);
  });
  if(keep){ top=Math.min(top,keep.y); bot=Math.max(bot,keep.y+keep.cy); }
  return bot-top>IN*1.2? {x:a.x,y:top,w:a.w,h:bot-top} : null;
}
async function aspectOf(buf,isPdf){
  if(isPdf) return 1/1.414;
  const b=await createImageBitmap(new Blob([buf]),{imageOrientation:"from-image"}); const r=b.width/b.height; if(b.close) b.close(); return r;
}
const paraTextAll=el=>[...el.getElementsByTagNameNS(NS_A,"t")].map(t=>t.textContent).join("");
/* write a heading ("13.3 EPS Clearance") into the slide's section heading, keeping its style */
function setHeading(doc,title){
  const ps=[...doc.getElementsByTagNameNS(NS_A,"p")];
  const p=ps.find(x=>{ const t=paraText(x).replace(/\s+/g," ").trim(); return t.length>1 && !/^project\s*[:\-]/i.test(t) && /^\d+(\s*\.\s*\d+)*\s*[.)\-]?\s*[A-Za-z]/.test(t); });
  if(!p) return false;
  const ts=[...p.getElementsByTagNameNS(NS_A,"t")]; if(!ts.length) return false;
  ts[0].textContent=title; ts.slice(1).forEach(t=>t.textContent=""); return true;
}
/* copy a slide (same layout, pictures and texts) and put the copy right after "after" in the deck */
async function cloneSlide(zip,path,after){
  const used=new Set(Object.keys(zip.files)); let k=1; while(used.has("ppt/slides/slide"+k+".xml")) k++;
  const np="ppt/slides/slide"+k+".xml";
  zip.file(np,await zip.file(path).async("string"));
  const sr=relsPath(path);
  if(zip.file(sr)){ const d=parse(await zip.file(sr).async("string"));
    [...d.getElementsByTagNameNS(NS_PKG,"Relationship")].filter(r=>/notesSlide$/.test(r.getAttribute("Type"))).forEach(r=>r.parentNode.removeChild(r));
    zip.file(relsPath(np),ser(d)); }
  const ct=parse(await zip.file("[Content_Types].xml").async("string")), ov=ct.createElementNS(ct.documentElement.namespaceURI,"Override");
  ov.setAttribute("PartName","/"+np); ov.setAttribute("ContentType","application/vnd.openxmlformats-officedocument.presentationml.slide+xml"); ct.documentElement.appendChild(ov);
  zip.file("[Content_Types].xml",ser(ct));
  const pp="ppt/presentation.xml", rp="ppt/_rels/presentation.xml.rels";
  const pres=parse(await zip.file(pp).async("string")), rels=parse(await zip.file(rp).async("string"));
  const rs=[...rels.getElementsByTagNameNS(NS_PKG,"Relationship")]; let r=1; const ids=new Set(rs.map(x=>x.getAttribute("Id"))); while(ids.has("rIdS"+r)) r++;
  const rel=rels.createElementNS(NS_PKG,"Relationship"); rel.setAttribute("Id","rIdS"+r); rel.setAttribute("Type","http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide"); rel.setAttribute("Target","slides/slide"+k+".xml"); rels.documentElement.appendChild(rel);
  const sids=[...pres.getElementsByTagNameNS(NS_P,"sldId")], prev=rs.find(x=>resolve(pp,x.getAttribute("Target"))===after);
  const at=sids.find(x=>prev && x.getAttributeNS(NS_R,"id")===prev.getAttribute("Id"));
  const el=pres.createElementNS(NS_P,"p:sldId"); el.setAttribute("id",String(Math.max(256,...sids.map(x=>+x.getAttribute("id")||0))+1)); el.setAttributeNS(NS_R,"r:id","rIdS"+r);
  if(at) at.parentNode.insertBefore(el,at.nextSibling); else sids[sids.length-1].parentNode.appendChild(el);
  zip.file(pp,ser(pres)); zip.file(rp,ser(rels));
  return np;
}
const isPdfFile=p=>/\.pdf$/i.test(p.fileName||"");
const isImg=p=>/\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(p.fileName||"")||!/\.[a-z0-9]{2,5}$/i.test(p.fileName||"");
async function slideList(siteId){ const site=siteOf(siteId); await load(); const p=site&&projOf(keyOf(site)); if(!p) throw new Error("Project template not found."); return (await tpl(p)).info; }
/* removed slides (site.np) are taken out of the finished deck: slide list, relationship, slide part, its notes */
async function dropSlides(zip,paths,nums){
  if(!nums.size) return 0;
  const pp="ppt/presentation.xml", rp="ppt/_rels/presentation.xml.rels";
  const pres=parse(await zip.file(pp).async("string")), rels=parse(await zip.file(rp).async("string")), ct=parse(await zip.file("[Content_Types].xml").async("string"));
  const ids=[...pres.getElementsByTagNameNS(NS_P,"sldId")]; if(nums.size>=ids.length) return 0;
  let k=0;
  for(const el of ids){
    const rid=el.getAttributeNS(NS_R,"id"); const rel=[...rels.getElementsByTagNameNS(NS_PKG,"Relationship")].find(r=>r.getAttribute("Id")===rid);
    const path=rel? resolve(pp,rel.getAttribute("Target")) : ""; const no=paths.indexOf(path)+1;
    if(!no || !nums.has(no)) continue;
    el.parentNode.removeChild(el); rel.parentNode.removeChild(rel);
    const sr=relsPath(path), gone=[path];
    if(zip.file(sr)){ const d=parse(await zip.file(sr).async("string"));
      [...d.getElementsByTagNameNS(NS_PKG,"Relationship")].filter(r=>/notesSlide$/.test(r.getAttribute("Type"))).forEach(r=>{ const np=resolve(path,r.getAttribute("Target")); gone.push(np); zip.remove(relsPath(np)); });
      zip.remove(sr); }
    gone.forEach(g=>{ zip.remove(g); [...ct.getElementsByTagName("Override")].filter(o=>o.getAttribute("PartName")==="/"+g).forEach(o=>o.parentNode.removeChild(o)); });
    k++;
  }
  zip.file(pp,ser(pres)); zip.file(rp,ser(rels)); zip.file("[Content_Types].xml",ser(ct));
  return k;
}
async function exportPPT(siteId){
  const site=siteOf(siteId); if(!site) return;
  if(!S.canPPT){ toast("Only the PPT team can generate the PPT."); return; }
  await load(); const p=projOf(keyOf(site)); if(!p) throw new Error("The template of project "+keyOf(site)+" was not found.");
  const t0=Date.now(); toast("Reading the "+p.name+" template…");
  const tp=await tpl(p);
  // which photos go on which slide
  const bySlide={}, jobs=[];
  const groups={};
  (site.subfolders||[]).forEach(f=>{ const n=slideNo(f.name); if(!n) return;
    const ph=photosOf(site.id,f.id).filter(x=>isImg(x)||isPdfFile(x)).sort((a,b)=>(a.uploadedAt||0)-(b.uploadedAt||0));
    (bySlide[n]=bySlide[n]||[]).push(...ph);
    if(ph.length) (groups[n]=groups[n]||[]).push({title:String(f.name).replace(/^\d{1,3}\s+/,"").trim(),ph}); });
  const urls={}, ids=Object.values(bySlide).flat().map(x=>x.assetId);
  for(let i=0;i<ids.length;i+=1000){ try{ const r=await call("photoUrls",{fileIds:ids.slice(i,i+1000)}); Object.assign(urls,r.urls||{}); }catch(e){} }
  const raw={};
  const get=async ph=>{ if(raw[ph.assetId]) return raw[ph.assetId]; const b=await get0(ph); raw[ph.assetId]=b; return b; };
  const get0=async ph=>{ if(urls[ph.assetId]){ const r=await fetch(urls[ph.assetId]); if(!r.ok) throw new Error(r.status); return r.arrayBuffer(); } return (await fetchBlob(ph.assetId)).arrayBuffer(); };
  let annex=null; try{ annex=await annexData(site); }catch(e){ toast("The annexure Excel could not be read: "+(e&&e.message||e)); }
  let n=0, miss=0, blob=null, share=0, cells=0, devices=0;
  const count=Object.values(bySlide).reduce((a,x)=>a+x.length,0);
  for(let attempt=0;attempt<4;attempt++){
  const zip=await window.JSZip.loadAsync(tp.buf); n=0; miss=0; cells=0; devices=0;
  share=Math.max(60*1024,(PPT_MAX-tp.buf.byteLength)/Math.max(1,count))*Math.pow(0.7,attempt);
  let ct=parse(await zip.file("[Content_Types].xml").async("string"));
  if(![...ct.getElementsByTagName("Default")].some(d=>/^jpe?g$/i.test(d.getAttribute("Extension"))&&d.getAttribute("Extension")==="jpeg")){
    const d=ct.createElementNS(ct.documentElement.namespaceURI,"Default"); d.setAttribute("Extension","jpeg"); d.setAttribute("ContentType","image/jpeg"); ct.documentElement.insertBefore(d,ct.documentElement.firstChild);
    zip.file("[Content_Types].xml",ser(ct));
  }
  // slides to build: a slide whose photos come from several subfolders but which has ONE photo place in the template
  // (e.g. 13.1 Automation + 13.3 EPS clearances) becomes one slide per subfolder, each with its own heading
  const drop=new Set((site.np||[]).map(Number)), plan=[];
  for(let i=0;i<tp.paths.length;i++){
    const gs=groups[i+1]||[];
    if(gs.length>1 && !drop.has(i+1) && i>0){
      const d0=parse(await zip.file(tp.paths[i]).async("string"));
      if(slots(d0).length<=1){
        let after=tp.paths[i];
        for(let k=0;k<gs.length;k++){ const path=k===0? tp.paths[i] : await cloneSlide(zip,tp.paths[i],after); after=path;
          plan.push({n:i+1,path,ph:gs[k].ph,title:gs[k].title,split:true}); }
        continue;
      }
    }
    plan.push({n:i+1,path:tp.paths[i],ph:bySlide[i+1]||[]});
  }
  let total=plan.reduce((a,e)=>a+(e.ph.length? (e.split? e.ph.length : Math.min(e.ph.length,wantOf(p,tp,e.n)||e.ph.length)) : 0),0), mediaNo=0;
  const SZ=await slideSize(zip);
  for(const e of plan){
    const i=e.n-1, path=e.path; const doc=parse(await zip.file(path).async("string")); let changed=applyRules(doc,p.rules||[],site);
    if(annex) tblsOf(doc).forEach((t,k)=>{ const data=annex.tables[(i+1)+"-"+k]; if(!data) return;
      t.rows.forEach((row,r)=>row.forEach((tc,c)=>{ const v=data[r]&&data[r][c]; if(v===undefined) return; if(setCell(tc,v)){ cells++; changed=true; } })); });
    if(annex) formsOf(p.key).filter(f=>f.slide===i+1).forEach(f=>{ const k=applyForm(doc,f,annex.forms[f.sheet]); if(k){ devices+=k; changed=true; } });
    if(e.split && e.title && setHeading(doc,e.title)) changed=true;
    const ph=e.ph; if(ph&&ph.length){
      let sl=slots(doc); const rp=relsPath(path);
      const want=e.split? ph.length : Math.min(ph.length,wantOf(p,tp,i+1)||ph.length);
      if(i>0 && (want>sl.length || want>1)){   // several photos (or more than the template's places): one grid over the slide's whole free area
        const a=freeArea(doc,SZ.W,SZ.H,null);
        if(a){ let ar=0, k=0; for(const x of ph.slice(0,want)){ try{ ar+=await aspectOf(await get(x),isPdfFile(x)); k++; }catch(err){} }
          sl.forEach(s=>s.pic.parentNode.removeChild(s.pic)); sl=grid(a,want,k? ar/k : 0).map((b,j)=>addPic(doc,b,j+1)); }
        else if(want>sl.length){ sl.forEach(s=>s.pic.parentNode.removeChild(s.pic)); sl=[]; }
      } else if(i>0 && sl.length===1 && want===1){   // one photo on the slide: it may use the whole free page area
        const s=sl[0], a=freeArea(doc,SZ.W,SZ.H,s);
        if(a && a.w*a.h>s.cx*s.cy){ s.x=a.x; s.y=a.y; s.cx=a.w; s.cy=a.h; }
      }
      const rels=parse(await zip.file(rp).async("string")); const root=rels.documentElement;
      const tasks=sl.slice(0,want).map((s,k)=>({s,ph:ph[k]}));
      let q=0; const run=async()=>{ while(q<tasks.length){ const t=tasks[q++];
        try{ const fillBox=i===0;   // the cover photo fills its whole box; every other photo is shown whole, at its own shape
          const img=await photoJpeg(await get(t.ph),isPdfFile(t.ph),t.s.cx,t.s.cy,share,fillBox); const m=++mediaNo, rid="rIdPrj"+m;
          zip.file("ppt/media/prj"+m+".jpeg",img.jpg);
          const rel=rels.createElementNS(NS_PKG,"Relationship"); rel.setAttribute("Id",rid); rel.setAttribute("Type",T_IMG); rel.setAttribute("Target","../media/prj"+m+".jpeg"); root.appendChild(rel);
          t.s.blip.setAttributeNS(NS_R,"r:embed",rid);
          [...t.s.pic.getElementsByTagNameNS(NS_A,"srcRect")].forEach(x=>x.parentNode.removeChild(x));
          placeBox(t.s,img.w,img.h,fillBox);
          n++; }catch(err){ miss++; }
        toast("Building PPT… "+(n+miss)+" / "+total+" photos"); } };
      await Promise.all([run(),run(),run(),run(),run(),run()]);
      zip.file(rp,ser(rels)); changed=true;
    }
    if(changed) zip.file(path,ser(doc));
  }
  // texts on layouts are left as they are; rules also apply to notes-free slides only
  await dropSlides(zip,tp.paths,new Set((site.np||[]).map(Number)));
  toast("Building PPT… "+total+" / "+total+" photos");
  blob=await zip.generateAsync({type:"blob",compression:"DEFLATE",mimeType:"application/vnd.openxmlformats-officedocument.presentationml.presentation"});
  if(blob.size<=PPT_MAX) break;
  toast("Making the PPT smaller (under 10 MB)…");
  }
  const fname=safe(site.code+" "+site.name+" "+p.name)+" "+stamp()+".pptx";
  await save(fname,blob);
  try{ await call("pptGenerated",{id:site.id}); }catch(e){}
  toast("PPT ready · "+(blob.size/1048576).toFixed(1)+" MB · "+n+" photos placed"+(annex? " · "+cells+" table cells"+(devices?" and "+devices+" OPT / EPS rows":"")+" from "+annex.file : "")+(miss? " · "+miss+" could not be read":"")+" · "+Math.max(1,Math.round((Date.now()-t0)/1000))+" s");
}
return {reqModal,slideList,annexTemplate,on:ON,keep,bar,is,tag,field,bind,layoutValue,dialog,exportPPT,addModal,load,folders,nameOf,keyOf};
})();
