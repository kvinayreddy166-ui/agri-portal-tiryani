const RESCUE_SW_VERSION = 'agronix-rescue-sw-v23';
const RECOVERY_URL = '/?refresh=sw-missing-asset&reason=missing-asset';
const STATIC_CACHE_NAME = 'agronix-static-v23';
const RUNTIME_CACHE_NAME = 'agronix-runtime-v23';

// Get recovery URL that preserves current path for public routes
function getRecoveryUrl(request) {
  const url = new URL(request.url);
  const currentPath = url.pathname;
  const isPublicRoute = currentPath.startsWith('/officer-toolkit/') || currentPath === '/officer-toolkit';

  const recoveryUrl = new URL(isPublicRoute ? currentPath : '/', url.origin);
  recoveryUrl.searchParams.set('refresh', String(Date.now()));
  recoveryUrl.searchParams.set('reason', 'sw-missing-asset');
  return recoveryUrl.toString();
}

const STATIC_ASSETS = [
  '/',
  '/offline.html',
  '/images/agronix-logo-original.webp?v=agronix-v4',
  '/icons/icon-192x192.png?v=agronix-v4',
  '/icons/icon-512x512.png?v=agronix-v4',
  '/images/telangana-govt_emblem.webp',
  '/images/agri-emblem.svg',
  '/fonts/atkinson-hyperlegible-next-latin-400-normal.woff2',
  '/fonts/atkinson-hyperlegible-next-latin-800-normal.woff2',
  '/fonts/space-grotesk-latin-wght-normal.woff2',
  '/fonts/unbounded-latin-wght-normal.woff2',
];

self.addEventListener('install', (event) => {
  event.waitUntil(precacheOfflineAssets());
  // Auto-activate new SW to ensure mobile users get fresh CSS/assets immediately
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      clearOldCaches(),
      clearRuntimeCaches(),
      self.clients.claim(),
    ])
      .then(() => {
        // Notify clients that SW is ready and active
        return notifyClients({ type: 'SW_READY', version: RESCUE_SW_VERSION });
      })
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'CLEAR_RUNTIME_CACHES') {
    event.waitUntil(clearRuntimeCaches().then(() => self.clients.claim()));
  }
  if (event.data?.type === 'SKIP_WAITING') {
    event.waitUntil(self.skipWaiting().then(() => self.clients.claim()));
  }
  if (event.data?.type === 'PRECACHE_OFFLINE') {
    event.waitUntil(precacheOfflineAssets());
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  if (request.mode === 'navigate') {
    event.respondWith(networkOnlyNavigation(request));
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Serve logo & static images stale-while-revalidate so 4G never blocks rendering
  if (url.pathname === '/offline.html') {
    event.respondWith(networkFirstStatic(request));
    return;
  }

  if (STATIC_ASSETS.some(asset => url.pathname === asset || url.pathname.startsWith('/fonts/') || url.pathname.startsWith('/icons/') || url.pathname.startsWith('/images/'))) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }

  // Build assets (/assets/*-hash.js|css) are content-hashed, so cache-first is always correct
  // and lets previously visited pages (incl. lazy chunks) load fully offline.
  // IMPORTANT: only intercept the /assets/ path. In dev, Vite serves every module
  // (/src/*, /node_modules/.vite/deps/*) with destination 'script' — intercepting
  // those breaks dynamic imports (jspdf/docx/xlsx) used by download buttons.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirstBuildAsset(request));
  }
});

async function networkOnlyNavigation(request) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3000);
  try {
    const response = await fetch(new Request(request, { cache: 'no-store' }), {
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (response.ok) {
      caches.open(STATIC_CACHE_NAME).then((c) => c.put('/', response.clone())).catch(() => {});
    }
    return response;
  } catch (error) {
    clearTimeout(timeoutId);
    // Offline or slow mobile timeout: open the cached app shell so the PWA still launches
    const shell = (await caches.match('/')) || (await caches.match('/index.html'));
    if (shell) return shell;

    // Branded offline page if nothing was cached yet
    const offline = await caches.match('/offline.html');
    if (offline) return offline;

    return new Response(offlineFallbackHtml(), {
      status: 503,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
}

function offlineFallbackHtml() {
  return `<!doctype html><html lang="en"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>Offline | Agronix</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#eef6f0;font-family:system-ui,sans-serif;text-align:center;padding:24px}
.logo{width:112px;height:112px;border-radius:999px;object-fit:cover;background:#fff;box-shadow:0 12px 28px rgba(15,23,42,.14);animation:breathe 4.5s ease-in-out infinite}
.msg{margin:28px 0 0;font-size:1.35rem;font-weight:900;line-height:1.35;color:#020617}
@keyframes breathe{0%,100%{transform:scale(1)}50%{transform:translateY(-2px) scale(1.025)}}</style></head>
<body><div><img class="logo" src="/images/agronix-logo-original.webp" alt="Agronix" width="112" height="112"/>
<p class="msg">AGRONIX is offline<br/>Please reconnect and reopen the app</p></div></body></html>`;
}

async function precacheOfflineAssets() {
  const cache = await caches.open(STATIC_CACHE_NAME);
  await Promise.all(
    STATIC_ASSETS.map(async (asset) => {
      try {
        const response = await fetch(asset, { cache: 'no-store' });
        if (response.ok) await cache.put(asset, response.clone());
      } catch {
        // Best-effort while online
      }
    })
  );
}

async function networkFirstStatic(request) {
  const cache = await caches.open(STATIC_CACHE_NAME);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3000);
  try {
    const response = await fetch(request, { signal: controller.signal });
    clearTimeout(timeoutId);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch (error) {
    clearTimeout(timeoutId);
    const cached = await cache.match(request);
    if (cached) return cached;
    if (new URL(request.url).pathname === '/offline.html') {
      return new Response(offlineFallbackHtml(), {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }
    throw error;
  }
}

function isHtmlFallbackForAsset(request, response) {
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('text/html')) return false;
  const pathname = new URL(request.url).pathname;
  return /\.(?:m?js|css|json|woff2?|webp|png|jpg|jpeg|svg)$/i.test(pathname) ||
    request.destination === 'script' ||
    request.destination === 'style';
}

async function cacheFirstBuildAsset(request) {
  const cache = await caches.open(RUNTIME_CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) {
    if (isHtmlFallbackForAsset(request, cached)) {
      await cache.delete(request);
      return missingAssetRecoveryResponse(request);
    }
    return cached;
  }
  try {
    let response = await fetch(request);
    if (!response.ok && response.type !== 'opaque' && response.status !== 404 && response.status !== 410) {
      // Transient 4G/gateway glitch: retry once before failing
      response = await fetch(request);
    }
    if (response.ok) {
      if (isHtmlFallbackForAsset(request, response)) {
        // SPA rewrite returned index.html for a missing hashed asset after deployment
        return missingAssetRecoveryResponse(request);
      }
      await cache.put(request, response.clone());
      return response;
    }
    if (response.type === 'opaque') {
      return response;
    }
    if (response.status === 404 || response.status === 410) {
      return missingAssetRecoveryResponse(request);
    }
    return response;
  } catch (error) {
    // Transient 4G drop: retry once; do NOT force-reload the whole app on offline/timeout
    try {
      const retryResponse = await fetch(request);
      if (retryResponse.ok && !isHtmlFallbackForAsset(request, retryResponse)) {
        await cache.put(request, retryResponse.clone());
        return retryResponse;
      }
    } catch {
      // Fall through to 503 response
    }
    return new Response('', { status: 503, statusText: 'Network error on slow connection' });
  }
}

function missingAssetRecoveryResponse(request) {
  if (request.destination === 'style') {
    return new Response('', {
      status: 404,
      statusText: 'Missing stylesheet after deployment',
      headers: {
        'Content-Type': 'text/css; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  }

  const recoveryUrl = getRecoveryUrl(request);
  return new Response(
    "try{location.replace('" + recoveryUrl + "&ts='+Date.now())}catch(e){};throw new Error('ChunkLoadError: Missing build asset after deployment');",
    {
      status: 200,
      headers: {
        'Content-Type': 'application/javascript; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    }
  );
}

async function clearOldCaches() {
  const keys = await caches.keys();
  await Promise.all(
    keys.map((key) => {
      if (key !== STATIC_CACHE_NAME && key !== RUNTIME_CACHE_NAME) {
        return caches.delete(key);
      }
    })
  );
}

async function clearRuntimeCaches() {
  await caches.delete(RUNTIME_CACHE_NAME);
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(STATIC_CACHE_NAME);
  const cached = await cache.match(request);

  const networkFetch = fetch(request).then((response) => {
    if (response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  }).catch(() => cached);

  return cached || networkFetch;
}

async function notifyClients(message) {
  const clients = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' });
  clients.forEach((client) => client.postMessage(message));
}

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let payload;
  try {
    payload = event.data.json();
  } catch {
    payload = { title: 'AGRONIX', body: event.data.text() };
  }

  const title = payload.title || 'AGRONIX';
  const options = {
    body: payload.body || payload.message || '',
    icon: '/icons/icon-192x192.png?v=agronix-v4',
    badge: '/icons/icon-192x192.png?v=agronix-v4',
    tag: payload.tag || 'agronix-notification',
    renotify: false,
    data: {
      link: payload.link || '/',
      url: payload.link || '/',
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const link = event.notification.data?.link || event.notification.data?.url || '/';
  const targetUrl = new URL(link, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        try {
          const clientUrl = new URL(client.url);
          if (clientUrl.origin === self.location.origin && 'focus' in client) {
            client.navigate(targetUrl).catch(() => {});
            return client.focus();
          }
        } catch {
          // ignore malformed client URLs
        }
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
