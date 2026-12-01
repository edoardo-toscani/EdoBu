// EdoBu service worker. It makes the app installable and shows notifications.
// It deliberately stores nothing: every request goes straight to the network,
// so the app is always the latest version and shows the latest data.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', () => {
  // No caching: let the browser handle the request normally.
})

// A notification from EdoBu's server: { title, body, url }
self.addEventListener('push', (event) => {
  let message = { title: 'EdoBu', body: '', url: '/' }
  try {
    message = { ...message, ...event.data.json() }
  } catch {
    // not the expected format: show the plain default
  }
  event.waitUntil(
    self.registration.showNotification(message.title, {
      body: message.body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { url: message.url },
      tag: 'edobu', // a newer one replaces an older one: never a pile of notifications
    }),
  )
})

// Tapping it opens EdoBu at the right screen (reusing an open window if there is one)
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  // Only ever open EdoBu's own pages
  let url = '/'
  try {
    const target = new URL(event.notification.data?.url || '/', self.location.origin)
    if (target.origin === self.location.origin) url = target.href
  } catch {
    // not a valid address: open the home screen
  }
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin)
      if (open) return open.navigate(url).then((w) => (w ?? open).focus())
      return self.clients.openWindow(url)
    }),
  )
})
