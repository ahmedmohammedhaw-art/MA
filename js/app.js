// الصفحة العامة: خريطة تفاعلية + قوائم العقود والأحياء والطرق والمحطات + إحصائيات
import { CONFIG } from './config.js';
import { createStore, loadAll } from './store.js';
import { ENTITIES, ENTITY_KEYS, STATUS, ROAD_TYPES, STATION_TYPES } from './schema.js';
import { icon, hydrateIcons } from './icons.js';
import { bbox, centroid, clipLineToPolygon, pointInPolygon, haversine } from './geo.js';
import { TRUCK_ROUTES } from './truckroutes.js';
import { PALETTE, drawTruck, drawContainer, seededRandom } from './mapart.js';
import { NE_ROADS_SOURCE } from './roadsne.js';
import { resolveLocation, computeStats, toGeoJSON, toCSV, searchAll } from './analysis.js';
import { initShiftsPanel } from './shiftspanel.js';
import { initEmployeesPanel, initWastePanel, initEquipmentPanel } from './panels.js';
import { BINS, BIN_SIZES, CONTAINER_TOTAL, EQUIPMENT_GROUPS, buildWorkforce } from './assets.js';
import { ROAD_KINDS, areaKm2, hoodContainers, hoodRoads, zoneRoadKm, namedRoads } from './nestats.js';
import { init3D } from './view3d.js';
import { initSheet, setSheet } from './sheet.js';
import { initFullscreen } from './fullscreen.js';
import { $, $$, esc, fmtNum, toast, download, openModal, statusBadge, fieldText, rowStyle, rowSubtitle, refName } from './ui.js';

const state = {
  data: null,
  tab: 'where',
  detail: null, // { entity, id }
  picked: null, // { pt:[lng,lat], res }
  filters: { contract: '', hoodZone: '', road: '', station: '' },
  vis: { zones: true, neighborhoods: false, roads: true, stations: true },
  basemap: 'satellite', // كالموقع المرجعي: القمر الصناعي افتراضيًا
  hoodList: false, // حدود الأحياء المتاحة تظهر عند اختيار حي (كالموقع المرجعي)
};
let map = null;
let mapLoaded = false;
const markers = { stations: [], zoneLabels: [], hoodLabels: [], routeEnds: [], me: null };
// طبقات الخريطة التي تُفعَّل من شريط الأيقونات (js: renderLayerBar). الطرق والمحطات تُفعَّل من تبويب «الطرق والنقل» فقط
const LAYER_BAR = [
  { k: 'routes', icon: 'route', label: 'مسارات الناقلات', color: PALETTE.route },
  { k: 'trucks', icon: 'truck', label: 'الناقلات', color: PALETTE.truckCab },
  { k: 'containers', icon: 'bin', label: 'الحاويات', color: PALETTE.container },
];
// الطرق (حسب النوع + داخل الأحياء) والمحطات (حسب النوع): كلها مطفأة حتى تُفعَّل من «الطرق والنقل»
state.layers = { main: false, secondary: false, unknown: false, hoodRoads: false, routes: true, trucks: true, containers: true };
state.stationTypes = { transfer: false, depot: false, bus: false };
state.road = null; // الطريق المسمّى المختار من «الطرق والنقل»
state.roadQuery = '';
state.roadLimit = 25;
const MY_ZONE_IDS = () => (CONFIG.MY_ZONES?.length ? CONFIG.MY_ZONES : state.data.zones.map((z) => z.id));
const myContracts = () => state.data.contracts.filter((c) => MY_ZONE_IDS().includes(c.zone_id));
const myStations = () => state.data.stations.filter((s) => MY_ZONE_IDS().includes(s.zone_id));
const store = createStore();

const TABS = [
  { id: 'where', label: 'نطاقي', icon: 'map-pin', color: '#f2775f' },
  { id: 'contracts', label: 'العقود', icon: 'file-text', color: '#d99a2b' },
  { id: 'neighborhoods', label: 'الأحياء', icon: 'building', color: '#2fa595' },
  { id: 'transport', label: 'الطرق والنقل', icon: 'route', color: '#3d97d8' },
  { id: 'stats', label: 'إحصائيات', icon: 'chart', color: '#d9609c' },
];

// ---------------- التشغيل ----------------
async function boot() {
  $('#app-title').textContent = CONFIG.APP_TITLE;
  $('#app-sub').textContent = CONFIG.APP_SUBTITLE;
  if (store.mode === 'local') {
    $('#demo-note').innerHTML = `<div class="notice">${icon('info', 'sm')}<span>وضع تجريبي: البيانات والحدود توضيحية ومحفوظة في متصفحك فقط. اربط قاعدة البيانات وأدخل بياناتك الحقيقية من لوحة الإدارة.</span></div>`;
  }
  hydrateIcons();
  initShiftsPanel(store, { fab: '#btn-overtime', entity: 'overtime', title: 'الساعات الإضافية', days: CONFIG.OVERTIME_DAYS });
  initEmployeesPanel(store);
  initWastePanel();
  initEquipmentPanel();
  initShiftsPanel(store); // ميزة مستقلة: تعمل حتى لو فشل تحميل الخريطة أو بيانات النطاقات
  renderTabs();
  bindStaticEvents();
  try {
    state.data = await loadAll(store);
  } catch (err) {
    $('#panel').innerHTML = `<div class="notice error">${icon('alert', 'sm')}<span>تعذّر تحميل البيانات: ${esc(err.message)}</span></div>`;
    return;
  }
  renderPanel();
  initMap();
}

function bindStaticEvents() {
  $('#btn-toggle').addEventListener('click', () => setSheet($('#sidebar').classList.contains('collapsed') ? 'half' : 'peek'));
  initSheet({ onResize: () => { if (mapLoaded) map.resize?.(); } });
  initFullscreen({ onResize: () => { if (mapLoaded) map.resize?.(); } });
  $('#btn-export').addEventListener('click', openExport);
  $('#btn-locate').addEventListener('click', locateMe);
  $('#btn-basemap').addEventListener('click', toggleBasemap);
  renderBasemapBtn();
  $('#btn-layers').addEventListener('click', () => { const p = $('#layers-pop'); p.hidden = !p.hidden; if (!p.hidden) { renderLayersPop(); $('#pop-3d').hidden = true; } });
  const q = $('#q');
  q.addEventListener('input', () => renderSearch(q.value));
  q.addEventListener('keydown', (e) => { if (e.key === 'Escape') { q.value = ''; renderSearch(''); } });
  document.addEventListener('click', (e) => { if (!e.target.closest('#results') && e.target !== q) $('#results').hidden = true; });
  $('#results').addEventListener('click', (e) => {
    const b = e.target.closest('[data-open]');
    if (b) { const [en, id] = b.dataset.open.split(':'); $('#results').hidden = true; q.value = ''; openDetail(en, id); }
  });
  $('#panel').addEventListener('click', onPanelClick);
  // البحث في الطرق بالاسم: يحدّث القائمة فقط (لا يفقد حقل البحث تركيزه)
  $('#panel').addEventListener('input', (e) => {
    if (!e.target.matches('[data-road-q]')) return;
    state.roadQuery = e.target.value;
    state.roadLimit = 25;
    const l = $('#road-list');
    if (l) l.innerHTML = roadListHtml();
  });
}

// ---------------- التبويبات ----------------
function renderTabs() {
  $('#tabs').innerHTML = TABS.map((t) => `<button class="tab" role="tab" data-tab="${t.id}" aria-selected="${state.tab === t.id}" style="--tc:${t.color}"><span class="tab-ic">${icon(t.icon, 'sm')}</span><span>${t.label}</span></button>`).join('');
  $$('#tabs .tab').forEach((b) => b.addEventListener('click', () => {
    state.tab = b.dataset.tab; state.detail = null;
    if (state.tab !== 'neighborhoods' && state.hoodList) { state.hoodList = false; refreshHoodList(); setSelected(null, 'neighborhoods'); }
    renderTabs(); renderPanel(); $('#sidebar').classList.remove('collapsed');
  }));
}

function renderPanel() {
  const panel = $('#panel');
  if (!state.data) return;
  panel.innerHTML = state.detail ? renderDetail() : { where: renderWhere, contracts: renderContracts, neighborhoods: renderHoods, transport: renderTransport, stats: renderStats }[state.tab]();
  panel.scrollTop = 0;
}

function onPanelClick(e) {
  const open = e.target.closest('[data-open]');
  if (open) { const [en, id] = open.dataset.open.split(':'); return openDetail(en, id); }
  const chip = e.target.closest('[data-filter]');
  if (chip) { const [k, v] = chip.dataset.filter.split(':'); state.filters[k] = state.filters[k] === v ? '' : v; return renderPanelKeepScroll(); }
  // «الطرق والنقل»: تفعيل أنواع الطرق والمحطات على الخريطة، واختيار طريق بالاسم
  const rk = e.target.closest('[data-road-kind]');
  if (rk) { const k = rk.dataset.roadKind; state.layers[k] = !state.layers[k]; state.vis.roads = true; if (k === 'hoodRoads' && state.layers.hoodRoads && mapLoaded) map.getSource('roads-hood').setData(roadsInsideHoods()); applyVisibility(); return renderPanelKeepScroll(); }
  const stt = e.target.closest('[data-st-type]');
  if (stt) { const k = stt.dataset.stType; state.stationTypes[k] = !state.stationTypes[k]; renderMarkers(); return renderPanelKeepScroll(); }
  const rd = e.target.closest('[data-road]');
  if (rd) { showRoad(state.road === rd.dataset.road ? null : rd.dataset.road); return renderPanelKeepScroll(); }
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'road-more') { state.roadLimit += 25; const l = $('#road-list'); if (l) l.innerHTML = roadListHtml(); return; }
  if (act === 'road-clear') { showRoad(null); return renderPanelKeepScroll(); }
  if (act === 'back') { state.detail = null; setSelected(null); return renderPanel(); }
  if (act === 'locate') return locateMe();
  if (act === 'fit') { const d = state.detail; const row = rowOf(d.entity, d.id); if (row) flyTo(d.entity, row); }
}

function renderPanelKeepScroll() {
  const top = $('#panel').scrollTop;
  renderPanel();
  $('#panel').scrollTop = top;
}

const rowOf = (entity, id) => state.data[entity].find((r) => r.id === id);

// «نطاقي»: النطاقات المتاحة فقط (CONFIG.MY_ZONES)، وهي وحدها التي تُرسم حدودها على الخريطة
const visibleZones = () => (CONFIG.MY_ZONES?.length ? state.data.zones.filter((z) => CONFIG.MY_ZONES.includes(z.id)) : state.data.zones);
// «الأحياء»: الأحياء المتاحة في القائمة فقط (CONFIG.HOOD_LIST)
const listedHoods = () => (CONFIG.HOOD_LIST?.length ? state.data.neighborhoods.filter((n) => CONFIG.HOOD_LIST.includes(n.name)) : state.data.neighborhoods);
const hoodLabel = (name) => (/^حي\s/.test(name) ? name : `حي ${name}`);
// الأحياء الرسمية المضافة (js/realhoods.js) لا تُدرج في تفاصيل العقود حتى يبقى قسم «العقود» كما هو تمامًا
const isAddedHood = (n) => String(n.id).startsWith('hood-');

// ---------------- العناصر المشتركة ----------------
function listItem(entity, row) {
  const st = rowStyle(entity, row);
  return `<button class="list-item" data-open="${entity}:${esc(row.id)}"><span class="glyph" style="--glyph:${st.color}">${icon(st.icon)}</span><span class="grow"><div class="title">${esc(row.name)}</div><div class="sub">${esc(rowSubtitle(state.data, entity, row))}</div></span>${icon('chevron-left', 'sm')}</button>`;
}

const chip = (key, value, label, active, color) => `<button class="chip" data-filter="${key}:${value}" aria-pressed="${active}">${color ? `<span class="dot" style="--dot:${color}"></span>` : ''}${esc(label)}</button>`;

// ---------------- تبويب: نطاقي ----------------
function renderWhere() {
  const p = state.picked;
  if (!p) {
    return `<div class="where"><h2>اعرف نطاقك، أينما كنت</h2><p>حدّد موقعك تلقائيًا لمعرفة النطاق والحي، أو اضغط على أي مكان في الخريطة.</p><button class="btn" data-act="locate">${icon('locate', 'sm')}<span>حدد موقعي</span></button></div>
    <h3 class="section">نطاقات النظافة <span class="badge">${fmtNum(visibleZones().length)} ${visibleZones().length === 1 ? 'نطاق' : 'نطاقات'}</span></h3><div class="list">${visibleZones().map((z) => listItem('zones', z)).join('') || '<div class="empty">لا توجد نطاقات بعد.</div>'}</div>`;
  }
  const r = p.res;
  const inMine = !!r.zone && MY_ZONE_IDS().includes(r.zone.id);
  const head = r.zone?.name || 'خارج النطاقات المسجّلة';
  const sub = r.neighborhood ? hoodLabel(r.neighborhood.name) : r.nearest ? `أقرب حي: ${r.nearest.item.name} (على بعد ${fmtNum(Math.round(r.nearest.distance / 100) / 10)} كم)` : '';
  // الموقع يُحدَّد في الخريطة كلها؛ وإن كان خارج «نطاقي» تظهر المسافة إليه
  const mine = visibleZones()[0];
  const away = !inMine && mine?.geometry ? distanceToZoneKm(p.pt, mine.geometry) : null;
  const pos = `<div class="where-pos"><span>${icon('map-pin', 'sm')} موقعك على الخريطة</span><b class="ltr">${p.pt[1].toFixed(5)}, ${p.pt[0].toFixed(5)}</b></div>
  ${inMine ? `<div class="notice ok">${icon('check', 'sm')}<span>أنت داخل نطاقك: ${esc(mine.name)}</span></div>` : mine ? `<div class="notice">${icon('info', 'sm')}<span>أنت خارج نطاقك (${esc(mine.name)})${away !== null ? ` — يبعد عنك ${fmtNum(Math.round(away * 10) / 10)} كم` : ''}</span></div>` : ''}`;
  return `<div class="where"><h2>${esc(head)}</h2><p>${esc(sub)}</p><button class="btn" data-act="locate">${icon('locate', 'sm')}<span>حدد موقعي</span></button></div>
  ${pos}
  ${r.contract && inMine ? `<h3 class="section">العقد المسؤول</h3><div class="list">${listItem('contracts', r.contract)}</div>` : ''}
  ${r.zone ? `<h3 class="section">النطاق</h3><div class="list">${listItem('zones', r.zone)}</div>` : ''}
  ${r.neighborhood ? `<h3 class="section">الحي</h3><div class="list">${listItem('neighborhoods', r.neighborhood)}</div>` : ''}`;
}

// ---------------- تبويب: العقود ----------------
function renderContracts() {
  // عقود «النطاق الثاني (شمالي شرقي)» فقط
  const f = state.filters.contract;
  const all = myContracts();
  const rows = all.filter((c) => !f || c.status === f);
  return `<div class="chips">${chip('contract', '', `الكل (${fmtNum(all.length)})`, !f)}${Object.entries(STATUS).map(([k, s]) => chip('contract', k, `${s.label} (${fmtNum(all.filter((c) => c.status === k).length)})`, f === k, s.color)).join('')}</div>
  <div class="list">${rows.map((c) => listItem('contracts', c)).join('') || '<div class="empty">لا توجد عقود مطابقة.</div>'}</div>`;
}

// ---------------- تبويب: الأحياء ----------------
const km = (v) => fmtNum(Math.round(v * 10) / 10);
function hoodItem(n) {
  const c = hoodContainers(n);
  const rd = hoodRoads(n);
  return `<button class="list-item" data-open="neighborhoods:${esc(n.id)}"><span class="glyph" style="--glyph:${PALETTE.zone}">${icon('building')}</span><span class="grow"><div class="title">${esc(hoodLabel(n.name))}</div><div class="sub hood-sub"><span>${icon('bin', 'sm')} ${fmtNum(c.count)} حاوية</span><span>${icon('road', 'sm')} ${km(rd.km)} كم طرق</span></div></span>${icon('chevron-left', 'sm')}</button>`;
}
function renderHoods() {
  // «النطاق الثاني (شمالي شرقي)» فقط وأحياؤه الـ11
  const zone = visibleZones()[0];
  const rows = listedHoods().slice().sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  return `<div class="zone-head" style="--zc:${PALETTE.zone}"><span class="dot" style="--dot:${PALETTE.zone}"></span><b>${esc(zone?.name || 'النطاق')}</b><span class="badge">${fmtNum(rows.length)} حي</span></div>
  <div class="list">${rows.map(hoodItem).join('') || '<div class="empty">لا توجد أحياء.</div>'}</div>`;
}

// ---------------- تبويب: الطرق والنقل ----------------
const toggleRow = (attr, key, on, color, ic, label, sub) => `<button type="button" class="tr-toggle ${on ? 'on' : ''}" ${attr}="${key}" aria-pressed="${on}" style="--tc:${color}"><span class="tr-icon">${icon(ic, 'sm')}</span><span class="tr-text"><b>${esc(label)}</b>${sub ? `<small>${sub}</small>` : ''}</span><span class="tr-switch" aria-hidden="true"><i></i></span></button>`;
function roadListHtml() {
  const q = state.roadQuery.trim();
  const all = namedRoads(clippedReferenceRoads());
  const rows = q ? all.filter((r) => r.name.includes(q)) : all;
  const kindC = Object.fromEntries(ROAD_KINDS.map((k) => [k.key, k.color]));
  const items = rows.slice(0, state.roadLimit).map((r) => `<button class="list-item road-item ${state.road === r.name ? 'active' : ''}" data-road="${esc(r.name)}"><span class="glyph" style="--glyph:${kindC[r.kind]}">${icon(r.kind === 'main' ? 'highway' : r.kind === 'secondary' ? 'road' : 'road-other')}</span><span class="grow"><div class="title">${esc(r.name)}</div><div class="sub">${esc(ROAD_KINDS.find((k) => k.key === r.kind).label)} · ${km(r.km)} كم داخل النطاق</div></span>${state.road === r.name ? `<span class="badge">على الخريطة</span>` : icon('eye', 'sm')}</button>`).join('');
  const more = rows.length > state.roadLimit ? `<button class="btn sm" data-act="road-more">عرض المزيد (${fmtNum(rows.length - state.roadLimit)})</button>` : '';
  return `<div class="list">${items || '<div class="empty">لا توجد طرق بهذا الاسم.</div>'}</div>${more}`;
}
function renderTransport() {
  const ref = clippedReferenceRoads();
  const rk = zoneRoadKm(ref);
  const named = namedRoads(ref);
  const sts = myStations();
  const stOf = (t) => sts.filter((s) => s.type === t);
  return `<p class="shift-hint" style="margin:0 0 8px">${icon('info', 'sm')} كل الطرق والمحطات مخفية على الخريطة — فعّل ما تريد من هنا.</p>
  <h3 class="section" style="margin-top:0">طبقات الطرق</h3>
  <div class="tr-toggles">${ROAD_KINDS.map((k) => toggleRow('data-road-kind', k.key, state.layers[k.key], k.color, k.icon, k.label, `${km(rk.byKind[k.key])} كم`)).join('')}
  ${toggleRow('data-road-kind', 'hoodRoads', state.layers.hoodRoads, PALETTE.roadHood, 'hood-roads', 'الطرق داخل الأحياء', 'داخل الأحياء الـ11')}</div>
  <h3 class="section">الطرق بالاسم <span class="badge" style="--badge:var(--c-text-muted)">${fmtNum(named.length)}</span></h3>
  <div class="search road-search">${icon('search', 'sm')}<input class="input" type="search" data-road-q placeholder="ابحث عن طريق بالاسم…" value="${esc(state.roadQuery)}" aria-label="بحث في الطرق"></div>
  ${state.road ? `<button class="btn sm ghost" data-act="road-clear">${icon('x', 'sm')}<span>إخفاء «${esc(state.road)}»</span></button>` : ''}
  <div id="road-list">${roadListHtml()}</div>
  <h3 class="section">المحطات والمستودعات</h3>
  <div class="tr-toggles">${Object.entries(STATION_TYPES).map(([k, t]) => toggleRow('data-st-type', k, state.stationTypes[k], t.color, t.icon, { transfer: 'محطات الترحيل', depot: 'المستودع والمعدات', bus: 'محطات نقل العمال' }[k] || t.label, `${fmtNum(stOf(k).length)} على الخريطة`)).join('')}</div>
  <div class="list">${sts.map((s) => listItem('stations', s)).join('') || '<div class="empty">لا توجد محطات في النطاق.</div>'}</div>`;
}

// ---------------- تبويب: إحصائيات (النطاق الثاني فقط) ----------------
function renderStats() {
  const tile = (text, l, ic) => `<div class="stat">${ic ? `<i class="stat-ic">${icon(ic, 'sm')}</i>` : ''}<b>${text}</b><span>${l}</span></div>`;
  const n = fmtNum;
  const zone = visibleZones()[0];
  const cs = myContracts();
  const hoods = listedHoods();
  const sts = myStations();
  const rk = zoneRoadKm(clippedReferenceRoads());
  const wf = buildWorkforce();
  const eqTotal = EQUIPMENT_GROUPS.reduce((a, g) => a + g.items.reduce((x, i) => x + i.count, 0), 0);
  const routesKm = TRUCK_ROUTES.reduce((a, r) => a + r.length_m, 0) / 1000;
  const hoodRows = hoods.map((h) => ({ h, c: hoodContainers(h).count, r: hoodRoads(h).km })).sort((a, b) => b.c - a.c || b.r - a.r);
  const maxC = Math.max(1, ...hoodRows.map((x) => x.c));
  const maxR = Math.max(1, ...hoodRows.map((x) => x.r));
  const bar = (label, val, txt, max, color) => `<div class="bar-row"><span>${label}</span><b>${txt}</b><div class="bar" style="--bar:${color}"><i style="width:${Math.round((val / max) * 100)}%"></i></div></div>`;
  return `<div class="zone-head" style="--zc:${PALETTE.zone}"><span class="dot" style="--dot:${PALETTE.zone}"></span><b>${esc(zone?.name || '')}</b><span class="badge">${n(Math.round(areaKm2(zone?.geometry)))} كم²</span></div>
  <div class="stat-grid">
    ${tile(`${n(cs.filter((c) => c.status === 'active').length)} / ${n(cs.length)}`, 'عقود سارية', 'file-text')}
    ${tile(n(hoods.length), 'حي', 'building')}
    ${tile(n(CONTAINER_TOTAL), 'حاوية', 'bin')}
    ${tile(n(TRUCK_ROUTES.length), 'ناقلة على مسارات', 'truck')}
    ${tile(km(routesKm), 'كم مسارات الناقلات', 'route')}
    ${tile(km(rk.km), 'كم طرق داخل النطاق', 'road')}
    ${tile(n(wf.total), 'موظف', 'users')}
    ${tile(n(eqTotal), 'قطعة معدات', 'screwdriver')}
    ${tile(n(sts.length), 'محطة ومستودع', 'warehouse')}
  </div>
  <h3 class="section">الحاويات حسب الحي</h3>
  ${hoodRows.map((x) => bar(esc(hoodLabel(x.h.name)), x.c, n(x.c), maxC, PALETTE.container || '#2bb39a')).join('')}
  <h3 class="section">أطوال الطرق حسب الحي (كم)</h3>
  ${hoodRows.slice().sort((a, b) => b.r - a.r).map((x) => bar(esc(hoodLabel(x.h.name)), x.r, km(x.r), maxR, PALETTE.roadSecondary)).join('')}
  <h3 class="section">الطرق داخل النطاق حسب النوع (كم)</h3>
  ${ROAD_KINDS.map((k) => bar(esc(k.label), rk.byKind[k.key], km(rk.byKind[k.key]), Math.max(1, rk.km), k.color)).join('')}
  <h3 class="section">المحطات حسب النوع</h3>
  ${Object.entries(STATION_TYPES).map(([k, t]) => { const c = sts.filter((s) => s.type === k).length; return bar(`${icon(t.icon, 'sm')} ${esc(t.label)}`, c, n(c), Math.max(1, sts.length), t.color); }).join('')}`;
}

// ---------------- التفاصيل ----------------
function openDetail(entity, id) {
  const row = rowOf(entity, id);
  if (!row) return;
  state.detail = { entity, id };
  renderPanel();
  $('#sidebar').classList.remove('collapsed');
  flyTo(entity, row);
}

function renderDetail() {
  const { entity, id } = state.detail;
  const row = rowOf(entity, id);
  const def = ENTITIES[entity];
  if (!row) return '<div class="empty">العنصر غير موجود.</div>';
  const st = rowStyle(entity, row);
  const kv = def.fields.filter((f) => f.key !== 'name' && row[f.key] !== undefined && row[f.key] !== '').map((f) => {
    let val = esc(fieldText(state.data, f, row));
    if (f.key === 'status' && entity === 'contracts') val = statusBadge(STATUS, row.status);
    if (f.type === 'ref') val = `<button class="btn sm" data-open="${f.ref}:${esc(row[f.key])}">${esc(refName(state.data, f.ref, row[f.key]))}</button>`;
    if (f.type === 'color') val = `<span class="dot" style="--dot:${esc(row[f.key])}"></span> ${esc(row[f.key])}`;
    return `<dt>${esc(f.label)}</dt><dd>${val}</dd>`;
  }).join('');
  let extra = '';
  if (entity === 'zones') {
    const cs = state.data.contracts.filter((c) => c.zone_id === id);
    const ns = state.data.neighborhoods.filter((n) => n.zone_id === id);
    extra = `${cs.length ? `<h3 class="section">العقود</h3><div class="list">${cs.map((c) => listItem('contracts', c)).join('')}</div>` : ''}${ns.length ? `<h3 class="section">الأحياء (${fmtNum(ns.length)})</h3><div class="list">${ns.map((n) => listItem('neighborhoods', n)).join('')}</div>` : ''}`;
  }
  if (entity === 'contracts') {
    // أحياء «النطاق الثاني» الـ11 المشمولة بالعقد
    const ns = MY_ZONE_IDS().includes(row.zone_id) ? listedHoods() : [];
    extra = ns.length ? `<h3 class="section">الأحياء المشمولة (${fmtNum(ns.length)})</h3><div class="list">${ns.map(hoodItem).join('')}</div>` : '';
  }
  if (entity === 'neighborhoods') {
    const c = hoodContainers(row);
    const rd = hoodRoads(row);
    const tile = (b, l, ic) => `<div class="stat"><i class="stat-ic">${icon(ic, 'sm')}</i><b>${b}</b><span>${l}</span></div>`;
    extra = `<div class="stat-grid hood-stats" style="margin-top:12px">${tile(fmtNum(c.count), 'حاوية داخل الحي', 'bin')}${tile(km(rd.km), 'كم أطوال الطرق', 'road')}${tile(km(areaKm2(row.geometry)), 'كم² مساحة الحي', 'building')}${tile(fmtNum(rd.names), 'طريق مسمّى', 'route')}</div>
    <h3 class="section">الحاويات حسب الحجم</h3>
    ${BIN_SIZES.map((s) => `<div class="bar-row"><span><span class="dot" style="--dot:${s.color}"></span> ${esc(s.label)} <small style="color:var(--c-text-muted)">(${esc(s.range)})</small></span><b>${fmtNum(c.bySize[s.key])}</b><div class="bar" style="--bar:${s.color}"><i style="width:${c.count ? Math.round((c.bySize[s.key] / c.count) * 100) : 0}%"></i></div></div>`).join('')}
    <h3 class="section">الطرق داخل الحي حسب النوع (كم)</h3>
    ${ROAD_KINDS.map((k) => `<div class="bar-row"><span>${esc(k.label)}</span><b>${km(rd.byKind[k.key])}</b><div class="bar" style="--bar:${k.color}"><i style="width:${rd.km ? Math.round((rd.byKind[k.key] / rd.km) * 100) : 0}%"></i></div></div>`).join('')}`;
  }
  if (entity === 'stations' && state.stationTypes[row.type] === false) { state.stationTypes[row.type] = true; renderMarkers(); }
  return `<button class="btn sm ghost" data-act="back">${icon('chevron-right', 'sm')}<span>رجوع</span></button>
  <div class="card" style="margin-top:8px"><div style="display:flex;gap:12px;align-items:center"><span class="glyph" style="--glyph:${st.color}">${icon(st.icon)}</span><div><div style="font-size:var(--fs-lg);font-weight:700">${esc(row.name)}</div><div class="sub" style="color:var(--c-text-muted);font-size:var(--fs-sm)">${esc(def.singular)}</div></div></div>
  <dl class="kv">${kv}</dl><button class="btn sm" data-act="fit">${icon('map-pin', 'sm')}<span>عرض على الخريطة</span></button></div>${extra}`;
}

// ---------------- البحث ----------------
function renderSearch(text) {
  const box = $('#results');
  if (!text.trim()) { box.hidden = true; return; }
  // تحت حقل البحث مباشرة مهما تغيّر ارتفاع ما فوقه (مقبض السحب في الجوال، الملاحظة التجريبية)
  box.style.top = `${Math.round($('#q').getBoundingClientRect().bottom - $('#sidebar').getBoundingClientRect().top + 6)}px`;
  // نتائج البحث من «النطاق الثاني» فقط
  const mineIds = MY_ZONE_IDS();
  const hoodIds = new Set(listedHoods().map((h) => h.id));
  const ok = ({ entity, row }) => (entity === 'contracts' || entity === 'stations' ? mineIds.includes(row.zone_id) : entity === 'zones' ? mineIds.includes(row.id) : entity === 'neighborhoods' ? hoodIds.has(row.id) : entity === 'roads' ? !/^r\d+$/.test(row.id) : true);
  const found = searchAll(state.data, text, 60).filter(ok).slice(0, 10);
  box.innerHTML = found.length ? `<div class="list">${found.map(({ entity, row }) => listItem(entity, row)).join('')}</div>` : '<div class="empty">لا توجد نتائج.</div>';
  box.hidden = false;
}

// ---------------- التصدير ----------------
function openExport() {
  if (!state.data) return;
  const items = [
    `<button class="list-item" data-exp="geojson"><span class="glyph">${icon('map')}</span><span class="grow"><div class="title">كل الطبقات (GeoJSON)</div><div class="sub">للاستخدام في QGIS وغيره</div></span></button>`,
    ...ENTITY_KEYS.map((k) => `<button class="list-item" data-exp="csv:${k}"><span class="glyph">${icon(ENTITIES[k].icon)}</span><span class="grow"><div class="title">${ENTITIES[k].label} (CSV)</div><div class="sub">${fmtNum(state.data[k].length)} سجل · يفتح في Excel</div></span></button>`),
  ];
  openModal({
    title: 'تصدير البيانات',
    body: `<div class="list">${items.join('')}</div>`,
    onMount: (el, close) => el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-exp]');
      if (!b) return;
      const [kind, key] = b.dataset.exp.split(':');
      if (kind === 'geojson') download('nitaqat-makkah.geojson', JSON.stringify(toGeoJSON(state.data)), 'application/geo+json');
      else download(`nitaqat-${key}.csv`, toCSV(key, state.data[key]), 'text/csv;charset=utf-8');
      toast('تم التصدير');
      close();
    }),
  });
}

// ---------------- الخريطة ----------------
function geoFC(entity, props, rows = state.data[entity]) {
  return { type: 'FeatureCollection', features: rows.filter((r) => r.geometry).map((r) => ({ type: 'Feature', properties: { id: r.id, name: r.name, ...props(r) }, geometry: r.geometry })) };
}

function initMap() {
  const note = $('#map-note');
  if (!window.maplibregl) {
    note.hidden = false;
    note.innerHTML = '<div><p>تعذّر تحميل مكتبة الخريطة (تحقق من الاتصال بالإنترنت).</p><p>القوائم والبحث والإحصائيات تعمل بشكل طبيعي.</p></div>';
    return;
  }
  // خريطة الموقع المرجعي نفسها: MapLibre 5 بإسقاط الكرة الأرضية، صور Esri الفضائية افتراضيًا مع خيار OpenStreetMap
  const style = {
    version: 8,
    sources: {
      satellite: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 19, attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' },
      // خريطة شوارع بنمط خرائط قوقل (بدون صور أقمار صناعية) — Esri World Street Map، بلا مفتاح وتعمل عند فتح الملف محليًا
      streets: { type: 'raster', tiles: BASEMAPS.streets.tiles, tileSize: 256, maxzoom: 19, attribution: 'Tiles © Esri — Esri, HERE, Garmin, © OpenStreetMap contributors' },
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#142c36' } },
      { id: 'satellite', type: 'raster', source: 'satellite' },
      { id: 'streets', type: 'raster', source: 'streets', layout: { visibility: 'none' } },
    ],
  };
  try {
    map = new maplibregl.Map({ container: 'map', style, center: CONFIG.MAP_CENTER, zoom: 1.1, minZoom: 0, maxZoom: 19, attributionControl: { compact: true } });
  } catch (err) {
    note.hidden = false;
    note.textContent = 'تعذّر تشغيل الخريطة على هذا المتصفح.';
    return;
  }
  map.on('style.load', () => map.setProjection?.({ type: 'globe' }));
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
  map.on('load', () => {
    mapLoaded = true;
    init3D(map); // زر 3D تحت أيقونة الطبقات
    const empty = { type: 'FeatureCollection', features: [] };
    ['zones', 'hoods', 'roads', 'roads-ref', 'roads-hood', 'truck-routes', 'containers', 'trucks', 'hood-list', 'selected', 'hood-detail'].forEach((s) => map.addSource(s, { type: 'geojson', data: empty }));
    // رسومات واقعية (منظر علوي) للناقلات والحاويات — تدور مع الطريق وتكبر قليلًا مع التقريب
    map.addImage?.('truck-1', drawTruck(1), { pixelRatio: 2 });
    map.addImage?.('truck-2', drawTruck(2), { pixelRatio: 2 });
    for (const c of ['green', 'grey']) { map.addImage?.('bin-' + c, drawContainer(c), { pixelRatio: 2 }); map.addImage?.('bin-' + c + '-open', drawContainer(c, true), { pixelRatio: 2 }); }
    const zoomed = (a, b, c, d) => ['interpolate', ['linear'], ['zoom'], a, b, c, d];
    // حدود «نطاقي» بلوحة ألوان واحدة متناسقة (PALETTE في js/mapart.js)
    map.addLayer({ id: 'zones-fill', type: 'fill', source: 'zones', paint: { 'fill-color': PALETTE.zoneFill, 'fill-opacity': 0.12 } });
    map.addLayer({ id: 'zones-casing', type: 'line', source: 'zones', layout: { 'line-join': 'round' }, paint: { 'line-color': '#0b1f1a', 'line-width': 6, 'line-opacity': 0.35 } });
    map.addLayer({ id: 'zones-line', type: 'line', source: 'zones', layout: { 'line-join': 'round' }, paint: { 'line-color': PALETTE.zone, 'line-width': 2.5 } });
    map.addLayer({ id: 'hoods-fill', type: 'fill', source: 'hoods', paint: { 'fill-color': '#ffffff', 'fill-opacity': 0.08 } });
    map.addLayer({ id: 'hoods-line', type: 'line', source: 'hoods', paint: { 'line-color': '#14231d', 'line-width': 1.2, 'line-dasharray': [2, 2] } });
    // الطرق الأصلية المقصوصة بحدود «شمالي شرقي»: لون لكل نوع، وكل نوع يُفعَّل من أيقونته
    map.addLayer({ id: 'roads-ref-line', type: 'line', source: 'roads-ref', filter: roadTypeFilter(), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: {
      'line-color': ['match', ['coalesce', ['get', 'road_type'], 'unknown'], 'main', PALETTE.roadMain, 'secondary', PALETTE.roadSecondary, 'pedestrian', PALETTE.roadPedestrian, PALETTE.roadOther],
      'line-width': ['interpolate', ['linear'], ['zoom'], 10, ['match', ['get', 'road_type'], 'main', 1.6, 0.5], 16, ['match', ['get', 'road_type'], 'main', 4.5, 2]],
      'line-opacity': 0.8 } });
    map.addLayer({ id: 'roads-hood-line', type: 'line', source: 'roads-hood', layout: { 'line-cap': 'round', 'line-join': 'round', visibility: 'none' }, paint: { 'line-color': PALETTE.roadHood, 'line-width': zoomed(10, 0.7, 16, 2.6), 'line-opacity': 0.95 } });
    map.addLayer({ id: 'roads-line', type: 'line', source: 'roads', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': ['get', 'width'] } });
    // الخطوط الفاصلة بين الأحياء: دائمًا ظاهرة، رفيعة فوق ظل داكن خفيف
    map.addLayer({ id: 'hood-list-fill', type: 'fill', source: 'hood-list', paint: { 'fill-color': PALETTE.hoodLine, 'fill-opacity': 0.04 } });
    map.addLayer({ id: 'hood-list-casing', type: 'line', source: 'hood-list', layout: { 'line-join': 'round' }, paint: { 'line-color': '#0b1f1a', 'line-width': zoomed(10, 2.4, 16, 4), 'line-opacity': 0.35 } });
    map.addLayer({ id: 'hood-list-line', type: 'line', source: 'hood-list', layout: { 'line-join': 'round' }, paint: { 'line-color': PALETTE.hoodLine, 'line-width': zoomed(10, 1, 16, 2), 'line-opacity': 0.9 } });
    // مسارات الناقلات: خط رفيع بلون مميّز
    map.addLayer({ id: 'truck-routes-casing', type: 'line', source: 'truck-routes', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': PALETTE.routeCasing, 'line-width': zoomed(10, 2.6, 16, 5), 'line-opacity': 0.55 } });
    map.addLayer({ id: 'truck-routes-line', type: 'line', source: 'truck-routes', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': PALETTE.route, 'line-width': zoomed(10, 1.3, 16, 2.8) } });
    map.addLayer({ id: 'sel-fill', type: 'fill', source: 'selected', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': '#b7791f', 'fill-opacity': 0.25 } });
    map.addLayer({ id: 'sel-line', type: 'line', source: 'selected', filter: ['!=', ['geometry-type'], 'Point'], paint: { 'line-color': '#b7791f', 'line-width': 5 } });
    map.addLayer({ id: 'hood-detail-fill', type: 'fill', source: 'hood-detail', paint: { 'fill-color': PALETTE.hoodSelect, 'fill-opacity': 0.16 } });
    map.addLayer({ id: 'hood-detail-line', type: 'line', source: 'hood-detail', paint: { 'line-color': PALETTE.hoodSelect, 'line-width': 3 } });
    // الحاويات والناقلات: رموز مرسومة على الخريطة نفسها (تكبر بشكل بسيط مع التقريب)
    map.addLayer({ id: 'containers', type: 'symbol', source: 'containers', minzoom: 11, layout: { 'icon-image': ['case', ['get', 'open'], ['concat', ['get', 'icon'], '-open'], ['get', 'icon']], 'icon-size': ['interpolate', ['linear'], ['zoom'], 11, ['*', ['get', 'scale'], ['case', ['get', 'open'], 0.42, 0.36]], 14, ['*', ['get', 'scale'], ['case', ['get', 'open'], 0.58, 0.5]], 18, ['*', ['get', 'scale'], ['case', ['get', 'open'], 0.82, 0.74]]], 'icon-rotate': ['get', 'bearing'], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true } });
    map.addLayer({ id: 'trucks', type: 'symbol', source: 'trucks', layout: { 'icon-image': ['get', 'icon'], 'icon-size': ['interpolate', ['linear'], ['zoom'], 10, 0.32, 13, 0.45, 15, 0.65, 18, 0.95], 'icon-rotate': ['get', 'bearing'], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true } });
    map.on('mousemove', (e) => { const f = map.queryRenderedFeatures?.(e.point, { layers: ['trucks'] }); map.getCanvas().style.cursor = f?.length ? 'pointer' : 'crosshair'; });
    map.on('click', (e) => {
      const truck = map.queryRenderedFeatures?.(e.point, { layers: ['trucks'] })?.[0];
      if (truck) { const p = truck.properties; return toast(`ناقلة ${p.n} · ${p.route} · ${p.status}`); }
      const pt = [e.lngLat.lng, e.lngLat.lat];
      // كالموقع المرجعي: النقر على حي ظاهر يختاره، وإلا يُحدَّد الموقع في «نطاقي»
      const hit = state.hoodList && listedHoods().find((n) => pointInPolygon(pt, n.geometry));
      if (hit) return openDetail('neighborhoods', hit.id);
      pickPoint(pt);
    });
    map.on('zoom', updateZoomClass);
    map.getCanvas().style.cursor = 'crosshair';
    refreshMapData();
    updateZoomClass();
    // يبدأ بالكرة الأرضية ثم يطير إلى مكة المكرمة
    if (!state.detail && !state.picked) map.flyTo({ center: CONFIG.MAP_CENTER, zoom: CONFIG.MAP_ZOOM, duration: 2500, essential: true });
  });
}

// ---- قصّ الطرق بحدود النطاق (CONFIG.ROADS_CLIP_ZONE) — قصّ هندسي فعلي للهندسة الأصلية ----
let clipCache = { key: '', ref: null };
const clipZone = () => (CONFIG.ROADS_CLIP_ZONE ? rowOf('zones', CONFIG.ROADS_CLIP_ZONE) : null);
function clipRows(rows, props) {
  const z = clipZone();
  if (!CONFIG.ROADS_CLIP_ZONE) return geoFC('roads', props, rows);
  if (!z?.geometry) return { type: 'FeatureCollection', features: [] }; // الحد غير موجود: لا تُعرض طرق خارج حدّ معروف
  const features = [];
  for (const r of rows) {
    const g = r.geometry && clipLineToPolygon(r.geometry, z.geometry);
    if (g) features.push({ type: 'Feature', properties: { id: r.id, name: r.name, ...props(r) }, geometry: g });
  }
  return { type: 'FeatureCollection', features };
}
function clippedReferenceRoads() {
  const z = clipZone();
  if (!z?.geometry) return { type: 'FeatureCollection', features: [] };
  const key = JSON.stringify(z.geometry);
  if (clipCache.key !== key) {
    const features = [];
    for (const f of NE_ROADS_SOURCE.features) {
      const g = clipLineToPolygon(f.geometry, z.geometry);
      if (g) features.push({ type: 'Feature', id: f.id, properties: f.properties, geometry: g });
    }
    clipCache = { key, ref: { type: 'FeatureCollection', features } };
  }
  return clipCache.ref;
}

function refreshMapData() {
  if (!mapLoaded) return;
  map.getSource('zones').setData(geoFC('zones', (r) => ({ color: r.color }), visibleZones()));
  map.getSource('hoods').setData(geoFC('neighborhoods', () => ({})));
  // الطرق التجريبية المولَّدة (r1…r10: الدائرية والرئيسية) لا تُرسم فوق الأحياء؛ تبقى الطرق الأصلية وما يضيفه المدير
  map.getSource('roads').setData(clipRows(state.data.roads.filter((r) => !/^r\d+$/.test(r.id)), (r) => ({ color: ROAD_TYPES[r.type]?.color || '#6b7280', width: ROAD_TYPES[r.type]?.width || 3 })));
  map.getSource('roads-ref').setData(clippedReferenceRoads());
  map.getSource('truck-routes').setData({ type: 'FeatureCollection', features: TRUCK_ROUTES.map((r) => ({ type: 'Feature', properties: { id: r.id, name: r.name }, geometry: r.geometry })) });
  map.getSource('containers').setData(containersFC());
  if (state.layers.hoodRoads) map.getSource('roads-hood').setData(roadsInsideHoods());
  refreshHoodList();
  applyVisibility();
  renderMarkers();
}

// فلتر أنواع الطرق المفعّلة من الأيقونات
const ROAD_TYPE_KEYS = ['main', 'secondary', 'unknown']; // ممرات المشاة لا تُعرض
function roadTypeFilter() {
  const on = ROAD_TYPE_KEYS.filter((k) => state.layers[k]);
  return ['in', ['coalesce', ['get', 'road_type'], 'unknown'], ['literal', on.length ? on : ['__none__']]];
}

function applyVisibility() {
  if (!mapLoaded) return;
  const show = (ids, on) => ids.forEach((id) => map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none'));
  show(['zones-fill', 'zones-casing', 'zones-line'], state.vis.zones);
  show(['hoods-fill', 'hoods-line'], state.vis.neighborhoods);
  show(['roads-line', 'roads-ref-line'], state.vis.roads);
  map.setFilter?.('roads-ref-line', roadTypeFilter());
  show(['roads-hood-line'], state.vis.roads && state.layers.hoodRoads);
  show(['truck-routes-casing', 'truck-routes-line'], state.vis.stations && state.layers.routes);
  show(['trucks'], state.vis.stations && state.layers.trucks);
  show(['containers'], state.layers.containers);
  renderMarkers();
  renderLayerBar();
}

// الخطوط الفاصلة بين الأحياء الـ11: ظاهرة دائمًا. (state.hoodList يحدد فقط إن كان النقر على حي يختاره)
function refreshHoodList() {
  if (!mapLoaded) return;
  map.getSource('hood-list').setData(geoFC('neighborhoods', () => ({}), listedHoods()));
}

// ---- الطرق داخل الأحياء: قصّ هندسي للطرق الأصلية بحدود كل حي من الأحياء الـ11 (يُحسب عند أول تفعيل) ----
let hoodRoadsCache = { key: '', fc: null };
function roadsInsideHoods() {
  const hoods = listedHoods();
  const key = clipCache.key + '|' + hoods.map((h) => h.id).join();
  if (hoodRoadsCache.key !== key) {
    const boxes = hoods.map((h) => ({ g: h.geometry, b: bbox([h.geometry]) }));
    const features = [];
    for (const f of clippedReferenceRoads().features) {
      const fb = bbox([f.geometry]);
      for (const h of boxes) {
        if (fb[0] > h.b[2] || fb[2] < h.b[0] || fb[1] > h.b[3] || fb[3] < h.b[1]) continue;
        const g = clipLineToPolygon(f.geometry, h.g);
        if (g && f.properties.road_type !== 'pedestrian') features.push({ type: 'Feature', properties: { road_type: f.properties.road_type }, geometry: g });
      }
    }
    hoodRoadsCache = { key, fc: { type: 'FeatureCollection', features } };
  }
  return hoodRoadsCache.fc;
}

// ---- الحاويات: لكل مسار حاوياته على جانب الطريق (js/truckroutes.js). تنفتح حين تفرغها الناقلة ----
const bearingOf = (a, b) => (Math.atan2((b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), b[1] - a[1]) * 180) / Math.PI;
let openBins = new Set();
// حجم أيقونة الحاوية حسب فئة حجمها (كبيرة/متوسطة/صغيرة) — نفس بيانات نافذة النفايات
const BIN_SCALE = Object.fromEntries(BIN_SIZES.map((s) => [s.key, s.scale]));
function containersFC() {
  return { type: 'FeatureCollection', features: BINS.map((c) => ({ type: 'Feature', properties: { id: c.id, route: c.route, icon: 'bin-' + c.color, size: c.size, yards: c.yards, scale: BIN_SCALE[c.size] || 1, bearing: c.bearing + 90, open: openBins.has(c.id) }, geometry: { type: 'Point', coordinates: c.coordinates } })) };
}
// ---- شريط أيقونات الطبقات (مسارات، أنواع الطرق، الطرق داخل الأحياء، الحاويات) ----
function renderLayerBar() {
  const bar = $('#layer-bar');
  if (!bar) return;
  bar.innerHTML = LAYER_BAR.map((b) => `<button type="button" class="layer-btn ${state.layers[b.k] ? 'on' : ''}" data-layer="${b.k}" style="--lc:${b.color}" aria-pressed="${!!state.layers[b.k]}" title="${esc(b.label)}" aria-label="${esc(b.label)}">${icon(b.icon, 'sm')}<span class="layer-tip">${esc(b.label)}</span></button>`).join('');
  bar.onclick = (e) => {
    const k = e.target.closest('[data-layer]')?.dataset.layer;
    if (!k) return;
    state.layers[k] = !state.layers[k];
    if (k === 'hoodRoads' && state.layers.hoodRoads && mapLoaded) map.getSource('roads-hood').setData(roadsInsideHoods());
    if (ROAD_TYPE_KEYS.includes(k) || k === 'hoodRoads') state.vis.roads = true;
    applyVisibility();
    toast(`${LAYER_BAR.find((b) => b.k === k).label}: ${state.layers[k] ? 'ظاهرة' : 'مخفية'}`);
  };
}

function el(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }

function renderMarkers() {
  if (!mapLoaded) return;
  for (const k of ['stations', 'zoneLabels', 'hoodLabels', 'routeEnds']) { markers[k].forEach((m) => m.remove()); markers[k] = []; }
  // لا ملصقات على الخريطة: فقط كلمتا «البداية» و«النهاية» متحركتان عند طرفي كل مسار
  if (state.vis.stations && state.layers.routes) {
    const add = (node, pt) => markers.routeEnds.push(new maplibregl.Marker({ element: node, anchor: 'bottom' }).setLngLat(pt).addTo(map));
    TRUCK_ROUTES.forEach((r, i) => {
      const c = r.geometry.coordinates;
      const word = (cls, text) => el(`<div class="route-end ${cls}" style="--d:${(i * 0.35).toFixed(2)}s" title="${esc(r.name)}"><span class="re-text">${text}</span><span class="re-dot"></span></div>`);
      add(word('start', 'البداية'), c[0]);
      add(word('end', 'النهاية'), c[c.length - 1]);
    });
  }
  // علامات المحطات (ترحيل، مستودع ومعدات، نقل عمال) لـ«النطاق الثاني»: تظهر فقط لما يُفعَّل نوعها من «الطرق والنقل»
  for (const s of myStations()) {
    if (!state.stationTypes[s.type] || s.geometry?.type !== 'Point') continue;
    const t = STATION_TYPES[s.type] || {};
    const node = el(`<button type="button" class="st-marker" data-id="${esc(s.id)}" style="--sc:${t.color || '#176950'}" title="${esc(s.name)}" aria-label="${esc(s.name)}"><span class="st-pin">${icon(t.icon || 'map-pin', 'sm')}</span><span class="st-label">${esc(s.name)}</span></button>`);
    node.addEventListener('click', (e) => { e.stopPropagation(); openDetail('stations', s.id); });
    markers.stations.push(new maplibregl.Marker({ element: node, anchor: 'bottom' }).setLngLat(s.geometry.coordinates).addTo(map));
  }
  // الناقلات: أسطول مستقل، ناقلة لكل مسار (رمز مرسوم على الخريطة، طبقة trucks)
  if (!fleet.length) fleet = TRUCK_ROUTES.map((r, i) => buildTruck(r, i));
  startTrucks();
  updateZoomClass();
}

// ---- حركة الناقلات الواقعية ----
// كل ناقلة: تنطلق من «البداية»، تتسارع وتتباطأ بسلاسة، تتوقف عند كل حاوية من حاويات مسارها لتفرغها (تنفتح الحاوية)،
// تنتظر عند «النهاية» ثم تعود إلى البداية دون توقف، وتكرر ذلك باستمرار. الاتجاه يتبع انحناء الطريق.
const TIME_SCALE = 4; // تسريع العرض
const ACCEL_S = 2.2; // زمن التسارع/التباطؤ (ثانية حقيقية قبل التسريع)
const DWELL_BIN = 9, DWELL_END = 14; // ثوانٍ حقيقية عند الحاوية وعند طرفي المسار
let fleet = [];
const pathCache = new Map();
function truckPath(route) {
  if (!pathCache.has(route.id)) {
    const c = route.geometry.coordinates; const cum = [0];
    for (let i = 1; i < c.length; i++) cum.push(cum[i - 1] + haversine(c[i - 1], c[i]));
    pathCache.set(route.id, { c, cum, len: cum[cum.length - 1] });
  }
  return pathCache.get(route.id);
}
function pointAt(p, d) {
  d = Math.max(0, Math.min(p.len, d));
  let lo = 0, hi = p.cum.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (p.cum[mid] <= d) lo = mid; else hi = mid; }
  const seg = p.cum[hi] - p.cum[lo] || 1, t = (d - p.cum[lo]) / seg, a = p.c[lo], b = p.c[hi];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}
// موضع على مقطع حركة بسرعة قصوى v وتسارع منتظم (منحنى سرعة شبه منحرف)
function legTime(D, v, ta) { return D >= v * ta ? D / v + ta : 2 * Math.sqrt((D * ta) / v); }
function legPos(D, v, ta, T, t) {
  const a = v / ta;
  if (D >= v * ta) { if (t < ta) return 0.5 * a * t * t; if (t < T - ta) return 0.5 * a * ta * ta + v * (t - ta); const r = T - t; return D - 0.5 * a * r * r; }
  const h = T / 2; if (t < h) return 0.5 * a * t * t; const r = T - t; return D - 0.5 * a * r * r;
}
function buildTruck(route, i) {
  const path = truckPath(route), v = route.speed * TIME_SCALE, ta = ACCEL_S, bins = BINS.filter((c) => c.route === route.id);
  const plan = []; let t = 0;
  const move = (from, to, status) => { const T = legTime(Math.abs(to - from), v, ta); plan.push({ kind: 'move', t0: t, t1: t + T, from, to, status }); t += T; };
  const dwell = (at, secs, status, bin) => { plan.push({ kind: 'dwell', t0: t, t1: t + secs / TIME_SCALE * 1, at, status, bin }); t += secs / TIME_SCALE; };
  let pos = 0;
  dwell(0, DWELL_END, 'عند نقطة البداية');
  for (const b of bins) { move(pos, b.d, 'في الطريق إلى الحاوية'); dwell(b.d, DWELL_BIN, 'تفرغ حاوية', b.id); pos = b.d; }
  move(pos, path.len, 'في الطريق إلى النهاية');
  dwell(path.len, DWELL_END, 'عند نقطة النهاية');
  move(path.len, 0, 'عائدة إلى البداية');
  // بداية عشوائية في الدورة (بذرة ثابتة لكل ناقلة) حتى لا تتحرك الناقلات متزامنة
  const phase = seededRandom(9001 + i * 131)() * t;
  return { id: 'truck-' + (i + 1), n: i + 1, route, path, plan, cycle: t, phase, icon: 'truck-' + (route.variant || 1), heading: 0 };
}
function truckAt(tr, nowS) {
  const t = (nowS + tr.phase) % tr.cycle;
  const step = tr.plan.find((p) => t >= p.t0 && t < p.t1) || tr.plan[tr.plan.length - 1];
  let d, dir;
  if (step.kind === 'dwell') { d = step.at; dir = 0; }
  else { const D = Math.abs(step.to - step.from), x = legPos(D, tr.route.speed * TIME_SCALE, ACCEL_S, step.t1 - step.t0, t - step.t0); dir = Math.sign(step.to - step.from); d = step.from + dir * x; }
  if (dir) { // الاتجاه من نقطتين أمام وخلف الناقلة على الطريق، مع تنعيم الدوران
    const target = bearingOf(pointAt(tr.path, d - dir * 6), pointAt(tr.path, d + dir * 6));
    const diff = ((target - tr.heading + 540) % 360) - 180;
    tr.heading = (tr.heading + diff * 0.35 + 360) % 360;
  }
  return { pt: pointAt(tr.path, d), bin: step.bin, status: step.status };
}
let truckLoop = 0;
function startTrucks() {
  if (truckLoop) return;
  const frame = (now) => {
    truckLoop = requestAnimationFrame(frame);
    const src = mapLoaded && map.getSource('trucks');
    if (!src) return;
    const nowS = now / 1000, open = new Set();
    const features = (state.vis.stations ? fleet : []).map((tr) => {
      const s = truckAt(tr, nowS);
      if (s.bin) open.add(s.bin);
      return { type: 'Feature', properties: { id: tr.id, n: tr.n, route: tr.route.name, status: s.status, icon: tr.icon, bearing: tr.heading }, geometry: { type: 'Point', coordinates: s.pt } };
    });
    src.setData({ type: 'FeatureCollection', features });
    // الحاوية تنفتح أثناء تفريغها ثم تُغلق
    if (open.size !== openBins.size || [...open].some((b) => !openBins.has(b))) { openBins = open; map.getSource('containers')?.setData(containersFC()); }
  };
  truckLoop = requestAnimationFrame(frame);
}

function updateZoomClass() {
  if (!map) return;
  $('#map').classList.toggle('zoom-low', map.getZoom() < 11.3);
}

// تمييز العنصر المختار. الأحياء بنمط الموقع المرجعي (أزرق)، وغيرها كما كانت. الطريق المختار يُقصّ بالحد أيضًا
function setSelected(row, entity) {
  if (!mapLoaded) return;
  const fc = (g) => ({ type: 'FeatureCollection', features: g ? [{ type: 'Feature', properties: {}, geometry: g }] : [] });
  const isHood = entity === 'neighborhoods';
  let g = row?.geometry || null;
  if (g && entity === 'roads' && CONFIG.ROADS_CLIP_ZONE) { const z = clipZone(); g = z?.geometry ? clipLineToPolygon(g, z.geometry) : null; }
  map.getSource('selected').setData(fc(isHood ? null : g));
  map.getSource('hood-detail').setData(fc(isHood ? g : null));
  markers.stations.forEach((m) => m.getElement().classList.toggle('active', !!row && m.getElement().dataset.id === row.id));
}

function flyTo(entity, row) {
  let geom = row.geometry;
  if (!geom && entity === 'contracts') geom = rowOf('zones', row.zone_id)?.geometry;
  setSelected(entity === 'contracts' ? rowOf('zones', row.zone_id) : row, entity === 'contracts' ? 'zones' : entity);
  if (entity === 'neighborhoods') {
    // كالموقع المرجعي: إظهار حدود الأحياء ثم التركيز على الحي (حشو 80، أقصى تكبير 13، 1.5 ثانية)
    state.hoodList = true;
    refreshHoodList();
    const b = map && geom && bbox([geom]);
    if (b) map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: window.matchMedia('(max-width:760px)').matches ? { top: 100, right: 45, bottom: 115, left: 45 } : 80, duration: 1500, maxZoom: 13 });
    return;
  }
  if (!map || !geom) return;
  if (geom.type === 'Point') return map.flyTo({ center: geom.coordinates, zoom: Math.max(map.getZoom(), 14) });
  const b = bbox([geom]);
  if (b) map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: window.innerWidth <= 860 ? { top: 40, bottom: 260, left: 30, right: 30 } : { top: 40, bottom: 40, left: 40, right: 40 }, maxZoom: 15 });
}

// أقرب مسافة (كم) من نقطة إلى حدّ النطاق (أقرب نقطة على أضلاعه)
function distanceToZoneKm(pt, geom) {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  const kx = Math.cos((pt[1] * Math.PI) / 180);
  let best = Infinity;
  for (const poly of polys) for (const ring of poly) for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1], b = ring[i];
    const ax = (b[0] - a[0]) * kx, ay = b[1] - a[1], L2 = ax * ax + ay * ay;
    const t = L2 ? Math.max(0, Math.min(1, (((pt[0] - a[0]) * kx) * ax + (pt[1] - a[1]) * ay) / L2)) : 0;
    best = Math.min(best, haversine(pt, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]));
  }
  return best / 1000;
}

// إظهار طريق مسمّى واحد على الخريطة (من «الطرق والنقل»)، بنفس لون التمييز
function showRoad(name) {
  state.road = name;
  if (!mapLoaded) return;
  const r = name ? namedRoads(clippedReferenceRoads()).find((x) => x.name === name) : null;
  map.getSource('selected').setData({ type: 'FeatureCollection', features: r ? [{ type: 'Feature', properties: {}, geometry: r.geometry }] : [] });
  if (r) { const b = bbox([r.geometry]); if (b) map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 60, maxZoom: 15, duration: 1200 }); toast(`${r.name}: ${km(r.km)} كم`); }
}

function pickPoint(pt, { fly = false } = {}) {
  // «نطاقي» يحدد مكان الموقع في الخريطة كلها (أي نطاق وأي حي)، والعقد يظهر فقط إن كان الموقع داخل النطاق الثاني
  // الأحياء المعتمدة فقط (الـ11 في «النطاق الثاني») — لا تظهر أسماء أحياء توضيحية من خارج النطاق
  const res = resolveLocation(pt, { ...state.data, neighborhoods: listedHoods() });
  if (res.contract && !MY_ZONE_IDS().includes(res.contract.zone_id)) res.contract = null;
  state.picked = { pt, res };
  state.tab = 'where';
  state.detail = null;
  renderTabs();
  renderPanel();
  setSelected(state.picked.res.neighborhood, 'neighborhoods');
  if (mapLoaded) {
    markers.me?.remove();
    markers.me = new maplibregl.Marker({ element: el('<div class="me-dot"></div>') }).setLngLat(pt).addTo(map);
    if (fly) map.flyTo({ center: pt, zoom: Math.max(map.getZoom(), 13) });
  }
}

function locateMe() {
  if (!navigator.geolocation) return toast('المتصفح لا يدعم تحديد الموقع');
  toast('جارٍ تحديد موقعك…');
  navigator.geolocation.getCurrentPosition(
    (pos) => pickPoint([pos.coords.longitude, pos.coords.latitude], { fly: true }),
    (err) => toast(err.code === 1 ? 'لم يتم السماح بالوصول إلى الموقع' : 'تعذّر تحديد موقعك'),
    { enableHighAccuracy: true, timeout: 12000 },
  );
}

function toggleBasemap() {
  state.basemap = state.basemap === 'streets' ? 'satellite' : 'streets';
  if (mapLoaded) {
    map.setLayoutProperty('streets', 'visibility', state.basemap === 'streets' ? 'visible' : 'none');
    map.setLayoutProperty('satellite', 'visibility', state.basemap === 'satellite' ? 'visible' : 'none');
  }
  renderBasemapBtn();
  toast(state.basemap === 'satellite' ? 'خلفية: قمر صناعي' : 'خلفية: خريطة');
}

// زر الخلفية: أيقونة سوداء كباقي أدوات الخريطة، وكل ضغطة تبدّل إلى الخريطة الأخرى (قمر صناعي ↔ خريطة شوارع)
const BASEMAPS = {
  satellite: { label: 'قمر صناعي', icon: 'globe' },
  streets: { label: 'خريطة', icon: 'map', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}'] },
};
function renderBasemapBtn() {
  const btn = $('#btn-basemap');
  if (!btn) return;
  const other = state.basemap === 'satellite' ? 'streets' : 'satellite';
  btn.dataset.basemap = state.basemap;
  btn.setAttribute('aria-label', `تبديل الخلفية إلى ${BASEMAPS[other].label}`);
  btn.title = `تبديل إلى ${BASEMAPS[other].label}`;
  btn.innerHTML = icon(BASEMAPS[other].icon);
}

function renderLayersPop() {
  const items = [['zones', 'النطاقات'], ['stations', 'الناقلات ومساراتها']]; // الطرق تُفعَّل من «الطرق والنقل» فقط
  const pop = $('#layers-pop');
  pop.innerHTML = items.map(([k, l]) => `<label style="display:flex;gap:8px;align-items:center;padding:6px 0;cursor:pointer"><input type="checkbox" data-vis="${k}" ${state.vis[k] ? 'checked' : ''}> ${l}</label>`).join('');
  pop.onchange = (e) => { const k = e.target.dataset.vis; if (k) { state.vis[k] = e.target.checked; applyVisibility(); } };
}

boot();
