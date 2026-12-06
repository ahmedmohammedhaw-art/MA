// ميزة الشفتات: زر عائم مستقل + نافذة إدارة. لا تعتمد على الخريطة أو الطبقات أو بيانات النطاقات.
// الجدول يُقرأ دائمًا من قاعدة البيانات عبر store (جدول nc_shifts)، والتعديل للمدراء فقط
// (في Supabase تفرضه سياسات RLS في القاعدة نفسها، وليس الواجهة وحدها).
import { normalizeShifts, validateShifts, shiftStatus, dayShiftStatus, riyadhWeekday, DAY_NAMES, formatLongCountdown, riyadhSeconds, riyadhDateLabel, formatTime12, formatClock, formatCountdown, formatDuration, durationMinutes, crossesMidnight, parseTime } from './shifts.js';
import { newId } from './store.js';
import { shiftColor } from './assets.js';
import { icon } from './icons.js';
import { $, esc, toast, openModal, confirmDialog } from './ui.js';

const REFRESH_MS = 10 * 60 * 1000; // إعادة القراءة من القاعدة في الخلفية (لالتقاط تعديلات مدير آخر)
// رابط لوحة الإدارة كما هو في الشريط العلوي (admin.html أو #admin في النسخة المجمّعة)
const adminHref = () => document.querySelector('.topbar a[aria-label="لوحة الإدارة"]')?.getAttribute('href') || 'admin.html';

// تُستخدم للشفتات اليومية، وللساعات الإضافية (days = أيام العمل فقط، مثل [5, 6] للجمعة والسبت) بالشكل نفسه
export function initShiftsPanel(store, { now = () => new Date(), fab: fabSel = '#btn-shifts', entity = 'shifts', title = 'الشفتات', days = null } = {}) {
  const fab = $(fabSel);
  const daysLabel = days ? days.map((d) => DAY_NAMES[d]).join(' و') : '';
  const statusOf = (nowSec) => (days ? dayShiftStatus(shifts, nowSec, riyadhWeekday(now()), days) : shiftStatus(shifts, nowSec));
  const countdown = days ? formatLongCountdown : formatCountdown;
  if (!fab) return;
  let shifts = null; // null = لم تُحمَّل بعد
  let loadError = '';

  async function load() {
    try {
      shifts = normalizeShifts(await store.list(entity));
      loadError = '';
    } catch (err) {
      loadError = err.message || String(err);
      if (!shifts) shifts = [];
    }
    updateFab();
    return shifts;
  }

  function updateFab() {
    const sub = fab.querySelector('[data-fab-sub]');
    if (!sub) return;
    if (!shifts) { sub.textContent = '…'; return; }
    if (loadError && !shifts.length) { sub.textContent = 'تعذّر التحميل'; fab.dataset.state = 'error'; return; }
    const st = statusOf(riyadhSeconds(now()));
    sub.textContent = st.active.length ? st.active.map((a) => a.shift.name).join(' + ') : days ? daysLabel : 'لا يوجد شفت نشط';
    fab.dataset.state = st.active.length ? 'active' : 'idle';
  }

  fab.addEventListener('click', () => openPanel());
  load();
  setInterval(updateFab, 15000);
  setInterval(load, REFRESH_MS);

  // ---------------- النافذة ----------------
  async function openPanel() {
    let canEdit = false;
    let editing = false;
    let draft = [];
    let saving = false;
    let timer = null;
    let lastSig = '';

    openModal({
      title,
      body: '<div id="shifts-root" class="shifts-root"><div class="empty">جارٍ التحميل…</div></div>',
      onClose: () => clearInterval(timer),
      onMount: (el) => {
        el.querySelector('.modal').classList.add('modal-shifts');
        if (days) el.querySelector('.modal').classList.add('modal-overtime');
        const root = el.querySelector('#shifts-root');

        const t12 = (t) => `<span class="ltr">${esc(formatTime12(t))}</span>`;
        const nameHtml = (n) => `<bdi>${esc(n)}</bdi>`;
        const sig = (st) => st.active.map((a) => a.shift.id).join(',') + '|' + (st.next?.shift.id || '');

        function viewHtml() {
          const nowSec = riyadhSeconds(now());
          const st = statusOf(nowSec);
          lastSig = sig(st);
          const activeIds = new Set(st.active.map((a) => a.shift.id));
          const err = loadError ? `<div class="notice error" style="margin-bottom:12px">${icon('alert', 'sm')}<span>تعذّر قراءة الشفتات من قاعدة البيانات: ${esc(loadError)}</span></div>` : '';

          const activeBlock = st.active.length
            ? st.active.map((a) => {
              const total = durationMinutes(a.shift.start, a.shift.end) * 60;
              const pct = Math.min(100, Math.max(0, Math.round(((total - a.remainingSec) / total) * 100)));
              return `<div class="shift-live">
                <div class="shift-live-head"><span class="pulse" aria-hidden="true"></span><small>الشفت النشط الآن</small></div>
                <b class="shift-live-name">${nameHtml(a.shift.name)}</b>
                <div class="shift-live-meta">ينتهي ${t12(a.shift.end)}${crossesMidnight(a.shift.start, a.shift.end) ? ' <small>(بعد منتصف الليل)</small>' : ''}</div>
                <div class="shift-remain"><small>المتبقي حتى نهاية الشفت</small><b class="ltr" data-live="remain" data-id="${esc(a.shift.id)}">${countdown(a.remainingSec)}</b></div>
                <div class="shift-progress" role="progressbar" aria-label="نسبة ما مضى من الشفت" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i data-live="progress" data-id="${esc(a.shift.id)}" style="width:${pct}%"></i></div>
              </div>`;
            }).join('')
            : `<div class="shift-live idle"><div class="shift-live-head">${icon('clock', 'sm')}<small>الحالة</small></div><b class="shift-live-name">${days && !st.workDay ? 'لا توجد ساعات إضافية اليوم' : 'لا يوجد شفت نشط حاليًا'}</b><div class="shift-live-meta">${!shifts.length ? 'لم تُعرَّف أي شفتات بعد.' : days && !st.workDay ? `الساعات الإضافية أيام ${esc(daysLabel)} فقط.` : 'الوقت الحالي يقع بين الشفتات.'}</div></div>`;

          const nextBlock = st.next
            ? `<div class="shift-next"><small>الشفت التالي</small><b>${nameHtml(st.next.shift.name)}</b><div class="shift-live-meta">يبدأ ${days ? esc(DAY_NAMES[st.next.day]) + ' ' : ''}${t12(st.next.shift.start)}</div><div class="shift-remain"><small>يبدأ بعد</small><b class="ltr" data-live="startsin">${countdown(st.next.startsInSec)}</b></div></div>`
            : `<div class="shift-next"><small>الشفت التالي</small><b>—</b><div class="shift-live-meta">${shifts.length ? 'كل الشفتات نشطة الآن.' : 'لا توجد شفتات.'}</div></div>`;

          const cards = shifts.map((s, si) => {
            const isActive = activeIds.has(s.id);
            const isNext = st.next?.shift.id === s.id;
            const badge = isActive ? '<span class="badge">نشط الآن</span>' : isNext ? '<span class="badge" style="--badge:var(--c-accent)">التالي</span>' : '<span class="badge" style="--badge:var(--c-text-muted)">غير نشط</span>';
            const over = crossesMidnight(s.start, s.end);
            return `<article class="shift-card ${isActive ? 'active' : ''}" data-shift-id="${esc(s.id)}" style="--sc:${shiftColor(si)}" ${isActive ? 'aria-current="true"' : ''}>
              <header><h3><span class="sc-dot" aria-hidden="true"></span>${nameHtml(s.name)}</h3>${badge}</header>
              <dl><dt>البداية</dt><dd>${t12(s.start)}</dd>
              <dt>النهاية</dt><dd>${t12(s.end)}${over ? ' <span class="next-day">اليوم التالي</span>' : ''}</dd>
              <dt>المدة</dt><dd>${esc(formatDuration(durationMinutes(s.start, s.end)))}</dd></dl></article>`;
          }).join('');

          const adminBar = canEdit
            ? `<div class="shift-admin"><button class="btn primary" data-shift-edit>${icon('pencil', 'sm')}<span>إدارة ${esc(title)}</span></button></div>`
            : `<p class="shift-hint">${icon('lock', 'sm')} تعديل الشفتات متاح للمدراء فقط — سجّل الدخول من <a href="${esc(adminHref())}">لوحة الإدارة</a> ثم افتح هذه النافذة.</p>`;

          const daysBar = days ? `<div class="shift-days">${icon('clock', 'sm')}<span>أيام العمل الإضافي:</span>${days.map((d) => `<b class="day-chip ${riyadhWeekday(now()) === d ? 'today' : ''}">${esc(DAY_NAMES[d])}</b>`).join('')}</div>` : '';
          return `${err}
          <div class="shift-clock"><div><small>الوقت الآن — توقيت مكة المكرمة (Asia/Riyadh)</small><b class="ltr" data-live="clock">${formatClock(nowSec)}</b></div><small class="shift-date">${esc(riyadhDateLabel(now()))}</small></div>
          ${daysBar}
          <div class="shift-status">${activeBlock}${nextBlock}</div>
          <h3 class="section">جدول ${esc(title)} <span class="badge" style="--badge:var(--c-text-muted)">${shifts.length}</span></h3>
          <div class="shift-cards">${cards || '<div class="empty">لا توجد شفتات. يمكن للمدير إضافة شفت جديد.</div>'}</div>
          ${adminBar}`;
        }

        function editHtml() {
          return `<form id="shift-form" novalidate>
            <p class="shift-hint" style="margin-top:0">${icon('info', 'sm')} إذا كان وقت النهاية قبل وقت البداية فالشفت يعبر منتصف الليل وينتهي في اليوم التالي (مثل 10:00 PM ← 06:00 AM).</p>
            <div class="shift-edit-list">${draft.map((s, i) => `<fieldset class="shift-edit" data-i="${i}">
              <legend>${s.isNew ? 'شفت جديد' : nameHtml(s.name || '—')}</legend>
              <div class="field"><label for="sn_${i}">اسم الشفت</label><input class="input" id="sn_${i}" data-k="name" maxlength="40" value="${esc(s.name)}" required></div>
              <div class="row2"><div class="field"><label for="ss_${i}">وقت البداية</label><input class="input" type="time" id="ss_${i}" data-k="start" value="${esc(s.start)}" required></div>
              <div class="field"><label for="se_${i}">وقت النهاية</label><input class="input" type="time" id="se_${i}" data-k="end" value="${esc(s.end)}" required></div></div>
              <div class="shift-edit-info" data-info="${i}">${editInfo(s)}</div>
            </fieldset>`).join('') || '<div class="empty">لا توجد شفتات. أضف شفتًا جديدًا.</div>'}</div>
            <button type="button" class="btn" data-shift-add>${icon('plus', 'sm')}<span>إضافة شفت</span></button>
            <div id="shift-err" class="notice error" role="alert" hidden></div>
            <div class="shift-form-actions"><button type="submit" class="btn primary" data-shift-save ${saving ? 'disabled' : ''}>${icon('check', 'sm')}<span>${saving ? 'جارٍ الحفظ…' : 'حفظ في قاعدة البيانات'}</span></button><button type="button" class="btn" data-shift-cancel>إلغاء</button></div>
          </form>`;
        }

        function editInfo(s) {
          const d = durationMinutes(s.start, s.end);
          if (d === null) return parseTime(s.start) !== null && parseTime(s.start) === parseTime(s.end) ? '<span class="warn">البداية والنهاية متساويتان</span>' : '';
          return `المدة: ${esc(formatDuration(d))}${crossesMidnight(s.start, s.end) ? ' · <span class="next-day">يعبر منتصف الليل</span>' : ''}`;
        }

        const render = () => { root.innerHTML = editing ? editHtml() : viewHtml(); };

        // يحدّث الأرقام كل ثانية دون إعادة بناء النافذة، ويعيد الرسم فقط عند تغيّر الشفت النشط/التالي
        function tick() {
          if (editing || !shifts) return;
          const nowSec = riyadhSeconds(now());
          const st = statusOf(nowSec);
          if (sig(st) !== lastSig) { render(); return; }
          const clock = root.querySelector('[data-live="clock"]');
          if (clock) clock.textContent = formatClock(nowSec);
          for (const a of st.active) {
            const r = root.querySelector(`[data-live="remain"][data-id="${CSS.escape(a.shift.id)}"]`);
            if (r) r.textContent = countdown(a.remainingSec);
            const p = root.querySelector(`[data-live="progress"][data-id="${CSS.escape(a.shift.id)}"]`);
            if (p) { const total = durationMinutes(a.shift.start, a.shift.end) * 60; const pct = Math.min(100, Math.max(0, Math.round(((total - a.remainingSec) / total) * 100))); p.style.width = pct + '%'; p.parentElement.setAttribute('aria-valuenow', pct); }
          }
          const n = root.querySelector('[data-live="startsin"]');
          if (n && st.next) n.textContent = countdown(st.next.startsInSec);
          updateFab();
        }

        const readDraft = () => {
          root.querySelectorAll('fieldset.shift-edit').forEach((fs) => {
            const d = draft[Number(fs.dataset.i)];
            fs.querySelectorAll('[data-k]').forEach((inp) => { d[inp.dataset.k] = inp.value; });
          });
        };

        root.addEventListener('input', (e) => {
          const fs = e.target.closest('fieldset.shift-edit');
          if (!fs) return;
          readDraft();
          const info = root.querySelector(`[data-info="${fs.dataset.i}"]`);
          if (info) info.innerHTML = editInfo(draft[Number(fs.dataset.i)]);
        });

        root.addEventListener('click', (e) => {
          if (e.target.closest('[data-shift-edit]')) {
            draft = shifts.map((s) => ({ ...s }));
            editing = true;
            return render();
          }
          if (e.target.closest('[data-shift-cancel]')) { editing = false; return render(); }
          if (e.target.closest('[data-shift-add]')) {
            readDraft();
            draft.push({ id: 'shift-' + newId(), name: '', start: '', end: '', isNew: true });
            render();
            root.querySelector(`#sn_${draft.length - 1}`)?.focus();
            return;
          }
        });

        root.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (saving) return;
          readDraft();
          const showErr = (m) => { const b = root.querySelector('#shift-err'); b.hidden = false; b.textContent = m; };
          const next = draft.map((s, i) => ({ id: s.id, name: String(s.name).trim(), start: s.start, end: s.end, order: i + 1 }));
          const bad = validateShifts(next);
          if (bad) return showErr(bad);
          const keep = new Set(next.map((s) => s.id));
          const removed = shifts.filter((s) => !keep.has(s.id));
          if (removed.length && !(await confirmDialog(`سيتم حذف ${removed.map((s) => `«${s.name}»`).join('، ')} نهائيًا من قاعدة البيانات. متابعة؟`, { okLabel: 'حذف وحفظ', danger: true }))) return;
          saving = true;
          render();
          try {
            for (const s of next) await store.upsert(entity, s);
            for (const s of removed) await store.remove(entity, s.id);
            await load(); // إعادة القراءة من القاعدة للتأكد من أن المحفوظ هو المعروض
          } catch (err) {
            saving = false;
            render();
            return showErr('تعذّر الحفظ في قاعدة البيانات: ' + err.message);
          }
          saving = false;
          editing = false;
          toast(`تم حفظ ${title} في قاعدة البيانات`);
          render();
        });

        // التحميل: كل فتح للنافذة يقرأ أحدث نسخة من القاعدة
        (async () => {
          try { canEdit = await store.auth.isAdmin(); } catch { canEdit = false; }
          await load();
          if (!root.isConnected) return;
          render();
          timer = setInterval(tick, 1000);
        })();
      },
    });
  }
}
