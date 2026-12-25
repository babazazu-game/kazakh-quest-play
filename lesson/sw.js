/**
 * Память игры на устройстве: второй запуск берёт картинки, голоса и код с телефона, а не из сети.
 * Храним только адреса с меткой содержимого (?v=…, vite.config.ts): файл изменился — изменился адрес, поэтому старое
 * показать нельзя. Сама страница и шрифты (без метки) идут из сети, а если её нет — отсюда. Мультики кладёт сюда ahead.ts: есть — отдаём
 * отсюда, нет — из сети.
 */
const BOX = 'kq-lesson-1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (!url.searchParams.has('v')) {
    if (request.mode === 'navigate') e.respondWith(fresh(request, new URL('./', self.registration.scope).href, e));
    else if (url.pathname.includes('/assets/') && !url.searchParams.has('r')) e.respondWith(fresh(request, request.url, e));
    return;
  }
  // Метка `r` — файл просят повторно, потому что первый запрос застрял (assets.ts): только из сети.
  if (url.pathname.endsWith('.mp4')) { e.respondWith(film(request)); return; }
  if (request.headers.has('range') || url.searchParams.has('r')) return;
  e.respondWith(take(request, e));
});

/** Сначала сеть; молчит или её нет — то, что запомнили в прошлый раз. */
async function fresh(request, key, e) {
  const net = fetch(request).then((got) => {
    if (got.status === 200) { const copy = got.clone(); e.waitUntil(caches.open(BOX).then((b) => b.put(key, copy)).catch(() => {})); }
    return got;
  });
  const old = () => caches.open(BOX).then((b) => b.match(key));
  try {
    const got = await Promise.race([net, new Promise((r) => { setTimeout(r, 4000); })]);
    return got ?? await old() ?? await net;
  } catch (err) {
    const kept = await old();
    if (kept) return kept;
    throw err;
  }
}

/** Видео телефон просит кусками (Range): вырезаем кусок из сохранённого файла. */
async function film(request) {
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') ?? '');
  const old = range && await caches.open(BOX).then((b) => b.match(request.url)).catch(() => null);
  if (!old) return fetch(request);
  const all = await old.blob();
  const from = Number(range[1]);
  const to = range[2] ? Math.min(Number(range[2]), all.size - 1) : all.size - 1;
  if (from > to) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${all.size}` } });
  return new Response(all.slice(from, to + 1), {
    status: 206,
    headers: { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': String(to - from + 1), 'Content-Range': `bytes ${from}-${to}/${all.size}` },
  });
}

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
