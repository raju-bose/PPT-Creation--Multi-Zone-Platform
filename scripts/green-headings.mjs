// Every generated PPT: the name under each photo is drawn like the reference
// certification document - white text on a rounded green bar. Headings unchanged.
import fs from "fs";
const F = "public/assets/app.js";
let s = fs.readFileSync(F, "utf8");
if (!s.includes("__capPill")) {
  const A = 'const el=tEl(x,text); if(x.role==="toc")';
  const H = "if(el.k===\"rect\") return '<div style=\"position:absolute;left:'+px(el.x)+';top:'+px(el.y)+';width:'+px(el.w)+';height:'+px(el.h)+';box-sizing:border-box;'";
  const P = 'else if(el.k==="rect") sl.addShape(pptx.ShapeType.rect,';
  for (const a of [A, H, P]) if (!s.includes(a)) throw new Error("green-headings: anchor not found: " + a.slice(0, 40));
  s = s.replace(A, 'const el=tEl(x,text); if(pg.kind!=="cover"&&x.cap!==undefined&&String(text).trim()){ /* __capPill */ const cx=x.al==="c"? x.x+x.w/2 : x.x+x.tw/2; const tw=Math.max(x.tw*Math.max(1,String(text).length)/Math.max(1,String(x.t).length),0.6); const pw=Math.min(Math.max(tw+0.9,1.75),3.4); const ph=0.42; const py=x.y+x.h/2-ph/2; e.push({k:"rect",x:cx-pw/2,y:py,w:pw,h:ph,fill:"00A44F",round:true}); el.x=cx-pw/2; el.w=pw; el.y=py; el.h=ph; el.align="center"; el.valign="middle"; el.color="FFFFFF"; el.bold=false; el.size=Math.min(el.size,16); } if(x.role==="toc")');
  s = s.replace(H, H + "+(el.round?'border-radius:'+px(0.21)+';':'')");
  s = s.replace(P, 'else if(el.k==="rect") sl.addShape(el.round? pptx.ShapeType.roundRect : pptx.ShapeType.rect, el.round? {x:el.x,y:el.y,w:el.w,h:el.h,rectRadius:0.5,fill:{color:el.fill},line:{type:"none"}} :');
  // keep the original object literal as the else-branch argument
  fs.writeFileSync(F, s);
}
