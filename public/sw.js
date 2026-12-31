const key = "direction-v3";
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
        "/horizon.svg",
        "/panorama.svg",
        "/apple.png",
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
