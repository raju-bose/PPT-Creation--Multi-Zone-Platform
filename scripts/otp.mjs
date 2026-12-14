// OTP login on the sign-in screen (code by e-mail or WhatsApp) and the OTP contact dialog. Idempotent (marker __otpLogin).
import fs from 'node:fs';
const p = 'public/assets/app.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('__otpLogin')) { console.log('[otp] already applied'); process.exit(0); }
const hook = "const j=await res.json(); /* __twoStep */\n";
const anchor = 'async function twoStepDlg(){';
for (const a of [hook, anchor, 'function enterApp(']) if (!s.includes(a)) { console.log('[otp] anchor missing: ' + a + '. Stopping the build.'); process.exit(1); }
s = s.replace(hook, hook + "      if(!j.ok && j.needOtp){ if(btn){ btn.disabled=false; btn.textContent='Open platform'; } otpPanel(id,j); return; }\n");
const code = String.raw`/*__otpLogin*/
async function otpCall(p){ const r=await fetch('/api/app',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action:'login',payload:p})}); return r.json(); }
function otpPanel(id,j){
  const form=document.getElementById('g-form'); if(!form) return;
  let box=document.getElementById('otp-box');
  if(!box){ box=document.createElement('div'); box.id='otp-box'; box.style.cssText='margin-top:12px;padding:12px;border:2px solid #1976d2;border-radius:10px;background:#f5f9ff'; form.after(box); }
  const pw=document.getElementById('g-code'); if(pw&&pw.closest('.fld')) pw.closest('.fld').style.display='none';
  const msg=document.getElementById('g-msg'); if(msg) msg.hidden=true;
  const chs=j.channels||[];
  box.innerHTML='<b>🔑 One-time code for '+esc(j.login||id)+'</b><p class="muted" style="margin:4px 0 8px">'+(j.sent?'Code sent to '+esc(j.sent.to)+'. It works for 10 minutes.':'Choose where to get your 6-digit code.')+'</p>'+
    '<div style="display:flex;gap:6px;flex-wrap:wrap">'+chs.map(c=>'<button type="button" class="btn" data-otp-ch="'+c.ch+'">'+(c.ch==='email'?'📧 ':'🟢 WhatsApp ')+(j.sent?'Send again to ':'Send to ')+esc(c.to)+'</button>').join('')+'</div>'+
    (j.sent?'<input id="otp-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6-digit code" style="width:100%;margin:10px 0 6px;padding:10px;font-size:20px;letter-spacing:6px;text-align:center;box-sizing:border-box"><button type="button" class="btn pri" id="otp-go" style="width:100%">Sign in</button>':'')+
    '<p id="otp-msg" style="color:#c62828;margin:6px 0 0">'+(j.error&&!/Choose where/.test(j.error)?esc(j.error):'')+'</p>';
  box.querySelectorAll('[data-otp-ch]').forEach(b=>b.onclick=async()=>{ b.disabled=true; b.textContent='Sending…'; try{ const r=await otpCall({id:id,otpSend:b.dataset.otpCh}); otpPanel(id,r); const c=document.getElementById('otp-code'); if(c) c.focus(); }catch(e){ b.disabled=false; document.getElementById('otp-msg').textContent='Could not send. Check your connection.'; } });
  const go=document.getElementById('otp-go'), inp=document.getElementById('otp-code');
  if(go) go.onclick=async()=>{ const v=String(inp.value||'').replace(/\D/g,''); if(v.length!==6){ document.getElementById('otp-msg').textContent='Enter the 6 digits.'; return; }
    go.disabled=true; go.textContent='Checking…';
    try{ const r=await otpCall({id:id,otpCode:v}); if(r.ok){ lsSet('sph-name',id); S.myName=id; S.code=''; box.remove(); enterApp(); return; }
      document.getElementById('otp-msg').textContent=r.error||'Sign in failed.'; go.disabled=false; go.textContent='Sign in'; }
    catch(e){ go.disabled=false; go.textContent='Sign in'; document.getElementById('otp-msg').textContent='Could not check. Check your connection.'; } };
  if(inp) inp.addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); go.click(); } });
}
/* "Login with OTP / forgot password" link under the sign-in form */
(function(){ const add=()=>{ const f=document.getElementById('g-form'); if(!f||document.getElementById('otp-link')) return;
  const a=document.createElement('button'); a.type='button'; a.id='otp-link'; a.className='btn'; a.style.cssText='width:100%;margin-top:8px'; a.textContent='🔑 Login with OTP / Forgot password';
  a.onclick=async()=>{ const id=String((document.getElementById('g-name')||{}).value||'').split(' ').filter(Boolean).join(' '); const msg=document.getElementById('g-msg');
    if(!id){ if(msg){ msg.textContent='Type your login ID first.'; msg.hidden=false; } return; }
    a.disabled=true; try{ const r=await otpCall({id:id}); if(r.needOtp) otpPanel(id,r); else if(msg){ msg.textContent='No e-mail or WhatsApp is saved for "'+id+'" yet, so a code cannot be sent. PPT team: ask Raju Bose to reset your password. Engineers: ask your team lead for the engineer password.'; msg.hidden=false; } }catch(e){} a.disabled=false; };
  f.after(a); };
  add(); try{ new MutationObserver(add).observe(document.body,{childList:true,subtree:true}); }catch(e){} })();
/* OTP contact: owner sets it for anyone (from the user list), everyone for themselves (account menu) */
window.contactDlg=function(login,email,phone,back){
  modal('<h3>🔑 Login code contact – '+esc(login)+'</h3><p>Once saved, <b>'+esc(login)+'</b> signs in with a one-time code sent here instead of the password.</p>'+
    '<div class="fld"><label for="oc-e">E-mail</label><input id="oc-e" type="email" value="'+esc(email||'')+'" placeholder="name@company.com"></div>'+
    '<div class="fld"><label for="oc-p">WhatsApp number</label><input id="oc-p" inputmode="tel" value="'+esc(phone||'')+'" placeholder="10-digit mobile number"></div>'+
    '<div class="fld"><span class="err" id="m-err"></span></div><p class="muted">Leave both empty to go back to password login.</p>'+
    '<div class="btns" style="justify-content:flex-end"><button type="button" class="btn" id="m-cancel">Cancel</button><button type="submit" class="btn pri">Save</button></div>',
    async()=>{ try{ await call("setContact",{login:login,email:$("#oc-e").value,phone:$("#oc-p").value}); closeModal(); toast("Saved"); if(back) back(); }catch(e){ $("#m-err").textContent=errText(e); } });
  $("#m-cancel").onclick=()=>{ closeModal(); if(back) back(); };
};
(function(){ const add=()=>{ const p=document.getElementById('um-pass'); if(!p||document.getElementById('um-otp')) return;
  const b=document.createElement('button'); b.className='btn'; b.id='um-otp'; b.textContent='🔑 My login code e-mail / WhatsApp';
  b.onclick=async()=>{ const m=b.closest('[hidden]')||b.parentNode.closest('div'); try{ const menu=document.getElementById('user-menu')||b.closest('.menu'); if(menu) menu.hidden=true; }catch(e){}
    try{ const r=await call("myContact",{}); window.contactDlg(S.myName,r.email,r.phone); }catch(e){ toast(errText(e)); } };
  p.after(b); };
  try{ new MutationObserver(add).observe(document.body,{childList:true,subtree:true}); }catch(e){} })();
`;
s = s.replace(anchor, code + anchor);
fs.writeFileSync(p, s);
console.log('[otp] applied');
