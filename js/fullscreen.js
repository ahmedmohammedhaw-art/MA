// زر ملء الشاشة: يعرض الموقع كله بملء الشاشة، والضغط مرة ثانية (أو Esc) يرجعه.
// آيفون لا يسمح للمواقع بملء الشاشة، فالبديل فيه: إخفاء الشريط العلوي وتصغير القائمة لتأخذ الخريطة أكبر مساحة.
import { icon } from './icons.js';
import { setSheet, sheetState } from './sheet.js';

export function initFullscreen({ button = '#btn-full', onResize = () => {} } = {}) {
  const btn = document.querySelector(button);
  if (!btn) return;
  const root = document.documentElement;
  const request = root.requestFullscreen || root.webkitRequestFullscreen;
  const exit = document.exitFullscreen || document.webkitExitFullscreen;
  const native = !!request && !!(document.fullscreenEnabled ?? document.webkitFullscreenEnabled);
  let wide = false; // وضع الخريطة الموسّعة البديل
  let sheetBefore = 'half';
  const isNative = () => !!(document.fullscreenElement || document.webkitFullscreenElement);

  function render() {
    const on = isNative() || wide;
    const label = on ? 'الخروج من ملء الشاشة' : 'ملء الشاشة';
    btn.innerHTML = icon(on ? 'minimize' : 'maximize');
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-label', label);
    btn.title = label;
  }
  function setWide(on) {
    if (on) sheetBefore = sheetState();
    wide = on;
    root.classList.toggle('map-wide', on);
    setSheet(on ? 'peek' : sheetBefore);
    render();
    onResize();
  }
  btn.addEventListener('click', async () => {
    if (wide) return setWide(false);
    if (!native) return setWide(true);
    if (isNative()) return exit.call(document);
    // بعض المتصفحات المدمجة داخل التطبيقات لا تقبل الطلب ولا ترفضه: ننتظر قليلًا ثم نستخدم البديل
    let answered = false;
    const fallback = () => { if (!answered && !isNative() && !wide) setWide(true); answered = true; };
    document.addEventListener('fullscreenchange', () => { answered = true; }, { once: true });
    setTimeout(fallback, 1000);
    try { await request.call(root); } catch { fallback(); }
  });
  for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => { if (isNative() && wide) setWide(false); render(); onResize(); });
  render();
}
