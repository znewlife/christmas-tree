// 手势资源预缓存：注册 Service Worker，并在首屏稳定后后台预下载
// 手部模型（7.8MB）与 MediaPipe 引擎（wasm + 脚本，约 9.7MB），
// 这样之后点「开启手势」时资源已在本地，不用再等下载。

const MODEL_URL = new URL('../assets/hand_landmarker.task', import.meta.url).href;
const BUNDLE_URL = new URL('../vendor/mediapipe/vision_bundle.mjs', import.meta.url).href;
// FilesetResolver 会拼成 `${WASM_BASE}/vision_wasm_internal.js`，这里不能带末尾斜杠
const WASM_BASE = new URL('../vendor/mediapipe/wasm', import.meta.url).href;

// 与 sw.js 保持一致
const CACHE_NAME = 'ct-gesture-v1';

// MediaPipe 内部用来探测 wasm SIMD 的同一段字节码
const SIMD_PROBE = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8,
  0, 65, 0, 253, 15, 253, 98, 11,
]);

function supportsSimd() {
  try {
    return WebAssembly.validate(SIMD_PROBE);
  } catch (_) {
    return false;
  }
}

export function gestureAssetUrls() {
  const variant = supportsSimd() ? 'wasm_internal' : 'wasm_nosimd_internal';
  return [
    MODEL_URL,
    BUNDLE_URL,
    `${WASM_BASE}/vision_${variant}.js`,
    `${WASM_BASE}/vision_${variant}.wasm`,
  ];
}

const isWeChat = /MicroMessenger/i.test(navigator.userAgent);
const canCache =
  typeof window !== 'undefined' &&
  window.isSecureContext &&
  'serviceWorker' in navigator &&
  'caches' in window;

let swPromise = null;
let prefetchPromise = null;

const state = {
  phase: 'idle', // idle | skipped | checking | downloading | ready | failed
  cached: 0,
  total: 0,
  bytesLoaded: 0,
  bytesTotal: 0,
};

export const gestureCacheDebug = state;
const assetProgress = new Map();

function updateByteStats() {
  let loaded = 0;
  let total = 0;
  for (const p of assetProgress.values()) {
    loaded += p.loaded;
    total += p.total;
  }
  state.bytesLoaded = loaded;
  state.bytesTotal = total;
}

function cacheUrlFor(url) {
  const u = new URL(url);
  return u.origin + u.pathname.replace(/\/{2,}/g, '/');
}

function cacheKeyFor(url) {
  return new Request(cacheUrlFor(url));
}

export function ensureServiceWorker(timeoutMs = 6000) {
  if (!canCache || isWeChat) return Promise.resolve(false);
  if (swPromise) return swPromise;
  swPromise = (async () => {
    try {
      await navigator.serviceWorker.register('./sw.js', {
        scope: './',
        updateViaCache: 'none',
      });
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => {
            cleanup();
            reject(new Error('service worker control timeout'));
          }, timeoutMs);
          const onChange = () => {
            if (!navigator.serviceWorker.controller) return;
            cleanup();
            resolve();
          };
          const cleanup = () => {
            clearTimeout(timer);
            navigator.serviceWorker.removeEventListener('controllerchange', onChange);
          };
          navigator.serviceWorker.addEventListener('controllerchange', onChange);
          if (navigator.serviceWorker.controller) onChange();
        });
      }
      return true;
    } catch (err) {
      console.warn('[gesture-cache] service worker unavailable:', err);
      return false;
    }
  })();
  return swPromise;
}

async function hasCached(url) {
  const cache = await caches.open(CACHE_NAME);
  return !!(await cache.match(cacheKeyFor(url)));
}

export async function isGestureCacheReady() {
  if (!('caches' in window)) return false;
  const urls = gestureAssetUrls();
  const hits = await Promise.all(urls.map((u) => hasCached(u)));
  return hits.every(Boolean);
}

async function putCached(key, res, buf) {
  const type = res.headers.get('content-type') || 'application/octet-stream';
  const headers = new Headers();
  headers.set('content-type', type);
  headers.set('content-length', String(buf.byteLength));
  const cache = await caches.open(CACHE_NAME);
  await cache.put(key, new Response(buf, { status: 200, headers }));
}

async function downloadToCache(url, onBytes) {
  const key = cacheKeyFor(url);
  // 让 SW 透传这次请求，缓存由页面写入（带完整长度信息）
  const res = await fetch(url, { headers: { 'x-gesture-prefetch': '1' } });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const total = Number(res.headers.get('content-length')) || 0;
  if (!res.body || !res.body.getReader) {
    const raw = new Uint8Array(await res.arrayBuffer());
    onBytes?.(raw.byteLength, total || raw.byteLength);
    await putCached(key, res, raw);
    return;
  }
  const reader = res.body.getReader();
  const chunks = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    onBytes?.(received, total);
  }
  const buf = new Uint8Array(received);
  let off = 0;
  for (const c of chunks) {
    buf.set(c, off);
    off += c.length;
  }
  await putCached(key, res, buf);
}

async function runPrefetch() {
  if (!canCache || isWeChat) {
    state.phase = 'skipped';
    return;
  }
  const conn = navigator.connection;
  if (conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ''))) {
    state.phase = 'skipped';
    return;
  }

  state.phase = 'checking';
  const swReady = await ensureServiceWorker();
  if (!swReady) {
    state.phase = 'skipped';
    return;
  }

  const urls = gestureAssetUrls();
  state.total = urls.length;
  const missing = [];
  for (const url of urls) {
    if (await hasCached(url)) state.cached += 1;
    else missing.push(url);
  }
  if (!missing.length) {
    state.phase = 'ready';
    return;
  }

  state.phase = 'downloading';
  let failed = false;
  await Promise.all(
    missing.map(async (url) => {
      try {
        assetProgress.set(url, { loaded: 0, total: 0 });
        await downloadToCache(url, (loaded, total) => {
          assetProgress.set(url, { loaded, total });
          updateByteStats();
        });
        state.cached += 1;
      } catch (err) {
        failed = true;
        console.warn('[gesture-cache] prefetch failed:', url, err);
      }
    })
  );
  state.phase = failed ? 'failed' : 'ready';
}

export function prefetchGestureAssets() {
  if (prefetchPromise) return prefetchPromise;
  prefetchPromise = runPrefetch().catch((err) => {
    state.phase = 'failed';
    console.warn('[gesture-cache] prefetch error:', err);
  });
  return prefetchPromise;
}

// 页面启动时调用：立刻注册 SW（越早越好），首屏稳定后空闲预取
export function initGestureCache() {
  if (!canCache || isWeChat) {
    state.phase = 'skipped';
    return;
  }
  ensureServiceWorker();
  const start = () => {
    setTimeout(() => {
      prefetchGestureAssets();
    }, 1200);
  };
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
}
