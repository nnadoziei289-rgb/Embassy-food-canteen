/* Embassy Food Canteen — Order Preparation Service Worker */

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', (event) => {
  const payload = event.data;
  if (!payload || payload.type !== 'ORDER_STATUS_UPDATE') {
    return;
  }

  const orderCode = typeof payload.orderCode === 'string' ? payload.orderCode : 'ORDER';
  const title =
    typeof payload.title === 'string' && payload.title.trim()
      ? payload.title.trim()
      : 'Embassy Food Canteen · Order Update';
  const body =
    typeof payload.body === 'string' && payload.body.trim()
      ? payload.body.trim()
      : `Your order ${orderCode} status has been updated.`;

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag: `embassy-order-${orderCode}`,
      renotify: true,
      data: { orderCode },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const orderCode = event.notification?.data?.orderCode;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.focus();
          if (orderCode) {
            client.postMessage({ type: 'OPEN_ORDER_TRACKER', orderCode });
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('/');
      }
      return undefined;
    })
  );
});
