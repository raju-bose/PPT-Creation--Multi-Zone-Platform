/**
 * Runs in the front end build after projects.mjs (NRO and PPT Projects alike).
 * Every site card on the Site Folders page gets its own buttons: Open, and for the PPT team Download ZIP, Delete
 * and Generate PPT. Clicking the rest of the card still opens the site.
 */
import fs from 'node:fs';
import path from 'node:path';

const appPath = path.join(process.cwd(), 'public', 'assets', 'app.js');
const log = (...a) => console.log('[folder-actions]', ...a);
let app = fs.readFileSync(appPath, 'utf8');
if (app.includes('function cardBtns(')) { log('already applied'); process.exit(0); }

const PATCHES = [
  [`return '<button class="card" style="--fc:var('+FC[fi]+')" data-open-site="'+esc(s.id)+'">'+ICON_FOLDER+`,
   `return '<div class="card site-card" style="--fc:var('+FC[fi]+')" data-card-site="'+esc(s.id)+'" tabindex="0" role="group" aria-label="'+esc(s.code+' '+s.name)+'">'+ICON_FOLDER+`],
  [`'+pill(st.status)+'</div></button>'; }).join("")+`,
   `'+pill(st.status)+'</div>'+cardBtns(s,st)+'</div>'; }).join("")+`],
];
for (const [from, to] of PATCHES) {
  const n = app.split(from).length - 1;
  if (n !== 1) { log('NOT applied (found ' + n + ' times): ' + from.slice(0, 70) + '. Stopping the build.'); process.exit(1); }
  app = app.replace(from, () => to);
}

const helpers = `
/* ---------- site card buttons: Open · Download ZIP · Delete · Generate PPT ---------- */
function cardBtns(s,st){
  return '<div class="card-btns"><button type="button" class="btn" data-open-site="'+esc(s.id)+'">Open</button>'+
    (S.canPPT? '<button type="button" class="btn" data-af-zip="'+esc(s.id)+'">Download ZIP</button>'+
      (S.isOwner? '<button type="button" class="btn danger" data-card-del="'+esc(s.id)+'">Delete</button>' : '')+
      '<button type="button" class="btn pri" data-af-ppt="'+esc(s.id)+'">Generate PPT</button>' : '')+'</div>';
}
document.addEventListener("click",async e=>{
  const del=e.target.closest&&e.target.closest("[data-card-del]");
  if(del){ e.preventDefault(); e.stopPropagation();
    const s=S.sites.find(x=>x.id===del.getAttribute("data-card-del")); if(!s) return;
    if(!S.isOwner){ toast("Only an Admin (Raju Bose, Vinay Limaye, Avinash) can delete site folders."); return; }
    const n=S.photos.filter(p=>p.siteId===s.id).length;
    if(!confirm("Delete the site folder "+s.code+" – "+s.name+(n? " and its "+n+" photos and files" : "")+"?\\n\\nThis cannot be undone."+(n? " Download the ZIP first if you need a copy." : ""))) return;
    del.disabled=true;
    try{ await API.deleteSite(s.id); S.photos=S.photos.filter(p=>p.siteId!==s.id); if(S.siteId===s.id) S.siteId=null; renderAll(); toast("Site folder "+s.code+" deleted"); }
    catch(err){ del.disabled=false; toast("Could not delete: "+(err&&err.message||err)); }
    return; }
  const card=e.target.closest&&e.target.closest("[data-card-site]");
  if(card && !e.target.closest("button, a, input")){ openSite(card.getAttribute("data-card-site")); }
});
document.addEventListener("keydown",e=>{ if(e.key!=="Enter"&&e.key!==" ") return; const c=e.target.closest&&e.target.closest("[data-card-site]");
  if(c && e.target===c){ e.preventDefault(); openSite(c.getAttribute("data-card-site")); } });
`;
const end = app.lastIndexOf('})();');
app = app.slice(0, end) + helpers + app.slice(end);
fs.writeFileSync(appPath, app);
log('site card buttons added');
