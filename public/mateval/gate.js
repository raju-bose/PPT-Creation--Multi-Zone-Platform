/* Platform sign-in gate for the Material Evaluation app (any platform login may open it). */
(function(){
  document.documentElement.style.visibility='hidden';
  fetch('/api/app',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action:'session'})})
    .then(function(r){return r.json()}).catch(function(){return{ok:false}})
    .then(function(r){
      if(!r||!r.ok){location.replace('/platform.html');return}
      window.PLATFORM_USER=r.user||{};document.documentElement.style.visibility='';
    });
})();
