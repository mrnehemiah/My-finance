self.addEventListener('install',event=>{self.skipWaiting()});
self.addEventListener('activate',event=>{event.waitUntil(self.clients.claim())});
self.addEventListener('push',event=>{
 let data={title:'My Finance',body:'You have a new financial update.',url:'/?openNotifications=1'};
 try{if(event.data)data={...data,...event.data.json()}}catch(_){}
 event.waitUntil(self.registration.showNotification(data.title,{body:data.body,icon:'./favicon.ico',badge:'./favicon.ico',tag:data.tag||'my-finance-update',data:{url:data.url||'/?openNotifications=1'}}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const target=new URL(event.notification.data?.url||'/?openNotifications=1',self.location.origin).href;
 event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(clients=>{
  for(const client of clients){if(client.url.startsWith(self.location.origin)){client.focus();client.postMessage({type:'MF_NOTIFICATION_CLICK',url:target});return}}
  return self.clients.openWindow(target);
 }));
});