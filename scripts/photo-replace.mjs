// Adds a "Replace" button to every photo in a subfolder, so a wrong photo can be swapped for the right one in the same slot.
import fs from 'fs';
import { findAll, fill, probe } from './anchor.mjs';
const f = 'public/assets/app.js';
let s = fs.readFileSync(f, 'utf8');
if (s.includes('data-rp-photo')) process.exit(0);
const one = (tpl) => { const m = findAll(s, tpl); if (m.length !== 1) { console.error('photo-replace: anchor missing'); process.exit(1); } return m[0]; };
// the photo card buttons: state {{i}}, photo {{c}}, escape {{k}}; {{P}} is the "not a photo" test used by the Serial button
const btnA = `(({{i}}.canEdit||{{i}}.meId&&{{c}}.uploadedBy==={{i}}.meId)&&{{i}}.assets?'<button class="btn danger" data-del-photo="'+{{k}}({{c}}.id)+'">Delete</button>'`;
const b = one(btnA);
const P = probe(s, `({{P}}(${b.names.c})?"":'<button class="btn" data-sn-photo="'`, 'P', 'photo-replace');
// the click handler: element {{e}}, state {{i}}, toast {{S}}
const hA = `if({{e}}.dataset.delPhoto){const {{n}}={{e}}.dataset.delPhoto,{{s}}={{i}}.photos.find(`;
const h = one(hA);
const S = probe(s, `{{S}}("Photo deleted")`, 'S', 'photo-replace');
const W = probe(s, `{{w}}("photoUrls"`, 'w', 'photo-replace');
const bn = { ...b.names, P };
s = s.slice(0, b.index) + fill(`(({{i}}.canEdit||{{i}}.meId&&{{c}}.uploadedBy==={{i}}.meId)&&!{{P}}({{c}})?'<button class="btn" data-rp-photo="'+{{k}}({{c}}.id)+'" title="Upload the correct photo in place of this one">\\u{1F504} Replace</button>':"")+`, bn) + s.slice(b.index);
const h2 = one(hA);
const hn = { e: h2.names.e, i: h2.names.i, S, w0: W };
s = s.slice(0, h2.index) + fill(`if({{e}}.dataset.rpPhoto){const n={{e}}.dataset.rpPhoto,ph={{i}}.photos.find(a=>a.id===n);if(!ph)return;const inp=document.createElement("input");inp.type="file";inp.accept="image/*";inp.onchange=async()=>{const fl=inp.files&&inp.files[0];if(!fl)return;if(!/^image\\//.test(fl.type)){{{S}}("Please choose a photo.");return}{{S}}("Replacing photo\\u2026");try{const p=await {{w0}}("replaceUrl",{id:n,size:fl.size}),y=await fetch(p.url,{method:"PUT",headers:{"content-type":fl.type||"image/jpeg","x-upsert":"true"},body:fl});if(!y.ok)throw new Error("Upload failed ("+y.status+")");await {{w0}}("replaceDone",{id:n,size:fl.size});document.querySelectorAll('img[data-fid="'+CSS.escape(ph.assetId)+'"]').forEach(im=>{const u=im.getAttribute("src")||"";im.src=u+(u.includes("?")?"&":"?")+"r="+Date.now()});{{S}}("Photo replaced")}catch(er){{{S}}("Could not replace the photo: "+(er&&er.message||er))}};inp.click();return}`, hn) + s.slice(h2.index);
fs.writeFileSync(f, s);
console.log('photo-replace: patched');
