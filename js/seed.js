// بيانات تجريبية توضيحية فقط: الحدود والمواقع مولَّدة هندسيًا حول الحرم ولا تمثل الواقع.
// تُستبدل لاحقًا ببياناتك الحقيقية من لوحة الإدارة (استيراد GeoJSON) دون تغيير الكود.
import { destination, circlePolygon, sectorPolygon, ringLine } from './geo.js';
import { REAL_HOODS, REAL_HOODS_VERSION } from './realhoods.js';
import { NE_ZONE_GEOMETRY, NE_ZONE_VERSION } from './nezone.js';
import { NE_STATIONS, NE_STATIONS_VERSION } from './truckroutes.js';

// محطات «شمالي شرقي» (ترحيل، مستودع ومعدات، نقل عمال) داخل الحد الأصلي وعلى شبكة الطرق
export const SEED_NE_STATIONS_VERSION = NE_STATIONS_VERSION;
export const neStations = () => JSON.parse(JSON.stringify(NE_STATIONS));

// الأحياء الـ11 بحدودها الرسمية (js/realhoods.js) تُضاف إلى البيانات وتظهر وحدها في قائمة «الأحياء»
export const SEED_HOODS_VERSION = REAL_HOODS_VERSION;
export const realHoods = () => JSON.parse(JSON.stringify(REAL_HOODS));

// الحدود الأصلية لـ«النطاق الثاني (شمالي شرقي)» من الخريطة المرجعية
export const SEED_NE_ZONE_VERSION = NE_ZONE_VERSION;
export const neZone = () => ({
  description: 'الحدود الأصلية من الخريطة المرجعية (المنطقة الثانية - العزيزية).',
  geometry: JSON.parse(JSON.stringify(NE_ZONE_GEOMETRY)),
});

export const CENTER = [39.8262, 21.4225];

// الجدول الأولي للشفتات: يُزرع في قاعدة البيانات المحلية (الوضع التجريبي) مرة واحدة فقط عند أول استخدام.
// في Supabase تُزرع القيم نفسها من supabase/schema.sql. بعدها كل التعديلات تأتي من القاعدة.
export const SEED_SHIFTS = [
  { id: 'shift-a', name: 'Shift A', start: '05:00', end: '13:00', order: 1 },
  { id: 'shift-b', name: 'Shift B', start: '13:00', end: '21:00', order: 2 },
  { id: 'shift-c', name: 'Shift C', start: '21:00', end: '05:00', order: 3 },
];
// الساعات الإضافية (الجمعة والسبت): نفس الشفتات وأوقاتها، في جدول مستقل (nc_overtime)
export const SEED_OVERTIME = SEED_SHIFTS.map((s) => ({ ...s, id: s.id.replace('shift-', 'ot-') }));
const R_CENTRAL = 2500;
const R_OUTER = 14000;

const COLORS = ['#176950', '#2b6cb0', '#b7791f', '#9b2c2c', '#6b46c1', '#0f766e', '#c05621'];
const ORD = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع'];
const DIRS = ['شمالي شرقي', 'شرقي', 'جنوبي شرقي', 'جنوبي غربي', 'غربي', 'شمالي غربي'];
const NAMES = [
  'العزيزية', 'الشرائع', 'العوالي', 'النسيم', 'الزاهر', 'الرصيفة', 'الشوقية', 'العتيبية',
  'الهنداوية', 'كدي', 'الكعكية', 'جرول', 'الششة', 'الشهداء', 'النوارية', 'الحجون',
  'المسفلة', 'الجميزة', 'أم الجود', 'الراشدية', 'الخالدية', 'الفيصلية', 'الحمراء', 'الملاوي',
  'ريع بخش', 'العدل', 'الزايدي', 'جبل النور',
];

export function buildSeed() {
  const zones = [];
  const neighborhoods = [];
  const contracts = [];
  const roads = [];
  const stations = [];
  let nameIdx = 0;
  let nid = 1, sid = 1;

  zones.push({
    id: 'z1',
    name: 'النطاق الأول (المركزي)',
    color: COLORS[0],
    description: 'النطاق المركزي حول المسجد الحرام.',
    geometry: circlePolygon(CENTER, R_CENTRAL, 48),
  });
  for (let i = 0; i < 6; i++) {
    zones.push({
      id: 'z' + (i + 2),
      name: `النطاق ${ORD[i + 1]} (${DIRS[i]})`,
      color: COLORS[i + 1],
      description: 'نطاق تجريبي: الحدود توضيحية.',
      geometry: sectorPolygon(CENTER, R_CENTRAL, R_OUTER, i * 60, (i + 1) * 60),
    });
  }
  // «شمالي شرقي» يأخذ حدوده الأصلية من الخريطة المرجعية (js/nezone.js) بدل القطاع التوضيحي
  Object.assign(zones[1], neZone());

  const addHood = (zoneId, bearing, dist, radius) => {
    neighborhoods.push({
      id: 'n' + nid++,
      name: NAMES[nameIdx++ % NAMES.length],
      zone_id: zoneId,
      notes: '',
      geometry: circlePolygon(destination(CENTER, bearing, dist), radius, 24),
    });
  };
  for (const b of [0, 90, 180, 270]) addHood('z1', b + 45, 1300, 420);
  for (let i = 0; i < 6; i++) {
    const mid = i * 60 + 30;
    const zid = 'z' + (i + 2);
    // «شمالي شرقي»: أحياؤه الحقيقية الـ11 فقط (js/realhoods.js) — بلا أحياء توضيحية مثل الزاهر والرصيفة والشوقية والعتيبية
    if (zid === 'z2') { nid += 4; nameIdx += 4; continue; }
    addHood(zid, mid - 15, 5200, 1100);
    addHood(zid, mid + 15, 5200, 1100);
    addHood(zid, mid - 15, 9800, 1500);
    addHood(zid, mid + 15, 9800, 1500);
  }

  const addStation = (zoneId, type, bearing, dist) => {
    stations.push({
      id: 's' + sid++,
      name: `${{ transfer: 'محطة ترحيل', depot: 'مستودع', bus: 'محطة نقل' }[type]} ${sid - 1}`,
      type,
      zone_id: zoneId,
      status: sid % 7 === 0 ? 'maintenance' : 'active',
      notes: '',
      geometry: { type: 'Point', coordinates: destination(CENTER, bearing, dist) },
    });
  };
  addStation('z1', 'transfer', 180, 1600);
  addStation('z1', 'bus', 45, 1800);
  addStation('z1', 'bus', 225, 1800);
  for (let i = 0; i < 6; i++) {
    const mid = i * 60 + 30;
    const zid = 'z' + (i + 2);
    if (zid === 'z2') { sid += 3; continue; } // «شمالي شرقي»: محطاته الحقيقية داخل حدّه (أدناه)
    addStation(zid, 'bus', mid - 20, 6400);
    addStation(zid, 'transfer', mid, 8200);
    addStation(zid, 'depot', mid + 20, 11500);
  }

  stations.push(...neStations());

  const status = ['active', 'active', 'active', 'pending', 'active', 'expired', 'active'];
  zones.forEach((z, i) => {
    contracts.push({
      id: 'c' + (i + 1),
      name: `عقد نظافة ${z.name}`,
      zone_id: z.id,
      contractor: `المقاول ${ORD[i]}`,
      status: status[i],
      start_date: '2025-01-01',
      end_date: status[i] === 'expired' ? '2025-12-31' : '2028-12-31',
      workers: 120 + i * 45,
      vehicles: 14 + i * 5,
      notes: 'بيانات تجريبية.',
    });
  });

  ['الأول', 'الثاني', 'الثالث', 'الرابع'].forEach((o, i) => {
    roads.push({
      id: 'r' + (i + 1),
      name: `الطريق الدائري ${o}`,
      type: 'ring',
      notes: '',
      geometry: ringLine(CENTER, 3800 + i * 3000, 120),
    });
  });
  for (let i = 0; i < 6; i++) {
    roads.push({
      id: 'r' + (i + 5),
      name: `طريق رئيسي ${i + 1}`,
      type: 'main',
      notes: '',
      geometry: {
        type: 'LineString',
        coordinates: [destination(CENTER, i * 60 + 30, R_CENTRAL), destination(CENTER, i * 60 + 30, 8000), destination(CENTER, i * 60 + 30, R_OUTER)],
      },
    });
  }

  neighborhoods.push(...realHoods());

  return { zones, contracts, neighborhoods, roads, stations };
}
