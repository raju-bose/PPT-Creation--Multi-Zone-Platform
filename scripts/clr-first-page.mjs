// Clearance mail PDFs: only page 1 of each file goes into the PPT (the other pages are left out).
// The checklist PDF still keeps all its pages.
import fs from "fs";
const F = "public/assets/app.js";
let s = fs.readFileSync(F, "utf8");
if (s.includes("__clrFirstPage")) process.exit(0);
const rep = (a, b) => { if (!s.includes(a)) throw new Error("clr-first-page: anchor not found: " + a.slice(0, 60)); s = s.replace(a, b); };
rep("async function docToPages(blob,type,targetW,name){", "async function docToPages(blob,type,targetW,name,maxPages){ /* __clrFirstPage */");
rep("  for(let i=1;i<=pdf.numPages;i++){\n    const page=await pdf.getPage(i); const v1=page.getViewport({scale:1});",
    "  for(let i=1;i<=Math.min(pdf.numPages,maxPages||pdf.numPages);i++){\n    const page=await pdf.getPage(i); const v1=page.getViewport({scale:1});");
rep('docPages[t].push(...await docToPages(b, b.type || (isPdf(p)?"application/pdf":"image/jpeg"), t==="20 Checklist"?1300:1500, p.fileName));',
    'docPages[t].push(...(await docToPages(b, b.type || (isPdf(p)?"application/pdf":"image/jpeg"), t==="20 Checklist"?1300:1500, p.fileName, t==="20 Checklist"?0:1)).slice(0, t==="20 Checklist"?Infinity:1));');
rep("PDF · all pages are added in the PPT", "PDF · added in the PPT (clearance mail: page 1 only)");
fs.writeFileSync(F, s);
