/**
 * Память игры на устройстве: второй запуск берёт картинки, голоса и код с телефона, а не из сети.
 * Храним только адреса с меткой содержимого (?v=…, vite.config.ts): файл изменился — изменился адрес, поэтому старое
 * показать нельзя. Сама страница (index.html) и мультики идут из сети как обычно.
 */
const BOX = 'kq-lesson-1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.searchParams.has('v')) return;
  // Метка `r` — файл просят повторно, потому что первый запрос застрял (assets.ts): только из сети.
  if (request.headers.has('range') || url.pathname.endsWith('.mp4') || url.searchParams.has('r')) return;
  e.respondWith(take(request, e));
});

async function take(request, e) {
  let box = null;
  const look = caches.open(BOX).then((b) => { box = b; return b.match(request.url); }).catch(() => null);
  // Память телефона задумалась — не ждём её, берём из сети.
  const old = await Promise.race([look, new Promise((r) => { setTimeout(r, 1500); })]);
  if (old) return old;
  const got = await fetch(request);
  if (box && got.status === 200) {
    // Нет места на телефоне — просто не запоминаем. Прошлые версии файлов убирает main.ts (tidy), раз за запуск.
    e.waitUntil(box.put(request.url, got.clone()).catch(() => {}));
  }
  return got;
}
