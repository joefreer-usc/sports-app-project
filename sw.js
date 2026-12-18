// Simple service worker: always try the network first, fall back to the
// last saved copy so the app still opens when you have no signal.
const CACHE = "sports-hub-sunday-edition-v12";
const SHELL = [
  "./",
  "index.html",
  "style.css?v=nfl-scoreboard-1",
  "app.js?v=nfl-scoreboard-1",
  "pga-season.js",
  "assets/pga/sunday-cover.webp",
  "manifest.webmanifest",
  "icon-192.png",
  "icon-512.png",
  "assets/logos/cfp.png",
  "assets/logos/ncaa.png",
  "assets/logos/nfl.png",
  "assets/logos/nba.png",
  "assets/logos/mlb.png",
  "assets/logos/pga.png",
  "assets/logos/premier-league.png",
  "assets/logos/f1.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith("sports-hub-") && k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  // Only handle this site's own files. Requests to other sites (like ESPN's
  // box scores) go straight through the browser untouched.
  if (new URL(event.request.url).origin !== self.location.origin) return;
  // Data requests use a timestamp to avoid stale scores. Do not save every
  // timestamped URL as a separate cache entry.
  if (new URL(event.request.url).searchParams.has("t")) return;
  event.respondWith(
    fetch(event.request, {cache: event.request.mode === "navigate" ? "no-cache" : "default"})
      .then((res) => {
        // Venue art is cached as users visit, not downloaded at install.
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(event.request, copy)).catch(() => {});
        }
        return res;
      })
      .catch(async () => (await caches.match(event.request)) ||
        (event.request.mode === "navigate" ? await caches.match("index.html") : null) ||
        Response.error())
  );
});
