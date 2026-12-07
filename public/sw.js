const VERSION = "relink-v3";

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response && response.ok) {
    const cache = await caches.open(VERSION);
    cache.put(request, response.clone());
  }
  return response;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(VERSION);
  const cached = await cache.match(request);
  const networkPromise = fetch(request)
    .then((response) => {
      if (response && response.ok) {
        cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => null);

  return cached || (await networkPromise) || Response.error();
}

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Cache proxied vehicle artwork (static car picture) with stale-while-revalidate
  if (url.pathname === "/api/vehicles/image") {
    event.respondWith(staleWhileRevalidate(event.request));
    return;
  }

  // Keep all live telemetry, auth, garage, and shortcut APIs network-only
  if (url.pathname.startsWith("/api/")) return;

  // Next.js internal assets: only cache-first truly content-hashed production bundles,
  // never cache unhashed dev chunks (e.g. /_next/static/chunks/app/layout.js)
  if (url.pathname.startsWith("/_next/")) {
    const isHashedStatic =
      url.pathname.startsWith("/_next/static/") &&
      /[.-][0-9a-f]{8,}\./i.test(url.pathname) &&
      !url.searchParams.has("v");
    if (isHashedStatic) {
      event.respondWith(cacheFirst(event.request));
    }
    return;
  }

  // Local static images, icons, and fonts -> stale-while-revalidate
  if (url.pathname.match(/\.(png|jpg|jpeg|webp|svg|woff2)$/i)) {
    event.respondWith(staleWhileRevalidate(event.request));
  }
});
