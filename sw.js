/* Offline cache so the app opens quickly / without internet (works when served over http/https).
   Bump CACHE when you change any file. */
const CACHE = 'ytccms-v6';
const FILES = ['./', 'index.html', 'manifest.json', 'css/styles.css', 'css/print.css', 'js/utils.js', 'js/config.js', 'js/db.js', 'js/supabase-adapter.js', 'js/storage.js', 'js/common.js', 'js/member.js', 'js/admin.js', 'js/admin2.js', 'js/import.js', 'js/loans.js', 'js/funds.js', 'js/whatsapp.js', 'js/logins.js', 'js/demo.js', 'js/app.js', 'assets/logo.png', 'assets/icon-192.png', 'assets/icon-512.png', 'assets/apple-touch-icon.png', 'assets/upi-qr.png', 'assets/church.jpg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});
