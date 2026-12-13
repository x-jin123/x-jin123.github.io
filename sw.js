/* X-jin 导航 · 本地缓存
   目的：第二次打开不再等网络，直接读本地缓存秒开；后台静默更新。
   策略：
   - 页面导航（打开首页）：缓存优先 + 后台刷新，永远秒出
   - 静态资源（css/js/图片/字体）：精确 URL 匹配缓存，带 ?v= 版本号时自动换新
   - /api/ 接口和跨域请求：完全不拦，直连网络
*/
const CACHE = 'xjin-static-v1';

const CORE = [
  './',
  './index.html',
  './assets/css/main.css?v=53',
  './assets/js/icon-shapes.js?v=53',
  './assets/js/main.js?v=55'
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(CORE.map(u =>
      c.add(new Request(u, { cache: 'reload' })).catch(() => {})
    ));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

const STATIC_EXT = /\.(js|css|png|jpe?g|webp|svg|gif|ico|woff2?|ttf)$/i;

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/api/') === 0) return;

  // 打开首页：缓存优先，后台静默更新
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      const hit = await c.match('./index.html');
      const net = fetch('./index.html', { cache: 'reload' })
        .then(r => { if (r && r.ok) c.put('./index.html', r.clone()); return r; })
        .catch(() => null);
      if (hit) { net; return hit; }
      const r = await net;
      return r || Response.error();
    })());
    return;
  }

  if (!STATIC_EXT.test(url.pathname)) return;

  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(req);
    if (hit) {
      fetch(req).then(r => { if (r && r.ok) c.put(req, r.clone()); }).catch(() => {});
      return hit;
    }
    try {
      const r = await fetch(req);
      if (r && r.ok) c.put(req, r.clone());
      return r;
    } catch (err) {
      return hit || Response.error();
    }
  })());
});