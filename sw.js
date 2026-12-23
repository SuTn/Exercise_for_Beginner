/* Service Worker：壳文件 network-first（改了立刻生效），媒体 stale-while-revalidate（只缓存看过的） */
const VERSION = 'v9';
const SHELL = 'shell-' + VERSION;
const MEDIA = 'media-' + VERSION;

// 预缓存的核心资源
const SHELL_ASSETS = [
  './app.html',
  './app/style.css',
  './app/data.js',
  './app/patterns.js',
  './app/query.js',
  './app/splits.js',
  './app/store.js',
  './app/ui.js',
  './app/library.js',
  './app/train.js',
  './app/plan.js',
  './app/checkin.js',
  './app/me.js',
  './app/app.js',
  './manifest.webmanifest',
];

self.addEventListener('install', (ev) => {
  ev.waitUntil(
    caches.open(SHELL).then((c) => c.addAll(SHELL_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (ev) => {
  ev.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== SHELL && k !== MEDIA).map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (ev) => {
  const req = ev.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const path = url.pathname;

  // 1. 动作详情 JSON：network-first（确保拿到最新的，离线时回退缓存）
  if (path.includes('/app/detail/')) {
    ev.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(SHELL).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // 2. 媒体文件：stale-while-revalidate（只看用户真正看过的）
  if (path.includes('/videos/') || path.includes('/images/')) {
    ev.respondWith(
      caches.open(MEDIA).then((cache) =>
        cache.match(req).then((hit) => {
          const network = fetch(req)
            .then((res) => {
              if (res.ok) cache.put(req, res.clone());
              return res;
            })
            .catch(() => hit);
          return hit || network;
        })
      )
    );
    return;
  }

  // 3. 壳文件 html/js/css：network-first，断网才回退缓存，
  //    且回退到缓存后仍要能拿到页面框架（缓存里优先，找不到给 app.html）
  ev.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(SHELL).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('./app.html')))
  );
});
