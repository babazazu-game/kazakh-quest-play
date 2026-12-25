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
  if (request.headers.has('range') || url.pathname.endsWith('.mp4')) return;
  e.respondWith(take(request, e));
});

async function take(request, e) {
  const box = await caches.open(BOX).catch(() => null);
  const old = await box?.match(request.url).catch(() => null);
  if (old) return old;
  const got = await fetch(request);
  if (box && got.status === 200) {
    const copy = got.clone();
    // Прошлая версия того же файла больше не нужна. Нет места на телефоне — просто не запоминаем.
    e.waitUntil(box.delete(request.url, { ignoreSearch: true }).then(() => box.put(request.url, copy)).catch(() => {}));
  }
  return got;
}
