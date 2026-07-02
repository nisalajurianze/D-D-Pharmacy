const CACHE = "premium-pharmacy-store-v3";
const CATALOGUE_CACHE = "premium-pharmacy-catalogue-v1";
const CORE = [
  "/",
  "/manifest.webmanifest",
  "/icon.svg",
  "/hero-vitamin-c.jpg",
  "/placeholder.svg",
  "/pharmacist-avatar.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(CORE)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => ![CACHE, CATALOGUE_CACHE].includes(key)).map((key) => caches.delete(key)))));
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  const isCatalogueApi = /\/api\/(home|settings|categories|products)(\/|$|\?)/.test(`${url.pathname}${url.search}`);
  const isStaticAsset = url.origin === self.location.origin && /\.(?:js|css|png|jpe?g|webp|svg|woff2?)$/i.test(url.pathname);

  if (isCatalogueApi) {
    event.respondWith(staleWhileRevalidate(event.request, CATALOGUE_CACHE));
    return;
  }
  if (isStaticAsset) {
    event.respondWith(cacheFirst(event.request));
    return;
  }
  if (event.request.mode === "navigate") {
    event.respondWith(fetch(event.request).catch(() => caches.match("/")));
  }
});

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const network = fetch(request).then((response) => {
    if (response.ok) cache.put(request, response.clone());
    return response;
  }).catch(() => cached);
  return cached || network;
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

/* Web Push Event Listeners */
self.addEventListener("push", (event) => {
  let data = { title: "Premium Pharmacy", body: "New update received." };
  if (event.data) {
    try {
      data = event.data.json();
    } catch (e) {
      data = { title: "Premium Pharmacy", body: event.data.text() };
    }
  }

  const options = {
    body: data.body,
    icon: "/icon.svg",
    badge: "/icon.svg",
    vibrate: [100, 50, 100],
    data: {
      url: data.data?.url || data.url || "/"
    }
  };

  event.waitUntil(
    self.registration.showNotification(data.title, options)
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || "/";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
      for (let client of windowClients) {
        const u = new URL(client.url);
        const t = new URL(targetUrl, client.url);
        if (u.pathname === t.pathname && "focus" in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
