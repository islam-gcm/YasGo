const notificationLogo = new URL(self.location.href).searchParams.get("logo");

self.addEventListener("push", (event) => {
  let payload = { title: "YasGo", body: "Your merchandise route has an update." };
  try { payload = { ...payload, ...event.data.json() }; } catch { /* keep the safe fallback */ }
  event.waitUntil(self.registration.showNotification(payload.title || "YasGo", {
    body: payload.body,
    ...(notificationLogo ? { icon: notificationLogo, badge: notificationLogo } : {}),
    data: payload.data || {},
    vibrate: [120, 60, 120],
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
    const open = windows[0];
    if (open) return open.focus();
    return clients.openWindow("/");
  }));
});
