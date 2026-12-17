// Instrument panel / IT rack label arrows: each arrow now goes from its label straight to the device
// (angled line + arrow head + dot). Default spot per label; in the PPT preview, "Mark devices" lets the
// team drag each dot onto the right device, saved per site (sites.photo_marks). Idempotent.
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__devArrows')) { console.log('[device-arrows] already applied'); process.exit(0); }
const rep = (a, b) => { if (s.split(a).length !== 2) { console.log('[device-arrows] anchor not found: ' + a.slice(0, 70) + '. Stopping the build.'); process.exit(1); } s = s.replace(a, () => b); };
// pass the site into autoLabels
rep(`pg=autoLabels(pg); /* __calloutLabels */`, `pg=autoLabels(pg,site); /* __calloutLabels __devArrows */`);
rep(`function autoLabels(pg){ try{`, `function autoLabels(pg,site){ try{`);
// labels remember their photo box; target from saved marks or default
rep(`  const rs=new Set(groups.map(g=>g.r));`, `  L.forEach((l,i)=>{ const s=groups[i].sl; l.pn=pg.n; l.sb={x:s.x,y:s.y,w:s.w,h:s.h};
    const m=(((site&&site.photoMarks)||{})[pg.n]||{})[l.t];
    const fx=m? m.fx : (l.side==="right"?0.72:0.28), fy=m? m.fy : Math.min(0.95,Math.max(0.05,(l.cy-s.y)/s.h));
    l.tx=s.x+fx*s.w; l.ty=s.y+fy*s.h; l.marked=!!m; });
  const rs=new Set(groups.map(g=>g.r));`);
// draw an angled arrow from the label edge to the device
rep(`  if(L.side==="right") o.push({k:"line",x:L.tip,y:L.cy,w:L.bx-L.tip,color:LBL.arrow,pt:LBL.pt,arrow:"start"});
  else o.push({k:"line",x:L.bx+L.bw,y:L.cy,w:L.tip-(L.bx+L.bw),color:LBL.arrow,pt:LBL.pt,arrow:"end"});`,
`  if(L.tx!=null){ const x1=L.side==="right"? L.bx : L.bx+L.bw;
    o.push({k:"arrow",x1,y1:L.cy,x2:L.tx,y2:L.ty,color:"FF0000",pt:2.5,mk:{pn:L.pn,t:L.t,sb:L.sb}}); }
  else if(L.side==="right") o.push({k:"line",x:L.tip,y:L.cy,w:L.bx-L.tip,color:LBL.arrow,pt:LBL.pt,arrow:"start"});
  else o.push({k:"line",x:L.bx+L.bw,y:L.cy,w:L.tip-(L.bx+L.bw),color:LBL.arrow,pt:LBL.pt,arrow:"end"});`);
// labels are drawn above the photo, arrows too: render order already after photos (labels pushed after slots)
// HTML preview
rep(`    if(el.k==="bg") return '<img alt="" src="'+el.src+'"`, `    if(el.k==="arrow"){ const P=v=>(v*72).toFixed(1); const id="ah"+Math.random().toString(36).slice(2,8);
      return '<svg style="position:absolute;left:0;top:0;overflow:visible;pointer-events:none" width="1" height="1"><defs><marker id="'+id+'" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 z" fill="#'+el.color+'"/></marker></defs><line x1="'+P(el.x1)+'" y1="'+P(el.y1)+'" x2="'+P(el.x2)+'" y2="'+P(el.y2)+'" stroke="#'+el.color+'" stroke-width="'+el.pt+'" marker-end="url(#'+id+')"/></svg>'+
        '<div class="mkdot" data-mk="'+esc(JSON.stringify(el.mk))+'" style="position:absolute;left:'+P(el.x2-0.07)+'px;top:'+P(el.y2-0.07)+'px;width:'+P(0.14)+'px;height:'+P(0.14)+'px;border-radius:50%;background:#fff;border:2px solid #'+el.color+';box-sizing:border-box"></div>'; }
    if(el.k==="bg") return '<img alt="" src="'+el.src+'"`);
// PowerPoint
rep(`      else if(el.k==="rect") sl.addShape(el.round?`, `      else if(el.k==="arrow"){ const x=Math.min(el.x1,el.x2), y=Math.min(el.y1,el.y2), w=Math.max(0.001,Math.abs(el.x2-el.x1)), h=Math.max(0.001,Math.abs(el.y2-el.y1));
        sl.addShape(pptx.ShapeType.line,{x,y,w,h,flipH:el.x2<el.x1,flipV:el.y2<el.y1,line:{color:el.color,width:el.pt,endArrowType:"triangle"}});
        sl.addShape(pptx.ShapeType.ellipse,{x:el.x2-0.06,y:el.y2-0.06,w:0.12,h:0.12,fill:{color:"FFFFFF"},line:{color:el.color,width:1.5}}); }
      else if(el.k==="rect") sl.addShape(el.round?`);
// preview lightbox: Mark devices (drag the dots)
rep(`  $("#pv-x").onclick=closeModal;`, `  markDevices(i);
  $("#pv-x").onclick=closeModal;`);
rep('/* ---------- events ---------- */', String.raw`function markDevices(i){
  const lb=$("#pvlb"); if(!lb) return; const dots=[...lb.querySelectorAll(".mkdot")]; if(!dots.length) return;
  const site=S.sites.find(s=>s.id===S.siteId); if(!site) return;
  const tip=document.createElement("div"); tip.style.cssText="color:#fff;text-align:center;font-size:13px;margin:6px 0";
  tip.textContent="Drag each white dot onto its device. The arrow and the PPT follow."; lb.appendChild(tip);
  dots.forEach(d=>{ d.style.pointerEvents="auto"; d.style.cursor="grab"; d.style.width=d.style.height="18px"; d.style.marginLeft=d.style.marginTop="-4px";
    d.addEventListener("pointerdown",ev=>{ ev.preventDefault(); ev.stopPropagation(); d.setPointerCapture(ev.pointerId);
      const pageEl=d.parentElement, r=pageEl.getBoundingClientRect(), k=r.width/(PW*72);
      const mk=JSON.parse(d.dataset.mk), sb=mk.sb;
      const move=e=>{ d.style.left=((e.clientX-r.left)/k-9)+"px"; d.style.top=((e.clientY-r.top)/k-9)+"px"; };
      const up=async e=>{ d.removeEventListener("pointermove",move); d.removeEventListener("pointerup",up);
        const xin=(e.clientX-r.left)/k/72, yin=(e.clientY-r.top)/k/72;
        const fx=Math.min(1,Math.max(0,(xin-sb.x)/sb.w)), fy=Math.min(1,Math.max(0,(yin-sb.y)/sb.h));
        const all=Object.assign({},site.photoMarks||{}); all[mk.pn]=Object.assign({},all[mk.pn]||{}); all[mk.pn][mk.t]={fx:+fx.toFixed(4),fy:+fy.toFixed(4)};
        site.photoMarks=all; openPreviewPage(i);
        try{ await call("setMarks",{id:site.id,marks:all}); toast(mk.t+" marked"); }catch(err){ toast("Could not save the mark: "+err.message); } };
      d.addEventListener("pointermove",move); d.addEventListener("pointerup",up); }); });
}
/* ---------- events ---------- */`);
fs.writeFileSync(p, s); console.log('[device-arrows] applied');
