// Service worker dedicated to Web Push (no app-shell cache)
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch { payload = { title: 'Notificação', body: event.data?.text() || '' }; }
  const title = payload.title || 'Cooperativa';
  const options = {
    body: payload.body || '',
    icon: '/icons/icon-192.png',
    badge: '/icons/badge-72.png',
    data: { link: payload.link || '/', ...(payload.data || {}) },
    tag: payload.tag || undefined,
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const link = event.notification.data?.link || '/';
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      try {
        const u = new URL(c.url);
        const target = new URL(link, self.location.origin);
        const isClient = target.pathname.includes('/cliente');
        if (u.origin === target.origin && (isClient ? u.pathname.includes('/cliente') : u.pathname.includes('/app'))) { await c.focus(); await c.navigate(target.href); return; }
      } catch {}
    }
    await self.clients.openWindow(link);
  })());
});
