/**
 * Runs in the front end build after projects.mjs. Keeps every NRO PPT under 10 MB: when the finished PPT is
 * bigger than 9.5 MB, its photos and PDF pages are re-saved smaller (size and JPEG quality, step by step) and the
 * PPT is written again. (Project PPTs have their own budget in scripts/projects-client.js.)
 */
import fs from 'node:fs';
import path from 'node:path';

const appPath = path.join(process.cwd(), 'public', 'assets', 'app.js');
const log = (...a) => console.log('[ppt-size]', ...a);
let app = fs.readFileSync(appPath, 'utf8');
if (app.includes('const PPT_LIMIT=')) { log('already applied'); process.exit(0); }

const from = `  const pptx=new window.PptxGenJS();
  pptx.defineLayout({name:"LETTER_P",width:PW,height:PH}); pptx.layout="LETTER_P";
  pptx.title=site.code+" "+site.name+" – "+DOC_TITLE; pptx.company=COMPANY.brand; pptx.author=S.myName||"";
  writeSlides(pptx,deck,cache);
  const blob=await pptx.write({outputType:"blob"});`;
const to = `  let blob=null;
  for(let step=0;;step++){
    const pptx=new window.PptxGenJS();
    pptx.defineLayout({name:"LETTER_P",width:PW,height:PH}); pptx.layout="LETTER_P";
    pptx.title=site.code+" "+site.name+" – "+DOC_TITLE; pptx.company=COMPANY.brand; pptx.author=S.myName||"";
    writeSlides(pptx,deck,cache);
    blob=await pptx.write({outputType:"blob"});
    if(blob.size<=PPT_LIMIT || step>=PPT_STEPS.length) break;
    toast("Making the PPT smaller (under 10 MB)…");
    await shrinkPictures(cache,deck,PPT_STEPS[step]);
  }`;
const n = app.split(from).length - 1;
if (n !== 1) { log('The PPT writer was not found (' + n + '). Stopping the build.'); process.exit(1); }
app = app.replace(from, () => to);

const helpers = `
const PPT_LIMIT=9.5*1024*1024;
const PPT_STEPS=[[1400,0.75],[1200,0.68],[1024,0.6],[880,0.54],[760,0.48],[640,0.42]];
function shrinkDU(du,maxW,q){ return new Promise(res=>{ const im=new Image(); im.onload=()=>{
    const k=Math.min(1,maxW/Math.max(im.naturalWidth,im.naturalHeight)), w=Math.max(1,Math.round(im.naturalWidth*k)), h=Math.max(1,Math.round(im.naturalHeight*k));
    const c=document.createElement("canvas"); c.width=w; c.height=h; const g=c.getContext("2d"); g.fillStyle="#fff"; g.fillRect(0,0,w,h); g.drawImage(im,0,0,w,h);
    const out=c.toDataURL("image/jpeg",q); c.width=c.height=0; res({du:out,w,h}); }; im.onerror=()=>res(null); im.src=du; }); }
async function shrinkPictures(cache,deck,[maxW,q]){
  for(const k of Object.keys(cache)){ const v=cache[k]; if(!v||!v.du) continue; const r=await shrinkDU(v.du,maxW,q); if(r){ v.du=r.du; if(v.sz) v.sz={w:r.w,h:r.h}; } }
  for(const pg of deck.pages) for(const el of pg.els){ if(el.k==="dimg"&&el.du){ const r=await shrinkDU(el.du,maxW,q); if(r) el.du=r.du; } }
}
`;
const end = app.lastIndexOf('})();');
app = app.slice(0, end) + helpers + app.slice(end);
app = app.replace('toast("PPT ready · "+deck.pages.length+" pages"', 'toast("PPT ready · "+(blob.size/1048576).toFixed(1)+" MB · "+deck.pages.length+" pages"');
fs.writeFileSync(appPath, app);
log('NRO PPT kept under 10 MB');
