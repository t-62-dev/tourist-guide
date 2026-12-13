// オフライン用の Service Worker（電波がなくても問題と写真を表示するためのしくみ）
// ・初めて開いたときに、アプリのファイルと全問の写真をスマホの中に保存する
// ・アプリのファイルと問題データは「ネットを先に見て、つながらなければ保存分」を使う
//   （更新がすぐ届くように）
// ・写真は「保存分を先に使う」（速く表示でき、通信量も少ない）
// ※ 写真を同じファイル名のまま差し替えたときは、下の VERSION を1つ上げてください
//   （古い保存分が消えて、全部の写真を取り直します）

const VERSION = "v1";
const CACHE = `tourist-quiz-${VERSION}`;
const DATA_FILE = "data/spots.json";

// アプリ本体のファイル（1つでも取れなければ、やり直しになる）
const CORE_FILES = [
  "./",
  "index.html",
  "style.css",
  "app.js",
  "credits.html",
  "credits.js",
  DATA_FILE,
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/apple-touch-icon.png",
];

const NETWORK_TIMEOUT_MS = 4000; // 電波が弱いとき、これ以上待たずに保存分を使う

// 全問の写真を保存する（1枚失敗しても、ほかの写真は保存する）
async function cacheAllImages(cache) {
  const response = await cache.match(DATA_FILE);
  if (!response) return;
  const data = await response.json();
  const urls = [...new Set(data.spots.map((spot) => `images/${spot.image}`))];
  await Promise.allSettled(
    urls.map(async (url) => {
      if (await cache.match(url)) return;
      const res = await fetch(url);
      if (res.ok) await cache.put(url, res);
    })
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(CORE_FILES.map((url) => new Request(url, { cache: "reload" })));
      await cacheAllImages(cache);
      await self.skipWaiting();
    })()
  );
});

// 古いバージョンの保存分を消す
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith("tourist-quiz-") && name !== CACHE)
          .map((name) => caches.delete(name))
      );
      await self.clients.claim();
    })()
  );
});

// ネットを先に見る（時間切れ・圏外なら保存分）
async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await Promise.race([
      fetch(request),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), NETWORK_TIMEOUT_MS)),
    ]);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (error) {
    const cached =
      (await cache.match(request, { ignoreSearch: true })) ||
      (request.mode === "navigate" ? await cache.match("index.html") : undefined);
    if (cached) return cached;
    throw error;
  }
}

// 保存分を先に使う（なければネットから取って保存）
async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  const isImage = request.destination === "image" || /\.(jpe?g|png|webp|svg)$/i.test(url.pathname);
  event.respondWith(isImage ? cacheFirst(request) : networkFirst(request));
});
