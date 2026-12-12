// Two-step login for PPT team accounts (authenticator app code), switched on per login from the user menu.
import fs from "fs";
const F = "public/assets/app.js";
let s = fs.readFileSync(F, "utf8");
if (s.includes("__twoStep")) process.exit(0);
const rep = (a, b) => { if (!s.includes(a)) throw new Error("two-step: anchor not found: " + a.slice(0, 60)); s = s.replace(a, b); };
rep("body:JSON.stringify({action:'login',payload:{id:id,password:pw}})});\n      const j=await res.json();\n      if(!j.ok) throw new Error(j.error||'Sign in failed.');",
  "body:JSON.stringify({action:'login',payload:{id:id,password:pw,otp:String((document.getElementById('g-otp')||{}).value||'')}})});\n      const j=await res.json(); /* __twoStep */\n" +
  "      if(!j.ok && j.need2fa){ let o=document.getElementById('g-otp'); if(!o){ o=document.createElement('input'); o.id='g-otp'; o.inputMode='numeric'; o.autocomplete='one-time-code'; o.maxLength=6; o.placeholder='6-digit code from authenticator app'; o.style.cssText='width:100%;margin:8px 0;padding:10px;font-size:18px;letter-spacing:4px;text-align:center;box-sizing:border-box'; const pwEl=document.getElementById('g-code'); (pwEl&&pwEl.parentNode? pwEl.parentNode : form).appendChild(o); } o.focus(); }\n" +
  "      if(!j.ok) throw new Error(j.error||'Sign in failed.');");
rep("(S.canEdit?'<button class=\"btn\" id=\"um-hist\">Access history</button><button class=\"btn\" id=\"um-pass\">Change my password</button>':'')",
  "(S.canEdit?'<button class=\"btn\" id=\"um-hist\">Access history</button><button class=\"btn\" id=\"um-pass\">Change my password</button><button class=\"btn\" id=\"um-2fa\">🔐 Two-step login</button>':'')");
rep("  $(\"#um-sync\").onclick=()=>{ m.hidden=true; refresh(true); toast(\"Refreshing…\"); };",
  "  $(\"#um-sync\").onclick=()=>{ m.hidden=true; refresh(true); toast(\"Refreshing…\"); };\n  if($(\"#um-2fa\")) $(\"#um-2fa\").onclick=()=>{ m.hidden=true; twoStepDlg(); };");
rep("function drawUserMenu(){", `async function twoStepDlg(){
  const shell=(body)=>{ modal('<h3>🔐 Two-step login</h3>'+body+'<div class="fld"><span class="err" id="m-err"></span></div><div class="btns" style="justify-content:flex-end"><button type="button" class="btn" id="m-cancel">Close</button><button type="submit" class="btn pri" id="ts-go" hidden>Confirm</button></div>',async fd=>{ try{ await ts.submit(fd); }catch(e){ $("#m-err").textContent=errText(e); } }); $("#m-cancel").onclick=closeModal; };
  const ts={}; let st; try{ st=await call("twoStep",{op:"status"}); }catch(e){ toast(errText(e)); return; }
  if(st.on){ shell('<p>Two-step login is <b>ON</b> for <b>'+esc(S.myName)+'</b>. Signing in needs your password and the 6-digit code from your authenticator app.</p><div class="fld"><label for="ts-c">To switch it off, type the current code</label><input id="ts-c" name="c" inputmode="numeric" maxlength="6" autocomplete="one-time-code"></div>');
    $("#ts-go").hidden=false; $("#ts-go").textContent="Switch off"; ts.submit=async fd=>{ await call("twoStep",{op:"off",code:fd.get("c")}); closeModal(); toast("Two-step login switched off"); }; return; }
  const r=await call("twoStep",{op:"start"});
  shell('<p>1. Install <b>Google Authenticator</b> or <b>Microsoft Authenticator</b> on your phone.<br>2. In the app tap <b>+</b> → <b>Scan a QR code</b> and scan this code (or enter the key by hand):</p><div id="ts-qr" style="display:flex;justify-content:center;margin:8px 0"></div><p style="text-align:center;font:600 15px monospace;word-break:break-all">'+esc(r.secret.replace(/(.{4})/g,"$1 ").trim())+'</p><div class="fld"><label for="ts-c">3. Type the 6-digit code the app shows</label><input id="ts-c" name="c" inputmode="numeric" maxlength="6" autocomplete="one-time-code"></div>');
  $("#ts-go").hidden=false; $("#ts-go").textContent="Switch on";
  ts.submit=async fd=>{ await call("twoStep",{op:"confirm",code:fd.get("c")}); closeModal(); toast("✔ Two-step login is on. Next time, sign in with your password and the app code."); };
  try{ await loadScript("https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js"); const q=window.qrcode(0,"M"); q.addData(r.uri); q.make(); const b=document.getElementById("ts-qr"); if(b) b.innerHTML=q.createImgTag(5,8); }catch(e){}
}
function drawUserMenu(){`);
fs.writeFileSync(F, s);
