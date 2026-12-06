// التحكم بالعرض ثلاثي الأبعاد: زر تحت أيقونة الطبقات + لوحة تحكم.
// المصادر تُحمَّل عند الحاجة فقط (لا تبطّئ فتح الخريطة):
//   التضاريس: AWS Terrain Tiles (terrarium، بلا مفتاح) — المباني: OpenFreeMap (ارتفاعات OSM، بلا مفتاح)
import { icon } from './icons.js';
import { $, toast } from './ui.js';

const TERRAIN_TILES = ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'];
const TERRAIN_ATTR = 'Terrain: <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">AWS Terrain Tiles</a>';
const BUILDINGS_URL = 'https://tiles.openfreemap.org/planet';
const BUILDINGS_ATTR = '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © OpenStreetMap';

export const VIEW_PRESETS = [
  { key: 'top', label: 'علوي', pitch: 0 },
  { key: 'tilt', label: 'مائل', pitch: 50 },
  { key: 'bird', label: 'منظر الطائر', pitch: 72 },
];

export function init3D(map, { button = '#btn-3d', pop = '#pop-3d' } = {}) {
  const btn = $(button);
  const box = $(pop);
  if (!btn || !box || !map) return null;

  const st = { on: false, terrain: true, exaggeration: 1.5, buildings: true, hillshade: true, orbit: false };
  let orbitRaf = 0;
  let lastT = 0;
  const overlayBefore = () => (map.getLayer?.('zones-fill') ? 'zones-fill' : undefined);

  // ---------- المصادر والطبقات (عند الحاجة) ----------
  function ensureTerrain() {
    if (!map.getSource('terrain-dem')) map.addSource('terrain-dem', { type: 'raster-dem', tiles: TERRAIN_TILES, encoding: 'terrarium', tileSize: 256, maxzoom: 15, attribution: TERRAIN_ATTR });
    // مصدر منفصل للتظليل (توصية MapLibre: لا يُشارك مصدر التضاريس مع طبقة hillshade)
    if (!map.getSource('hillshade-dem')) map.addSource('hillshade-dem', { type: 'raster-dem', tiles: TERRAIN_TILES, encoding: 'terrarium', tileSize: 256, maxzoom: 15 });
    if (!map.getLayer?.('hillshade')) {
      map.addLayer({ id: 'hillshade', type: 'hillshade', source: 'hillshade-dem', layout: { visibility: 'none' }, paint: { 'hillshade-exaggeration': 0.35, 'hillshade-shadow-color': '#0b1f1a', 'hillshade-highlight-color': '#fff8e6', 'hillshade-accent-color': '#16302a' } }, overlayBefore());
    }
  }
  function ensureBuildings() {
    if (!map.getSource('ofm')) map.addSource('ofm', { type: 'vector', url: BUILDINGS_URL, attribution: BUILDINGS_ATTR });
    if (!map.getLayer?.('buildings-3d')) {
      map.addLayer({
        id: 'buildings-3d', type: 'fill-extrusion', source: 'ofm', 'source-layer': 'building', minzoom: 13,
        filter: ['!=', ['get', 'hide_3d'], true],
        layout: { visibility: 'none' },
        paint: {
          'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 0], 0, '#e9e2d0', 20, '#d8ccb0', 60, '#c2b08b', 150, '#a8946b'],
          'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13, 0, 14.5, ['coalesce', ['get', 'render_height'], 6]],
          'fill-extrusion-base': ['interpolate', ['linear'], ['zoom'], 13, 0, 14.5, ['coalesce', ['get', 'render_min_height'], 0]],
          'fill-extrusion-opacity': 0.88,
          'fill-extrusion-vertical-gradient': true,
        },
      }, overlayBefore());
    }
  }

  function apply() {
    const on = st.on;
    if (on && (st.terrain || st.hillshade)) ensureTerrain();
    if (on && st.buildings) ensureBuildings();
    map.setTerrain?.(on && st.terrain ? { source: 'terrain-dem', exaggeration: st.exaggeration } : null);
    if (map.getLayer?.('hillshade')) map.setLayoutProperty('hillshade', 'visibility', on && st.hillshade ? 'visible' : 'none');
    if (map.getLayer?.('buildings-3d')) map.setLayoutProperty('buildings-3d', 'visibility', on && st.buildings ? 'visible' : 'none');
    // سماء وأفق وضباب خفيف عند الإمالة
    map.setSky?.(on ? { 'sky-color': '#0f3b4f', 'horizon-color': '#9fd0dc', 'fog-color': '#d7ecef', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.7, 'fog-ground-blend': 0.25, 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 10, 1, 12, 0] } : undefined);
    if (!on) stopOrbit();
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', String(on));
    render();
  }

  // ---------- الكاميرا ----------
  const ease = (o) => map.easeTo({ duration: 900, ...o });
  function setOn(v) {
    st.on = v;
    map.setMaxPitch?.(v ? 85 : 60);
    apply();
    if (v) ease({ pitch: Math.max(map.getPitch?.() || 0, 60), zoom: Math.max(map.getZoom(), 13.5) });
    else ease({ pitch: 0, bearing: 0 });
  }
  function stopOrbit() {
    if (orbitRaf) cancelAnimationFrame(orbitRaf);
    orbitRaf = 0;
    st.orbit = false;
  }
  function startOrbit() {
    st.orbit = true;
    lastT = 0;
    const step = (t) => {
      if (!st.orbit) return;
      if (lastT) map.setBearing((map.getBearing() + ((t - lastT) / 1000) * 8) % 360); // 8° في الثانية
      lastT = t;
      orbitRaf = requestAnimationFrame(step);
    };
    orbitRaf = requestAnimationFrame(step);
  }
  // أي سحب/تقريب من المستخدم يوقف الجولة الدائرية
  const canvas = map.getCanvasContainer?.() || map.getCanvas?.();
  ['mousedown', 'touchstart', 'wheel'].forEach((ev) => canvas?.addEventListener?.(ev, () => { if (st.orbit) { stopOrbit(); render(); } }, { passive: true }));

  // ---------- اللوحة ----------
  const sw = (key, label, ic, sub = '') => `<label class="v3-switch ${st[key] ? 'on' : ''}" data-v3-row="${key}"><span class="v3-switch-icon">${icon(ic, 'sm')}</span><span class="v3-switch-text"><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span><input type="checkbox" data-v3="${key}" ${st[key] ? 'checked' : ''} ${st.on ? '' : 'disabled'}><i class="v3-knob" aria-hidden="true"></i></label>`;
  function render() {
    if (box.hidden) return;
    const pitch = Math.round(map.getPitch?.() || 0);
    const bearing = Math.round(((map.getBearing?.() || 0) + 540) % 360 - 180);
    box.innerHTML = `
      <div class="v3-head">
        <span class="v3-badge">${icon('cube')}</span>
        <div class="v3-title"><b>العرض ثلاثي الأبعاد</b><small>${st.on ? 'مفعّل — تضاريس ومبانٍ وسماء' : 'غير مفعّل'}</small></div>
        <label class="v3-master" title="تفعيل/إيقاف 3D"><input type="checkbox" data-v3-master ${st.on ? 'checked' : ''} aria-label="تفعيل العرض ثلاثي الأبعاد"><i class="v3-knob" aria-hidden="true"></i></label>
      </div>
      <div class="v3-body ${st.on ? '' : 'off'}">
        <div class="v3-seg" role="group" aria-label="زاوية العرض">${VIEW_PRESETS.map((p) => `<button type="button" data-v3-preset="${p.key}" class="${Math.abs(pitch - p.pitch) < 4 ? 'on' : ''}" ${st.on ? '' : 'disabled'}>${p.label}</button>`).join('')}</div>
        <div class="v3-range"><div class="v3-range-head"><span>الإمالة</span><b class="ltr" data-v3-val="pitch">${pitch}°</b></div><input type="range" min="0" max="85" step="1" value="${pitch}" data-v3-range="pitch" ${st.on ? '' : 'disabled'} aria-label="الإمالة"></div>
        <div class="v3-range"><div class="v3-range-head"><span>الاتجاه</span><b class="ltr" data-v3-val="bearing">${bearing}°</b></div>
          <div class="v3-rot"><button type="button" class="v3-icon-btn" data-v3-rot="-15" title="تدوير يسارًا 15°" aria-label="تدوير يسارًا" ${st.on ? '' : 'disabled'}>${icon('rotate-ccw', 'sm')}</button>
          <input type="range" min="-180" max="180" step="1" value="${bearing}" data-v3-range="bearing" ${st.on ? '' : 'disabled'} aria-label="الاتجاه">
          <button type="button" class="v3-icon-btn" data-v3-rot="15" title="تدوير يمينًا 15°" aria-label="تدوير يمينًا" ${st.on ? '' : 'disabled'}>${icon('rotate-cw', 'sm')}</button>
          <button type="button" class="v3-icon-btn" data-v3-north title="الاتجاه للشمال" aria-label="الاتجاه للشمال" ${st.on ? '' : 'disabled'}><span class="v3-north" style="transform:rotate(${-bearing}deg)">${icon('compass', 'sm')}</span></button></div></div>
        <div class="v3-sep"></div>
        ${sw('terrain', 'التضاريس', 'mountain', 'الجبال والأودية بارتفاعها الحقيقي')}
        <div class="v3-range ${st.terrain ? '' : 'dim'}"><div class="v3-range-head"><span>مبالغة الارتفاع</span><b class="ltr" data-v3-val="exaggeration">×${st.exaggeration.toFixed(1)}</b></div><input type="range" min="1" max="3" step="0.1" value="${st.exaggeration}" data-v3-range="exaggeration" ${st.on && st.terrain ? '' : 'disabled'} aria-label="مبالغة الارتفاع"></div>
        ${sw('hillshade', 'تظليل التضاريس', 'sun')}
        ${sw('buildings', 'مبانٍ ثلاثية الأبعاد', 'building', 'تظهر عند التقريب')}
        ${sw('orbit', 'جولة دائرية', 'orbit', 'تدور الكاميرا حول المكان')}
      </div>
      <p class="v3-hint">${icon('info', 'sm')}<span>للتدوير والإمالة يدويًا: اسحب بالزر الأيمن للفأرة أو Ctrl + سحب، وبإصبعين على الجوال.</span></p>`;
  }
  // تحديث الأرقام فقط أثناء حركة الكاميرا (بدون إعادة بناء اللوحة)
  function syncLive() {
    if (box.hidden) return;
    const pitch = Math.round(map.getPitch?.() || 0);
    const bearing = Math.round(((map.getBearing?.() || 0) + 540) % 360 - 180);
    const set = (k, v, txt) => { const r = box.querySelector(`[data-v3-range="${k}"]`); if (r && document.activeElement !== r) r.value = v; const l = box.querySelector(`[data-v3-val="${k}"]`); if (l) l.textContent = txt; };
    set('pitch', pitch, pitch + '°');
    set('bearing', bearing, bearing + '°');
    const n = box.querySelector('.v3-north'); if (n) n.style.transform = `rotate(${-bearing}deg)`;
    box.querySelectorAll('[data-v3-preset]').forEach((b) => b.classList.toggle('on', Math.abs(pitch - VIEW_PRESETS.find((p) => p.key === b.dataset.v3Preset).pitch) < 4));
  }
  map.on('pitch', syncLive);
  map.on('rotate', syncLive);

  box.addEventListener('change', (e) => {
    const t = e.target;
    if (t.matches('[data-v3-master]')) { setOn(t.checked); toast(t.checked ? 'تم تفعيل العرض ثلاثي الأبعاد' : 'تم إيقاف العرض ثلاثي الأبعاد'); return; }
    const key = t.dataset.v3;
    if (!key) return;
    if (key === 'orbit') { if (t.checked) startOrbit(); else stopOrbit(); render(); return; }
    st[key] = t.checked;
    apply();
  });
  box.addEventListener('input', (e) => {
    const t = e.target;
    const k = t.dataset.v3Range;
    if (!k) return;
    const v = Number(t.value);
    if (k === 'pitch') map.setPitch(v);
    else if (k === 'bearing') { stopOrbit(); map.setBearing(v); }
    else if (k === 'exaggeration') {
      st.exaggeration = v;
      if (st.terrain) map.setTerrain?.({ source: 'terrain-dem', exaggeration: v });
      const l = box.querySelector('[data-v3-val="exaggeration"]'); if (l) l.textContent = '×' + v.toFixed(1);
    }
  });
  box.addEventListener('click', (e) => {
    const p = e.target.closest('[data-v3-preset]');
    if (p) { const pr = VIEW_PRESETS.find((x) => x.key === p.dataset.v3Preset); ease({ pitch: pr.pitch }); return; }
    const r = e.target.closest('[data-v3-rot]');
    if (r) { stopOrbit(); ease({ bearing: (map.getBearing() || 0) + Number(r.dataset.v3Rot), duration: 500 }); return; }
    if (e.target.closest('[data-v3-north]')) { stopOrbit(); ease({ bearing: 0, duration: 700 }); }
  });

  btn.addEventListener('click', () => {
    box.hidden = !box.hidden;
    $('#layers-pop').hidden = true;
    render();
  });

  return { state: st, setOn, render };
}
