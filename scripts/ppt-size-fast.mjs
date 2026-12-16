// Faster "keep the PPT under 10 MB": instead of shrinking every picture step by step and writing the PPT again
// after each step (up to 7 writes), a few sample pictures are re-saved at each step to estimate the final size,
// and the first step that fits is applied in one go from the original pictures. Marker __pptSizeFast.
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__pptSizeFast')) { console.log('[ppt-size-fast] already applied'); process.exit(0); }
const rep = (a, b) => { if (s.split(a).length !== 2) { console.log('[ppt-size-fast] anchor not found: ' + a.slice(0, 70) + '. Stopping the build.'); process.exit(1); } s = s.replace(a, b); };
rep(`    if(blob.size<=PPT_LIMIT || step>=PPT_STEPS.length) break;
    toast("Making the PPT smaller (under 10 MB)…");
    await shrinkPictures(cache,deck,PPT_STEPS[step]);`,
`    if(blob.size<=PPT_LIMIT || step>=PPT_STEPS.length) break;
    toast("Making the PPT smaller (under 10 MB)…");
    if(step===0){ const j=await pickShrinkStep(cache,deck,blob.size); if(j>0) step=j; }
    await shrinkPictures(cache,deck,PPT_STEPS[step]);`);
rep(`async function shrinkPictures(cache,deck,[maxW,q]){`,
`/* __pptSizeFast: estimate which step brings the PPT under the limit from a sample of the pictures */
async function pickShrinkStep(cache,deck,size){
  const all=[]; for(const k of Object.keys(cache)){ const v=cache[k]; if(v&&v.du) all.push(v.du); }
  for(const pg of deck.pages) for(const el of pg.els){ if(el.k==="dimg"&&el.du) all.push(el.du); }
  if(all.length<4) return 0;
  const bytes=d=>d.length*0.75, imgB=all.reduce((a,d)=>a+bytes(d),0), other=Math.max(0,size-imgB);
  const n=Math.min(10,all.length), smp=[]; for(let i=0;i<n;i++) smp.push(all[Math.floor(i*all.length/n)]);
  const smpB=smp.reduce((a,d)=>a+bytes(d),0)||1;
  for(let j=0;j<PPT_STEPS.length;j++){ const [w,q]=PPT_STEPS[j]; let b=0; for(const d of smp){ const r=await shrinkDU(d,w,q); b+=r?bytes(r.du):bytes(d); }
    if(other+imgB*(b/smpB)<=PPT_LIMIT*0.93) return j; }
  return PPT_STEPS.length-1;
}
async function shrinkPictures(cache,deck,[maxW,q]){`);
s = '/*__pptSizeFast*/' + s;
fs.writeFileSync(p, s);
console.log('[ppt-size-fast] size step picked from a sample');
