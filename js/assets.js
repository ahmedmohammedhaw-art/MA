// بيانات الموظفين والحاويات والمعدات — مصدر واحد للأرقام يُستخدم في الخريطة وفي النوافذ،
// حتى لا يظهر الرقم نفسه بقيمتين مختلفتين في مكانين.
import { TRUCK_ROUTES, CONTAINERS } from './truckroutes.js';
import { seededRandom } from './mapart.js';
import { REAL_HOODS } from './realhoods.js';
import { pointInPolygon } from './geo.js';

// ---------------- ألوان الشفتات ----------------
// بترتيب الشفتات: A أحمر، B أزرق، C أخضر (وما بعدها ألوان إضافية متناسقة)
export const SHIFT_COLORS = ['#e5484d', '#3b82f6', '#22a06b', '#a855f7', '#f59e0b', '#14b8a6'];
export const shiftColor = (index) => SHIFT_COLORS[index % SHIFT_COLORS.length];

// ---------------- الحاويات ----------------
// العدد الموحّد للحاويات في كل الموقع (الخريطة + النفايات + المعدات/الآلات).
// ورد الرقمان 87 و55 للمسمى نفسه، فاعتُمد 87.
export const CONTAINER_TOTAL = 87;

// فئات الأحجام (بالياردة المكعبة)
export const BIN_SIZES = [
  { key: 'large', label: 'كبيرة', range: 'أكبر من 2.5 ياردة', color: '#f2c14e', scale: 1.18 },
  { key: 'medium', label: 'متوسطة', range: 'من 1.5 إلى 2.5 ياردة', color: '#8fd8c6', scale: 1 },
  { key: 'small', label: 'صغيرة', range: 'أقل من 1.5 ياردة', color: '#a8b9b4', scale: 0.84 },
];
export function sizeClass(yards) {
  if (yards > 2.5) return 'large';
  if (yards >= 1.5) return 'medium';
  return 'small';
}
const YARD_OPTIONS = [1, 1.25, 1.5, 2, 2.5, 3, 4, 6];
const YARD_WEIGHTS = [10, 8, 10, 14, 8, 10, 6, 3];

// يختار 87 حاوية من الحاويات المولّدة على المسارات (حتمي)، مع إبقاء حاويتين على الأقل لكل مسار،
// ويعطي كل حاوية حجمًا ثابتًا بالياردة
function pickBins() {
  const rnd = seededRandom(87087);
  // الحاويات خارج الأحياء تُستبعد أولًا، ثم من الحي الأكثر حاويات، حتى تتوزع الحاويات على الأحياء بشكل متوازن
  const hoodOf = (c) => REAL_HOODS.findIndex((h) => pointInPolygon(c.coordinates, h.geometry));
  const items = CONTAINERS.map((c) => ({ c, h: hoodOf(c), k: rnd() }));
  const perRoute = {};
  const perHood = {};
  for (const it of items) { perRoute[it.c.route] = (perRoute[it.c.route] || 0) + 1; perHood[it.h] = (perHood[it.h] || 0) + 1; }
  const drop = new Set();
  let need = Math.max(0, CONTAINERS.length - CONTAINER_TOTAL);
  while (need > 0) {
    const cand = items.filter((it) => !drop.has(it.c.id) && perRoute[it.c.route] > 2);
    if (!cand.length) break;
    // الأولوية: خارج الأحياء، ثم الحي الأكثر حاويات، ثم عشوائي ثابت
    cand.sort((a, b) => (a.h === -1 ? 0 : 1) - (b.h === -1 ? 0 : 1) || perHood[b.h] - perHood[a.h] || a.k - b.k);
    const it = cand[0];
    drop.add(it.c.id); perRoute[it.c.route]--; perHood[it.h]--; need--;
  }
  const total = YARD_WEIGHTS.reduce((a, b) => a + b, 0);
  return CONTAINERS.filter((c) => !drop.has(c.id)).map((c) => {
    const r = seededRandom(5000 + Number(String(c.id).replace(/\D/g, '') || 0))() * total;
    let acc = 0, yards = YARD_OPTIONS[0];
    for (let i = 0; i < YARD_OPTIONS.length; i++) { acc += YARD_WEIGHTS[i]; if (r < acc) { yards = YARD_OPTIONS[i]; break; } }
    return { ...c, yards, size: sizeClass(yards) };
  });
}
export const BINS = pickBins();

// ---------------- المعدات ----------------
export const EQUIPMENT_GROUPS = [
  {
    key: 'heavy', title: 'المعدات الثقيلة', note: 'مرتبطة بالناقلات المتحركة على الخريطة', color: '#f2c14e', icon: 'truck',
    items: [{ name: 'ناقلات نفايات ضاغطة', count: TRUCK_ROUTES.length, icon: 'truck' }],
  },
  {
    key: 'machines', title: 'الآلات', note: 'آلات التشغيل والكنس', color: '#8fd8c6', icon: 'gear',
    items: [
      { name: 'جزازات العشب', count: 60, icon: 'mower' },
      { name: 'المكانس الكهربائية', count: 33, icon: 'sweeper' },
    ],
  },
  {
    key: 'light', title: 'المعدات الخفيفة', note: 'معدات صغيرة الحجم', color: '#ff8a5b', icon: 'wrench',
    items: [
      { name: 'المكانس', count: 270, icon: 'broom' },
      { name: 'مقصات الأشجار', count: 130, icon: 'scissors' },
      { name: 'المفكات', count: 505, icon: 'screwdriver' },
    ],
  },
];

// ---------------- الموظفون ----------------
export const WORKERS_PER_GROUP = 10;
export const WORKER_GROUPS = 3;
export const MONITORS_COUNT = 5;

const FIRST = ['محمد', 'أحمد', 'عبدالله', 'خالد', 'سعد', 'فهد', 'علي', 'عمر', 'يوسف', 'إبراهيم', 'حسن', 'ماجد', 'سلطان', 'ناصر', 'فيصل', 'تركي', 'بندر', 'سامي', 'وليد', 'عادل', 'منصور', 'هاني', 'طارق', 'رائد', 'زياد', 'مازن', 'نايف', 'بدر', 'حمزة', 'أنس', 'مراد', 'جمال', 'صالح', 'عثمان', 'ياسر', 'كمال', 'رامي', 'إسماعيل', 'نبيل', 'شادي'];
const FAMILY = ['الغامدي', 'الزهراني', 'الحربي', 'العتيبي', 'القرشي', 'الشهري', 'المالكي', 'السلمي', 'الثقفي', 'الهذلي', 'الجهني', 'البقمي', 'اللحياني', 'المطيري', 'القحطاني', 'الشريف', 'العمري', 'الأنصاري', 'الحازمي', 'البركاتي', 'الصبحي', 'الدوسري', 'الشمري', 'الرشيدي', 'السبيعي'];

// أسماء عشوائية ثابتة (لا تتغير بين الزيارات) وغير مكررة
function makeNames(n, seed) {
  const rnd = seededRandom(seed);
  const used = new Set();
  const out = [];
  while (out.length < n) {
    const name = FIRST[Math.floor(rnd() * FIRST.length)] + ' ' + FIRST[Math.floor(rnd() * FIRST.length)] + ' ' + FAMILY[Math.floor(rnd() * FAMILY.length)];
    const parts = name.split(' ');
    if (parts[0] === parts[1] || used.has(name)) continue;
    used.add(name);
    out.push(name);
  }
  return out;
}

// يبني القوى العاملة ويربطها بالشفتات بشكل غير مباشر: كل مجموعة (10 عمال + مشرفهم) تتبع شفتًا بترتيبه ولونه
export function buildWorkforce(shifts = []) {
  const names = makeNames(WORKER_GROUPS * WORKERS_PER_GROUP + WORKER_GROUPS + MONITORS_COUNT, 30303);
  const groups = Array.from({ length: WORKER_GROUPS }, (_, g) => {
    const shift = shifts[g] || null;
    return { index: g, shift, label: shift ? shift.name : 'غير مُسنَدة', color: shift ? shiftColor(g) : '#8a9894' };
  });
  let k = 0;
  const workers = [];
  for (const g of groups) for (let i = 0; i < WORKERS_PER_GROUP; i++) workers.push({ id: 'EMP-' + (1001 + workers.length), name: names[k++], title: 'عامل نظافة', group: g });
  const supervisors = groups.map((g, i) => ({ id: 'SUP-' + (201 + i), name: names[k++], title: 'مشرف', group: g, team: WORKERS_PER_GROUP }));
  const monitors = Array.from({ length: MONITORS_COUNT }, (_, i) => ({ id: 'MON-' + (301 + i), name: names[k++], title: 'مراقب' }));
  for (const w of workers) w.supervisor = supervisors[w.group.index];
  return { groups, workers, supervisors, monitors, total: workers.length + supervisors.length + monitors.length };
}
