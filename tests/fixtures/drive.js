// سيناريو تفاعلي: يُشغَّل بعد تحميل الصفحة ويكتب النتيجة في #report
window.addEventListener('load', () => setTimeout(async () => {
  const out = [];
  const ok = (name, cond) => out.push((cond ? 'PASS ' : 'FAIL ') + name);
  const errs = window.__errs || [];
  const logs = window.__log.join('|');
  ok('map created + layers', logs.includes('Map') && logs.includes('layer zones-fill') && logs.includes('layer roads-line') && logs.includes('layer sel-line'));
  ok('sources filled', logs.includes('setData zones 1') && logs.includes('setData roads 0') && logs.includes('setData roads-ref 8854') && logs.includes('setData hoods 35') && logs.includes('layer zones-casing'));
  {
    const zoneGeom = window.__map.sources.zones.data.features[0].geometry;
    const ref = window.__map.sources['roads-ref'].data.features;
    const inPoly = ([x, y]) => { let ins = false; for (const ring of (zoneGeom.type === 'Polygon' ? zoneGeom.coordinates : zoneGeom.coordinates.flat())) { for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins; } } return ins; };
    const mids = []; for (const f of ref) { const ls = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates; for (const l of ls) for (let i = 1; i < l.length; i++) mids.push([(l[i - 1][0] + l[i][0]) / 2, (l[i - 1][1] + l[i][1]) / 2]); }
    ok('reference roads clipped to NE zone', ref.length > 3000 && mids.length > 0 && mids.every(inPoly) && window.__log.includes('layer roads-ref-line'));
  }  ok('no pins/stickers: trucks are map symbols', document.querySelectorAll('.pin, .truck').length === 0 && logs.includes('layer trucks') && /image truck-1 \d+x\d+/.test(logs) && /image truck-2 \d+x\d+/.test(logs) && /image bin-green-open \d+x\d+/.test(logs) && /image bin-grey \d+x\d+/.test(logs));
  ok('truck routes drawn with start/end labels', logs.includes('setData truck-routes 14') && logs.includes('layer truck-routes-line') && document.querySelectorAll('.route-end.start').length === 14 && document.querySelectorAll('.route-end.end').length === 14 && [...document.querySelectorAll('.route-end.start')].every((e) => e.textContent === 'البداية') && [...document.querySelectorAll('.route-end.end')].every((e) => e.textContent === 'النهاية'));
  {
    const zg = window.__map.sources.zones.data.features[0].geometry;
    const inZ = ([x, y]) => { let ins = false; for (const ring of (zg.type === 'Polygon' ? zg.coordinates : zg.coordinates.flat())) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins; } return ins; };
    // داخل النطاق أو داخل أحد أحيائه الـ11 (حي كدي يقع معظمه خارج حد النطاق)
    const hoodsG = window.__map.sources['hood-list'].data.features.map((f) => f.geometry);
    const inPolyG = (g, [x, y]) => { let ins = false; for (const ring of (g.type === 'Polygon' ? g.coordinates : g.coordinates.flat())) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins; } return ins; };
    const inZH = (p) => inZ(p) || hoodsG.some((g) => inPolyG(g, p));
    const pos = () => (window.__map.sources.trucks.data?.features || []).map((f) => [...f.geometry.coordinates]);
    for (let k = 0; k < 25 && pos().length < 14; k++) await new Promise((r) => setTimeout(r, 400));
    const a = pos(); let b = a;
    for (let k = 0; k < 15 && b.every((p, i) => a[i] && p[0] === a[i][0] && p[1] === a[i][1]); k++) { await new Promise((r) => setTimeout(r, 400)); b = pos(); }
    window.__truckDiag = { la: a.length, lb: b.length, moved: b.filter((p, i) => a[i] && (p[0] !== a[i][0] || p[1] !== a[i][1])).length, out: b.filter((p) => !inZ(p)).length };
    ok('trucks move continuously inside the zone',a.length === 14 && b.length === 14 && b.some((p, i) => p[0] !== a[i][0] || p[1] !== a[i][1]) && b.every(inZH) && window.__map.sources.trucks.data.features.every((f) => typeof f.properties.bearing === 'number'));
    const bins = window.__map.sources.containers.data.features;
    ok('containers spread inside the zone', bins.length === 87 && bins.every((f) => inZH(f.geometry.coordinates)) && logs.includes('layer containers'));
    ok('hood separator lines always shown', window.__map.sources['hood-list'].data.features.length === 11 && logs.includes('layer hood-list-line'));
    const bar = document.querySelectorAll('#layer-bar .layer-btn');
    ok('layer bar: only routes, trucks, containers', [...bar].map((b) => b.dataset.layer).join() === 'routes,trucks,containers');
    ok('roads hidden by default', window.__log.filter((l) => l.startsWith('filter roads-ref-line')).every((l) => l.includes('__none__')) && window.__log.includes('vis roads-hood-line none') && !window.__log.includes('vis roads-hood-line visible'));
    document.querySelector('[data-layer="routes"]').click();
    ok('toggle routes hides lines and words', window.__log.includes('vis truck-routes-line none') && document.querySelectorAll('.route-end').length === 0);
    document.querySelector('[data-layer="routes"]').click();
    ok('routes back on', document.querySelectorAll('.route-end').length === 28);
    ok('every container belongs to a route', bins.every((f) => /^route-\d+$/.test(f.properties.route)) && new Set(bins.map((f) => f.properties.route)).size === 14);
    ok('layer bar: no pedestrian, trucks next to containers', !document.querySelector('[data-layer="pedestrian"]') && document.querySelector('[data-layer="trucks"]').nextElementSibling?.dataset.layer === 'containers');
    document.querySelector('[data-layer="trucks"]').click();
    ok('toggle trucks', window.__log.includes('vis trucks none'));
    document.querySelector('[data-layer="trucks"]').click();
    const bm = document.querySelector('#btn-basemap');
    ok('basemap button is a plain black icon that names the other map', !bm.querySelector('img') && !!bm.querySelector('svg') && bm.classList.contains('icon-only') && /خريطة/.test(bm.title));
  }  ok('no zone labels', document.querySelectorAll('.zone-label').length === 0);
  ok('my zone: single option', document.querySelectorAll('#panel [data-open^="zones:"]').length === 1 && /شمالي شرقي/.test(document.querySelector('#panel [data-open^="zones:"]').textContent));
  ok('hood labels hidden by default', document.querySelectorAll('.hood-label').length === 0);
  // انقر نطاقًا
  document.querySelector('[data-open^="zones:"]').click();
  ok('detail opens', !!document.querySelector('[data-act="back"]') && document.querySelector('.kv'));
  ok('fitBounds on zone', window.__log.some((l) => l.startsWith('fitBounds')));
  document.querySelector('[data-act="back"]').click();
  // تبويب العقود وفلتر
  document.querySelector('[data-tab="contracts"]').click();
  const z2c = JSON.parse(localStorage.getItem('nc:contracts')).filter((c) => c.zone_id === 'z2').map((c) => 'contracts:' + c.id);
  ok('contracts: only NE zone contracts', z2c.length >= 1 && [...document.querySelectorAll('#panel .list-item')].map((e) => e.dataset.open).join() === z2c.join());
  document.querySelector('[data-filter="contract:expired"]').click();
  ok('filter expired (none in NE)', document.querySelectorAll('#panel .list-item').length === 0 && !!document.querySelector('#panel .empty'));
  document.querySelector('[data-filter="contract:expired"]').click();
  document.querySelector('[data-open="contracts:c2"]').click();
  ok('contract detail shows the 11 NE hoods', /الأحياء المشمولة/.test(document.querySelector('#panel').textContent) && document.querySelectorAll('#panel [data-open^="neighborhoods:hood-"]').length === 11);
  // الأحياء + الطرق + الإحصائيات
  document.querySelector('[data-tab="neighborhoods"]').click();
  ok('hoods listed: only the 11', document.querySelectorAll('#panel .list-item').length === 11 && [...document.querySelectorAll('#panel .list-item .title')].every((e) => /^حي /.test(e.textContent)));
  const want11 = ['حي العزيزية', 'حي الجامعة', 'حي كدي', 'حي النسيم', 'حي الهجرة', 'حي العبدية', 'حي الصفراء', 'حي العوالي', 'حي السنابل', 'حي الحسينية', 'حي المرسلات'];
  ok('hoods: exact names', [...document.querySelectorAll('#panel .list-item .title')].map((e) => e.textContent).sort().join() === want11.slice().sort().join());
  {
    const nums = (s) => Number(String(s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٫]/g, '.').replace(/[^\d.]/g, ''));
    const subs = [...document.querySelectorAll('#panel .hood-sub')].map((e) => [...e.querySelectorAll('span')].map((s) => s.textContent));
    ok('hoods: each shows containers + road km', subs.length === 11 && subs.every(([a, b]) => /حاوية/.test(a) && /كم طرق/.test(b)) && subs.reduce((t, [a]) => t + nums(a), 0) >= 80 && subs.reduce((t, [a]) => t + nums(a), 0) <= 87 && subs.every(([, b]) => nums(b) > 0));
    const inPolyG = (g, [x, y]) => { let ins = false; for (const ring of (g.type === 'Polygon' ? g.coordinates : g.coordinates.flat())) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins; } return ins; };
    ok('hoods: every hood has containers and a truck route', subs.every(([a]) => nums(a) > 0) && window.__map.sources['hood-list'].data.features.every((h) => window.__map.sources['truck-routes'].data.features.some((r) => r.geometry.coordinates.some((p) => inPolyG(h.geometry, p)))));
    ok('hoods: zone header (NE only)', /شمالي شرقي/.test(document.querySelector('#panel .zone-head').textContent));
  }
  document.querySelector('[data-open="neighborhoods:hood-33"]').click();
  ok('hood select highlights its real boundary', window.__map.sources['hood-detail'].data.features.length === 1 && window.__map.sources['hood-detail'].data.features[0].geometry.type === 'MultiPolygon' && window.__map.sources['hood-list'].data.features.length === 11 && window.__log.some((l) => l.startsWith('fitBounds')) && /حي الصفراء/.test(document.querySelector('#panel').textContent));
  ok('hood detail: containers, road km, area tiles', document.querySelectorAll('#panel .hood-stats .stat').length === 4 && /حاوية داخل الحي/.test(document.querySelector('#panel').textContent) && /كم أطوال الطرق/.test(document.querySelector('#panel').textContent));
  document.querySelector('[data-act="back"]').click();
  // ---- الطرق والنقل: كل شيء مخفي حتى يُفعَّل من التبويب ----
  document.querySelector('[data-tab="transport"]').click();
  const P = () => document.querySelector('#panel');
  ok('transport: road kinds + stations toggles, all off', P().querySelectorAll('[data-road-kind]').length === 4 && P().querySelectorAll('[data-st-type]').length === 3 && [...P().querySelectorAll('.tr-toggle')].every((b) => b.getAttribute('aria-pressed') === 'false'));
  ok('transport: no station markers before enabling', document.querySelectorAll('.st-marker').length === 0);
  ok('transport: 8 NE stations listed', P().querySelectorAll('[data-open^="stations:"]').length === 8 && [...P().querySelectorAll('[data-open^="stations:"]')].every((e) => /^stations:ne-/.test(e.dataset.open)));
  P().querySelector('[data-road-kind="main"]').click();
  ok('transport: enabling main roads shows them', window.__log.includes('vis roads-ref-line visible') && P().querySelector('[data-road-kind="main"]').getAttribute('aria-pressed') === 'true' && window.__log.some((l) => l.startsWith('filter roads-ref-line') && l.includes('"main"')));
  P().querySelector('[data-road-kind="hoodRoads"]').click();
  ok('transport: roads inside hoods', (window.__map.sources['roads-hood'].data?.features.length || 0) > 100 && window.__log.includes('vis roads-hood-line visible'));
  P().querySelector('[data-road-kind="hoodRoads"]').click(); P().querySelector('[data-road-kind="main"]').click();
  P().querySelector('[data-st-type="transfer"]').click();
  ok('transport: transfer stations appear as markers', document.querySelectorAll('.st-marker').length === 3);
  P().querySelector('[data-st-type="depot"]').click(); P().querySelector('[data-st-type="bus"]').click();
  ok('transport: all station types = 8 markers', document.querySelectorAll('.st-marker').length === 8);
  P().querySelector('[data-st-type="transfer"]').click(); P().querySelector('[data-st-type="depot"]').click(); P().querySelector('[data-st-type="bus"]').click();
  ok('transport: markers hidden again', document.querySelectorAll('.st-marker').length === 0);
  ok('transport: named roads list', P().querySelectorAll('#road-list [data-road]').length === 25 && !!P().querySelector('[data-act="road-more"]'));
  const firstRoad = P().querySelector('#road-list [data-road]').dataset.road;
  const rq = P().querySelector('[data-road-q]'); rq.value = firstRoad; rq.dispatchEvent(new Event('input', { bubbles: true }));
  ok('transport: road search filters', [...P().querySelectorAll('#road-list [data-road]')].every((e) => e.dataset.road.includes(firstRoad)));
  P().querySelector('#road-list [data-road]').click();
  ok('transport: selecting a road draws it', (window.__map.sources.selected?.data?.features.length || 0) >= 1 && !!P().querySelector('[data-act="road-clear"]'));
  P().querySelector('[data-act="road-clear"]').click();
  ok('transport: road cleared', (window.__map.sources.selected?.data?.features.length || 0) === 0);
  const rq2 = P().querySelector('[data-road-q]'); rq2.value = ''; rq2.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('[data-tab="stats"]').click();
  ok('stats: NE only', document.querySelectorAll('.stat').length === 9 && /شمالي شرقي/.test(P().querySelector('.zone-head').textContent) && !/NaN|undefined|ليس/.test(P().textContent) && !/النطاق الأول|النطاق الثالث/.test(P().textContent));
  // بحث
  const q = document.querySelector('#q'); q.value = 'العزيزية'; q.dispatchEvent(new Event('input'));
  ok('search results', document.querySelectorAll('#results .list-item').length >= 1);
  document.querySelector('#results .list-item').click();
  ok('search opens detail', !!document.querySelector('[data-act="back"]'));
  // طبقات: إظهار الأحياء
  document.querySelector('#btn-layers').click();
  ok('layers menu: hood boundaries/names option removed', !document.querySelector('[data-vis="neighborhoods"]') && !document.querySelector('[data-vis="roads"]') && !!document.querySelector('[data-vis="stations"]'));
  ok('hood labels stay removed', document.querySelectorAll('.hood-label').length === 0);
  // حدد نقطة بالنقر على الخريطة (نحاكي معالج click)
  const map = window.__mapInstance;
  ok('basemap toggle', (document.querySelector('#btn-basemap').click(), window.__log.some((l) => l === 'vis streets visible')));
  // نقر على الخريطة داخل حي مركزي (قرب الحرم) وخارج كل النطاقات
  // نقطة داخل حي تجريبي في «النطاق الثاني (شمالي شرقي)» (اتجاه 15° على بعد 5.2 كم)
  // نقطة داخل حي العزيزية الحقيقي داخل حد النطاق (أول نقطة في المسار 1)
  const inPt = window.__map.sources['truck-routes'].data.features[0].geometry.coordinates[0];
  document.querySelector('[data-tab="where"]').click(); // تبويب «نطاقي»: النقر يحدد الموقع (لا يفتح تفاصيل الحي)
  window.__map.h.click({ lngLat: { lng: inPt[0], lat: inPt[1] }, originalEvent: { target: document.body } });
  const w1 = document.querySelector('#panel .where').textContent;
  ok('click resolves zone+hood', /النطاق الثاني/.test(w1) && /حي /.test(w1) && !/حي حي/.test(w1));
  ok('no demo hoods from outside the zone (الزاهر/الرصيفة/الشوقية/العتيبية)', !/الزاهر|الرصيفة|الشوقية|العتيبية/.test(w1) && JSON.parse(localStorage.getItem('nc:neighborhoods')).every((n) => !(n.zone_id === 'z2' && /^n\d+$/.test(n.id))) && !JSON.parse(localStorage.getItem('nc:neighborhoods')).some((n) => /الزاهر|الرصيفة|الشوقية|العتيبية/.test(n.name)));
  ok('inside my zone notice + coordinates', !!document.querySelector('#panel .notice.ok') && /\d+\.\d{5}, \d+\.\d{5}/.test(document.querySelector('#panel .where-pos').textContent));
  window.__map.h.click({ lngLat: { lng: 39.8262 + 0.0089, lat: 21.4225 + 0.0083 }, originalEvent: { target: document.body } });
  ok('click anywhere is located; outside my zone shows distance', /أنت خارج نطاقك/.test(document.querySelector('#panel').textContent) && /يبعد عنك [٠-٩\d]/.test(document.querySelector('#panel').textContent) && !!document.querySelector('#panel .where-pos') && !/العقد المسؤول/.test(document.querySelector('#panel').textContent));
  window.__map.h.click({ lngLat: { lng: inPt[0], lat: inPt[1] }, originalEvent: { target: document.body } });
  ok('contract shown for pick', /العقد المسؤول/.test(document.querySelector('#panel').textContent));
  ok('me marker', document.querySelectorAll('.me-dot').length === 1);
  window.__map.h.click({ lngLat: { lng: 40.6, lat: 22.2 }, originalEvent: { target: document.body } });
  ok('outside handled', /خارج النطاقات/.test(document.querySelector('#panel .where').textContent));
  // تصدير
  document.querySelector('#btn-export').click();
  ok('export modal', document.querySelectorAll('#modal-root [data-exp]').length === 6);
  // ---- الشفتات (ميزة مستقلة) ----
  const sl = (ms) => new Promise((r) => setTimeout(r, ms));
  const setV = (sel, v) => { const e = document.querySelector(sel); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); };
  const txt = () => document.querySelector('#shifts-root').textContent;
  document.querySelector('#modal-root [data-close]').click();
  const fab = document.querySelector('#btn-shifts');
  ok('shifts: own button, not in topbar/map tools/tabs', !!fab && !fab.closest('.topbar') && !fab.closest('.map-tools') && !fab.closest('#tabs') && !fab.closest('#sidebar'));
  // حساب مستقل لتوقيت الرياض (UTC+3) للمقارنة مع الواجهة
  const rNow = () => { const d = new Date(Date.now() + 3 * 3600e3); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
  const expectActive = (list, m) => list.filter(([, s, e]) => (s < e ? m >= s && m < e : m >= s || m < e)).map(([n]) => n);
  const SEED = [['Shift A', 300, 780], ['Shift B', 780, 1260], ['Shift C', 1260, 300]];
  ok('shifts: seeded into local DB on first use', JSON.parse(localStorage.getItem('nc:shifts')).length === 3);
  const exp0 = expectActive(SEED, rNow());
  ok('shifts: fab shows active status', fab.querySelector('[data-fab-sub]').textContent === (exp0.length ? exp0.join(' + ') : 'لا يوجد شفت نشط'));
  fab.click(); await sl(300);
  ok('shifts: 3 cards from DB', document.querySelectorAll('.shift-card').length === 3);
  ok('shifts: seed content', /Shift A/.test(txt()) && /Shift B/.test(txt()) && /Shift C/.test(txt()) && /05:00 AM/.test(txt()) && /01:00 PM/.test(txt()) && /09:00 PM/.test(txt()) && !/02:00 PM|10:00 PM|06:00 AM/.test(txt()));
  ok('shifts: C marked next-day', /اليوم التالي/.test(document.querySelector('[data-shift-id="shift-c"]').textContent) && !/اليوم التالي/.test(document.querySelector('[data-shift-id="shift-a"]').textContent));
  ok('shifts: every shift is 8 hours', [...document.querySelectorAll('.shift-card')].every((c) => /8 ساعات/.test(c.textContent)) && !/7 ساعات/.test(txt()));
  const activeNames = () => [...document.querySelectorAll('.shift-card.active h3')].map((h) => h.textContent.trim()).sort().join(',');
  ok('shifts: active highlighted = Riyadh time', activeNames() === exp0.slice().sort().join(','));
  ok('shifts: active/none banner', exp0.length ? !!document.querySelector('[data-live="remain"]') && !!document.querySelector('.shift-progress') : /لا يوجد شفت نشط حاليًا/.test(txt()));
  ok('shifts: next shift shown', /الشفت التالي/.test(txt()) && !!document.querySelector('[data-live="startsin"]'));
  ok('shifts: Riyadh clock', /Asia\/Riyadh/.test(txt()) && /^\d\d:\d\d:\d\d (AM|PM)$/.test(document.querySelector('[data-live="clock"]').textContent));
  const c1 = document.querySelector('[data-live="clock"]').textContent; await sl(1100);
  ok('shifts: clock ticks without refresh', document.querySelector('[data-live="clock"]').textContent !== c1);
  // إدارة: تعديل + تحقق + إضافة + حذف
  document.querySelector('[data-shift-edit]').click();
  ok('shifts: edit form', document.querySelectorAll('fieldset.shift-edit').length === 3);
  setV('#sn_0', 'Shift A1'); setV('#ss_0', '06:00'); setV('#se_0', '14:00');
  setV('#sn_1', 'shift a1'); // اسم مكرر
  document.querySelector('[data-shift-save]').click(); await sl(200);
  ok('shifts: duplicate name rejected', !document.querySelector('#shift-err').hidden && JSON.parse(localStorage.getItem('nc:shifts'))[0].name === 'Shift A');
  setV('#sn_1', 'Shift B'); setV('#ss_2', '09:00'); setV('#se_2', '09:00');
  document.querySelector('[data-shift-save]').click(); await sl(200);
  ok('shifts: equal times rejected', /متساويان/.test(document.querySelector('#shift-err').textContent));
  setV('#ss_2', '23:30'); setV('#se_2', '07:00');
  ok('shifts: live midnight hint', /يعبر منتصف الليل/.test(document.querySelector('[data-info="2"]').textContent));
  document.querySelector('[data-shift-add]').click();
  ok('shifts: add row', document.querySelectorAll('fieldset.shift-edit').length === 4 && document.activeElement?.id === 'sn_3');
  setV('#sn_3', 'Shift D'); setV('#ss_3', '13:00'); setV('#se_3', '14:00');
  ok('shifts: no delete button', !document.querySelector('[data-shift-del]') && !/حذف/.test(document.querySelector('#shift-form').textContent));
  document.querySelector('[data-shift-save]').click(); await sl(400);
  ok('shifts: saved + view updated', document.querySelectorAll('.shift-card').length === 4 && /Shift A1/.test(txt()) && /Shift B/.test(txt()) && /Shift D/.test(txt()) && /11:30 PM/.test(txt()) && /7 ساعات و30 دقيقة/.test(txt()));
  const db = JSON.parse(localStorage.getItem('nc:shifts'));
  ok('shifts: persisted in DB', db.length === 4 && db.map((s) => s.name).join() === 'Shift A1,Shift B,Shift C,Shift D' && db.find((s) => s.name === 'Shift C').start === '23:30');
  const exp1 = expectActive([['Shift A1', 360, 840], ['Shift B', 780, 1260], ['Shift C', 1410, 420], ['Shift D', 780, 840]], rNow());
  ok('shifts: active recomputed after edit', activeNames() === exp1.slice().sort().join(','));
  document.querySelector('#modal-root [data-close]').click(); await sl(50);
  fab.click(); await sl(300);
  ok('shifts: reopened reloads from DB', /Shift A1/.test(txt()) && /Shift D/.test(txt()) && document.querySelectorAll('.shift-card').length === 4);
  ok('shifts: other data untouched', JSON.parse(localStorage.getItem('nc:zones')).length === 7 && JSON.parse(localStorage.getItem('nc:stations')).length === 26);
  document.querySelector('#modal-root [data-close]').click();
  ok('shifts: timer stopped on close', !document.querySelector('#shifts-root'));
  // ---- الساعات الإضافية (الجمعة والسبت) ----
  const ot = document.querySelector('#btn-overtime');
  ok('overtime: own button right under shifts', !!ot && ot.parentElement === fab.parentElement && ot.previousElementSibling === fab);
  ok('fab stack order: equipment, waste, shifts, overtime, employees', [...fab.parentElement.children].map((b) => b.id).join() === 'btn-equipment,btn-waste,btn-shifts,btn-overtime,btn-employees');
  {
    const ys = [...fab.parentElement.children].map((b) => b.getBoundingClientRect());
    ok('fab stack: vertical, same width, no overlap', ys.every((r, i) => i === 0 || (r.top >= ys[i - 1].bottom && Math.abs(r.width - ys[0].width) < 1)));
  }
  ok('shift cards colored A red / B blue / C green', (fab.click(), await sl(300), [...document.querySelectorAll('.shift-card')].slice(0, 3).map((c) => c.style.getPropertyValue('--sc')).join()) === '#e5484d,#3b82f6,#22a06b');
  document.querySelector('#modal-root [data-close]').click(); await sl(50);
  ot.click(); await sl(400);
  ok('overtime: panel same layout', /الساعات الإضافية/.test(document.querySelector('#modal-root').textContent) && document.querySelectorAll('.shift-card').length === 3 && /Shift C/.test(txt()) && /8 ساعات/.test(txt()));
  ok('overtime: only Friday and Saturday', [...document.querySelectorAll('.day-chip')].map((e) => e.textContent).join() === 'الجمعة,السبت');
  ok('overtime: stored in its own DB table', JSON.parse(localStorage.getItem('nc:overtime')).length === 3 && JSON.parse(localStorage.getItem('nc:shifts')).length === 4);
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Riyadh', weekday: 'short' }).format(new Date()));
  const nm = rNow(), work = (d) => [5, 6].includes((d + 7) % 7);
  const otExp = SEED.filter(([, s, e]) => (s < e ? work(wd) && nm >= s && nm < e : (work(wd) && nm >= s) || (work(wd - 1) && nm < e))).map(([n]) => n).sort().join(',');
  ok('overtime: active only on work days (Riyadh)', activeNames() === otExp && (otExp ? true : /لا توجد ساعات إضافية اليوم|لا يوجد شفت نشط/.test(txt())));
  ok('overtime: next start names its day', /يبدأ (الجمعة|السبت)/.test(txt()) || otExp.split(',').length === 3);
  document.querySelector('#modal-root [data-close]').click(); await sl(50);
  // ---- الموظفين ----
  const emp = document.querySelector('#btn-employees');
  emp.click(); await sl(400);
  const m = () => document.querySelector('#modal-root');
  ok('employees: panel opens with 38 staff, all sections inactive', /الموظفين/.test(m().textContent) && m().querySelectorAll('.emp-toggle').length === 3 && [...m().querySelectorAll('.emp-toggle')].every((b) => b.getAttribute('aria-pressed') === 'false') && [...m().querySelectorAll('[data-sec-body]')].every((s) => s.hidden));
  m().querySelector('[data-sec="workers"]').click();
  const rows = [...m().querySelectorAll('[data-sec-body="workers"] tbody tr')];
  const colors = rows.map((r) => r.style.getPropertyValue('--g'));
  ok('employees: 30 cleaners, 10 per shift color', !m().querySelector('[data-sec-body="workers"]').hidden && rows.length === 30 && rows.every((r) => /عامل نظافة/.test(r.textContent)) && colors.filter((c) => c === '#e5484d').length === 10 && colors.filter((c) => c === '#3b82f6').length === 10 && colors.filter((c) => c === '#22a06b').length === 10);
  ok('employees: names unique, linked to shift names', new Set(rows.map((r) => r.children[2].textContent)).size === 30 && /Shift A1/.test(rows[0].textContent) && /Shift C/.test(rows[29].textContent));
  ok('employees: other sections still inactive', m().querySelector('[data-sec-body="supervisors"]').hidden && m().querySelector('[data-sec-body="monitors"]').hidden);
  m().querySelector('[data-sec="supervisors"]').click(); m().querySelector('[data-sec="monitors"]').click();
  const sup = [...m().querySelectorAll('[data-sec-body="supervisors"] tbody tr')];
  ok('employees: 3 supervisors, each 10 workers, group color', sup.length === 3 && sup.map((r) => r.style.getPropertyValue('--g')).join() === '#e5484d,#3b82f6,#22a06b' && rows.slice(0, 10).every((r) => r.children[5].textContent === sup[0].children[2].textContent));
  ok('employees: 5 monitors names', m().querySelectorAll('[data-sec-body="monitors"] li').length === 5);
  m().querySelector('[data-sec="workers"]').click();
  ok('employees: toggle back off', m().querySelector('[data-sec-body="workers"]').hidden);
  document.querySelector('#modal-root [data-close]').click(); await sl(50);
  // ---- النفايات ----
  document.querySelector('#btn-waste').click(); await sl(200);
  const sizeN = (k) => Number(m().querySelector(`[data-size="${k}"] .size-count`).firstChild.textContent.trim().replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  ok('waste: 3 size classes summing to 87 containers', m().querySelectorAll('.size-card').length === 3 && sizeN('large') + sizeN('medium') + sizeN('small') === 87 && /أكبر من 2.5 ياردة/.test(m().textContent) && /من 1.5 إلى 2.5 ياردة/.test(m().textContent) && /أقل من 1.5 ياردة/.test(m().textContent));
  ok('waste: map containers = 87 with size', window.__map.sources.containers.data.features.length === 87 && window.__map.sources.containers.data.features.every((f) => ['large', 'medium', 'small'].includes(f.properties.size) && f.properties.scale > 0));
  document.querySelector('#modal-root [data-close]').click(); await sl(50);
  // ---- المعدات ----
  document.querySelector('#btn-equipment').click(); await sl(200);
  const item = (n) => m().querySelector(`[data-item="${n}"] .eq-count`)?.textContent;
  const ar = (n) => Number(n).toLocaleString('ar-SA');
  ok('equipment: heavy, machines, light groups', [...m().querySelectorAll('.eq-group h3')].map((h) => h.textContent).join() === 'المعدات الثقيلة,الآلات,المعدات الخفيفة');
  ok('equipment: machines without containers, sweeper truck icon', !m().querySelector('[data-item="الحاويات"]') && item('جزازات العشب') === ar(60) && item('المكانس الكهربائية') === ar(33) && m().querySelectorAll('[data-group="machines"] .eq-item').length === 2);
  ok('equipment: fab icon is a screwdriver', document.querySelector('#btn-equipment .shifts-fab-icon svg').innerHTML.includes('m18.5 2.5 3 3'));
  ok('equipment: light counts', item('المكانس') === ar(270) && item('مقصات الأشجار') === ar(130) && item('المفكات') === ar(505));
  ok('equipment: heavy = trucks on map', item('ناقلات نفايات ضاغطة') === ar(14));
  document.querySelector('#modal-root [data-close]').click();
  // ---- العرض ثلاثي الأبعاد ----
  const b3 = document.querySelector('#btn-3d'), p3 = document.querySelector('#pop-3d'), M = window.__map;
  ok('3d: button right under layers', b3 && b3.previousElementSibling?.id === 'btn-layers' && b3.closest('.map-tools'));
  b3.click();
  ok('3d: panel opens, off by default, controls disabled', !p3.hidden && !p3.querySelector('[data-v3-master]').checked && p3.querySelector('[data-v3-range="pitch"]').disabled && !M.getLayer('buildings-3d'));
  const flip = (sel, v) => { const e = p3.querySelector(sel); e.checked = v; e.dispatchEvent(new Event('change', { bubbles: true })); };
  flip('[data-v3-master]', true);
  ok('3d: enabling adds terrain, buildings, hillshade, tilts camera', M.terrain?.source === 'terrain-dem' && !!M.getLayer('buildings-3d') && !!M.getLayer('hillshade') && M.getPitch() >= 60 && M.maxPitch === 85 && !!M.sky && b3.classList.contains('on') && window.__log.some((l) => l === 'layer3d buildings-3d fill-extrusion zones-fill'));
  ok('3d: sources are lazy (not loaded before enabling)', window.__log.indexOf('layer3d hillshade hillshade zones-fill') > window.__log.indexOf('setData containers 87'));
  p3.querySelector('[data-v3-preset="top"]').click();
  ok('3d: preset top view', M.getPitch() === 0 && p3.querySelector('[data-v3-preset="top"]').classList.contains('on'));
  const rg = (k, v) => { const e = p3.querySelector(`[data-v3-range="${k}"]`); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); };
  rg('pitch', 45); rg('bearing', 90);
  ok('3d: pitch & bearing sliders drive camera + labels', M.getPitch() === 45 && M.getBearing() === 90 && p3.querySelector('[data-v3-val="pitch"]').textContent === '45°' && p3.querySelector('[data-v3-val="bearing"]').textContent === '90°');
  p3.querySelector('[data-v3-rot="15"]').click();
  ok('3d: rotate button', M.getBearing() === 105);
  p3.querySelector('[data-v3-north]').click();
  ok('3d: reset north', M.getBearing() === 0);
  rg('exaggeration', 2.5);
  ok('3d: terrain exaggeration', M.terrain.exaggeration === 2.5);
  flip('[data-v3="buildings"]', false);
  ok('3d: buildings toggle', window.__log.includes('vis buildings-3d none'));
  flip('[data-v3="terrain"]', false);
  ok('3d: terrain toggle', M.terrain === null);
  flip('[data-v3="orbit"]', true);
  for (let k = 0; k < 20 && !(M.getBearing() > 0); k++) await sl(200);
  const ob = M.getBearing();
  ok('3d: orbit rotates camera', ob > 0);
  flip('[data-v3="orbit"]', false); await sl(200);
  ok('3d: orbit stops', M.getBearing() === ob);
  flip('[data-v3-master]', false);
  ok('3d: disabling flattens view', M.terrain === null && M.getPitch() === 0 && M.getBearing() === 0 && !b3.classList.contains('on') && window.__log.includes('vis hillshade none'));
  document.querySelector('#btn-layers').click();
  ok('3d: layers button closes 3d panel', p3.hidden);
  document.querySelector('#btn-layers').click();
  // ---- الثيم والأيقونات والشريط ----
  ok('theme: primary is mauve, not green', /^#6f52a3$|^#b39ddb$/i.test(getComputedStyle(document.documentElement).getPropertyValue('--c-primary').trim()));
  ok('tabs: each tab icon has its own color', new Set([...document.querySelectorAll('#tabs .tab')].map((t) => t.style.getPropertyValue('--tc'))).size === 5 && document.querySelectorAll('#tabs .tab-ic').length === 5);
  ok('map fabs: each its own color', new Set([...fab.parentElement.children].map((b) => getComputedStyle(b).getPropertyValue('--fc').trim())).size === 5);
  ok('map tools: each its own color', new Set(['#btn-locate', '#btn-basemap', '#btn-layers', '#btn-3d', '#btn-full'].map((s) => getComputedStyle(document.querySelector(s)).getPropertyValue('--tc').trim())).size === 5);
  {
    // ---- ملء الشاشة: النقر البرمجي يرفضه المتصفح عادةً، فيعمل البديل (الخريطة الموسّعة) ----
    const fb = document.querySelector('#btn-full'), root = document.documentElement;
    ok('fullscreen: button right under 3d', fb && fb.previousElementSibling?.id === 'btn-3d' && fb.querySelector('svg') && fb.title === 'ملء الشاشة');
    const sheet0 = document.querySelector('#sidebar').className;
    fb.click(); await sl(100);
    const entered = root.classList.contains('map-wide') || !!document.fullscreenElement;
    ok('fullscreen: button enters', entered && fb.classList.contains('on') && fb.title === 'الخروج من ملء الشاشة');
    fb.click(); await sl(300);
    ok('fullscreen: button exits and restores the list', !root.classList.contains('map-wide') && !document.fullscreenElement && !fb.classList.contains('on') && document.querySelector('#sidebar').className.trim() === sheet0.trim());
  }
  if (window.matchMedia('(max-width: 860px)').matches) {
    const hd = document.querySelector('#sheet-handle');
    ok('mobile: sheet handle shown, resizer hidden', getComputedStyle(hd).display !== 'none' && getComputedStyle(document.querySelector('#side-resizer')).display === 'none');
    hd.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    ok('mobile: sheet goes full', document.querySelector('#sidebar').classList.contains('full'));
    hd.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); hd.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    ok('mobile: sheet collapses to peek', document.querySelector('#sidebar').classList.contains('collapsed') && getComputedStyle(document.querySelector('#tabs')).display !== 'none');
    hd.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
  } else {
    const sb = document.querySelector('#sidebar'), rz = document.querySelector('#side-resizer');
    const w0 = sb.getBoundingClientRect().width;
    rz.dispatchEvent(new KeyboardEvent('keydown', { key: getComputedStyle(sb).direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight', bubbles: true }));
    const w1 = sb.getBoundingClientRect().width;
    ok('sidebar: resizable (keyboard) and saved', w1 > w0 && Number(localStorage.getItem('nc:ui:sidebarW')) === Math.round(w1));
    rz.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    ok('sidebar: double click resets width', Math.round(sb.getBoundingClientRect().width) === Math.round(w0) && !localStorage.getItem('nc:ui:sidebarW'));
  }
  const r = document.createElement('pre'); r.id = 'report'; r.textContent = out.join('\n') + '\nERRORS: ' + errs.join(' ; '); document.body.appendChild(r);
}, 600));
window.__errs = [];
window.addEventListener('error', (e) => window.__errs.push(e.message));
window.addEventListener('unhandledrejection', (e) => window.__errs.push('rej:' + (e.reason && e.reason.message)));
