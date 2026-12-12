/**
 * Instrumentation panel (slide 4.1) and IT rack (slide 5) photo labels:
 * one neat column of bold labels in green boxes, each with a thick red arrow pointing into the photo.
 * Replaces the template's pale boxes / thin lines, in the PowerPoint, PDF and on-screen preview.
 */
import fs from 'node:fs';
const f = 'public/assets/app.js';
let s = fs.readFileSync(f, 'utf8');
if (s.includes('__calloutLabels')) { console.log('[callout-labels] already patched'); process.exit(0); }
const rep = (a, b) => { if (s.split(a).length !== 2) { console.error('[callout-labels] anchor not found: ' + a.slice(0, 70)); process.exit(1); } s = s.replace(a, () => b); };

// 1. render pg.labels after the callouts
rep(`    if((pg.n===50||pg.n===51) && ipDeckPages(site,pg,add,map)) return;\n    const e=[];`, `    if((pg.n===50||pg.n===51) && ipDeckPages(site,pg,add,map)) return;\n    pg=autoLabels(pg); /* __calloutLabels */\n    const e=[];`);
rep(`(pg.callouts||[]).forEach(x=>{ if(x.k==="ln")`, `(pg.labels||[]).forEach(L=>e.push(...labelEls(L)));\n    (pg.callouts||[]).forEach(x=>{ if(x.k==="ln")`);
// 2. on-screen preview: draw arrow heads too
rep(`if(el.k==="line") return '<div style="position:absolute;left:'+px(el.x)+';top:'+px(el.y)+';width:'+px(el.w)+';border-top:'+(el.pt||0.75)+'px solid #'+el.color+'"></div>';`,
 `if(el.k==="line"){ const t=el.pt||0.75, hd=Math.max(5,t*3), tri=(side)=>'<div style="position:absolute;top:'+(-hd+t/2).toFixed(1)+'px;'+side+':'+(-hd*0.2).toFixed(1)+'px;width:0;height:0;border-top:'+hd+'px solid transparent;border-bottom:'+hd+'px solid transparent;'+(side==="left"?'border-right':'border-left')+':'+(hd*1.6).toFixed(1)+'px solid #'+el.color+'"></div>';
      return '<div style="position:absolute;left:'+px(el.x)+';top:'+px(el.y)+';width:'+px(el.w)+';border-top:'+t+'px solid #'+el.color+'">'+(el.arrow==="start"?tri("left"):'')+(el.arrow==="end"?tri("right"):'')+'</div>'; }`);

const code = String.raw`
/* ===== label boxes with arrows for the panel / rack photos ===== */
const LBL={fill:"00A44F",line:"005C2B",text:"FFFFFF",arrow:"00A44F",pt:4.5,size:12};
function labelEls(L){ const o=[], h=L.h||(L.t.length>11&&L.bw<1.3?0.46:0.38), y=L.cy-h/2;
  o.push({k:"rect",x:L.bx,y,w:L.bw,h,fill:LBL.fill,line:LBL.line,pt:1});
  o.push({k:"text",x:L.bx+0.03,y,w:L.bw-0.06,h,text:L.t,size:L.size||LBL.size,bold:true,color:LBL.text,align:"center",valign:"middle"});
  if(L.side==="right") o.push({k:"line",x:L.tip,y:L.cy,w:L.bx-L.tip,color:LBL.arrow,pt:LBL.pt,arrow:"start"});
  else o.push({k:"line",x:L.bx+L.bw,y:L.cy,w:L.tip-(L.bx+L.bw),color:LBL.arrow,pt:LBL.pt,arrow:"end"});
  return o; }
/* Any slide: short UPPERCASE device names sitting on the pale-green label boxes next to a photo become
   aligned bold labels with arrows (instrument panel, IT rack, and the same kind of slide in every PPT layout). */
const FR_L=0.66, FR_R=PW-0.66;   // stay inside the page frame
const LBL_RE=/^[A-Z0-9][A-Z0-9 .\-\/&()+#]{0,26}$/;
function autoLabels(pg){ try{
  const slots=(pg.slots||[]).filter(s=>s.w>1&&s.h>1); if(!slots.length||pg.kind==="cover") return pg;
  const pale=x=>x&&x.k==="r"&&/^D9FFEB$/i.test(x.f||"")&&x.h<=0.7&&x.w<=3.6;
  const rects=[...(pg.els||[]),...(pg.callouts||[])].filter(pale);
  const used=new Set(), groups=[];
  rects.forEach(r=>{ const sl=slots.find(s=>r.y+r.h/2>s.y&&r.y+r.h/2<s.y+s.h&&r.x<s.x+s.w+0.5&&r.x+r.w>s.x-0.5); if(!sl) return;
    const ts=(pg.els||[]).filter(t=>t.k==="t"&&!t.role&&t.cap===undefined&&LBL_RE.test(String(t.t).trim())&&t.y+0.08>=r.y-0.05&&t.y<=r.y+r.h+0.02&&t.x+0.05>=r.x-0.1&&t.x<=r.x+r.w);
    if(!ts.length) return; const key=ts.map(t=>pg.els.indexOf(t)).join(); if(used.has(key)) return; used.add(key);
    ts.sort((a,b)=>a.y-b.y); groups.push({r,sl,ts,t:ts.map(t=>String(t.t).trim()).join(" "),cy:r.y+r.h/2}); });
  if(!groups.length||groups.length>10) return pg;
  const drop=new Set(); groups.forEach(g=>{ g.ts.forEach(t=>drop.add(t)); });
  const L=groups.map(g=>{ const s=g.sl, right=g.r.x+g.r.w/2>=s.x+s.w/2, dig=Math.min(0.9,s.w*0.22), size=g.t.length>12?10.5:12;
    if(right){ let bx=s.x+s.w+0.4, bw=Math.min(1.7,FR_R-bx); if(bw<0.95){ bw=Math.min(1.25,FR_R-s.x-s.w-0.1); if(bw<0.95) bw=0.95; bx=FR_R-bw; } return {t:g.t,side:"right",cy:g.cy,bx,bw,tip:Math.min(s.x+s.w-dig,bx-0.3),size}; }
    let bw=Math.min(1.7,s.x-0.4-FR_L), bx=s.x-0.4-bw; if(bw<0.95){ bw=Math.min(1.25,Math.max(0.95,s.x-0.1-FR_L)); bx=FR_L; } return {t:g.t,side:"left",cy:g.cy,bx,bw,tip:Math.max(s.x+dig,bx+bw+0.3),size}; });
  // keep labels on one side from overlapping: at least 0.5 in apart, in page order
  ["left","right"].forEach(sd=>{ const a=L.filter(x=>x.side===sd).sort((p,q)=>p.cy-q.cy); for(let i=1;i<a.length;i++) if(a[i].cy-a[i-1].cy<0.5) a[i].cy=a[i-1].cy+0.5; });
  const rs=new Set(groups.map(g=>g.r));
  return Object.assign({},pg,{els:pg.els.filter(x=>!drop.has(x)&&!rs.has(x)),callouts:(pg.callouts||[]).filter(x=>x.k!=="ln"&&!pale(x)),labels:L});
 }catch(e){ return pg; } }

`;
rep('const CAPH=0.3;', code + 'const CAPH=0.3;');
fs.writeFileSync(f, s);
console.log('[callout-labels] bold labels with arrows on the instrument panel and IT rack slides');
