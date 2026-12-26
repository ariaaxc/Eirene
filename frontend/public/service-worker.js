/* Push notifications only: no caching or network interception. */
self.addEventListener('push', event => {
  let payload = {};
  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) payload = parsed;
    } catch { /* Show a generic alert if payload is missing or malformed. */ }
  }
  const title = typeof payload.title === 'string' && payload.title.trim() ? payload.title.trim().slice(0, 120) : 'Проверьте продукты';
  const body = typeof payload.body === 'string' && payload.body.trim() ? payload.body.trim().slice(0, 300) : 'Проверьте сроки годности в холодильнике.';
  event.waitUntil(self.registration.showNotification(title, { body, data: { url: new URL('fridge', self.registration.scope).href } }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL('fridge', self.registration.scope).href;
  event.waitUntil((async () => {
    const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find(client => {
      try { const url = new URL(client.url); return url.origin === self.location.origin && url.pathname === new URL(target).pathname; } catch { return false; }
    });
    if (existing && 'focus' in existing) return existing.focus();
    return clients.openWindow(target);
  })());
});
