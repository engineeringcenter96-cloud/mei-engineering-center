/* MEI — service worker: keeps the app available offline after the first load.
   Path-agnostic: the page passes its own URL as ?page=… so the cache works
   even when the page and this file are served from different paths.

   v0.2.2
   - التحديث بيمسح كاشات MEI القديمة بس (البادئة mei-). أي كاش لمشروع تاني
     على نفس النطاق بيتسيب زي ما هو.
   - مفيش أي رد بيتخزن غير لو res.ok === true. رد 404 أو 500 ما بيستبدلش
     نسخة سليمة متخزنة. */
const P = new URLSearchParams(self.location.search);
const PAGE = P.get("page") || "./";
const PREFIX = "mei-";                 // كل كاشات التطبيق بادئتها mei-
const CACHE = PREFIX + "v0.2.2";
const IMGS = ["icon-180.png", "icon-192.png", "icon-512.png", "logo-mark.png", "logo-full.png"]
  .map((f) => new URL(f, self.registration.scope).href);
/* الموسوعة (حوالي 4MB) مش بتتحمّل وقت التثبيت عشان أول فتحة تفضل خفيفة.
   بتتخزن أول مرة تتفتح، وبعد كده الفصول بتفتح أوفلاين. */
const ENCY = new URL("encyclopedia.json", self.registration.scope).href;

/* شرط واحد للتخزين في كل المسارات: رد ناجح بس. */
function cacheable(res) {
  return !!(res && res.ok === true);
}

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE).then((c) => Promise.all([PAGE].concat(IMGS).map((u) => c.add(u).catch(() => {}))))
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          /* كاشات MEI القديمة بس. أي كاش تاني على نفس النطاق (مشروع تاني) مايتلمسش. */
          .filter((k) => k.indexOf(PREFIX) === 0 && k !== CACHE)
          .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  // الصفحة نفسها: الشبكة الأول (عشان التحديثات توصل)، والكاش لو مفيش نت
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).then((res) => {
        if (cacheable(res)) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(PAGE, copy)).catch(() => {});
          return res;
        }
        /* رد غير ناجح (404/500): ما بيستبدلش النسخة السليمة المتخزنة، وما بيتعرضش
           بدالها لو فيه نسخة متخزنة. لو مفيش كاش، بيرجع الرد زي ما هو. */
        return caches.match(PAGE, { ignoreSearch: true }).then((hit) => hit || res);
      }).catch(() => caches.match(PAGE, { ignoreSearch: true }))
    );
    return;
  }
  /* الموسوعة: من الكاش الأول، وأول تحميل ناجح بيتخزن. */
  if (req.url === ENCY) {
    e.respondWith(
      caches.match(ENCY).then(function (hit) {
        if (hit) return hit;
        return fetch(req).then(function (res) {
          if (cacheable(res)) {
            const copy = res.clone();
            caches.open(CACHE).then(function (c) { c.put(ENCY, copy); }).catch(function () {});
          }
          return res;
        });
      })
    );
    return;
  }
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (cacheable(res)) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match(PAGE, { ignoreSearch: true }));
    })
  );
});
