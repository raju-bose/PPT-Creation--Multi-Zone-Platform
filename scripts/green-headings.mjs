// Every generated PPT: sub-headings under the green section name and the
// device names under photos are drawn bold green, with no settings needed.
import fs from "fs";
const F = "public/assets/app.js";
let s = fs.readFileSync(F, "utf8");
const A = 'const el=tEl(x,text); if(x.role==="toc")';
if (!s.includes("__greenHeads")) {
  if (!s.includes(A)) throw new Error("green-headings: anchor not found");
  s = s.replace(A, 'const el=tEl(x,text); if(pg.kind!=="cover"&&!x.role&&x.s>=15&&String(x.c||"").toUpperCase()==="000000"){ el.color="00A44F"; el.bold=true; } /* __greenHeads */ if(x.role==="toc")');
  fs.writeFileSync(F, s);
}
