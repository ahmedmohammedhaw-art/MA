// سيناريو لوحة الإدارة (الوضع المحلي)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const setVal = (sel, v) => { const el = document.querySelector(sel); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
window.__errs = [];
window.addEventListener('error', (e) => window.__errs.push(e.message));
window.addEventListener('unhandledrejection', (e) => window.__errs.push('rej:' + (e.reason && e.reason.message)));
window.addEventListener('load', async () => {
  const out = [];
  const ok = (n, c) => out.push((c ? 'PASS ' : 'FAIL ') + n);
  try {
    await sleep(400);
    ok('tabs', document.querySelectorAll('.tab').length === 5);
    ok('zones table rows', document.querySelectorAll('tbody tr').length === 7);
    // إضافة محطة
    document.querySelector('[data-tab="stations"]').click();
    ok('stations rows', document.querySelectorAll('tbody tr').length === 26);
    document.querySelector('#a-add').click(); await sleep(50);
    setVal('#f_name', 'محطة جديدة'); setVal('#g_lat', '21.43'); setVal('#g_lng', '39.83');
    document.querySelector('#save').click(); await sleep(200);
    ok('station added', document.querySelectorAll('tbody tr').length === 27);
    // تحقق: إحداثيات خاطئة
    document.querySelector('#a-add').click(); await sleep(50);
    setVal('#f_name', 'خطأ'); setVal('#g_lat', '139'); setVal('#g_lng', '39');
    document.querySelector('#save').click(); await sleep(100);
    ok('invalid coords rejected', !document.querySelector('#form-err').hidden && document.querySelectorAll('tbody tr').length === 27);
    document.querySelector('[data-close]').click(); await sleep(50);
    // تعديل أول محطة
    document.querySelector('[data-edit]').click(); await sleep(50);
    setVal('#f_name', 'اسم معدّل'); document.querySelector('#save').click(); await sleep(200);
    ok('station edited', document.querySelector('tbody tr td').textContent === 'اسم معدّل');
    // حذف مع تأكيد
    document.querySelector('[data-del]').click(); await sleep(50);
    document.querySelector('[data-ok]').click(); await sleep(200);
    ok('station deleted', document.querySelectorAll('tbody tr').length === 26);
    // إضافة نطاق بهندسة JSON
    document.querySelector('[data-tab="zones"]').click();
    document.querySelector('#a-add').click(); await sleep(50);
    setVal('#f_name', 'نطاق اختبار');
    setVal('#g_json', JSON.stringify({ type: 'Polygon', coordinates: [[[39.7, 21.3], [39.71, 21.3], [39.71, 21.31], [39.7, 21.3]]] }));
    document.querySelector('#save').click(); await sleep(200);
    ok('zone added', document.querySelectorAll('tbody tr').length === 8);
    // حذف نطاق له عقد: يظهر تنبيه الارتباط
    document.querySelector('[data-del]').click(); await sleep(50);
    ok('dependents warning', /مرتبط به/.test(document.querySelector('.modal-body').textContent));
    document.querySelector('[data-close]').click(); await sleep(50);
    // نسخة احتياطية: لا أخطاء
    document.querySelector('#a-backup').click();
    // إعادة ضبط
    document.querySelector('#a-reset').click(); await sleep(50);
    document.querySelector('[data-ok]').click(); await sleep(300);
    ok('reset to seed', document.querySelectorAll('tbody tr').length === 7);
  } catch (e) { out.push('FAIL exception: ' + e.message); }
  const r = document.createElement('pre'); r.id = 'report'; r.textContent = out.join('\n') + '\nERRORS: ' + window.__errs.join(' ; ');
  document.body.appendChild(r);
});
