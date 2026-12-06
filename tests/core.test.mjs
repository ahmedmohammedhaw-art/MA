import test from 'node:test';
import assert from 'node:assert/strict';
import { pointInPolygon, centroid, circlePolygon, haversine, geometryLengthM, validateGeometry, bbox, destination, clipLineToPolygon } from '../js/geo.js';
import { buildSeed, CENTER } from '../js/seed.js';
import { resolveLocation, computeStats, toGeoJSON, toCSV, searchAll } from '../js/analysis.js';
import { createLocalAdapter, createSupabaseAdapter, loadAll } from '../js/store.js';
import { ENTITIES, ENTITY_KEYS } from '../js/schema.js';

const memStorage = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

test('haversine: درجة عرض واحدة ≈ 111 كم', () => {
  const d = haversine([39, 21], [39, 22]);
  assert.ok(Math.abs(d - 111195) < 300, String(d));
});

test('destination و haversine متسقان', () => {
  const p = destination(CENTER, 73, 5000);
  assert.ok(Math.abs(haversine(CENTER, p) - 5000) < 5);
});

test('pointInPolygon: دائرة وثقب', () => {
  const c = circlePolygon(CENTER, 1000, 32);
  assert.ok(pointInPolygon(CENTER, c));
  assert.ok(!pointInPolygon(destination(CENTER, 10, 1500), c));
  const hole = { type: 'Polygon', coordinates: [c.coordinates[0], circlePolygon(CENTER, 300, 16).coordinates[0]] };
  assert.ok(!pointInPolygon(CENTER, hole));
  assert.ok(pointInPolygon(destination(CENTER, 0, 600), hole));
});

test('centroid لدائرة قريب من مركزها', () => {
  const c = centroid(circlePolygon(CENTER, 800, 40));
  assert.ok(haversine(c, CENTER) < 10);
});

test('validateGeometry', () => {
  assert.equal(validateGeometry({ type: 'Point', coordinates: [39.8, 21.4] }, ['Point']), null);
  assert.match(validateGeometry({ type: 'Point', coordinates: [21.4, 139.8] }, ['Point']), /خارج النطاق/);
  assert.match(validateGeometry({ type: 'LineString', coordinates: [[1, 1], [2, 2]] }, ['Point']), /المتوقع/);
  assert.ok(validateGeometry(null));
});

test('البيانات التجريبية: سلامة الروابط والهندسة', () => {
  const s = buildSeed();
  assert.equal(s.zones.length, 7);
  assert.equal(s.contracts.length, 7);
  const zoneIds = new Set(s.zones.map((z) => z.id));
  for (const key of ENTITY_KEYS) {
    const ids = s[key].map((r) => r.id);
    assert.equal(new Set(ids).size, ids.length, key + ' معرّفات مكررة');
    for (const row of s[key]) {
      for (const f of ENTITIES[key].fields) if (f.required) assert.ok(row[f.key] !== undefined && row[f.key] !== '', `${key}.${f.key}`);
      if (ENTITIES[key].geometry) assert.equal(validateGeometry(row.geometry, ENTITIES[key].geometry), null, key + ' ' + row.id);
      if (row.zone_id) assert.ok(zoneIds.has(row.zone_id), `${key} ${row.id} zone_id`);
    }
  }
});

// الأحياء الرسمية الـ11 (hood-*) حدودها حقيقية بينما حدود النطاقات التجريبية مولَّدة، فلا تتطابق جغرافيًا (قرار المستخدم)
const demoOnly = (s) => ({ ...s, neighborhoods: s.neighborhoods.filter((n) => !n.id.startsWith('hood-')) });

test('كل حي تجريبي يقع مركزه داخل نطاقه المسجّل', () => {
  const s = demoOnly(buildSeed());
  // z2 صار بحدوده الأصلية من الخريطة المرجعية، فأحياؤه التجريبية لم تعد تُقاس عليه
  for (const n of s.neighborhoods.filter((h) => h.zone_id !== 'z2')) {
    const zone = s.zones.find((z) => z.id === n.zone_id);
    assert.ok(pointInPolygon(centroid(n.geometry), zone.geometry), n.name);
  }
});

test('الأحياء الرسمية الـ11: الأسماء المطلوبة وحدود المصدر', async () => {
  const { CONFIG } = await import('../js/config.js');
  const s = buildSeed();
  const real = s.neighborhoods.filter((n) => n.id.startsWith('hood-'));
  assert.deepEqual(real.map((n) => n.name), CONFIG.HOOD_LIST);
  assert.equal(CONFIG.HOOD_LIST.length, 11);
  for (const n of real) {
    assert.equal(n.geometry.type, 'MultiPolygon', n.name);
    assert.equal(validateGeometry(n.geometry, ENTITIES.neighborhoods.geometry), null, n.name);
    assert.equal(n.zone_id, 'z2');
    assert.match(n.notes, /رمز الحي: \d+/);
    const c = centroid(n.geometry); // كلها شرق/جنوب شرق الحرم ضمن نطاق 25 كم
    assert.ok(c[0] > 39.83 && c[0] < 40.0 && c[1] > 21.27 && c[1] < 21.42, n.name + ' ' + c);
  }
  // لا تكرار في الأسماء ضمن قائمة الأحياء المعروضة
  assert.equal(new Set(real.map((n) => n.name)).size, 11);
});

test('resolveLocation: داخل حي، وخارج الأحياء، وخارج كل النطاقات', () => {
  const s = demoOnly(buildSeed());
  const n = s.neighborhoods[16]; // حي تجريبي في «جنوبي غربي» بعيدًا عن حدود «شمالي شرقي» الأصلية
  const r1 = resolveLocation(centroid(n.geometry), s);
  assert.equal(r1.neighborhood.id, n.id);
  assert.equal(r1.zone.id, n.zone_id);
  assert.ok(r1.contract);
  const r2 = resolveLocation(destination(CENTER, 120, 7000), s);
  assert.ok(r2.zone);
  assert.ok(r2.nearest);
  const r3 = resolveLocation(destination(CENTER, 300, 40000), s);
  assert.equal(r3.zone, null);
  assert.ok(r3.outside);
});

test('computeStats', () => {
  const s = buildSeed();
  const st = computeStats(s);
  assert.equal(st.zones, 7);
  assert.equal(st.activeContracts, 5);
  assert.equal(st.stations, s.stations.length);
  assert.ok(st.roadKm > 100);
  assert.equal(st.byZone.reduce((a, z) => a + z.neighborhoods, 0), s.neighborhoods.length);
  assert.equal(Object.values(st.stationsByType).reduce((a, b) => a + b, 0), s.stations.length);
  const ringKm = geometryLengthM(s.roads[0].geometry) / 1000;
  assert.ok(Math.abs(ringKm - 2 * Math.PI * 3.8) < 0.1);
});

test('toGeoJSON و toCSV و searchAll', () => {
  const s = buildSeed();
  const fc = toGeoJSON(s);
  assert.equal(fc.features.length, s.zones.length + s.neighborhoods.length + s.roads.length + s.stations.length);
  assert.ok(fc.features.every((f) => f.properties.layer && f.geometry));
  const csv = toCSV('contracts', s.contracts);
  assert.ok(csv.startsWith('﻿'));
  assert.equal(csv.split('\r\n').length, s.contracts.length + 1);
  const tricky = toCSV('roads', [{ id: 'x', name: 'طريق "أ", ب', type: 'main', notes: 'سطر\nثانٍ' }]);
  assert.ok(tricky.includes('"طريق ""أ"", ب"'));
  assert.ok(searchAll(s, 'العزيزية').length >= 1);
  assert.equal(searchAll(s, '   ').length, 0);
  assert.ok(bbox(s.zones.map((z) => z.geometry)));
});

test('المحوّل المحلي: تهيئة، حفظ، حذف، استيراد، إعادة ضبط', async () => {
  const a = createLocalAdapter(memStorage());
  const data = await loadAll(a);
  assert.equal(data.zones.length, 7);
  await a.upsert('zones', { ...data.zones[0], name: 'جديد' });
  assert.equal((await a.list('zones'))[0].name, 'جديد');
  await a.upsert('zones', { id: 'zx', name: 'إضافي', color: '#000', geometry: data.zones[0].geometry });
  assert.equal((await a.list('zones')).length, 8);
  await a.remove('zones', 'zx');
  assert.equal((await a.list('zones')).length, 7);
  await a.bulkUpsert('roads', [{ id: 'rr', name: 'ط', type: 'main', geometry: data.roads[0].geometry }]);
  assert.equal((await a.list('roads')).length, data.roads.length + 1);
  await a.resetToSeed();
  assert.equal((await a.list('zones'))[0].name, 'النطاق الأول (المركزي)');
});

test('محوّل Supabase: الطلبات والمصادقة (fetch وهمي)', async () => {
  const calls = [];
  const db = {};
  const fakeFetch = async (url, init = {}) => {
    calls.push({ url, method: init.method || 'GET', headers: init.headers, body: init.body });
    const json = (o, ok = true, status = 200) => ({ ok, status, json: async () => o, text: async () => JSON.stringify(o) });
    if (url.includes('/auth/v1/token?grant_type=password')) {
      const b = JSON.parse(init.body);
      if (b.password !== 'good') return json({ error_description: 'Invalid login credentials' }, false, 400);
      return json({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600, user: { email: b.email } });
    }
    if (url.includes('/rest/v1/nc_admins')) return json([{ user_id: 'u1' }]);
    if (url.includes('/rest/v1/nc_zones') && (init.method || 'GET') === 'GET') return json([{ id: 'z1', data: { name: 'ن', color: '#111' } }]);
    if (init.method === 'POST') { db.posted = JSON.parse(init.body); return json(null); }
    if (init.method === 'DELETE') return json(null);
    return json([]);
  };
  const storage = memStorage();
  const a = createSupabaseAdapter({ url: 'https://x.supabase.co/', key: 'ANON', fetchImpl: fakeFetch, storage });
  assert.deepEqual(await a.list('zones'), [{ id: 'z1', name: 'ن', color: '#111' }]);
  assert.equal(calls.at(-1).headers.Authorization, 'Bearer ANON'); // زائر
  assert.equal(await a.auth.isAdmin(), false);
  await assert.rejects(a.auth.signIn('a@b.c', 'bad'), /Invalid login/);
  await a.auth.signIn('a@b.c', 'good');
  assert.equal((await a.auth.session()).email, 'a@b.c');
  assert.equal(await a.auth.isAdmin(), true);
  await a.upsert('zones', { id: 'z9', name: 'ت', color: '#222' });
  assert.equal(calls.at(-1).headers.Authorization, 'Bearer AT'); // مسؤول
  assert.equal(db.posted[0].id, 'z9');
  assert.deepEqual(db.posted[0].data, { name: 'ت', color: '#222' });
  await a.remove('zones', 'z9');
  assert.ok(calls.at(-1).url.endsWith('nc_zones?id=eq.z9'));
  await a.auth.signOut();
  assert.equal(await a.auth.session(), null);
});

test('featuresToRows: استيراد GeoJSON وربط النطاق تلقائيًا', async () => {
  const { featuresToRows } = await import('../js/analysis.js');
  const s = buildSeed();
  const hoodPt = centroid(s.neighborhoods[10].geometry);
  const expectedZone = s.neighborhoods[10].zone_id;
  const fc = {
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', properties: { 'الاسم': 'محطة اختبار', type: 'bus' }, geometry: { type: 'Point', coordinates: hoodPt } },
      { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [0, 0] } },
      { type: 'Feature', properties: { name: 'خط' }, geometry: { type: 'LineString', coordinates: [[1, 1], [2, 2]] } },
    ],
  };
  const { rows, skipped } = featuresToRows('stations', fc, { zones: s.zones });
  assert.equal(rows.length, 2);
  assert.equal(skipped, 1);
  assert.equal(rows[0].name, 'محطة اختبار');
  assert.equal(rows[0].type, 'bus');
  assert.equal(rows[0].zone_id, expectedZone);
  assert.equal(rows[0].status, 'active');
  assert.equal(rows[1].zone_id, '');
  const z = featuresToRows('zones', s.zones[1].geometry, {});
  assert.equal(z.rows.length, 1);
  assert.match(z.rows[0].color, /^#/);
  assert.equal(featuresToRows('contracts', fc).rows.length, 0);
});

test('الشفتات: الأوقات والمدة وعبور منتصف الليل وحدود كل شفت', async () => {
  const S = await import('../js/shifts.js');
  const { SEED_SHIFTS } = await import('../js/seed.js');
  const SH = S.normalizeShifts(SEED_SHIFTS);
  assert.deepEqual(SH.map((s) => [s.name, S.formatTime12(s.start), S.formatTime12(s.end)]), [
    ['Shift A', '05:00 AM', '01:00 PM'], ['Shift B', '02:00 PM', '09:00 PM'], ['Shift C', '10:00 PM', '06:00 AM']]);
  assert.equal(S.formatTime12('00:00'), '12:00 AM');
  assert.equal(S.formatTime12('12:00'), '12:00 PM');
  assert.equal(S.formatTime12('bad'), '—');
  assert.deepEqual(SH.map((s) => S.durationMinutes(s.start, s.end)), [480, 420, 480]);
  assert.deepEqual(SH.map((s) => S.crossesMidnight(s.start, s.end)), [false, false, true]);
  assert.equal(S.formatDuration(480), '8 ساعات');
  assert.equal(S.formatDuration(90), 'ساعة واحدة و30 دقيقة');
  assert.equal(S.formatDuration(120), 'ساعتان');
  assert.equal(S.formatDuration(11 * 60), '11 ساعة');
  assert.equal(S.durationMinutes('08:00', '08:00'), null);
  // الحالة عند كل حد (البداية شاملة والنهاية غير شاملة)
  const sec = (hhmm, s = 0) => S.parseTime(hhmm) * 60 + s;
  const at = (hhmm, s) => { const st = S.shiftStatus(SH, sec(hhmm, s)); return { a: st.active.map((x) => x.shift.name.slice(-1)).sort().join('') || '-', n: st.next?.shift.name.slice(-1) || '-', st }; };
  const cases = {
    '04:59': ['C', 'A'], '05:00': ['AC', 'B'], '05:59': ['AC', 'B'], '06:00': ['A', 'B'], '12:59': ['A', 'B'],
    '13:00': ['-', 'B'], '13:59': ['-', 'B'], '14:00': ['B', 'C'], '20:59': ['B', 'C'], '21:00': ['-', 'C'],
    '21:59': ['-', 'C'], '22:00': ['C', 'A'], '23:59': ['C', 'A'], '00:00': ['C', 'A'], '03:00': ['C', 'A'],
  };
  for (const [t, [a, n]] of Object.entries(cases)) { const r = at(t); assert.equal(r.a, a, 'active @' + t); assert.equal(r.n, n, 'next @' + t); }
  // آخر ثانية في الشفت ثم أول ثانية بعده
  assert.equal(at('12:59', 59).a, 'A');
  assert.equal(at('20:59', 59).a, 'B');
  assert.equal(at('05:59', 59).a, 'AC');
  // المتبقي حتى النهاية — Shift C عبر منتصف الليل
  const rem = (t, name) => at(t).st.active.find((x) => x.shift.name === name).remainingSec;
  assert.equal(rem('22:00', 'Shift C'), 8 * 3600);
  assert.equal(rem('23:30', 'Shift C'), 6.5 * 3600);
  assert.equal(rem('00:00', 'Shift C'), 6 * 3600);
  assert.equal(rem('05:30', 'Shift C'), 30 * 60);
  assert.equal(S.shiftStatus(SH, sec('05:59', 59)).active.find((x) => x.shift.name === 'Shift C').remainingSec, 1);
  assert.equal(rem('05:00', 'Shift A'), 8 * 3600);
  assert.equal(rem('20:00', 'Shift B'), 3600);
  // الوقت حتى بداية الشفت التالي (يلتف لليوم التالي)
  assert.equal(at('13:00').st.next.startsInSec, 3600);
  assert.equal(at('21:00').st.next.startsInSec, 3600);
  assert.equal(at('23:00').st.next.startsInSec, 6 * 3600); // A يبدأ 05:00 غدًا
  assert.equal(S.formatCountdown(6 * 3600 + 61), '06:01:01');
  assert.equal(S.formatClock(13 * 3600 + 5 * 60 + 9), '01:05:09 PM');
  assert.equal(S.formatClock(0), '12:00:00 AM');
  // لا شفتات: لا نشط ولا تالي
  assert.deepEqual(S.shiftStatus([], 1000), { active: [], next: null });
});

test('الشفتات: توقيت الرياض مستقل عن منطقة الجهاز', async () => {
  const S = await import('../js/shifts.js');
  const { SEED_SHIFTS } = await import('../js/seed.js');
  const SH = S.normalizeShifts(SEED_SHIFTS);
  // Asia/Riyadh = UTC+3 طوال السنة
  assert.equal(S.riyadhSeconds(new Date('2026-12-06T02:00:00Z')), 5 * 3600);
  assert.equal(S.riyadhSeconds(new Date('2026-12-06T21:30:15Z')), 30 * 60 + 15); // 00:30:15 بعد منتصف الليل
  assert.equal(S.riyadhMinutes(new Date('2026-06-15T10:15:00Z')), 13 * 60 + 15); // الصيف: بلا توقيت صيفي
  const who = (iso) => S.shiftStatus(SH, S.riyadhSeconds(new Date(iso))).active.map((x) => x.shift.name).join('+') || '-';
  assert.equal(who('2026-12-06T18:59:59Z'), '-'); // 21:59:59 الرياض
  assert.equal(who('2026-12-06T19:00:00Z'), 'Shift C'); // 22:00 الرياض
  assert.equal(who('2026-12-06T23:00:00Z'), 'Shift C'); // 02:00 الرياض (اليوم التالي)
  assert.equal(who('2026-12-07T02:30:00Z'), 'Shift C+Shift A'); // 05:30 الرياض (تداخل التسليم؛ الأقرب انتهاءً أولًا)
  assert.equal(who('2026-12-07T03:00:00Z'), 'Shift A'); // 06:00 الرياض: C انتهى
  assert.equal(who('2026-12-07T10:30:00Z'), '-'); // 13:30 الرياض
  assert.equal(who('2026-12-07T11:00:00Z'), 'Shift B'); // 14:00 الرياض
  assert.match(S.riyadhDateLabel(new Date('2026-12-06T21:30:00Z')), /(^|\D)(7|٧)(\D|$)/); // بعد منتصف الليل في الرياض = 7 ديسمبر
});

test('الشفتات: التطبيع والتحقق والإضافة والحذف والحفظ الدائم', async () => {
  const S = await import('../js/shifts.js');
  const { SEED_SHIFTS } = await import('../js/seed.js');
  assert.deepEqual(S.normalizeShifts([]), []);
  assert.deepEqual(S.normalizeShifts(null), []);
  const n = S.normalizeShifts([{ id: 'x', name: ' الليلي ', start: '6:30', end: '14:00', order: 2 }, { id: 'bad', name: '', start: '25:00', end: '21:00' }, { id: 'y', name: 'Y', start: '01:00', end: '02:00', order: 1 }]);
  assert.deepEqual(n, [{ id: 'y', name: 'Y', start: '01:00', end: '02:00', order: 1 }, { id: 'x', name: 'الليلي', start: '06:30', end: '14:00', order: 2 }]);
  assert.equal(S.validateShifts(SEED_SHIFTS), null);
  const withV = (i, v) => SEED_SHIFTS.map((s, k) => (k === i ? { ...s, ...v } : s));
  assert.match(S.validateShifts(withV(0, { name: ' ' })), /مطلوب/);
  assert.match(S.validateShifts(withV(1, { name: 'shift a' })), /مكرر/);
  assert.match(S.validateShifts(withV(2, { start: '06:00' })), /متساويان/);
  assert.match(S.validateShifts(withV(2, { end: '' })), /غير صالحة/);
  // القاعدة المحلية: تُزرع مرة واحدة، والتعديل/الإضافة/الحذف يبقى بعد «إعادة التشغيل» (محوّل جديد على التخزين نفسه)
  const mem = memStorage();
  const a = createLocalAdapter(mem);
  assert.deepEqual((await a.list('shifts')).map((s) => s.id), ['shift-a', 'shift-b', 'shift-c']);
  await a.upsert('shifts', { id: 'shift-a', name: 'A2', start: '06:00', end: '14:00', order: 1 });
  await a.upsert('shifts', { id: 'shift-d', name: 'D', start: '13:00', end: '14:00', order: 4 });
  await a.remove('shifts', 'shift-b');
  const b = createLocalAdapter(mem);
  const after = S.normalizeShifts(await b.list('shifts'));
  assert.deepEqual(after.map((s) => s.name), ['A2', 'Shift C', 'D']);
  for (const s of after) await b.remove('shifts', s.id);
  assert.deepEqual(await createLocalAdapter(mem).list('shifts'), []); // الحذف الكامل لا يعيد الزرع
  assert.equal((await loadAll(b)).zones.length, 7); // بقية البيانات لم تتأثر
  await b.resetToSeed();
  assert.deepEqual(await b.list('shifts'), []); // «بيانات تجريبية» لا تمسّ الشفتات
  // تخزين قديم فيه شفتات محفوظة مسبقًا: لا يُستبدل
  const old = memStorage(); old.setItem('nc:shifts', JSON.stringify([{ id: 'shift-a', name: 'Old', start: '05:00', end: '13:00' }]));
  assert.equal((await createLocalAdapter(old).list('shifts'))[0].name, 'Old');
  // Supabase: كل العمليات على جدول nc_shifts
  const calls = [];
  const sb = createSupabaseAdapter({ url: 'https://x.supabase.co', key: 'K', storage: memStorage(), fetchImpl: async (url, init = {}) => { calls.push((init.method || 'GET') + ' ' + url); return { ok: true, status: 200, json: async () => [{ id: 'shift-a', data: { name: 'Q', start: '05:00', end: '13:00' } }], text: async () => '' }; } });
  assert.equal((await sb.list('shifts'))[0].name, 'Q');
  await sb.upsert('shifts', { id: 'shift-b', name: 'B', start: '14:00', end: '21:00' });
  await sb.remove('shifts', 'shift-b');
  assert.ok(calls.every((u) => u.includes('/rest/v1/nc_shifts')), calls.join());
  assert.deepEqual(calls.map((c) => c.split(' ')[0]), ['GET', 'POST', 'DELETE']);
});
test('قص الطرق هندسيًا بحدود النطاق (clipLineToPolygon)', () => {
  const sq = { type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]], [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]]] };
  // خط يعبر الحد: يُقص عند x=10 تمامًا
  const a = clipLineToPolygon({ type: 'LineString', coordinates: [[5, 2], [15, 2]] }, sq);
  assert.equal(a.type, 'LineString');
  assert.deepEqual(a.coordinates.map((c) => c.map((v) => +v.toFixed(9))), [[5, 2], [10, 2]]);
  // خط خارج تمامًا
  assert.equal(clipLineToPolygon({ type: 'LineString', coordinates: [[20, 20], [30, 30]] }, sq), null);
  // خط داخل تمامًا يبقى كما هو
  const inside = { type: 'LineString', coordinates: [[1, 1], [2, 2], [3, 1]] };
  assert.deepEqual(clipLineToPolygon(inside, sq).coordinates, inside.coordinates);
  // خط يعبر الثقب: يُقسم إلى جزأين
  const h = clipLineToPolygon({ type: 'LineString', coordinates: [[1, 5], [9, 5]] }, sq);
  assert.equal(h.type, 'MultiLineString');
  assert.equal(h.coordinates.length, 2);
  for (const part of h.coordinates) for (const [x] of part) assert.ok(x <= 4 + 1e-9 || x >= 6 - 1e-9);
});
test('حدود «شمالي شرقي» الأصلية من الخريطة المرجعية وتحتوي الأحياء الستة', async () => {
  const { NE_ZONE_GEOMETRY } = await import('../js/nezone.js');
  const s = buildSeed();
  const z2 = s.zones.find((z) => z.id === 'z2');
  assert.match(z2.name, /شمالي شرقي/);
  assert.deepEqual(z2.geometry, NE_ZONE_GEOMETRY);
  for (const name of ['حي العزيزية', 'حي المرسلات', 'حي الهجرة', 'حي السنابل', 'حي النسيم', 'حي العوالي']) {
    const h = s.neighborhoods.find((n) => n.name === name);
    assert.ok(pointInPolygon(centroid(h.geometry), z2.geometry), name);
  }
  // باقي النطاقات لم تتغير
  assert.equal(s.zones.length, 7);
  assert.equal(s.zones.find((z) => z.id === 'z3').geometry.type, 'Polygon');
});
test('الساعات الإضافية: الجمعة والسبت فقط، والشفت C يعبر إلى صباح اليوم التالي', async () => {
  const { dayShiftStatus, normalizeShifts, formatLongCountdown } = await import('../js/shifts.js');
  const { SEED_OVERTIME } = await import('../js/seed.js');
  const sh = normalizeShifts(SEED_OVERTIME);
  const H = 3600, FRI = 5, SAT = 6, SUN = 0, THU = 4;
  const names = (st) => st.active.map((a) => a.shift.name).sort().join();
  assert.equal(names(dayShiftStatus(sh, 6 * H, FRI, [5, 6])), 'Shift A');
  const thu = dayShiftStatus(sh, 23 * H, THU, [5, 6]);
  assert.equal(names(thu), '');
  assert.equal(thu.workDay, false);
  assert.equal(thu.next.shift.name, 'Shift A');
  assert.equal(thu.next.day, FRI);
  assert.equal(thu.next.startsInSec, 6 * H);
  assert.equal(names(dayShiftStatus(sh, 23 * H, SAT, [5, 6])), 'Shift C');
  assert.equal(names(dayShiftStatus(sh, 3 * H, SUN, [5, 6])), 'Shift C'); // شفت السبت ينتهي صباح الأحد
  assert.equal(names(dayShiftStatus(sh, 3 * H, SAT, [5, 6])), 'Shift C'); // شفت الجمعة ينتهي صباح السبت
  assert.equal(names(dayShiftStatus(sh, 3 * H, FRI, [5, 6])), ''); // شفت الخميس ليس إضافيًا
  const sun = dayShiftStatus(sh, 7 * H, SUN, [5, 6]);
  assert.equal(sun.next.day, FRI);
  assert.equal(sun.next.startsInSec, 5 * 86400 - 2 * H);
  assert.match(formatLongCountdown(sun.next.startsInSec), /^4 أيام و 22:00:00$/);
});