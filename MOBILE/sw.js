/* Fantasy Realms MOBILE service worker – offline cache for the phone version (structure mirrors PC). */
const CACHE = 'fantasy-realms-mobile-v2';
const ASSETS = [
  '.', 'index.html', 'css/style.css',
  'js/config.js', 'js/audio.js', 'js/game.js',
  'icon-192.png', 'icon-512.png', 'manifest.json',
  // Fantasy Realms prototype sprites + battlefield backdrop
  'assets/characters/mini_monsters/slime_base.png',
  'assets/characters/infantry/mushroom_warrior_base.png',
  'assets/characters/infantry/shadow_knight_base.png',
  'assets/characters/animals/wolf_base.png',
  'assets/characters/animals/bat_base.png',
  'assets/characters/animals/dragon_base.png',
  'assets/environments/battlefield/battlefield_meadow_16x9.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
  ).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then((hit) =>
      hit || fetch(e.request).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      }).catch(() => hit)
    )
  );
});
