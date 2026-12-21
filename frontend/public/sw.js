// S49: minimal service worker = installable app + offline shell.
// Rule: live data (API / WebSocket) is NEVER cached; only the app files are.
const CACHE = "energy-monitor-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(["/", "/manifest.webmanifest", "/icon-192.png"])));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;   // API lives on another origin/port

  if (req.mode === "navigate") {            // page: network first, cached shell when offline
    event.respondWith(fetch(req).catch(() => caches.match("/")));
    return;
  }
  event.respondWith(                         // assets: cache first, fill the cache on a miss
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy));
      return res;
    }))
  );
});
