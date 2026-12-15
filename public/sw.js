// ForgePipeline AI — Service Worker
// Handles push notifications for new leads

const CACHE_NAME = 'forgepipeline-portal-v1';
const OFFLINE_URL = '/portal';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll([OFFLINE_URL]);
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) =>
      Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let data;
  try {
    data = event.data.json();
  } catch {
    data = { title: 'ForgePipeline AI', body: event.data.text() };
  }

  const options = {
    body: data.body || 'You have a new lead waiting.',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: data.tag || 'lead-notification',
    data: data.url ? { url: data.url } : { url: '/portal' },
    vibrate: [100, 50, 100],
    actions: data.urgent
      ? [{ action: 'view', title: '🔥 View Now' }]
      : [{ action: 'view', title: 'View Lead' }],
  };

  event.waitUntil(
    self.registration.showNotification(data.title || 'New Lead', options)
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url || '/portal';
  event.waitUntil(
    clients.matchAll({ type: 'window' }).then((clientList) => {
      for (const client of clientList) {
        if (client.url === url && 'focus' in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow(url);
    })
  );
});

// Network-first fetch strategy for API calls, cache-first for static assets
self.addEventListener('fetch', (event) => {
  if (event.request.url.includes('/api/')) {
    // Network first for API
    event.respondWith(
      fetch(event.request).catch(() =>
        new Response(JSON.stringify({ error: 'Offline' }), {
          headers: { 'Content-Type': 'application/json' },
        })
      )
    );
  }
  // Let everything else pass through normally
});
