/* Only public installation resources are cached. Never cache account data. */
const CACHE_PREFIX = "gestao-pwa-";
const CACHE_NAME = CACHE_PREFIX + "__GESTAO_PWA_BUILD__";
const PUBLIC_FILES = [
  "/offline.html",
  "/offline-boards.js",
  "/manifest.webmanifest",
  "/icons/farol-logo.png",
  "/icons/icon-192.png",
  "/icons/notification-badge-96.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PUBLIC_FILES)),
  );
  // Updates wait until the user chooses to reload, or all old tabs close.
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data?.json() ?? {}; } catch { /* use generic message */ }
  event.waitUntil(self.registration.showNotification("Farol", { body: "Há atualizações na sua caixa de entrada.", icon: "/icons/icon-192.png", badge: "/icons/notification-badge-96.png", tag: typeof data.tag === "string" ? data.tag : "farol-inbox" }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const client = clients.find(client => new URL(client.url).origin === self.location.origin);
    if (client) return client.focus();
    return self.clients.openWindow("/");
  })());
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (
    url.pathname === "/api" ||
    url.pathname.startsWith("/api/") ||
    url.pathname === "/forms" ||
    url.pathname.startsWith("/forms/")
    || url.pathname.startsWith("/guest/")
  )
    return;
  if (PUBLIC_FILES.includes(url.pathname) && !url.search) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match(url.pathname)) || fetch(request);
      })(),
    );
  } else if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          if (self.navigator.onLine === false) throw new Error("offline");
          return await fetch(request, { cache: "no-store" });
        } catch {
          const cache = await caches.open(CACHE_NAME);
          return (
            (await cache.match("/offline.html")) ||
            new Response(
              "Sem conexão. Conecte-se à internet para abrir o Farol.",
              {
                status: 503,
                headers: { "Content-Type": "text/plain; charset=utf-8" },
              },
            )
          );
        }
      })(),
    );
  }
});
