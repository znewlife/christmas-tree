// Service Worker：持久缓存手势模型与 MediaPipe 引擎资源（约 17MB）。
// 页面 HTML/CSS/业务 JS 不经过这里，保证发版后能及时更新；
// 只有首次成功下载后缓存，之后点「开启手势」直接从本地缓存读取。
const CACHE_PREFIX = 'ct-gesture-';
const CACHE_NAME = 'ct-gesture-v1'; // 模型 / wasm 文件有变化时递增，激活时会清掉旧缓存
const ASSET_RE = [
  /\/assets\/hand_landmarker\.task$/,
  /\/vendor\/mediapipe\//,
];

const inFlight = new Map();

function keyUrl(url) {
  const cleanPath = url.pathname.replace(/\/{2,}/g, '/');
  return new URL(url.origin + cleanPath).href;
}

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (!ASSET_RE.some((re) => re.test(url.pathname))) return;
  if (req.headers.has('range')) return;
  event.respondWith(handleAssetFetch(event, req, url));
});

function cleanCacheHeaders(src) {
  // fetch 返回的响应体已经被浏览器解码，缓存副本要移除编码/长度/Vary 头，
  // 否则 Cache API 匹配或后续读取会出现问题。
  const headers = new Headers(src);
  headers.delete('vary');
  headers.delete('content-encoding');
  headers.delete('content-length');
  return headers;
}

async function handleAssetFetch(event, req, url) {
  const cache = await caches.open(CACHE_NAME);
  const key = new Request(keyUrl(url));
  const cached = await cache.match(key);
  if (cached) return cached;

  // 同一资源已有请求在下载：等它写进缓存后直接读缓存，避免重复下载
  const pending = inFlight.get(key.url);
  if (pending) {
    try {
      await pending;
      const hit = await cache.match(key);
      if (hit) return hit;
    } catch (_) {
      // 前一个请求失败，由当前请求自己发起
    }
  }

  // 页面预取请求：由页面自己写入带长度信息的干净缓存，SW 只透传不重复写
  if (req.headers.get('x-gesture-prefetch')) {
    return fetch(req);
  }

  let resolveFlight;
  const flight = new Promise((resolve) => {
    resolveFlight = resolve;
  });
  inFlight.set(key.url, flight);
  flight.then(() => {
    if (inFlight.get(key.url) === flight) inFlight.delete(key.url);
  });

  try {
    const res = await fetch(req);
    if (res && res.ok) {
      const clone = res.clone();
      const cacheRes = clone.body
        ? new Response(clone.body, {
            status: clone.status,
            statusText: clone.statusText,
            headers: cleanCacheHeaders(clone.headers),
          })
        : clone;
      const put = cache.put(key, cacheRes);
      event.waitUntil(put.catch(() => {}));
      put.then(resolveFlight, resolveFlight);
      return res;
    }
    resolveFlight();
    return res;
  } catch (err) {
    resolveFlight();
    throw err;
  }
}
