// منطق الشفتات (نقي وقابل للاختبار، بدون واجهة وبدون جدول ثابت).
// الجدول نفسه يُقرأ من قاعدة البيانات (nc_shifts). القيم الأولية تُزرع في القاعدة فقط:
//   Supabase ← supabase/schema.sql   ·   الوضع التجريبي المحلي ← js/seed.js (SEED_SHIFTS)
// التوقيت المرجعي: Asia/Riyadh (UTC+3 بلا توقيت صيفي). الأوقات تُحفظ بصيغة 24 ساعة "HH:MM".
// الشفت الذي نهايته أصغر من بدايته يعبر منتصف الليل وينتهي في اليوم التالي (مثل Shift C 22:00 → 06:00).

export const SHIFT_TZ = 'Asia/Riyadh';
export const DAY_SEC = 86400;

// "05:30" → 330 ، وإلا null
export function parseTime(t) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(t ?? '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  return h > 23 || mi > 59 ? null : h * 60 + mi;
}

const pad = (n) => String(n).padStart(2, '0');

// دقائق → "HH:MM" (24 ساعة)
export const toHHMM = (mins) => `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`;

// "13:00" أو 780 → "01:00 PM"
export function formatTime12(t) {
  const mins = typeof t === 'number' ? t : parseTime(t);
  if (mins === null || mins === undefined) return '—';
  const h = Math.floor(mins / 60);
  return `${pad(h % 12 === 0 ? 12 : h % 12)}:${pad(mins % 60)} ${h >= 12 ? 'PM' : 'AM'}`;
}

// ثوانٍ من بداية اليوم → "01:05:09 PM"
export function formatClock(sec) {
  const s = ((Math.floor(sec) % DAY_SEC) + DAY_SEC) % DAY_SEC;
  const h = Math.floor(s / 3600);
  return `${pad(h % 12 === 0 ? 12 : h % 12)}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)} ${h >= 12 ? 'PM' : 'AM'}`;
}

// مدة بالثواني → "07:59:30" (عدّاد تنازلي)
export function formatCountdown(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

// مدة الشفت بالدقائق (تتعامل مع عبور منتصف الليل). null إذا كانت الأوقات غير صالحة أو متساوية
export function durationMinutes(start, end) {
  const s = parseTime(start);
  const e = parseTime(end);
  if (s === null || e === null || s === e) return null;
  return (e - s + 1440) % 1440;
}

export const crossesMidnight = (start, end) => {
  const s = parseTime(start);
  const e = parseTime(end);
  return s !== null && e !== null && e < s;
};

export function formatDuration(mins) {
  if (mins === null || mins === undefined) return '—';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const hours = h === 0 ? '' : h === 1 ? 'ساعة واحدة' : h === 2 ? 'ساعتان' : h <= 10 ? `${h} ساعات` : `${h} ساعة`;
  const minutes = m ? `${m} دقيقة` : '';
  return [hours, minutes].filter(Boolean).join(' و') || 'أقل من دقيقة';
}

// هل الشفت نشط عند الدقيقة nowMin من اليوم؟ البداية شاملة والنهاية غير شاملة
export function isShiftActive(nowMin, start, end) {
  const s = parseTime(start);
  const e = parseTime(end);
  if (s === null || e === null || s === e) return false;
  return s < e ? nowMin >= s && nowMin < e : nowMin >= s || nowMin < e;
}

// الثواني منذ منتصف الليل بتوقيت الرياض (مستقل عن منطقة جهاز المستخدم)
export function riyadhSeconds(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: SHIFT_TZ, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(date);
  const get = (type) => Number(parts.find((p) => p.type === type).value);
  return get('hour') * 3600 + get('minute') * 60 + get('second');
}

export const riyadhMinutes = (date = new Date()) => Math.floor(riyadhSeconds(date) / 60);

// تاريخ اليوم بتوقيت الرياض (للعرض)
export function riyadhDateLabel(date = new Date()) {
  return new Intl.DateTimeFormat('ar-SA-u-ca-gregory', { timeZone: SHIFT_TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}

// ينظّف صفوف قاعدة البيانات: يستبعد التالف، يوحّد الصيغة، ويرتّب حسب order ثم وقت البداية
export function normalizeShifts(rows) {
  const out = [];
  for (const r of rows || []) {
    if (!r || !r.id) continue;
    const s = parseTime(r.start);
    const e = parseTime(r.end);
    const name = typeof r.name === 'string' ? r.name.trim() : '';
    if (!name || s === null || e === null || s === e) continue;
    out.push({ id: String(r.id), name, start: toHHMM(s), end: toHHMM(e), order: Number.isFinite(Number(r.order)) ? Number(r.order) : 999 });
  }
  return out.sort((a, b) => a.order - b.order || parseTime(a.start) - parseTime(b.start));
}

// حالة الشفتات عند لحظة معيّنة (nowSec = ثوانٍ منذ منتصف الليل بتوقيت الرياض)
//  active: الشفتات النشطة مع الوقت المتبقي (قد يكون أكثر من شفت عند التداخل، مثل 05:00–06:00 بين C وA)
//  next:   أقرب شفت غير نشط سيبدأ، مع الوقت حتى بدايته (يلتف إلى اليوم التالي)
export function shiftStatus(shifts, nowSec) {
  const nowMin = Math.floor(nowSec / 60);
  const active = [];
  let next = null;
  for (const s of shifts) {
    const st = parseTime(s.start) * 60;
    const en = parseTime(s.end) * 60;
    if (isShiftActive(nowMin, s.start, s.end)) {
      active.push({ shift: s, remainingSec: ((en - nowSec) % DAY_SEC + DAY_SEC) % DAY_SEC || DAY_SEC });
    } else {
      const startsInSec = ((st - nowSec) % DAY_SEC + DAY_SEC) % DAY_SEC || DAY_SEC;
      if (!next || startsInSec < next.startsInSec) next = { shift: s, startsInSec };
    }
  }
  active.sort((a, b) => a.remainingSec - b.remainingSec);
  return { active, next };
}

// يوم الأسبوع بتوقيت الرياض: 0 = الأحد … 5 = الجمعة، 6 = السبت
export function riyadhWeekday(date = new Date()) {
  const w = new Intl.DateTimeFormat('en-US', { timeZone: SHIFT_TZ, weekday: 'short' }).format(date);
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(w);
}
export const DAY_NAMES = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

// حالة شفتات مقيّدة بأيام محددة (مثل الساعات الإضافية: الجمعة والسبت فقط).
// الشفت العابر لمنتصف الليل يُحسب ليوم بدايته (شفت السبت 22:00 → 06:00 ينتهي صباح الأحد).
//  active: النشطة الآن · next: أقرب بداية قادمة في يوم عمل (مع اسم يومها) · workDay: هل اليوم يوم عمل
export function dayShiftStatus(shifts, nowSec, weekday, days) {
  const inDays = (d) => days.includes(((d % 7) + 7) % 7);
  const active = [];
  let next = null;
  for (const s of shifts) {
    const st = parseTime(s.start) * 60;
    const en = parseTime(s.end) * 60;
    const over = en < st;
    let remainingSec = null;
    if (!over && inDays(weekday) && nowSec >= st && nowSec < en) remainingSec = en - nowSec;
    else if (over && inDays(weekday) && nowSec >= st) remainingSec = DAY_SEC - nowSec + en;
    else if (over && inDays(weekday - 1) && nowSec < en) remainingSec = en - nowSec;
    if (remainingSec !== null) { active.push({ shift: s, remainingSec }); continue; }
    for (let k = 0; k <= 7; k++) {
      if (!inDays(weekday + k)) continue;
      const startsInSec = k * DAY_SEC + st - nowSec;
      if (startsInSec <= 0) continue;
      if (!next || startsInSec < next.startsInSec) next = { shift: s, startsInSec, day: ((weekday + k) % 7) };
      break;
    }
  }
  active.sort((a, b) => a.remainingSec - b.remainingSec);
  return { active, next, workDay: inDays(weekday) };
}

// عدّاد تنازلي قد يتجاوز اليوم: "2 يوم و 05:10:00"
export function formatLongCountdown(sec) {
  const days = Math.floor(Math.max(0, sec) / DAY_SEC);
  const rest = formatCountdown(sec - days * DAY_SEC);
  return days ? `${days === 1 ? 'يوم' : days === 2 ? 'يومان' : days + ' أيام'} و ${rest}` : rest;
}

// يعيد نص الخطأ (عربي) أو null
export function validateShifts(list) {
  const seen = new Set();
  for (const s of list) {
    const name = String(s.name ?? '').trim();
    if (!name) return 'اسم الشفت مطلوب';
    if (name.length > 40) return `اسم «${name.slice(0, 12)}…» أطول من 40 حرفًا`;
    if (seen.has(name.toLowerCase())) return `الاسم «${name}» مكرر`;
    seen.add(name.toLowerCase());
    if (parseTime(s.start) === null || parseTime(s.end) === null) return `أوقات «${name}» غير صالحة`;
    if (parseTime(s.start) === parseTime(s.end)) return `وقت البداية والنهاية في «${name}» متساويان`;
  }
  return null;
}
