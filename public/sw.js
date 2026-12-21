// Minimal service worker: makes the app installable. It doesn't cache data,
// so the family always sees the latest entries.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
