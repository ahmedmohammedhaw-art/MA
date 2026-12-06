// رسومات الخريطة الواقعية (منظر علوي): ناقلة نفايات وحاوية. تُرسم على canvas وتُضاف كصور لطبقات symbol،
// فتدور مع اتجاه الطريق وتكبر قليلًا مع التقريب (ليست ملصقات HTML).
// الألوان من لوحة واحدة متناسقة: PALETTE.

export const PALETTE = {
  zone: '#2bb39a', // حدود النطاق
  zoneFill: '#0f766e',
  hoodLine: '#f3f7f4', // الخطوط الفاصلة بين الأحياء
  hoodSelect: '#5eead4',
  roadMain: '#f2c14e',
  roadSecondary: '#8fd8c6',
  roadPedestrian: '#e8dcc0',
  roadOther: '#a8b9b4',
  roadHood: '#ffffff',
  route: '#ff8a5b', // مسارات الناقلات
  routeCasing: '#16302a',
  start: '#34d399',
  end: '#ff8a5b',
  truckBody: '#1f7a63',
  truckBodyDark: '#155846',
  truckCab: '#f5f7f6',
  container: '#2f6f5a',
  containerDark: '#1f4d3e',
};

const PR = 2; // دقة مضاعفة لشاشات retina

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w * PR; c.height = h * PR;
  const g = c.getContext('2d');
  g.scale(PR, PR);
  return { c, g };
}
const toImage = ({ c, g }) => {
  const d = g.getImageData(0, 0, c.width, c.height);
  return { width: c.width, height: c.height, data: new Uint8Array(d.data.buffer) };
};
function rr(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

// ناقلة نفايات ضاغطة من الأعلى، مقدّمتها للأعلى (الشمال) لتدور بزاوية اتجاه السير.
// variant 1: صندوق أخضر · variant 2: صندوق أبيض بشريط أخضر (كما في أساطيل البلديات)
export function drawTruck(variant = 1) {
  const W = 30, H = 66, P = canvas(W, H), g = P.g;
  const x0 = 6, w = 18, top = 4, len = 58;
  const body = variant === 2 ? ['#f1f4f2', '#d4dcd8', '#bcc7c2'] : ['#2a8a70', PALETTE.truckBody, PALETTE.truckBodyDark];
  // ظل أرضي ناعم
  g.save(); g.filter = 'blur(2px)'; g.fillStyle = 'rgba(0,0,0,.5)'; rr(g, x0 + 1.2, top + 2.5, w, len, 4); g.fill(); g.restore();
  // الإطارات (محور أمامي + محوران خلفيان) مع نقشة
  const tyre = (x, y) => { g.fillStyle = '#121514'; rr(g, x, y, 3.2, 7.5, 1.2); g.fill(); g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 0.4; for (let k = 1; k < 7; k += 1.5) { g.beginPath(); g.moveTo(x + 0.4, y + k); g.lineTo(x + 2.8, y + k); g.stroke(); } };
  for (const y of [top + 7, top + 37, top + 46]) { tyre(x0 - 2.2, y); tyre(x0 + w - 1, y); }
  // الشاسيه بين المقصورة والصندوق
  g.fillStyle = '#2b302e'; g.fillRect(x0 + 1, top + 15, w - 2, 4);
  // الصندوق الضاغط: تدرّج يوحي بالأسطوانة + أضلاع تقوية
  const bg = g.createLinearGradient(x0, 0, x0 + w, 0);
  bg.addColorStop(0, body[2]); bg.addColorStop(0.18, body[1]); bg.addColorStop(0.5, body[0]); bg.addColorStop(0.82, body[1]); bg.addColorStop(1, body[2]);
  g.fillStyle = bg; rr(g, x0, top + 18, w, 31, 3); g.fill();
  g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 0.7;
  for (let y = top + 22; y < top + 47; y += 3.6) { g.beginPath(); g.moveTo(x0 + 1.5, y); g.lineTo(x0 + w - 1.5, y); g.stroke(); }
  g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x0 + 3.2, top + 19, 1.2, 29); // لمعة
  if (variant === 2) { g.fillStyle = PALETTE.truckBody; g.fillRect(x0 + w / 2 - 2, top + 18.5, 4, 30); }
  g.fillStyle = 'rgba(0,0,0,.25)'; rr(g, x0 + 4, top + 21, w - 8, 6, 1.2); g.fill(); // فتحة التحميل العلوية
  // القلاب الخلفي (الحاوية الدوّارة) بشرائط تحذيرية
  g.fillStyle = '#26302c'; rr(g, x0 - 0.6, top + 49, w + 1.2, 9, 2.5); g.fill();
  g.save(); rr(g, x0, top + 55, w, 3, 1); g.clip();
  for (let x = x0 - 6; x < x0 + w + 6; x += 3) { g.fillStyle = '#f2c14e'; g.beginPath(); g.moveTo(x, top + 58); g.lineTo(x + 1.5, top + 58); g.lineTo(x + 4.5, top + 55); g.lineTo(x + 3, top + 55); g.fill(); }
  g.restore();
  g.fillStyle = '#ff4d4d'; g.fillRect(x0, top + 57.6, 2, 1); g.fillRect(x0 + w - 2, top + 57.6, 2, 1); // أضواء خلفية
  // المقصورة
  const cg = g.createLinearGradient(0, top, 0, top + 15);
  cg.addColorStop(0, '#ffffff'); cg.addColorStop(1, '#cfd8d4');
  g.fillStyle = cg; rr(g, x0, top, w, 15, 4.5); g.fill();
  const wg = g.createLinearGradient(0, top + 1.5, 0, top + 6.5);
  wg.addColorStop(0, '#3a5560'); wg.addColorStop(1, '#152126');
  g.fillStyle = wg; rr(g, x0 + 1.8, top + 1.6, w - 3.6, 4.6, 2); g.fill(); // الزجاج الأمامي
  g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.moveTo(x0 + 3.5, top + 5.6); g.lineTo(x0 + 6, top + 2.2); g.lineTo(x0 + 7.4, top + 2.2); g.lineTo(x0 + 4.9, top + 5.6); g.fill();
  g.fillStyle = '#1c2a2f'; g.fillRect(x0 + 0.6, top + 7, 1.2, 5); g.fillRect(x0 + w - 1.8, top + 7, 1.2, 5); // نوافذ جانبية
  g.strokeStyle = '#2b302e'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(x0, top + 6); g.lineTo(x0 - 2.6, top + 5); g.moveTo(x0 + w, top + 6); g.lineTo(x0 + w + 2.6, top + 5); g.stroke();
  g.fillStyle = '#1c2224'; rr(g, x0 - 3.6, top + 3.6, 1.6, 3, 0.6); g.fill(); rr(g, x0 + w + 2, top + 3.6, 1.6, 3, 0.6); g.fill(); // المرايا
  g.fillStyle = '#fff6c9'; g.fillRect(x0 + 1.2, top + 0.2, 3, 1); g.fillRect(x0 + w - 4.2, top + 0.2, 3, 1); // المصابيح الأمامية
  // الإنارة التحذيرية على السقف (برتقالي مضيء)
  g.save(); g.shadowColor = 'rgba(255,170,40,.9)'; g.shadowBlur = 3; g.fillStyle = '#ffb02e'; rr(g, x0 + w / 2 - 3, top + 10, 6, 1.8, 0.9); g.fill(); g.restore();
  g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 0.5; rr(g, x0, top, w, 15, 4.5); g.stroke(); rr(g, x0, top + 18, w, 31, 3); g.stroke();
  return toImage(P);
}

// حاوية نفايات معدنية بعجلات من الأعلى: غطاءان بلاستيكيان مضلّعان، مفصلات خلفية، وجيوب رفع جانبية.
// open = غطاءان مفتوحان للخلف ويظهر المحتوى (حين تفرغها الناقلة)
export function drawContainer(color = 'green', open = false) {
  const C = color === 'grey' ? { body: '#7e8984', dark: '#5b6560', lid: '#4f5955', lidHi: '#6b7671' } : { body: '#2f6f5a', dark: '#1f4d3e', lid: '#24584a', lidHi: '#337a64' };
  const W = 38, H = 30, P = canvas(W, H), g = P.g;
  const x = 6, y = open ? 9 : 6, w = 26, h = 16;
  g.save(); g.filter = 'blur(1.6px)'; g.fillStyle = 'rgba(0,0,0,.5)'; rr(g, x + 1, y + 2, w, h, 2.5); g.fill(); g.restore();
  g.fillStyle = '#141716'; for (const [cx, cy] of [[x - 1, y + 1], [x + w - 2, y + 1], [x - 1, y + h - 4], [x + w - 2, y + h - 4]]) { rr(g, cx, cy, 3, 3, 1); g.fill(); } // العجلات
  // الجسم المعدني بحواف مائلة
  g.fillStyle = C.dark; rr(g, x, y, w, h, 2.2); g.fill();
  const bg = g.createLinearGradient(0, y, 0, y + h); bg.addColorStop(0, C.body); bg.addColorStop(1, C.dark);
  g.fillStyle = bg; rr(g, x + 1, y + 1, w - 2, h - 2, 1.8); g.fill();
  g.fillStyle = '#b9c3bf'; g.fillRect(x - 1.2, y + h / 2 - 1.5, 1.6, 3); g.fillRect(x + w - 0.4, y + h / 2 - 1.5, 1.6, 3); // جيوب الرفع
  if (!open) {
    for (const lx of [x + 1.6, x + w / 2 + 0.4]) {
      const lg = g.createLinearGradient(0, y + 2, 0, y + h - 2); lg.addColorStop(0, C.lidHi); lg.addColorStop(1, C.lid);
      g.fillStyle = lg; rr(g, lx, y + 2.2, w / 2 - 2, h - 4.2, 1.4); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 0.5;
      for (let k = 1; k < 4; k++) { const yy = y + 2.2 + ((h - 4.2) / 4) * k; g.beginPath(); g.moveTo(lx + 1, yy); g.lineTo(lx + w / 2 - 3, yy); g.stroke(); }
      g.fillStyle = '#d6ddda'; rr(g, lx + 3, y + h - 3.8, w / 2 - 8, 1.1, 0.5); g.fill(); // مقبض
    }
  } else {
    g.fillStyle = '#1b1d1c'; rr(g, x + 2, y + 2, w - 4, h - 4, 1.2); g.fill(); // الداخل
    const bits = ['#c8b48a', '#e9e3d6', '#7aa0c4', '#b5694e', '#d9cf9a', '#8a9a8f'];
    for (let i = 0; i < 18; i++) { g.fillStyle = bits[i % bits.length]; const bx = x + 3 + ((i * 7.3) % (w - 7)), by = y + 3 + ((i * 4.1) % (h - 7)); rr(g, bx, by, 1.6 + (i % 3) * 0.6, 1.2 + (i % 2) * 0.8, 0.4); g.fill(); }
    g.fillStyle = C.lid; rr(g, x + 1, y - 7.5, w / 2 - 1.5, 7, 1.2); g.fill(); rr(g, x + w / 2 + 0.5, y - 7.5, w / 2 - 1.5, 7, 1.2); g.fill(); // غطاءان مقلوبان للخلف
    g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(x + 2, y - 6.6, w / 2 - 3.5, 0.8); g.fillRect(x + w / 2 + 1.5, y - 6.6, w / 2 - 3.5, 0.8);
  }
  g.fillStyle = '#1a2622'; g.fillRect(x + 1, y, w - 2, 1.4); // المفصلات
  g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 0.5; rr(g, x, y, w, h, 2.2); g.stroke();
  return toImage(P);
}
// مولّد عشوائي ثابت البذرة: تتوزّع الحاويات «عشوائيًا» لكن في الأماكن نفسها في كل مرة
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
