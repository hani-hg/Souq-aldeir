/* Web Push worker intentionally scoped to /web-push/; independent from FCM. */
self.addEventListener('push', event => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (_) {
    try { payload = { body: event.data ? event.data.text() : '' }; } catch (_) {}
  }
  const data = payload.data && typeof payload.data === 'object' ? { ...payload, ...payload.data } : payload;
  const title = String(data.title || payload.notification?.title || 'إشعار جديد').slice(0, 120);
  const body = String(data.body || payload.notification?.body || '').slice(0, 500);
  const rawUrl = data.url || data.link || data.adUrl || '/';
  let url = '/';
  try {
    const candidate = new URL(rawUrl, self.location.origin);
    if (candidate.origin === self.location.origin) url = candidate.pathname + candidate.search + candidate.hash;
  } catch (_) {}
  const options = {
    body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: String(data.tag || data.adId || 'souq-web-push').replace(/[^\w.-]/g, '').slice(0, 100),
    data: { url },
    dir: 'rtl',
    lang: 'ar'
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const raw = event.notification.data && event.notification.data.url;
  let target = new URL('/', self.location.origin);
  try {
    const candidate = new URL(raw || '/', self.location.origin);
    if (candidate.origin === self.location.origin) target = candidate;
  } catch (_) {}
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      try {
        if (new URL(client.url).origin === self.location.origin) {
          if ('navigate' in client) await client.navigate(target.href);
          return client.focus();
        }
      } catch (_) {}
    }
    return self.clients.openWindow(target.href);
  })());
});
