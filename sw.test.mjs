/**
 * اختبار service worker — بيتأكد إن التحديث بيمسح كاشات MEI بس.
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

function runWorker(existingKeys) {
  const deleted = [];
  const added = [];
  const handlers = {};
  const store = new Map();
  const caches = {
    keys: async () => existingKeys.slice(),
    delete: async (k) => { deleted.push(k); return true; },
    open: async (name) => ({
      add: async (u) => { added.push(u); },
      put: async () => {},
      match: async () => null,
    }),
    match: async () => null,
  };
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
    fetch: async () => ({ ok: true, clone: () => ({}) }),
    URL,
    URLSearchParams,
    Promise,
    console,
  };
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox);
  return { handlers, deleted, added, self };
}

// 1) التنشيط بيمسح كاشات MEI القديمة بس
const w = runWorker(['mei-v0.2.0', 'mei-v0.1.9', 'mei-v0.2.1', 'other-project-v3', 'workbox-precache']);
let waited = null;
w.handlers.activate({ waitUntil: (p) => { waited = p; } });
await waited;
eq(w.deleted.sort().join(','), 'mei-v0.1.9,mei-v0.2.0', 'بيمسح كاشات mei- القديمة بس');
ok(w.deleted.indexOf('other-project-v3') < 0, 'كاش مشروع تاني على نفس النطاق ما اتمسحش');
ok(w.deleted.indexOf('workbox-precache') < 0, 'كاش مكتبة تانية ما اتمسحش');
ok(w.deleted.indexOf('mei-v0.2.1') < 0, 'الكاش الحالي ما اتمسحش');

// 2) مفيش كاشات قديمة ← مفيش حذف
const w2 = runWorker(['mei-v0.2.1', 'other-project-v3']);
let waited2 = null;
w2.handlers.activate({ waitUntil: (p) => { waited2 = p; } });
await waited2;
eq(w2.deleted.length, 0, 'مفيش كاشات MEI قديمة ← مفيش حذف');
ok(w2.deleted.indexOf('other-project-v3') < 0, 'الكاش الغريب لسه ما اتمسحش في الحالة دي');

// 3) التثبيت بيخزن الصفحة والأيقونات في كاش MEI
const w3 = runWorker([]);
let waited3 = null;
w3.handlers.install({ waitUntil: (p) => { waited3 = p; } });
await waited3;
ok(w3.added.length >= 6, 'التثبيت بيضيف الصفحة + الأيقونات', String(w3.added.length));
ok(w3.added[0].indexOf('example.test') >= 0, 'الصفحة نفسها بتتخزن');

// 4) اسم الكاش بادئته mei-
const w4 = runWorker([]);
let waited4 = null;
w4.handlers.activate({ waitUntil: (p) => { waited4 = p; } });
await waited4;
ok(source.includes('const PREFIX = "mei-"'), 'البادئة mei- معرّفة في الكود');
ok(source.includes('k.indexOf(PREFIX) === 0'), 'فلترة الحذف على البادئة مش على كل الكاشات');

const total = pass + fail;
console.log('');
console.log('=== MEI service worker tests ===');
console.log(`النجاح: ${pass} / ${total}`);
console.log(`الفشل: ${fail}`);
if (fail > 0) for (const f of failures) console.log('  ✗ ' + f);
console.log(fail === 0 ? 'النتيجة: كل التأكيدات نجحت ✓' : 'النتيجة: فيه تأكيدات فاشلة ✗');
process.exit(fail === 0 ? 0 : 1);
