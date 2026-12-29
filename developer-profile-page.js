(()=>{'use strict';
 const profile=document.getElementById('developer-profile');if(!profile)return;
 let language=new URLSearchParams(location.search).get('lang')==='sw'?'Kiswahili':'English';
 const setLanguage=next=>{
  language=next==='Kiswahili'?'Kiswahili':'English';
  profile.querySelectorAll('[data-profile-en]').forEach(el=>el.hidden=language!=='English');
  profile.querySelectorAll('[data-profile-sw]').forEach(el=>el.hidden=language!=='Kiswahili');
  profile.querySelectorAll('[data-profile-language]').forEach(btn=>{const active=btn.dataset.profileLanguage===language;btn.classList.toggle('active',active);btn.setAttribute('aria-pressed',String(active));});
  profile.setAttribute('lang',language==='English'?'en':'sw');
 };
 profile.querySelectorAll('[data-profile-language]').forEach(btn=>btn.addEventListener('click',()=>setLanguage(btn.dataset.profileLanguage)));
 document.getElementById('developerProfileBack')?.addEventListener('click',()=>location.href='./about.html?lang='+(language==='Kiswahili'?'sw':'en'));
 setLanguage(language);
})();