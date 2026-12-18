// Adds a "Replace" button to every photo in a subfolder, so a wrong photo can be swapped for the right one in the same slot.
import fs from 'fs';
const f = 'public/assets/app.js';
let s = fs.readFileSync(f, 'utf8');
if (s.includes('data-rp-photo')) process.exit(0);
const btnA = `((i.canEdit||i.meId&&c.uploadedBy===i.meId)&&i.assets?'<button class="btn danger" data-del-photo="'`;
const hA = `if(e.dataset.delPhoto){`;
if (!s.includes(btnA) || !s.includes(hA)) { console.error('photo-replace: anchor missing'); process.exit(1); }
s = s.replace(btnA, `((i.canEdit||i.meId&&c.uploadedBy===i.meId)&&!Pt(c)?'<button class="btn" data-rp-photo="'+k(c.id)+'" title="Upload the correct photo in place of this one">\\u{1F504} Replace</button>':"")+` + btnA);
s = s.replace(hA, `if(e.dataset.rpPhoto){const n=e.dataset.rpPhoto,ph=i.photos.find(a=>a.id===n);if(!ph)return;const inp=document.createElement("input");inp.type="file";inp.accept="image/*";inp.onchange=async()=>{const fl=inp.files&&inp.files[0];if(!fl)return;if(!/^image\\//.test(fl.type)){S("Please choose a photo.");return}S("Replacing photo\\u2026");try{const p=await w0("replaceUrl",{id:n,size:fl.size}),y=await fetch(p.url,{method:"PUT",headers:{"content-type":fl.type||"image/jpeg","x-upsert":"true"},body:fl});if(!y.ok)throw new Error("Upload failed ("+y.status+")");await w0("replaceDone",{id:n,size:fl.size});document.querySelectorAll('img[data-fid="'+CSS.escape(ph.assetId)+'"]').forEach(im=>{const u=im.getAttribute("src")||"";im.src=u+(u.includes("?")?"&":"?")+"r="+Date.now()});S("Photo replaced")}catch(er){S("Could not replace the photo: "+(er&&er.message||er))}};inp.click();return}` + hA);
fs.writeFileSync(f, s);
console.log('photo-replace: patched');
