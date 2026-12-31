const key = "daywise-v1";
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(key);
      const res = await fetch("/", { cache: "reload" });
      const html = await res.clone().text();
      const assets = html.match(/\/assets\/[\w.-]+/g) || [];
      const css = await Promise.all(
        assets
          .filter((s) => s.endsWith(".css"))
          .map((s) => fetch(s).then((r) => r.text())),
      );
      await cache.addAll([
        "/icon.svg",
        "/logo.svg",
        "/horizon.svg",
        "/panorama.svg",
        "/apple.png",
        "/icon-192.png",
        "/icon-512.png",
        "/manifest.webmanifest",
        ...assets,
        ...(css.join("").match(/\/assets\/[\w.-]+\.woff2/g) || []),
      ]);
      await cache.put("/", res);
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches.delete("direction-v1"),
      caches.delete("direction-v2"),
      caches.delete("direction-v3"),
      caches.delete("direction-v4"),
    ]),
  ),
);
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (
    url.origin !== location.origin ||
    url.pathname.startsWith("/api/") ||
    e.request.method !== "GET"
  )
    return;
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
self.addEventListener("push", (event) => {
  const alert = event.data?.json() ?? {};
  event.waitUntil(
    self.registration.showNotification(alert.title || "Daywise", {
      body: alert.body || "Check your schedule",
      icon: "/icon-192.png",
      tag: alert.tag,
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const tabs = await self.clients.matchAll({ type: "window" });
      const existing = tabs.find((t) =>
        t.url.startsWith(self.registration.scope),
      );
      if (existing) {
        existing.postMessage({ action: "open-today" });
        return existing.focus();
      }
      return self.clients.openWindow(self.registration.scope);
    })(),
  );
});
