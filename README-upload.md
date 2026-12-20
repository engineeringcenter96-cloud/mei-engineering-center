# رفع التطبيق (8 ملفات — ارفعهم كلهم في نفس المجلد)

- index.html — التطبيق كامل (ملف واحد، شغال أوفلاين)
- sw.js — Service Worker (بيخلي التطبيق يفتح من غير نت بعد أول زيارة)
- manifest.webmanifest — اسم التطبيق + اتجاه RTL + وضع standalone + الأيقونات
- icon-180.png / icon-192.png / icon-512.png — أيقونات التطبيق (شاشة الآيفون + أندرويد)
- logo-mark.png — الشعار (بيستخدم في السبلاش والهيدر والتقرير)
- logo-full.png — الشعار + الاسم (صفحة «حول التطبيق»)

كل المسارات نسبية (`./`)، فالمجلد بيشتغل زي ما هو على أي استضافة.

## GitHub Pages
1. اعمل repository جديد (Public) مثلاً `mei-app`.
2. ارفع الملفات التمانية في جذر الـrepo (Add file → Upload files).
3. Settings → Pages → Source: `Deploy from a branch` → Branch: `main` / root → Save.
4. بعد دقيقة الرابط: `https://<username>.github.io/mei-app/`

## Netlify Drop
1. افتح https://app.netlify.com/drop
2. اسحب مجلد `pkg` كله على الصفحة.
3. هيطلع رابط على طول زي `https://xxxx.netlify.app/`

## سيرفر المركز
ارفع الملفات في نفس المجلد، وتأكد إن السيرفر بيخدم:
- `.html` كـ `text/html`
- `.js` كـ `text/javascript`
- `.png` كـ `image/png`
- https (شرط تشغيل الـService Worker والـPWA على iPhone)

## بعد الرفع
- افتح الرابط من Safari على الآيفون → زر المشاركة → «إضافة إلى الشاشة الرئيسية».
- أي مشروع/تصميم بيتحفظ في ذاكرة الجهاز نفسه (localStorage)، مفيش سيرفر ولا بيانات بتطلع بره.
