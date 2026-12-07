'use strict';

// Minimal Web Push Service Worker — NO offline asset caching so users never get stuck on stale UI.

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch (_) {
      payload = {
        title: 'Nhịp Ngày',
        body: event.data.text()
      };
    }
  }

  const title = String(payload.title || 'Nhịp Ngày');
  const targetUrl = (payload.data && payload.data.url) || payload.url || '/';

  const options = {
    body: String(payload.body || 'Đến giờ thực hiện công việc!'),
    icon: payload.icon || '/icons/icon-192.png',
    tag: payload.tag || 'nhip-ngay-push',
    data: {
      url: targetUrl
    }
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = (event.notification.data && event.notification.data.url) || '/';
  const targetUrl = new URL(rawUrl, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client && 'focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return null;
    })
  );
});
