// أدوات واجهة مشتركة بين الصفحة العامة ولوحة الإدارة
import { icon } from './icons.js';
import { ENTITIES, STATUS, STATION_STATUS, STATION_TYPES, ROAD_TYPES } from './schema.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const fmtNum = (n) => (n === null || n === undefined || n === '' ? '—' : Number(n).toLocaleString('ar-SA'));

export function fmtDate(v) {
  if (!v) return '—';
  try { return new Date(v + 'T00:00:00').toLocaleDateString('ar-SA-u-ca-gregory', { year: 'numeric', month: 'long', day: 'numeric' }); }
  catch { return v; }
}

export function toast(msg, ms = 2800) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

export function download(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// نافذة منبثقة عامة. تعيد دالة إغلاق. body: HTML نصي
export function openModal({ title, body, footer = '', onMount, onClose }) {
  const root = $('#modal-root');
  const back = document.createElement('div');
  back.className = 'modal-backdrop';
  back.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="modal-head"><span>${esc(title)}</span><button class="btn ghost icon-only" data-close aria-label="إغلاق">${icon('x')}</button></div>
    <div class="modal-body">${body}</div>${footer ? `<div class="modal-foot">${footer}</div>` : ''}</div>`;
  const close = () => { if (!back.isConnected) return; back.remove(); document.removeEventListener('keydown', onKey); onClose?.(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  back.addEventListener('click', (e) => { if (e.target === back || e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', onKey);
  root.appendChild(back);
  onMount?.(back, close);
  return close;
}

export function confirmDialog(message, { okLabel = 'تأكيد', danger = false } = {}) {
  return new Promise((resolve) => {
    let answer = false;
    openModal({
      title: 'تأكيد',
      body: `<p style="margin:0">${esc(message)}</p>`,
      footer: `<button class="btn" data-close>إلغاء</button><button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(okLabel)}</button>`,
      onClose: () => resolve(answer),
      onMount: (el, close) => el.querySelector('[data-ok]').addEventListener('click', () => { answer = true; close(); }),
    });
  });
}

// ---- عرض قيم الحقول ----
export function statusBadge(map, key) {
  const s = map[key];
  return s ? `<span class="badge" style="--badge:${s.color}">${esc(s.label)}</span>` : esc(key ?? '—');
}

export function refName(data, entity, id) {
  return data[entity]?.find((r) => r.id === id)?.name || '—';
}

export function fieldText(data, field, row) {
  const v = row[field.key];
  if (v === undefined || v === null || v === '') return '—';
  if (field.type === 'ref') return refName(data, field.ref, v);
  if (field.type === 'select') return field.options.find((o) => o.value === v)?.label ?? v;
  if (field.type === 'date') return fmtDate(v);
  if (field.type === 'number') return fmtNum(v);
  return String(v);
}

// لون ومعلومات العرض لكل صف في القوائم
export function rowStyle(entity, row) {
  switch (entity) {
    case 'zones': return { color: row.color, icon: ENTITIES.zones.icon };
    case 'contracts': return { color: STATUS[row.status]?.color, icon: ENTITIES.contracts.icon };
    case 'neighborhoods': return { color: 'var(--c-primary)', icon: ENTITIES.neighborhoods.icon };
    case 'roads': return { color: ROAD_TYPES[row.type]?.color, icon: ENTITIES.roads.icon };
    case 'stations': return { color: STATION_TYPES[row.type]?.color, icon: STATION_TYPES[row.type]?.icon || 'map-pin' };
    default: return { color: 'var(--c-primary)', icon: 'info' };
  }
}

export function rowSubtitle(data, entity, row) {
  switch (entity) {
    case 'zones': return row.description || '';
    case 'contracts': return `${refName(data, 'zones', row.zone_id)} · ${row.contractor || '—'}`;
    case 'neighborhoods': return refName(data, 'zones', row.zone_id);
    case 'roads': return ROAD_TYPES[row.type]?.label || '';
    case 'stations': return `${STATION_TYPES[row.type]?.label || ''} · ${STATION_STATUS[row.status]?.label || ''}`;
    default: return '';
  }
}
