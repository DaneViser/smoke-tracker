// Service worker: keeps a copy of the app on the phone so it opens without internet.
//
// How it serves files:
//   - The page, JS and CSS (and the manifest): NETWORK FIRST. Online -> always the newest version
//     (and the saved copy is refreshed). Offline or very slow (> 4 s) -> the saved copy.
//   - Icons (.png): CACHE FIRST, they rarely change.
// The app makes no requests to other sites at all.
//
// SHELL = files saved on install so the app works offline right away. When you ADD a new css/js
// file, add it here too (tools/check.js fails if you forget). When you change icons, bump CACHE
// (e.g. "smoke-tracker-v2") so phones download the new ones. Code changes need no bump.
const CACHE = "smoke-tracker-v1";
const SHELL = [
  "./", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png",
  "css/tokens.css", "css/base.css", "css/sheets.css", "css/notices.css", "css/today.css", "css/smoke.css", "css/checkin.css", "css/history.css", "css/stats.css", "css/responsive.css",
  "js/version.js", "js/dom.js", "js/icons.js", "js/i18n.js", "js/state.js", "js/dates.js", "js/render.js",
  "js/events.js", "js/today.js", "js/smoked.js", "js/entry.js", "js/ratings.js", "js/checkin.js", "js/dots.js", "js/history.js", "js/backup.js", "js/files.js", "js/stats.js", "js/charts.js", "js/week.js", "js/links.js", "js/trends.js", "js/welcome.js", "js/enjoy.js", "js/settings.js", "js/offline.js", "js/main.js"
];
const INDEX = new URL("./", self.registration.scope).href;
const INDEX_PATH = new URL(INDEX).pathname;

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))) // one missing file must not break install
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const isPage = req.mode === "navigate" || url.pathname === INDEX_PATH || url.pathname.endsWith("/index.html");

  if (isPage) { event.respondWith(networkFirst(req, INDEX)); return; }
  if (/\.(js|css|webmanifest)$/.test(url.pathname)) {
    event.respondWith(networkFirst(req, url.origin + url.pathname)); // key without ?query, so checks reuse it
    return;
  }
  event.respondWith(cacheFirst(req));
});

async function networkFirst(req, key) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(key);
  const network = fetch(req).then(res => {
    if (res.ok) cache.put(key, res.clone());
    return res;
  });
  if (!cached) return network;
  const slow = new Promise(resolve => setTimeout(() => resolve(cached), 4000));
  return Promise.race([network.catch(() => cached), slow]);
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}
