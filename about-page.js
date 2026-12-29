(()=>{'use strict';
 const page=document.getElementById('about');if(!page)return;
 let language=new URLSearchParams(location.search).get('lang')==='sw'?'Kiswahili':'English';
 const setLanguage=next=>{
  language=next==='Kiswahili'?'Kiswahili':'English';
  page.querySelectorAll('[data-about-en]').forEach(el=>el.hidden=language!=='English');
  page.querySelectorAll('[data-about-sw]').forEach(el=>el.hidden=language!=='Kiswahili');
  page.querySelectorAll('[data-en][data-sw]').forEach(el=>{
   const value=el.dataset[language==='English'?'en':'sw'];
   const textNode=[...el.childNodes].find(n=>n.nodeType===3&&n.textContent.trim());
   if(textNode)textNode.textContent=value;else if(!el.children.length)el.textContent=value;
  });
  page.querySelectorAll('[data-about-language]').forEach(btn=>{const active=btn.dataset.aboutLanguage===language;btn.classList.toggle('active',active);btn.setAttribute('aria-pressed',String(active));});
  page.setAttribute('lang',language==='English'?'en':'sw');
  const title=document.getElementById('aboutPageTitle');if(title)title.textContent=language==='English'?'About My Finance':'Kuhusu My Finance';
 };
 page.querySelectorAll('[data-about-language]').forEach(btn=>btn.addEventListener('click',()=>setLanguage(btn.dataset.aboutLanguage)));
 document.getElementById('aboutBack')?.addEventListener('click',()=>location.href='./index.html');
 page.addEventListener('click',e=>{const link=e.target.closest('[data-open-page]');if(!link)return;const target=link.dataset.openPage;if(target==='developer-profile')location.href='./developer-profile.html?lang='+(language==='Kiswahili'?'sw':'en');else if(target==='help')location.href='./help.html';});
 setLanguage(language);
})();