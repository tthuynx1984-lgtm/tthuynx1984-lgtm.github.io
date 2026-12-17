/* Kho ứng dụng – gỡ service worker của bản cũ ở địa chỉ này (ứng dụng đã chuyển sang địa chỉ mới). © Nguyễn Xuân Thủy */
self.addEventListener('install', e => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type: 'window' })) { try { c.navigate(c.url); } catch (x) {} }
})()));
