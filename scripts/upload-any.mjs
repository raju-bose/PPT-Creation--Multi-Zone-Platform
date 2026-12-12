/**
 * Every PPT subfolder takes photos, PDF and Excel / Word files (they were refused outside three folders).
 * Office files in ordinary photo folders are stored and listed but kept out of the generated slides.
 * Also accepts .xlsm and .csv.
 */
import fs from 'node:fs';
const f = 'public/assets/app.js';
let s = fs.readFileSync(f, 'utf8');
if (s.includes('__uploadAny')) { console.log('[upload-any] already patched'); process.exit(0); }
const rep = (a, b) => { if (s.split(a).length !== 2) { console.error('[upload-any] anchor not found: ' + a.slice(0, 60)); process.exit(1); } s = s.replace(a, b); };
rep('if(om){ if(!offOk) throw new Error("Word / Excel files go only in the Clearance Mails, Annexure and Device Serial No folders."); ',
    'if(om){ /* __uploadAny */ ');
rep('fi.accept = offOk? "image/jpeg,image/png,application/pdf,.pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png" : "image/*,application/pdf";',
    'fi.accept = "image/*,application/pdf,.pdf,.doc,.docx,.xls,.xlsx,.xlsm,.csv,.jpg,.jpeg,.png";');
rep("'<b>Drop photos here or tap to choose</b><span>JPG, PNG, WebP or PDF · several at once · large photos are resized before upload</span>'",
    "'<b>Drop files here or tap to choose</b><span>Photos (JPG, PNG, WebP), PDF or Excel / Word · max 20 MB each · several at once</span>'");
rep('xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"};',
    'xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",xlsm:"application/vnd.ms-excel.sheet.macroEnabled.12",csv:"text/csv"};');
rep('function isExcel(n){ return /^xlsx?$/.test(extOf(n)); }', 'function isExcel(n){ return /^(xlsx?|xlsm|csv)$/.test(extOf(n)); }');
rep('/\\.(heic|jpe?g|png|webp|pdf|docx?|xlsx?)$/i.test(f.name)', '/\\.(heic|jpe?g|png|webp|pdf|docx?|xlsx?|xlsm|csv)$/i.test(f.name)');
rep('else Q[t]=files.map(p=>({photo:p, cover:', 'else Q[t]=files.filter(p=>!isOffice(p)).map(p=>({photo:p, cover:');
fs.writeFileSync(f, s);
console.log('[upload-any] all subfolders take photos, PDF and Excel / Word');
