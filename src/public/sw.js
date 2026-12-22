/* 司机工资结算 · Service Worker
 * 页面构建成单文件，这里把整页缓存到本地：
 * - 页面本体：缓存优先，先秒开缓存页，再后台检查更新；有新版本时通知页面刷新
 * - 其它本站资源：缓存优先，后台静默更新
 * - 缓存名固定，不随发版变化，避免发版后首次打开又要重新下载整页
 */
'use strict';

var CACHE_NAME = 'driver-pay-page-v1';

/* 安装：立即接管，不等旧标签页关闭 */
self.addEventListener('install', function (event) {
  event.waitUntil(self.skipWaiting());
});

/* 激活：把旧缓存里的页面迁移到当前缓存，再清掉旧缓存 */
self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches
      .keys()
      .then(function (keys) {
        var olds = keys.filter(function (key) {
          return key !== CACHE_NAME;
        });
        return caches.open(CACHE_NAME).then(function (cache) {
          return cache.match('./').then(function (hasPage) {
            if (hasPage) return;
            // 迁移任意一个旧缓存里的页面，避免升级后第一次打开要重新下载整页
            return olds.reduce(function (chain, key) {
              return chain.then(function (done) {
                if (done) return true;
                return caches.match('./', { cacheName: key }).then(function (cached) {
                  if (!cached) return false;
                  return cache.put('./', cached).then(function () {
                    return true;
                  });
                });
              });
            }, Promise.resolve(false));
          });
        }).then(function () {
          return Promise.all(
            olds.map(function (key) {
              return caches.delete(key);
            })
          );
        });
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});

/* 取数据：页面缓存优先后台更新，其余本站资源缓存优先 */
self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;

  var url = new URL(request.url);
  // 只接管本站资源，高德等外部接口交给浏览器自己处理
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      caches.match(request, { ignoreSearch: true }).then(function (cached) {
        if (!cached) {
          return fetchAndCache(request).catch(function () {
            return caches.match('./');
          });
        }
        refreshPage(request, cached);
        return cached;
      })
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.match(request).then(function (cached) {
        var network = fetch(request)
          .then(function (response) {
            if (response && response.ok) cache.put(request, response.clone());
            return response;
          })
          .catch(function () {
            return cached;
          });
        return cached || network;
      });
    })
  );
});

/** 请求页面并写回缓存 */
function fetchAndCache(request) {
  return fetch(request).then(function (response) {
    if (response && response.ok) {
      var copy = response.clone();
      caches.open(CACHE_NAME).then(function (cache) {
        cache.put(request, copy);
      });
    }
    return response;
  });
}

/** 后台拉取最新页面，内容有变化就更新缓存并通知页面 */
function refreshPage(request, cached) {
  fetch(request)
    .then(function (response) {
      if (!response || !response.ok) return null;
      var copy = response.clone();
      return Promise.all([response.text(), cached.clone().text()]).then(function (texts) {
        var changed = texts[0] !== texts[1];
        return caches.open(CACHE_NAME).then(function (cache) {
          return cache.put(request, copy);
        }).then(function () {
          if (changed) notifyUpdate();
        });
      });
    })
    .catch(function () {});
}

/** 通知已打开的页面：有新版本 */
function notifyUpdate() {
  self.clients.matchAll({ type: 'window' }).then(function (list) {
    list.forEach(function (client) {
      client.postMessage({ type: 'page-updated' });
    });
  });
}