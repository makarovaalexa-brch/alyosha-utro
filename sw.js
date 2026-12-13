// Offline cache. Bump VERSION whenever any file changes.
const VERSION = "utro-v1";
const FILES = ["./", "index.html", "app.js", "manifest.webmanifest", "audio/song.mp3",
  "img/0-start.jpg", "img/1-wake.jpg", "img/2-toilet.jpg", "img/3-teeth.jpg", "img/4-stairs.jpg",
  "img/5-breakfast.jpg", "img/6-dressing.jpg", "img/7-out.jpg", "img/icon-192.png", "img/icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request)));
});
