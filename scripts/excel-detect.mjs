/**
 * Phones often hand over Excel / Word files without the ".xlsx" ending (WhatsApp, Drive, file managers),
 * so the app took them for photos and said "This format can't be read". Office files are now also
 * recognised by their type and their first bytes, and the right ending is added to the saved name.
 */
import fs from 'node:fs';
const f = 'public/assets/app.js';
let s = fs.readFileSync(f, 'utf8');
if (s.includes('__excelDetect')) { console.log('[excel-detect] already patched'); process.exit(0); }
const rep = (a, b) => { if (s.split(a).length !== 2) { console.error('[excel-detect] anchor not found: ' + a.slice(0, 60)); process.exit(1); } s = s.replace(a, b); };
rep('async function prepImage(file,offOk){\n  const om=OFFICE_MIME[extOf(file.name)];',
`async function officeKind(file){ /* __excelDetect */
  const t=String(file.type||"").toLowerCase(), n=String(file.name||"").toLowerCase();
  if(/spreadsheetml|ms-excel|macroenabled/.test(t)) return /macroenabled/.test(t)?"xlsm":/openxml/.test(t)?"xlsx":"xls";
  if(/wordprocessingml/.test(t)) return "docx"; if(t==="application/msword") return "doc";
  if(t==="text/csv"||t==="text/comma-separated-values") return "csv";
  if(/^image\\//.test(t)||t==="application/pdf"||/\\.pdf$/.test(n)) return "";
  try{ const b=new Uint8Array(await file.slice(0,8).arrayBuffer());
    if(b[0]===0x50&&b[1]===0x4B){ const head=await file.slice(0,Math.min(file.size,65536)).text(); return /word\\//.test(head)?"docx":/xl\\//.test(head)?"xlsx":/ppt\\//.test(head)?"":"xlsx"; }
    if(b[0]===0xD0&&b[1]===0xCF&&b[2]===0x11&&b[3]===0xE0) return /\\.docx?$/.test(n)?"doc":"xls";
  }catch(e){}
  return "";
}
async function prepImage(file,offOk){
  let om=OFFICE_MIME[extOf(file.name)];
  if(!om){ const k=await officeKind(file); if(k){ om=OFFICE_MIME[k]; file.__ext=k; } }`);
rep('let fileName=it.f.name; if(type==="application/pdf"',
    'let fileName=it.f.name; if(it.f.__ext && extOf(fileName)!==it.f.__ext) fileName=(fileName||"file")+"."+it.f.__ext; if(type==="application/pdf"');
fs.writeFileSync(f, s);
console.log('[excel-detect] Excel / Word recognised without a file ending');
