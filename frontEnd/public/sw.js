const CACHE = "yasgo-shell-v3";
const SHELL = ["/", "/manifest.webmanifest", "/yasgo-truck-logo.png", "/yasgo-truck-icon.png"];

const notificationUrl = (payload) => {
  if (payload.type === "request.match") return "/app/trips";
  if (payload.deliveryId)
    return `/app/deliveries?id=${encodeURIComponent(payload.deliveryId)}`;
  if (payload.requestId)
    return `/app/requests?id=${encodeURIComponent(payload.requestId)}`;
  return "/app";
};

const readPushPayload = (event) => {
  if (!event.data) return {};
  try {
    return event.data.json();
  } catch {
    return { body: event.data.text() };
  }
};

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))));
  self.clients.claim();
});

self.addEventListener("push", (event) => {
  const payload = readPushPayload(event);
  const resourceId = payload.requestId || payload.deliveryId || "general";

  event.waitUntil(
    self.registration.showNotification(payload.title || "YasGo", {
      body: payload.body || "You have a new journey update.",
      icon: "/yasgo-truck-icon.png",
      badge: "/yasgo-truck-icon.png",
      tag: `yasgo-${payload.type || "update"}-${resourceId}`,
      data: { url: notificationUrl(payload) },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = new URL(
    event.notification.data?.url || "/app",
    self.location.origin,
  ).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then(async (windows) => {
        const existing = windows.find((client) =>
          client.url.startsWith(self.location.origin),
        );
        if (existing) {
          await existing.navigate(targetUrl);
          return existing.focus();
        }
        return self.clients.openWindow(targetUrl);
      }),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/") || url.pathname.startsWith("/socket.io")) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then((response) => {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put("/", copy));
      return response;
    }).catch(() => caches.match("/")));
    return;
  }
  event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((response) => {
    if (response.ok) caches.open(CACHE).then((cache) => cache.put(request, response.clone()));
    return response;
  })));
});
