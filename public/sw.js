// EdoBu service worker. Its only job is to make the app installable.
// It deliberately stores nothing: every request goes straight to the network,
// so the app is always the latest version and shows the latest data.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', () => {
  // No caching: let the browser handle the request normally.
})
