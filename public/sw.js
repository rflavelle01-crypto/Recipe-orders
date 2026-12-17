// Lets the hosted web app open without signal (milestone 8), so the shop list works in a
// supermarket. The app's own files are kept on the device; the household's data is kept by the
// app itself (src/data/offline.ts). Requests to Supabase and other sites are never touched.
const VERSION = 'v1';
const PAGES = `pages-${VERSION}`;
const FILES = `files-${VERSION}`;
const MAX_FILES = 80;
const scope = new URL(self.registration.scope);
const home = new URL('./', scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(PAGES).then((c) => c.add(home)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n !== PAGES && n !== FILES).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

/** Keeps the files cache from growing with every deploy: the oldest go first. */
async function trim() {
  const c = await caches.open(FILES);
  const keys = await c.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_FILES)).map((k) => c.delete(k)));
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;

  // Pages: the network first, so a new version shows straight away; the saved page without signal.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          // GitHub Pages answers app links like /join/… with the app and a 404 status: keep only real pages.
          if (res.ok) {
            const copy = res.clone();
            void caches.open(PAGES).then((c) => c.put(home, copy));
          }
          return res;
        })
        .catch(() => caches.match(home, { cacheName: PAGES }).then((r) => r || Response.error())),
    );
    return;
  }

  // The app's code, fonts and icons have the version in their names: the saved copy first.
  event.respondWith(
    caches.match(req, { cacheName: FILES }).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            void caches
              .open(FILES)
              .then((c) => c.put(req, copy))
              .then(trim);
          }
          return res;
        }),
    ),
  );
});
