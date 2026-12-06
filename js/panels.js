// نوافذ الموظفين والنفايات والمعدات — بنفس شكل نافذة الشفتات، وأزرارها في عمود الأزرار العائمة على الخريطة.
import { normalizeShifts } from './shifts.js';
import { TRUCK_ROUTES } from './truckroutes.js';
import { BINS, BIN_SIZES, CONTAINER_TOTAL, EQUIPMENT_GROUPS, buildWorkforce } from './assets.js';
import { icon } from './icons.js';
import { $, esc, fmtNum, openModal } from './ui.js';

const bdi = (s) => `<bdi>${esc(s)}</bdi>`;
const ltr = (s) => `<span class="ltr">${esc(s)}</span>`;

function panelModal(title, extraClass, html, onMount) {
  openModal({
    title,
    body: `<div class="shifts-root ${extraClass}">${html}</div>`,
    onMount: (el) => {
      el.querySelector('.modal').classList.add('modal-shifts', 'modal-' + extraClass);
      onMount?.(el.querySelector('.shifts-root'));
    },
  });
}

// ---------------- الموظفون ----------------
export function initEmployeesPanel(store, { fab: fabSel = '#btn-employees' } = {}) {
  const fab = $(fabSel);
  if (!fab) return;
  const sub = fab.querySelector('[data-fab-sub]');
  const loadShifts = async () => { try { return normalizeShifts(await store.list('shifts')); } catch { return []; } };
  loadShifts().then((s) => { if (sub) sub.textContent = `${fmtNum(buildWorkforce(s).total)} موظفًا`; });

  fab.addEventListener('click', async () => {
    const wf = buildWorkforce(await loadShifts());
    if (sub) sub.textContent = `${fmtNum(wf.total)} موظفًا`;
    const gChip = (g) => `<span class="g-chip" style="--g:${g.color}"><i></i>${bdi(g.label)}</span>`;

    const legend = `<div class="emp-legend"><span class="emp-legend-title">${icon('clock', 'sm')} المجموعات حسب الشفت:</span>${wf.groups.map((g) => `${gChip(g)}<small>${fmtNum(10)} عمال + مشرف</small>`).join('')}</div>`;

    const toggles = [
      { key: 'workers', label: 'العمال', sub: 'عامل نظافة', n: wf.workers.length, ic: 'users', c: '#2bb39a' },
      { key: 'supervisors', label: 'المشرفون', sub: 'مشرف لكل 10 عمال', n: wf.supervisors.length, ic: 'user-star', c: '#f2c14e' },
      { key: 'monitors', label: 'المراقبون', sub: 'عرض الأسماء', n: wf.monitors.length, ic: 'eye', c: '#ff8a5b' },
    ];
    const toggleHtml = `<div class="emp-toggles" role="group" aria-label="أقسام الموظفين">${toggles.map((t) => `<button type="button" class="emp-toggle" data-sec="${t.key}" aria-pressed="false" style="--c:${t.c}">
      <span class="emp-toggle-icon">${icon(t.ic)}</span>
      <span class="emp-toggle-text"><b>${fmtNum(t.n)}</b><span>${t.label}</span><small>${t.sub}</small></span>
      <span class="emp-state" data-state-label>غير مفعّل</span></button>`).join('')}</div>`;

    const workersTable = `<div class="tbl-wrap"><table class="emp-table">
      <thead><tr><th>#</th><th>الرقم الوظيفي</th><th>الاسم</th><th>المسمى</th><th>الشفت</th><th>المشرف</th></tr></thead>
      <tbody>${wf.workers.map((w, i) => `<tr style="--g:${w.group.color}"><td>${i + 1}</td><td>${ltr(w.id)}</td><td>${bdi(w.name)}</td><td>${esc(w.title)}</td><td>${gChip(w.group)}</td><td>${bdi(w.supervisor.name)}</td></tr>`).join('')}</tbody></table></div>`;

    const supTable = `<div class="tbl-wrap"><table class="emp-table">
      <thead><tr><th>#</th><th>الرقم الوظيفي</th><th>الاسم</th><th>المسمى</th><th>الشفت</th><th>عدد العمال</th></tr></thead>
      <tbody>${wf.supervisors.map((s, i) => `<tr style="--g:${s.group.color}"><td>${i + 1}</td><td>${ltr(s.id)}</td><td>${bdi(s.name)}</td><td>${esc(s.title)}</td><td>${gChip(s.group)}</td><td>${fmtNum(s.team)}</td></tr>`).join('')}</tbody></table></div>`;

    const monList = `<ul class="mon-list">${wf.monitors.map((m) => `<li>${icon('eye', 'sm')}${bdi(m.name)}</li>`).join('')}</ul>`;

    const section = (key, title, n, body) => `<section class="emp-sec" data-sec-body="${key}" hidden><h3 class="section">${title} <span class="badge" style="--badge:var(--c-text-muted)">${fmtNum(n)}</span></h3>${body}</section>`;

    panelModal('الموظفين', 'emp-root', `
      <div class="emp-summary"><div><small>إجمالي الموظفين</small><b>${fmtNum(wf.total)}</b></div><small>${fmtNum(wf.workers.length)} عامل نظافة · ${fmtNum(wf.supervisors.length)} مشرفين · ${fmtNum(wf.monitors.length)} مراقبين</small></div>
      ${toggleHtml}
      ${legend}
      <p class="shift-hint" data-emp-hint>${icon('info', 'sm')} الأقسام غير مفعّلة — اضغط على أي خانة لتفعيلها وعرض جدولها.</p>
      ${section('workers', 'العمال', wf.workers.length, workersTable)}
      ${section('supervisors', 'المشرفون', wf.supervisors.length, supTable)}
      ${section('monitors', 'المراقبون', wf.monitors.length, monList)}`,
    (root) => {
      root.addEventListener('click', (e) => {
        const b = e.target.closest('.emp-toggle');
        if (!b) return;
        const on = b.getAttribute('aria-pressed') !== 'true';
        b.setAttribute('aria-pressed', String(on));
        b.querySelector('[data-state-label]').textContent = on ? 'مفعّل' : 'غير مفعّل';
        root.querySelector(`[data-sec-body="${b.dataset.sec}"]`).hidden = !on;
        root.querySelector('[data-emp-hint]').hidden = !!root.querySelector('.emp-toggle[aria-pressed="true"]');
      });
    });
  });
}

// ---------------- النفايات (الحاويات حسب الحجم) ----------------
export function initWastePanel({ fab: fabSel = '#btn-waste' } = {}) {
  const fab = $(fabSel);
  if (!fab) return;
  const sub = fab.querySelector('[data-fab-sub]');
  if (sub) sub.textContent = `${fmtNum(CONTAINER_TOTAL)} حاوية`;

  fab.addEventListener('click', () => {
    const counts = Object.fromEntries(BIN_SIZES.map((s) => [s.key, BINS.filter((b) => b.size === s.key)]));
    const yards = (list) => list.reduce((a, b) => a + b.yards, 0);
    const cards = BIN_SIZES.map((s) => {
      const list = counts[s.key];
      const pct = Math.round((list.length / BINS.length) * 100);
      return `<article class="size-card" style="--c:${s.color}" data-size="${s.key}">
        <header><span class="size-dot"></span><h3>${s.label}</h3><span class="badge" style="--badge:var(--c-text-muted)">${pct}%</span></header>
        <b class="size-count">${fmtNum(list.length)} <small>حاوية</small></b>
        <small class="size-range">${s.range}</small>
        <div class="bar"><i style="width:${pct}%;--bar:${s.color}"></i></div>
        <small class="size-cap">السعة: ${fmtNum(yards(list))} ياردة مكعبة</small>
      </article>`;
    }).join('');

    const rows = TRUCK_ROUTES.map((r) => {
      const bins = BINS.filter((b) => b.route === r.id);
      return `<tr><td>${bdi(r.name)}</td>${BIN_SIZES.map((s) => `<td>${fmtNum(bins.filter((b) => b.size === s.key).length)}</td>`).join('')}<td><b>${fmtNum(bins.length)}</b></td></tr>`;
    }).join('');

    panelModal('النفايات', 'waste-root', `
      <div class="emp-summary"><div><small>إجمالي الحاويات في النطاق</small><b>${fmtNum(CONTAINER_TOTAL)}</b></div><small>${fmtNum(TRUCK_ROUTES.length)} مسارًا · السعة الكلية ${fmtNum(yards(BINS))} ياردة مكعبة</small></div>
      <h3 class="section">الحاويات حسب الحجم</h3>
      <div class="size-cards">${cards}</div>
      <p class="shift-hint">${icon('info', 'sm')} الحاويات على الخريطة هي نفسها: الكبيرة تظهر أكبر قليلًا والصغيرة أصغر.</p>
      <h3 class="section">التوزيع على المسارات</h3>
      <div class="tbl-wrap"><table class="emp-table"><thead><tr><th>المسار</th>${BIN_SIZES.map((s) => `<th><span class="g-chip" style="--g:${s.color}"><i></i>${s.label}</span></th>`).join('')}<th>المجموع</th></tr></thead><tbody>${rows}</tbody></table></div>`);
  });
}

// ---------------- المعدات ----------------
export function initEquipmentPanel({ fab: fabSel = '#btn-equipment' } = {}) {
  const fab = $(fabSel);
  if (!fab) return;
  const total = EQUIPMENT_GROUPS.reduce((a, g) => a + g.items.reduce((x, i) => x + i.count, 0), 0);
  const sub = fab.querySelector('[data-fab-sub]');
  if (sub) sub.textContent = `${fmtNum(EQUIPMENT_GROUPS.length)} مجموعات · ${fmtNum(total)} قطعة`;

  fab.addEventListener('click', () => {
    const groups = EQUIPMENT_GROUPS.map((g) => {
      const sum = g.items.reduce((a, i) => a + i.count, 0);
      return `<section class="eq-group" data-group="${g.key}" style="--c:${g.color}">
        <header class="eq-head"><span class="eq-head-icon">${icon(g.icon)}</span><div><h3>${g.title}</h3><small>${esc(g.note)}</small></div><span class="badge" style="--badge:var(--c-text-muted)">${fmtNum(sum)}</span></header>
        <div class="eq-items">${g.items.map((i) => `<article class="eq-item" data-item="${esc(i.name)}"><span class="eq-icon">${icon(i.icon)}</span><span class="eq-name">${esc(i.name)}</span><b class="eq-count">${fmtNum(i.count)}</b></article>`).join('')}</div>
      </section>`;
    }).join('');
    panelModal('المعدات', 'eq-root', `
      <div class="emp-summary"><div><small>إجمالي المعدات</small><b>${fmtNum(total)}</b></div><small>${EQUIPMENT_GROUPS.map((g) => g.title).join(' · ')}</small></div>
      ${groups}`);
  });
}
