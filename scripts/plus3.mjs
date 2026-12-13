// Ready-to-send check before Generate PPT, and the photo location check (camera GPS sent with each upload).
// Inserted before `async function twoStepDlg(){`. Idempotent (marker __plus3).
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__plus3')) { console.log('[plus3] already applied'); process.exit(0); }
const anchor = 'async function twoStepDlg(){';
if (!s.includes(anchor) || !s.includes('function pptDialog(') || !s.includes('CAM.gps')) { console.log('[plus3] anchors missing. Stopping the build.'); process.exit(1); }
const code = String.raw`/*__plus3*/
(function(){
  /* photo location: the in-app camera's GPS goes with the upload; the server works out the distance to the site */
  const c0=call;
  call=async function(a,p){
    if((a==="upload"||a==="uploadDone")&&p&&typeof CAM!=="undefined"&&CAM.gps&&CAM.site&&CAM.site.id===p.siteId){ try{ const el=document.getElementById("pcam")||null; if(!el||!el.hidden) p=Object.assign({},p,{geo:{lat:CAM.gps.lat,lng:CAM.gps.lng,acc:CAM.gps.acc}}); }catch(e){} }
    const j=await c0(a,p);
    if((a==="upload"||a==="uploadDone")&&j&&j.geoDist>500) toast("⚠ This photo was taken "+(j.geoDist>=1000?(j.geoDist/1000).toFixed(1)+" km":j.geoDist+" m")+" away from the site location");
    return j; };
  /* ready-to-send check before the Generate PPT dialog */
  const pd0=pptDialog;
  pptDialog=async function(siteId){
    const args=arguments; let r=null;
    try{ toast("Checking the site before the PPT…"); r=await call("readyCheck",{siteId}); }catch(e){ r=null; }
    if(!r||r.clean) return pd0.apply(this,args);
    const li=(t,a,more)=>a.length?'<div style="margin:8px 0"><b>'+t+' ('+a.length+')</b><ul style="margin:4px 0 0 18px;padding:0">'+a.slice(0,12).map(x=>'<li>'+esc(x)+'</li>').join("")+(a.length>12?'<li>… and '+(a.length-12)+' more</li>':"")+'</ul>'+(more||"")+'</div>':"";
    modal('<h3>⚠ Check before sending – '+esc(r.code||"")+'</h3><p>The PPT can be made, but the client may reject it:</p>'+
      li("📂 Photo places still empty",r.empty)+
      li("🔁 Same photo used twice",r.dups)+
      li("📍 Photos taken far from the site",r.far.map(f=>f.folder+": "+f.file+" – "+(f.dist>=1000?(f.dist/1000).toFixed(1)+" km":f.dist+" m")+" away"))+
      li("📷 Open re-shoot requests",r.reshoots)+
      li("🔢 Serial numbers to check",r.serial||[])+
      '<div class="btns" style="justify-content:flex-end"><button type="button" class="btn" id="rc-fix">Fix first</button><button type="submit" class="btn pri">Generate anyway</button></div>',
      async()=>{ closeModal(); pd0.apply(this,args); });
    const f=document.getElementById("rc-fix"); if(f) f.onclick=closeModal; };
})();
`;
s = s.replace(anchor, code + anchor);
fs.writeFileSync(p, s);
console.log('[plus3] applied');
