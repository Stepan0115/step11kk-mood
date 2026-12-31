/// <reference lib="webworker" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision?: string | null }>;
};

interface PushPayload {
  title?: string;
  body?: string;
  url?: string;
  tag?: string;
}

// Precache всего приложения: после первого открытия сайт работает офлайн.
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// SPA с HashRouter: любой путь отдаём из index.html.
try {
  registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')));
} catch {
  // В dev-сборке манифест может быть пуст — навигация обработается браузером.
}

self.addEventListener('message', (event) => {
  if ((event.data as { type?: string } | null)?.type === 'SKIP_WAITING') {
    void self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// ---------- Web Push ----------

interface PushEventLike extends ExtendableEvent {
  data: { json(): unknown; text(): string } | null;
}

self.addEventListener('push', (event) => {
  const pushEvent = event as PushEventLike;
  let payload: PushPayload = {};
  try {
    const raw = pushEvent.data?.json();
    if (raw && typeof raw === 'object') payload = raw as PushPayload;
  } catch {
    try {
      const text = pushEvent.data?.text();
      if (text) payload = { body: text };
    } catch {
      payload = {};
    }
  }

  const title = payload.title || 'Step11kk Mood';
  const body = payload.body || 'Как прошёл день? Оцените его от 1 до 10.';
  const url = payload.url || './#/';

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: './icons/icon-192.png',
      badge: './icons/icon-192.png',
      tag: payload.tag || 'mood-reminder',
      data: { url },
    }),
  );
});

interface NotificationClickEventLike extends ExtendableEvent {
  notification: Notification;
}

self.addEventListener('notificationclick', (event) => {
  const clickEvent = event as NotificationClickEventLike;
  clickEvent.notification.close();
  const data = (clickEvent.notification.data ?? {}) as { url?: string };
  const target = new URL(data.url || './#/', self.registration.scope).href;

  clickEvent.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        try {
          const url = new URL(client.url);
          if (url.origin === new URL(target).origin) {
            await client.focus();
            if ('navigate' in client) await (client as WindowClient).navigate(target);
            return;
          }
        } catch {
          /* игнорируем чужой клиент */
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
