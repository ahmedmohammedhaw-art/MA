// مكتبة الأيقونات الموحدة. كل الأيقونات: شبكة 24×24، خط 2، أطراف مستديرة (على طريقة Lucide).
// لاستبدال أيقونة: عدّل محتواها هنا. لإضافة أيقونة: أضف سطرًا جديدًا (أو استدعِ registerIcon).
// يمكنك لصق محتوى أي أيقونة من lucide.dev (العناصر الداخلية لوسم svg) كما هي.
// أحجام موحدة: sm=16, md=20, lg=24

export const ICON_SIZES = { sm: 16, md: 20, lg: 24 };

const ICONS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  menu: '<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>',
  locate: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/><path d="M12 1v3"/><path d="M12 20v3"/><path d="M1 12h3"/><path d="M20 12h3"/>',
  download: '<path d="M12 15V3"/><path d="m7 10 5 5 5-5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>',
  upload: '<path d="M12 3v12"/><path d="m7 8 5-5 5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5z"/><path d="m3 13 9 5 9-5"/>',
  'file-text': '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6"/><path d="M9 17h6"/>',
  building: '<path d="M4 21V5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v16"/><path d="M14 10h5a1 1 0 0 1 1 1v10"/><path d="M2 21h20"/><path d="M8 8h2"/><path d="M8 12h2"/><path d="M8 16h2"/>',
  route: '<circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M8.5 19H17a3.5 3.5 0 0 0 0-7H7a3.5 3.5 0 0 1 0-7h8.5"/>',
  bus: '<rect x="4" y="3" width="16" height="14" rx="2"/><path d="M4 11h16"/><path d="M8 17v3"/><path d="M16 17v3"/><path d="M8 14h.01"/><path d="M16 14h.01"/>',
  truck: '<path d="M3 6h11v10H3z"/><path d="M14 9h4l3 3v4h-7"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
  warehouse: '<path d="M3 21V9l9-5 9 5v12"/><path d="M7 21v-8h10v8"/><path d="M7 17h10"/>',
  chart: '<path d="M3 3v18h18"/><path d="M8 17v-6"/><path d="M13 17V7"/><path d="M18 17v-9"/>',
  'map-pin': '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15 15 0 0 1 0 20a15 15 0 0 1 0-20z"/>',
  map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14"/><path d="M15 6v14"/>',
  pencil: '<path d="M17 3l4 4L7 21H3v-4z"/><path d="m15 5 4 4"/>',
  trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 15h10l1-15"/><path d="M10 11v6"/><path d="M14 11v6"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  'chevron-left': '<path d="m15 18-6-6 6-6"/>',
  'chevron-right': '<path d="m9 18 6-6-6-6"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  alert: '<path d="M12 3 2 21h20z"/><path d="M12 10v5"/><path d="M12 18h.01"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 11v6"/><path d="M12 7h.01"/>',
  filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  reset: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  'clock-plus': '<path d="M20.9 13.5A9 9 0 1 0 13 20.9"/><path d="M12 7v5l3 2"/><path d="M19 16v6"/><path d="M16 19h6"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
  // أيقونات أزرار طبقات الخريطة
  highway: '<path d="M5 21 9 3"/><path d="M19 21 15 3"/><path d="M12 5v2"/><path d="M12 11v2"/><path d="M12 17v3"/>',
  road: '<path d="M7 21 10 3"/><path d="M17 21 14 3"/>',
  walk: '<circle cx="13" cy="4" r="2"/><path d="m9 20 3-6 3 3v4"/><path d="m7 11 3-3 4 1 2 3"/><path d="m12 14-1-5"/>',
  'road-other': '<path d="M4 20 20 4"/><path d="M4 12h.01"/><path d="M12 20h.01"/><path d="M12 4h.01"/><path d="M20 12h.01"/>',
  'hood-roads': '<path d="M3 3h18v18H3z"/><path d="M3 12h18"/><path d="M12 3v18"/>',
  bin: '<path d="M4 8h16l-1.5 12a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1z"/><path d="M3 8l1-3h16l1 3"/><path d="M9 12v5"/><path d="M15 12v5"/>',
  // الموظفون والمعدات
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/>',
  'user-star': '<circle cx="10" cy="8" r="4"/><path d="M3 21a7 7 0 0 1 11-5.7"/><path d="m18 14 1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4z"/>',
  tools: '<path d="M14.7 6.3a4 4 0 0 0 5 5L21 12.6l-8.4 8.4a2.1 2.1 0 0 1-3-3L18 9.6"/><path d="m3 3 6 6"/><path d="m2 7 5-5"/><path d="M7 7 4 10"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3"/><path d="M12 19v3"/><path d="m4.9 4.9 2.1 2.1"/><path d="m17 17 2.1 2.1"/><path d="M2 12h3"/><path d="M19 12h3"/><path d="m4.9 19.1 2.1-2.1"/><path d="m17 7 2.1-2.1"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0 5 5L11 20a2.1 2.1 0 0 1-3-3z"/><path d="M14.7 6.3 17 4"/>',
  mower: '<path d="M3 15h13l2-5"/><path d="m18 10 3-6"/><rect x="3" y="11" width="12" height="4" rx="1"/><circle cx="6" cy="18" r="2"/><circle cx="14" cy="18" r="2"/>',
  vacuum: '<path d="M6 3h4l3 10"/><rect x="9" y="13" width="11" height="6" rx="3"/><circle cx="12" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/>',
  // شاحنة كنس الشوارع (المكنسة الكهربائية): صندوق وكابينة وفرشاة دوّارة أمامية
  sweeper: '<path d="M2 15V7h10v8"/><path d="M12 10h4l3 3v2h-7"/><circle cx="6" cy="17" r="2"/><circle cx="15" cy="17" r="2"/><path d="M19 15h2"/><circle cx="20.5" cy="19" r="2"/><path d="M18.5 21.5 20.5 19l2 2.5"/>',
  // ملء الشاشة
  maximize: '<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>',
  minimize: '<path d="M8 3v3a2 2 0 0 1-2 2H3"/><path d="M21 8h-3a2 2 0 0 1-2-2V3"/><path d="M3 16h3a2 2 0 0 1 2 2v3"/><path d="M16 21v-3a2 2 0 0 1 2-2h3"/>',
  // الوضع ثلاثي الأبعاد
  cube: '<path d="m12 2 9 5v10l-9 5-9-5V7z"/><path d="m3 7 9 5 9-5"/><path d="M12 12v10"/>',
  mountain: '<path d="m3 20 6-11 4 7 2-3 6 7z"/><path d="m7.5 12 1.5 1.5 1.5-1.5"/>',
  'rotate-ccw': '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>',
  'rotate-cw': '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  orbit: '<circle cx="12" cy="12" r="2.5"/><ellipse cx="12" cy="12" rx="10" ry="4.5"/><path d="M19 6.5 21 8l-2.3.8"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.9 4.9 1.4 1.4"/><path d="m17.7 17.7 1.4 1.4"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m4.9 19.1 1.4-1.4"/><path d="m17.7 6.3 1.4-1.4"/>',
  broom: '<path d="M20 3 11 12"/><path d="m11 12-6 1-2 8 8-2 1-6z"/><path d="m6 18 3-3"/>',
  scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.1 8.1 20 20"/><path d="M8.1 15.9 20 4"/>',
  screwdriver: '<path d="m13.5 10.5 6-6"/><path d="m18.5 2.5 3 3"/><path d="m9.5 10 4.5 4.5"/><path d="M10.8 11.3 4 18.1a2 2 0 0 0 2.9 2.9l6.8-6.8"/><path d="m6.5 15.6 1.9 1.9"/>',
};

export function registerIcon(name, inner) { ICONS[name] = inner; }
export function hasIcon(name) { return name in ICONS; }
export function iconNames() { return Object.keys(ICONS); }

export function icon(name, size = 'md', extraClass = '') {
  const px = typeof size === 'number' ? size : ICON_SIZES[size] || ICON_SIZES.md;
  const inner = ICONS[name] || ICONS.info;
  return `<svg class="icon ${extraClass}" width="${px}" height="${px}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}

// يستبدل <i data-icon="name" data-size="sm"></i> بأيقونة SVG
export function hydrateIcons(root = document) {
  root.querySelectorAll('i[data-icon]').forEach((el) => {
    el.outerHTML = icon(el.dataset.icon, el.dataset.size || 'md', el.className);
  });
}
