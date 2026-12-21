/**
 * اختبار service worker — بيتأكد من حاجتين:
 * 1) التحديث بيمسح كاشات MEI بس (البادئة mei-)، وأي كاش تاني على نفس النطاق بيتسيب.
 * 2) مفيش رد بيتخزن غير لو res.ok === true: 404 و500 ما بيستبدلوش نسخة سليمة.
 * التشغيل: node sw.test.mjs   (من نفس المجلد اللي فيه sw.js)
 */
import fs from 'node:fs';
import vm from 'node:vm';

let pass = 0, fail = 0;
const failures = [];
function ok(cond, name, extra) {
  if (cond) pass += 1;
  else { fail += 1; failures.push(name + (extra ? ' — ' + extra : '')); }
}
function eq(a, b, name) { ok(a === b, name, `متوقع ${JSON.stringify(b)}، الناتج ${JSON.stringify(a)}`); }

const source = fs.readFileSync(new URL('./sw.js', import.meta.url), 'utf8');
/* اسم الكاش الحالي بيتقرأ من الملف نفسه، مش مكتوب هنا — عشان ما يبقاش نسخة قديمة في الاختبار */
const CACHE_NAME = (/const CACHE = PREFIX \+ "([^"]+)";/.exec(source) || [])[1];
const CURRENT = 'mei-' + CACHE_NAME;

/**
 * تشغيل الـworker في بيئة محاكاة.
 * @param {object} opts {keys, fetchStatus, cachedHit}
 */
function runWorker(opts) {
  const o = opts || {};
  const deleted = [];
  const added = [];
  const put = [];
  const handlers = {};
  const caches = {
    keys: async () => (o.keys || []).slice(),
    delete: async (k) => { deleted.push(k); return true; },
    open: async () => ({
      add: async (u) => { added.push(u); },
      put: async (req, res) => { put.push(String(req && req.url ? req.url : req)); },
      match: async () => null,
    }),
    match: async () => (o.cachedHit ? { cached: true, url: String(o.cachedHit) } : null),
  };
  const makeRes = (status) => ({
    ok: status >= 200 && status < 300,
    status,
    clone: () => ({ status, cloned: true }),
  });
  const self = {
    location: { search: '?page=https%3A%2F%2Fexample.test%2F' },
    registration: { scope: 'https://example.test/' },
    skipWaiting: () => {},
    clients: { claim: async () => {} },
    addEventListener: (type, fn) => { handlers[type] = fn; },
  };
  const sandbox = {
    self,
    caches,
    fetch: async () => makeRes(o.fetchStatus === undefined ? 200 : o.fetchStatus),
    URL,
    URLSearchParams,
    Promise,
    console,
  };
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox);
  return { handlers, deleted, added, put, makeRes };
}

function fireFetch(worker, request) {
  let responded = null;
  worker.handlers.fetch({ request, respondWith: (p) => { responded = p; } });
  return responded;
}

// ---------------------------------------------------------------- 1) حذف الكاش
ok(!!CACHE_NAME, 'اسم الكاش مقروء من sw.js', String(CACHE_NAME));
const w = runWorker({ keys: ['mei-v0.2.0', 'mei-v0.1.9', CURRENT, 'other-project-v3', 'workbox-precache'] });
let waited = null;
w.handlers.activate({ waitUntil: (p) => { waited = p; } });
await waited;
eq(w.deleted.sort().join(','), 'mei-v0.1.9,mei-v0.2.0', 'بيمسح كاشات mei- القديمة بس');
ok(w.deleted.indexOf('other-project-v3') < 0, 'كاش مشروع تاني على نفس النطاق ما اتمسحش');
ok(w.deleted.indexOf('workbox-precache') < 0, 'كاش مكتبة تانية ما اتمسحش');
ok(w.deleted.indexOf(CURRENT) < 0, 'الكاش الحالي ما اتمسحش');

const w2 = runWorker({ keys: [CURRENT, 'other-project-v3'] });
let waited2 = null;
w2.handlers.activate({ waitUntil: (p) => { waited2 = p; } });
await waited2;
eq(w2.deleted.length, 0, 'مفيش كاشات MEI قديمة ← مفيش حذف');
ok(w2.deleted.indexOf('other-project-v3') < 0, 'الكاش الغريب لسه ما اتمسحش في الحالة دي');

// ---------------------------------------------------------------- 2) التثبيت
const w3 = runWorker({ keys: [] });
let waited3 = null;
w3.handlers.install({ waitUntil: (p) => { waited3 = p; } });
await waited3;
ok(w3.added.length >= 6, 'التثبيت بيضيف الصفحة + الأيقونات', String(w3.added.length));
ok(w3.added[0].indexOf('example.test') >= 0, 'الصفحة نفسها بتتخزن');

// ---------------------------------------------------------------- 3) الصفحة: 200 يتخزن
const navReq = { method: 'GET', mode: 'navigate', url: 'https://example.test/' };
const wNavOk = runWorker({ keys: [], fetchStatus: 200 });
await fireFetch(wNavOk, navReq);
eq(wNavOk.put.length, 1, 'الصفحة برد 200 بتتخزن');

// ---------------------------------------------------------------- 4) الصفحة: 404 و500 ما يتخزنوش
const wNav404 = runWorker({ keys: [], fetchStatus: 404 });
await fireFetch(wNav404, navReq);
eq(wNav404.put.length, 0, 'الصفحة برد 404 ما بتتخزنش');
const wNav500 = runWorker({ keys: [], fetchStatus: 500 });
await fireFetch(wNav500, navReq);
eq(wNav500.put.length, 0, 'الصفحة برد 500 ما بتتخزنش');

// ---------------------------------------------------------------- 5) الموارد العامة
const assetReq = { method: 'GET', mode: 'cors', url: 'https://example.test/icon-192.png' };
const wAsOk = runWorker({ keys: [], fetchStatus: 200 });
await fireFetch(wAsOk, assetReq);
eq(wAsOk.put.length, 1, 'المورد برد 200 بيتخزن');
const wAs404 = runWorker({ keys: [], fetchStatus: 404 });
await fireFetch(wAs404, assetReq);
eq(wAs404.put.length, 0, 'المورد برد 404 ما بيتخزنش');
const wAs500 = runWorker({ keys: [], fetchStatus: 500 });
await fireFetch(wAs500, assetReq);
eq(wAs500.put.length, 0, 'المورد برد 500 ما بيتخزنش');

// ---------------------------------------------------------------- 6) نسخة متخزنة سليمة ما بتتبدلش
const wHit = runWorker({ keys: [], fetchStatus: 500, cachedHit: 'https://example.test/index.html' });
const hitRes = await fireFetch(wHit, navReq);
eq(wHit.put.length, 0, 'مع رد 500: مفيش كتابة على الكاش');
ok(hitRes && hitRes.cached === true, 'الكاش السليم بيرجع زي ما هو مع رد 500');
const wNav500NoCache = runWorker({ keys: [], fetchStatus: 500 });
const navNoCache = await fireFetch(wNav500NoCache, navReq);
eq(wNav500NoCache.put.length, 0, 'رد 500 بدون كاش: مفيش كتابة');
ok(navNoCache && navNoCache.status === 500, 'رد 500 بدون كاش: بيرجع الرد زي ما هو (مش بيمسك)');
const wHit2 = runWorker({ keys: [], fetchStatus: 404, cachedHit: 'https://example.test/icon-192.png' });
const hitRes2 = await fireFetch(wHit2, assetReq);
ok(hitRes2 && hitRes2.cached === true, 'المورد المتخزن بيرجع مع رد 404');
eq(wHit2.put.length, 0, 'مع رد 404: مفيش كتابة على الكاش');

// ---------------------------------------------------------------- 7) الموسوعة
const encyReq = { method: 'GET', mode: 'cors', url: 'https://example.test/encyclopedia.json' };
const wEncy500 = runWorker({ keys: [], fetchStatus: 500 });
await fireFetch(wEncy500, encyReq);
eq(wEncy500.put.length, 0, 'الموسوعة برد 500 ما بتتخزنش');
const wEncy200 = runWorker({ keys: [], fetchStatus: 200 });
await fireFetch(wEncy200, encyReq);
eq(wEncy200.put.length, 1, 'الموسوعة برد 200 بتتخزن');

// ---------------------------------------------------------------- 8) الشكل
ok(source.includes('const PREFIX = "mei-"'), 'البادئة mei- معرّفة في الكود');
ok(source.includes('k.indexOf(PREFIX) === 0'), 'فلترة الحذف على البادئة مش على كل الكاشات');
ok(source.includes('res.ok === true'), 'شرط التخزين مبني على res.ok');
ok(source.indexOf('cacheable(res)') > 0, 'الشرط مستخدم في مسارات التخزين');

const total = pass + fail;
console.log('');
console.log('=== MEI service worker tests ===');
console.log(`النجاح: ${pass} / ${total}`);
console.log(`الفشل: ${fail}`);
if (fail > 0) for (const f of failures) console.log('  ✗ ' + f);
console.log(fail === 0 ? 'النتيجة: كل التأكيدات نجحت ✓' : 'النتيجة: فيه تأكيدات فاشلة ✗');
process.exit(fail === 0 ? 0 : 1);
