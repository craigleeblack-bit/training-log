// Added to the app's service worker (workbox.importScripts in vite.config.ts).
// Tapping a rest alarm notification brings the app to the front, on the
// address the notification carries (docs/plans/rest-timer.md). Nothing here
// talks to the network.

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || './', self.registration.scope).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      // The app is already open: bring it forward and move it to the address.
      for (const client of windows) {
        if (client.url.startsWith(self.registration.scope)) {
          await client.focus();
          if (client.url !== url && 'navigate' in client) await client.navigate(url).catch(() => undefined);
          return;
        }
      }
      // The app was closed: open it there.
      await self.clients.openWindow(url);
    })(),
  );
});
