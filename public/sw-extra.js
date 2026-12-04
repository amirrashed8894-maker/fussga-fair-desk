/* Extra service-worker logic (imported by sw.js).
 * When a NEW version of the service worker activates and replaces an older one, reload the open
 * app windows so phones that kept an old cached bundle (e.g. iPhone Safari) get the new version
 * without any manual steps. The old page's own JavaScript does not need to cooperate.
 * A first-ever install (no previous precache) does not reload, so the first visit is not interrupted. */
(function () {
  var FLAG_CACHE = "fussga-sw-update";
  var FLAG_URL = "/__fussga_sw_replaces_old";
  self.addEventListener("install", function (event) {
    event.waitUntil(
      caches.keys().then(function (keys) {
        var hadOld = keys.some(function (key) { return key.indexOf("workbox-precache") !== -1; });
        return caches.open(FLAG_CACHE).then(function (cache) {
          return cache.put(FLAG_URL, new Response(hadOld ? "1" : "0"));
        });
      }).catch(function () { return undefined; })
    );
  });
  self.addEventListener("activate", function (event) {
    event.waitUntil(
      caches.open(FLAG_CACHE).then(function (cache) {
        return cache.match(FLAG_URL).then(function (res) {
          return res ? res.text() : "0";
        }).then(function (flag) {
          return cache.delete(FLAG_URL).then(function () { return flag; });
        });
      }).then(function (flag) {
        if (flag !== "1") return undefined;
        return self.clients.matchAll({ type: "window" }).then(function (clients) {
          return Promise.all(clients.map(function (client) {
            try {
              return client.navigate(client.url).catch(function () { return undefined; });
            } catch (e) {
              return undefined;
            }
          }));
        });
      }).catch(function () { return undefined; })
    );
  });
})();
