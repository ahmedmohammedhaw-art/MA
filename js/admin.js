// لوحة الإدارة: إدارة كل الكيانات اعتمادًا على js/schema.js (لا حاجة لتعديل هذا الملف عند إضافة حقل)
import { createStore, loadAll, newId } from './store.js';
import { ENTITIES, ENTITY_KEYS } from './schema.js';
import { icon, hydrateIcons } from './icons.js';
import { validateGeometry } from './geo.js';
import { featuresToRows } from './analysis.js';
import { $, $$, esc, toast, download, openModal, confirmDialog, fieldText, fmtNum } from './ui.js';

const store = createStore();
const state = { tab: ENTITY_KEYS[0], data: null };

async function boot() {
  hydrateIcons();
  $('#btn-logout').addEventListener('click', async () => { await store.auth.signOut(); location.reload(); });
  const session = await store.auth.session();
  if (store.auth.required && !session) return renderLogin();
  if (!(await store.auth.isAdmin())) return renderDenied(session);
  $('#who').textContent = session?.email || '';
  $('#btn-logout').hidden = !store.auth.required;
  await reload();
}

function renderLogin() {
  $('#root').innerHTML = `<form class="card login" id="login">
    <h2 style="margin-top:0">${icon('lock')} تسجيل دخول المدير</h2>
    <div class="field"><label for="em">البريد الإلكتروني</label><input id="em" class="input" type="email" required autocomplete="username" dir="ltr"></div>
    <div class="field"><label for="pw">كلمة المرور</label><input id="pw" class="input" type="password" required autocomplete="current-password" dir="ltr"></div>
    <div id="err" class="notice error" hidden></div>
    <button class="btn primary" style="width:100%;margin-top:12px">دخول</button></form>`;
  $('#login').addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await store.auth.signIn($('#em').value.trim(), $('#pw').value); location.reload(); }
    catch (err) { const b = $('#err'); b.hidden = false; b.textContent = err.message; }
  });
}

function renderDenied(session) {
  $('#btn-logout').hidden = false;
  $('#root').innerHTML = `<div class="card login"><div class="notice error">${icon('alert', 'sm')}<span>الحساب ${esc(session?.email || '')} غير مسجَّل كمدير. أضِفه إلى جدول nc_admins (انظر README).</span></div></div>`;
}

async function reload() {
  try { state.data = await loadAll(store); } catch (err) { $('#root').innerHTML = `<div class="notice error">${esc(err.message)}</div>`; return; }
  render();
}

// ---------- الواجهة الرئيسية ----------
function render() {
  const def = ENTITIES[state.tab];
  const rows = state.data[state.tab];
  const cols = def.fields.slice(0, 5);
  const note = store.mode === 'local' ? `<div class="notice" style="margin-bottom:12px">${icon('info', 'sm')}<span>الوضع التجريبي: أي تعديل هنا محفوظ في هذا المتصفح فقط. اربط Supabase ليراه الجميع (انظر README).</span></div>` : '';
  const emptyAll = ENTITY_KEYS.every((k) => state.data[k].length === 0);
  $('#root').innerHTML = `${note}
  ${emptyAll ? `<div class="notice" style="margin-bottom:12px"><span>قاعدة البيانات فارغة. يمكنك البدء ببيانات تجريبية أو استيراد ملفات GeoJSON الخاصة بك.</span><button class="btn sm" id="a-seed">تحميل بيانات تجريبية</button></div>` : ''}
  <div class="tabs" role="tablist">${ENTITY_KEYS.map((k) => `<button class="tab" role="tab" data-tab="${k}" aria-selected="${k === state.tab}">${icon(ENTITIES[k].icon, 'sm')}${ENTITIES[k].label} <span class="badge">${fmtNum(state.data[k].length)}</span></button>`).join('')}</div>
  <div class="toolbar">
    <button class="btn primary" id="a-add">${icon('plus', 'sm')}<span>إضافة ${esc(def.singular)}</span></button>
    ${def.geometry ? `<button class="btn" id="a-import">${icon('upload', 'sm')}<span>استيراد GeoJSON</span></button>` : ''}
    <span class="grow"></span>
    <button class="btn" id="a-backup">${icon('download', 'sm')}<span>نسخة احتياطية</span></button>
    <button class="btn" id="a-restore">${icon('upload', 'sm')}<span>استعادة نسخة</span></button>
    <button class="btn danger" id="a-reset">${icon('reset', 'sm')}<span>إعادة البيانات التجريبية</span></button>
  </div>
  <div class="table-wrap"><table class="table"><thead><tr>${cols.map((c) => `<th>${esc(c.label)}</th>`).join('')}${def.geometry ? '<th>الهندسة</th>' : ''}<th></th></tr></thead>
  <tbody>${rows.map((r) => `<tr>${cols.map((c) => `<td dir="auto">${esc(fieldText(state.data, c, r))}</td>`).join('')}${def.geometry ? `<td>${esc(r.geometry?.type || '—')}</td>` : ''}<td><div class="actions"><button class="btn sm icon-only" data-edit="${esc(r.id)}" aria-label="تعديل">${icon('pencil', 'sm')}</button><button class="btn sm icon-only danger" data-del="${esc(r.id)}" aria-label="حذف">${icon('trash', 'sm')}</button></div></td></tr>`).join('') || `<tr><td colspan="${cols.length + 2}" class="empty">لا توجد سجلات.</td></tr>`}</tbody></table></div>
  <input type="file" id="f-geo" accept=".geojson,.json,application/geo+json,application/json" hidden>
  <input type="file" id="f-restore" accept=".json,application/json" hidden>`;

  $$('.tab').forEach((b) => b.addEventListener('click', () => { state.tab = b.dataset.tab; render(); }));
  $('#a-add').addEventListener('click', () => openForm(null));
  $('#a-import')?.addEventListener('click', () => $('#f-geo').click());
  $('#f-geo').addEventListener('change', onImportFile);
  $('#a-backup').addEventListener('click', backup);
  $('#a-restore').addEventListener('click', () => $('#f-restore').click());
  $('#f-restore').addEventListener('change', onRestoreFile);
  $('#a-reset').addEventListener('click', resetDemo);
  $('#a-seed')?.addEventListener('click', resetDemo);
  $$('[data-edit]').forEach((b) => b.addEventListener('click', () => openForm(rows.find((r) => r.id === b.dataset.edit))));
  $$('[data-del]').forEach((b) => b.addEventListener('click', () => onDelete(rows.find((r) => r.id === b.dataset.del))));
}

// ---------- نموذج الإضافة/التعديل ----------
function fieldInput(f, row) {
  const v = row?.[f.key] ?? '';
  const id = 'f_' + f.key;
  const req = f.required ? 'required' : '';
  let control;
  if (f.type === 'textarea') control = `<textarea class="input" id="${id}" ${req}>${esc(v)}</textarea>`;
  else if (f.type === 'select') control = `<select class="input" id="${id}" ${req}>${f.options.map((o) => `<option value="${esc(o.value)}" ${o.value === v ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`;
  else if (f.type === 'ref') control = `<select class="input" id="${id}" ${req}><option value="">— اختر —</option>${state.data[f.ref].map((o) => `<option value="${esc(o.id)}" ${o.id === v ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select>`;
  else if (f.type === 'number') control = `<input class="input" id="${id}" type="number" step="any" value="${esc(v)}" ${req}>`;
  else if (f.type === 'date') control = `<input class="input" id="${id}" type="date" value="${esc(v)}" ${req}>`;
  else if (f.type === 'color') control = `<input class="input" id="${id}" type="color" value="${esc(v || '#176950')}">`;
  else control = `<input class="input" id="${id}" type="text" value="${esc(v)}" ${req}>`;
  return `<div class="field"><label for="${id}">${esc(f.label)}${f.required ? ' *' : ''}</label>${control}</div>`;
}

function geometryInput(def, row) {
  if (!def.geometry) return '';
  if (def.geometry.length === 1 && def.geometry[0] === 'Point') {
    const c = row?.geometry?.coordinates || ['', ''];
    return `<div class="row2"><div class="field"><label for="g_lat">دائرة العرض (lat) *</label><input class="input" id="g_lat" type="number" step="any" min="-90" max="90" required value="${esc(c[1])}" dir="ltr"></div>
    <div class="field"><label for="g_lng">خط الطول (lng) *</label><input class="input" id="g_lng" type="number" step="any" min="-180" max="180" required value="${esc(c[0])}" dir="ltr"></div></div>`;
  }
  return `<div class="field"><label for="g_json">الهندسة (GeoJSON) — ${esc(def.geometry.join(' أو '))} *</label><textarea class="input geo-box" id="g_json" required>${row?.geometry ? esc(JSON.stringify(row.geometry)) : ''}</textarea>
  <small style="color:var(--c-text-muted)">الصق Geometry أو Feature. الترتيب: [خط الطول، دائرة العرض]. للاستيراد الجماعي استخدم زر «استيراد GeoJSON».</small></div>`;
}

function openForm(row) {
  const key = state.tab;
  const def = ENTITIES[key];
  const isNew = !row;
  openModal({
    title: `${isNew ? 'إضافة' : 'تعديل'} ${def.singular}`,
    body: `<form id="ent-form" novalidate>${def.fields.map((f) => fieldInput(f, row)).join('')}${geometryInput(def, row)}<div id="form-err" class="notice error" hidden></div></form>`,
    footer: `<button class="btn" data-close>إلغاء</button><button class="btn primary" id="save">حفظ</button>`,
    onMount: (el, close) => {
      const err = (m) => { const b = $('#form-err', el); b.hidden = false; b.textContent = m; };
      const save = async () => {
        const out = { id: row?.id || newId() };
        for (const f of def.fields) {
          const raw = $('#f_' + f.key, el).value;
          if (f.required && !String(raw).trim()) return err(`الحقل «${f.label}» مطلوب`);
          out[f.key] = f.type === 'number' ? (raw === '' ? null : Number(raw)) : f.type === 'text' || f.type === 'textarea' ? raw.trim() : raw;
        }
        if (def.geometry) {
          let geom;
          if (def.geometry.length === 1 && def.geometry[0] === 'Point') {
            const lat = parseFloat($('#g_lat', el).value);
            const lng = parseFloat($('#g_lng', el).value);
            if (Number.isNaN(lat) || Number.isNaN(lng)) return err('أدخل خط الطول ودائرة العرض');
            geom = { type: 'Point', coordinates: [lng, lat] };
          } else {
            try { const parsed = JSON.parse($('#g_json', el).value); geom = parsed.type === 'Feature' ? parsed.geometry : parsed; }
            catch { return err('نص GeoJSON غير صالح'); }
          }
          const bad = validateGeometry(geom, def.geometry);
          if (bad) return err(bad);
          out.geometry = geom;
        }
        try { await store.upsert(key, out); } catch (e) { return err(e.message); }
        close();
        toast('تم الحفظ');
        await reload();
      };
      $('#save', el).addEventListener('click', save);
      $('#ent-form', el).addEventListener('submit', (e) => { e.preventDefault(); save(); });
    },
  });
}

// ---------- الحذف ----------
function dependents(key, id) {
  const out = [];
  for (const k of ENTITY_KEYS) {
    for (const f of ENTITIES[k].fields) {
      if (f.type === 'ref' && f.ref === key) {
        const n = state.data[k].filter((r) => r[f.key] === id).length;
        if (n) out.push(`${n} من ${ENTITIES[k].label}`);
      }
    }
  }
  return out;
}

async function onDelete(row) {
  const dep = dependents(state.tab, row.id);
  const msg = `حذف «${row.name}» نهائيًا؟` + (dep.length ? ` تنبيه: مرتبط به ${dep.join(' و')}، وسيبقى بلا ربط.` : '');
  if (!(await confirmDialog(msg, { okLabel: 'حذف', danger: true }))) return;
  try { await store.remove(state.tab, row.id); toast('تم الحذف'); await reload(); } catch (e) { toast(e.message); }
}

// ---------- الاستيراد والنسخ الاحتياطي ----------
async function readJsonFile(input) {
  const file = input.files[0];
  input.value = '';
  if (!file) return null;
  try { return JSON.parse(await file.text()); } catch { toast('الملف ليس JSON صالحًا'); return null; }
}

async function onImportFile(e) {
  const gj = await readJsonFile(e.target);
  if (!gj) return;
  const key = state.tab;
  const { rows, skipped } = featuresToRows(key, gj, { zones: state.data.zones, newId, startIndex: state.data[key].length });
  if (!rows.length) return toast(`لا توجد عناصر متوافقة مع «${ENTITIES[key].label}» (تم تخطي ${fmtNum(skipped)})`);
  const choice = await new Promise((resolve) => {
    let answer = null;
    openModal({
      title: 'استيراد GeoJSON',
      body: `<p style="margin-top:0">وُجد <b>${fmtNum(rows.length)}</b> عنصرًا متوافقًا${skipped ? ` (تم تخطي ${fmtNum(skipped)} غير متوافق)` : ''}. الاسم يؤخذ من الخاصية <code>name</code> أو <code>الاسم</code>.</p><p>الموجود حاليًا: ${fmtNum(state.data[key].length)} سجلًا.</p>`,
      footer: '<button class="btn" data-close>إلغاء</button><button class="btn" data-m="add">إضافة للموجود</button><button class="btn danger" data-m="replace">استبدال الكل</button>',
      onClose: () => resolve(answer),
      onMount: (el, close) => el.addEventListener('click', (ev) => { const m = ev.target.closest('[data-m]')?.dataset.m; if (m) { answer = m; close(); } }),
    });
  });
  if (!choice) return;
  if (choice === 'replace' && !(await confirmDialog(`سيُحذف كل ما في «${ENTITIES[key].label}» (${fmtNum(state.data[key].length)}) ويُستبدل بالمستورد. متابعة؟`, { okLabel: 'استبدال', danger: true }))) return;
  try {
    if (choice === 'replace') for (const r of state.data[key]) await store.remove(key, r.id);
    await store.bulkUpsert(key, rows);
    toast(`تم استيراد ${fmtNum(rows.length)} عنصرًا`);
    await reload();
  } catch (err) { toast(err.message); }
}

function backup() {
  const stamp = new Date().toISOString().slice(0, 10);
  download(`nitaqat-backup-${stamp}.json`, JSON.stringify({ version: 1, exported_at: new Date().toISOString(), data: state.data }, null, 1), 'application/json');
}

async function onRestoreFile(e) {
  const obj = await readJsonFile(e.target);
  if (!obj) return;
  const data = obj.data || obj;
  const keys = ENTITY_KEYS.filter((k) => Array.isArray(data[k]));
  if (!keys.length) return toast('الملف لا يحتوي بيانات معروفة');
  if (!(await confirmDialog(`ستُدمج النسخة (${keys.map((k) => `${ENTITIES[k].label}: ${fmtNum(data[k].length)}`).join('، ')}) مع الحالي؛ السجلات المتطابقة المعرّف تُستبدل. متابعة؟`, { okLabel: 'استعادة' }))) return;
  try { for (const k of keys) await store.bulkUpsert(k, data[k].filter((r) => r && r.id)); toast('تمت الاستعادة'); await reload(); } catch (err) { toast(err.message); }
}

async function resetDemo() {
  if (!(await confirmDialog('سيُحذف كل ما في كل الطبقات ويُستبدل بالبيانات التجريبية. نزّل نسخة احتياطية أولًا إن لزم. متابعة؟', { okLabel: 'إعادة', danger: true }))) return;
  try { await store.resetToSeed(); toast('تمت إعادة البيانات التجريبية'); await reload(); } catch (err) { toast(err.message); }
}

boot();
