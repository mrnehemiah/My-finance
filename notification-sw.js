self.addEventListener('install',event=>{self.skipWaiting()});
self.addEventListener('activate',event=>{event.waitUntil(self.clients.claim())});
self.addEventListener('push',event=>{
 const fallback={title:'My Finance',body:'You have a new financial update.',url:'/?openNotifications=1'};
 let payload={};
 try{const raw=event.data?.text();if(raw){try{payload=JSON.parse(raw)}catch(_){payload={body:raw}}}}catch(_){}
 const base=payload&&typeof payload==='object'?payload:{};
 const nested=base.notification&&typeof base.notification==='object'?{...base,...base.notification}:base;
 const title=String(nested.title||fallback.title).slice(0,120);
 const body=String(nested.body||fallback.body).slice(0,500);
 const tag=String(nested.tag||nested.id||'my-finance-update').slice(0,160);
 const url=typeof nested.url==='string'&&nested.url.startsWith('/')?nested.url:fallback.url;
 event.waitUntil(self.registration.showNotification(title,{body,tag,renotify:false,data:{url}}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const incoming=new URL(event.notification.data?.url||'/?openNotifications=1',self.location.origin);
 const appUrl=new URL(self.registration.scope);
 appUrl.search=incoming.search||'?openNotifications=1';
 const target=appUrl.href;
 event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(async clients=>{
  for(const client of clients){if(client.url.startsWith(self.registration.scope)){await client.focus();client.postMessage({type:'MF_NOTIFICATION_CLICK',url:target});return}}
  return self.clients.openWindow(target);
 }));
});