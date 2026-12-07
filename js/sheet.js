// الشريط الجانبي:
// - الشاشات الكبيرة: اسحب حافته لتغيير عرضه (يُحفظ في المتصفح، ونقرتان تعيدان العرض الافتراضي، والأسهم من لوحة المفاتيح).
// - الجوال: لوحة سفلية لها ثلاث وضعيات (مصغّرة / نصف / كاملة) تُسحب من مقبضها لأعلى أو لأسفل وتستقر بحركة نابضة.
const MQ = window.matchMedia('(max-width: 860px)');
const KEY = 'nc:ui:sidebarW';
const LABELS = { peek: 'القائمة مصغّرة — اسحب لأعلى', half: 'القائمة بنصف الشاشة — اسحب لأعلى أو لأسفل', full: 'القائمة بكامل الشاشة — اسحب لأسفل' };
let notify = () => {};

const side = () => document.getElementById('sidebar');

// ارتفاعات الوضعيات (مطابقة لما في css/app.css)
function snaps() {
  const vh = window.innerHeight;
  const top = document.querySelector('.topbar')?.getBoundingClientRect().height || 60;
  return { peek: 156, half: Math.round(vh * 0.48), full: Math.round(vh - top - 56) };
}

export function sheetState() {
  const s = side();
  return s.classList.contains('collapsed') ? 'peek' : s.classList.contains('full') ? 'full' : 'half';
}

export function setSheet(state) {
  const s = side();
  s.classList.toggle('collapsed', state === 'peek');
  s.classList.toggle('full', state === 'full');
  s.dataset.sheet = state;
  document.getElementById('sheet-handle')?.setAttribute('aria-label', LABELS[state]);
  // الخريطة تتبع اللوحة طوال الحركة ثم تُضبط نهائيًا
  clearTimeout(setSheet.t);
  setSheet.t = setTimeout(notify, 460);
}

export function initSheet({ onResize = () => {} } = {}) {
  notify = onResize;
  const s = side();
  const main = s.parentElement;
  const rz = document.getElementById('side-resizer');
  const handle = document.getElementById('sheet-handle');

  // ---------- تغيير العرض (الشاشات الكبيرة) ----------
  const maxW = () => Math.min(760, Math.round(window.innerWidth * 0.62));
  const clampW = (w) => Math.round(Math.max(300, Math.min(w, maxW())));
  const applyW = (w) => { main.style.setProperty('--sidebar-w', `${clampW(w)}px`); rz.setAttribute('aria-valuenow', String(clampW(w))); };
  const saveW = () => { const v = parseInt(main.style.getPropertyValue('--sidebar-w'), 10); if (v) localStorage.setItem(KEY, String(v)); };
  const resetW = () => { main.style.removeProperty('--sidebar-w'); localStorage.removeItem(KEY); notify(); };
  const saved = Number(localStorage.getItem(KEY));
  if (saved) applyW(saved);
  rz.setAttribute('aria-valuemin', '300');
  rz.setAttribute('aria-valuemax', String(maxW()));
  const rtl = () => getComputedStyle(s).direction === 'rtl';
  rz.addEventListener('pointerdown', (e) => {
    if (MQ.matches || e.button > 0) return;
    e.preventDefault();
    try { rz.setPointerCapture(e.pointerId); } catch { /* مؤشر غير نشط */ }
    document.body.classList.add('side-resizing');
    let raf = 0;
    const move = (ev) => {
      const r = s.getBoundingClientRect();
      applyW(rtl() ? r.right - ev.clientX : ev.clientX - r.left);
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; notify(); });
    };
    const up = () => {
      rz.removeEventListener('pointermove', move);
      document.body.classList.remove('side-resizing');
      saveW(); notify();
    };
    rz.addEventListener('pointermove', move);
    rz.addEventListener('pointerup', up, { once: true });
    rz.addEventListener('pointercancel', up, { once: true });
  });
  rz.addEventListener('dblclick', resetW);
  rz.addEventListener('keydown', (e) => {
    const cur = s.getBoundingClientRect().width;
    const step = e.shiftKey ? 80 : 24;
    const grow = rtl() ? 'ArrowLeft' : 'ArrowRight';
    const shrink = rtl() ? 'ArrowRight' : 'ArrowLeft';
    if (e.key === grow) applyW(cur + step);
    else if (e.key === shrink) applyW(cur - step);
    else if (e.key === 'Home') return resetW();
    else return;
    e.preventDefault(); saveW(); notify();
  });
  window.addEventListener('resize', () => { const v = parseInt(main.style.getPropertyValue('--sidebar-w'), 10); if (v) applyW(v); });

  // ---------- اللوحة السفلية (الجوال) ----------
  setSheet(sheetState());
  let drag = null;
  handle.addEventListener('pointerdown', (e) => {
    if (!MQ.matches || e.button > 0) return;
    e.preventDefault();
    try { handle.setPointerCapture(e.pointerId); } catch { /* مؤشر غير نشط */ }
    const h0 = s.getBoundingClientRect().height;
    drag = { y0: e.clientY, h0, from: sheetState(), moved: false, samples: [[performance.now(), e.clientY]] };
    s.classList.add('dragging');
  });
  handle.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dy = drag.y0 - e.clientY;
    if (!drag.moved && Math.abs(dy) < 4) return;
    if (!drag.moved) { drag.moved = true; s.classList.remove('collapsed'); } // يظهر المحتوى أثناء السحب
    const { peek, full } = snaps();
    let h = drag.h0 + dy;
    // مقاومة مطاطية عند تجاوز الحدّين
    if (h > full) h = full + (h - full) * 0.25;
    if (h < peek) h = peek - (peek - h) * 0.25;
    s.style.height = `${Math.round(h)}px`;
    s.style.setProperty('--sheet-p', String(Math.max(0, Math.min(1, (h - peek) / (full - peek)))));
    drag.samples.push([performance.now(), e.clientY]);
    if (drag.samples.length > 6) drag.samples.shift();
  });
  const end = () => {
    if (!drag) return;
    const d = drag; drag = null;
    s.classList.remove('dragging');
    if (!d.moved) { // نقرة: انتقل للوضعية التالية
      setSheet({ peek: 'half', half: 'full', full: 'half' }[d.from]);
      return;
    }
    const h = s.getBoundingClientRect().height;
    const [t0, y0] = d.samples[0], [t1, y1] = d.samples[d.samples.length - 1];
    const v = (y0 - y1) / Math.max(1, t1 - t0); // px/ms، موجب = لأعلى
    const sn = snaps();
    const order = ['peek', 'half', 'full'];
    let target;
    if (Math.abs(v) > 0.45) {
      // سحبة سريعة: الوضعية التالية في اتجاه الحركة
      const above = order.filter((k) => sn[k] > h + 8), below = order.filter((k) => sn[k] < h - 8);
      target = v > 0 ? (above[0] || 'full') : (below[below.length - 1] || 'peek');
    } else {
      target = order.reduce((a, k) => (Math.abs(sn[k] - h) < Math.abs(sn[a] - h) ? k : a), 'half');
    }
    // ابدأ الحركة من الارتفاع الحالي ثم اترك CSS ينقلها للوضعية
    s.style.height = `${h}px`;
    void s.offsetHeight;
    s.style.height = '';
    s.style.removeProperty('--sheet-p');
    setSheet(target);
  };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
  handle.addEventListener('keydown', (e) => {
    const order = ['peek', 'half', 'full'];
    const i = order.indexOf(sheetState());
    if (e.key === 'ArrowUp') setSheet(order[Math.min(2, i + 1)]);
    else if (e.key === 'ArrowDown') setSheet(order[Math.max(0, i - 1)]);
    else if (e.key === 'Enter' || e.key === ' ') setSheet({ peek: 'half', half: 'full', full: 'half' }[order[i]]);
    else return;
    e.preventDefault();
  });
  MQ.addEventListener?.('change', () => { s.style.height = ''; notify(); });
}
