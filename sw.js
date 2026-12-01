/* Домилия Про: push-уведомления (лента, заявки, Авито, чаты команды).
   Значок слева — что пришло (чат, заявка, задача…), маленький значок — домик Домилии.
   Если программа открыта и видна — показываем уведомление внутри неё со звуком, иначе — системное. */
var KINDS = ['chat', 'avito', 'lead', 'task', 'report', 'check', 'alert', 'bell'];
self.addEventListener('install', function(){ self.skipWaiting(); });
self.addEventListener('fetch', function(){ /* нужен браузеру, чтобы предложить установку */ });
self.addEventListener('activate', function(e){ e.waitUntil(self.clients.claim()); });
self.addEventListener('push', function(e){ var d = {}; try { d = e.data ? e.data.json() : {}; } catch(x){ d = { title:'Домилия', body:e.data ? e.data.text() : '' }; }
  var k = KINDS.indexOf(d.k) > -1 ? d.k : 'bell', url = d.url || '/app.html#feed';
  e.waitUntil(self.clients.matchAll({ type:'window', includeUncontrolled:true }).then(function(L){
    var vis = L.filter(function(c){ return c.visibilityState === 'visible' && c.url.indexOf('/app.html') > -1; })[0];
    if (vis && !d.urg && !d.sys){ vis.postMessage({ t:'push', d:{ title:d.title || 'Домилия', body:d.body || '', url:url, k:k, tag:d.tag || '' } }); return; }
    return self.registration.showNotification(d.title || 'Домилия', { body:d.body || '', tag:d.tag || undefined, renotify:true, silent:false, icon:'/n/' + k + '.png', badge:'/n/badge.png', timestamp:Date.now(),
      data:{ url:url }, requireInteraction:!!d.urg, vibrate:d.urg ? [200, 100, 200, 100, 300] : [180, 80, 180] }); })); });
self.addEventListener('notificationclick', function(e){ e.notification.close(); var url = (e.notification.data && e.notification.data.url) || '/app.html#feed';
  e.waitUntil(self.clients.matchAll({ type:'window', includeUncontrolled:true }).then(function(L){ for (var i = 0; i < L.length; i++){ var c = L[i]; if (c.url.indexOf('/app.html') > -1){ c.postMessage({ t:'open', url:url }); return c.focus(); } } return self.clients.openWindow(url); })); });
