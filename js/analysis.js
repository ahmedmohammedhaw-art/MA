// منطق نقي (بدون واجهة) قابل للاختبار: تحديد الموقع، الإحصائيات، التصدير
import { pointInPolygon, centroid, haversine, geometryLengthM } from './geo.js';
import { ENTITIES, ENTITY_KEYS, STATUS } from './schema.js';

// يحدد النطاق والحي والعقد لنقطة [lng, lat]
export function resolveLocation(pt, data) {
  const zone = data.zones.find((z) => pointInPolygon(pt, z.geometry)) || null;
  const hood = data.neighborhoods.find((n) => pointInPolygon(pt, n.geometry)) || null;
  let nearest = null;
  if (!hood) {
    for (const n of data.neighborhoods) {
      const c = centroid(n.geometry);
      if (!c) continue;
      const d = haversine(pt, c);
      if (!nearest || d < nearest.distance) nearest = { item: n, distance: d };
    }
  }
  const zoneId = zone?.id || hood?.zone_id || null;
  const zoneContracts = zoneId ? data.contracts.filter((c) => c.zone_id === zoneId) : [];
  const contract = zoneContracts.find((c) => c.status === 'active') || zoneContracts[0] || null;
  return { zone: zone || data.zones.find((z) => z.id === zoneId) || null, neighborhood: hood, nearest, contract, outside: !zone && !hood };
}

export function computeStats(data) {
  const sum = (arr, k) => arr.reduce((s, x) => s + (Number(x[k]) || 0), 0);
  const activeContracts = data.contracts.filter((c) => c.status === 'active');
  const roadKm = data.roads.reduce((s, r) => s + geometryLengthM(r.geometry), 0) / 1000;
  const stationsByType = {};
  for (const s of data.stations) stationsByType[s.type] = (stationsByType[s.type] || 0) + 1;
  const contractsByStatus = {};
  for (const k of Object.keys(STATUS)) contractsByStatus[k] = data.contracts.filter((c) => c.status === k).length;
  const byZone = data.zones.map((z) => {
    const cs = data.contracts.filter((c) => c.zone_id === z.id);
    return {
      zone: z,
      neighborhoods: data.neighborhoods.filter((n) => n.zone_id === z.id).length,
      stations: data.stations.filter((s) => s.zone_id === z.id).length,
      workers: sum(cs, 'workers'),
      vehicles: sum(cs, 'vehicles'),
    };
  });
  return {
    zones: data.zones.length,
    contracts: data.contracts.length,
    activeContracts: activeContracts.length,
    neighborhoods: data.neighborhoods.length,
    roads: data.roads.length,
    roadKm: Math.round(roadKm * 10) / 10,
    stations: data.stations.length,
    workers: sum(activeContracts, 'workers'),
    vehicles: sum(activeContracts, 'vehicles'),
    stationsByType,
    contractsByStatus,
    byZone,
  };
}

// ملف GeoJSON واحد لكل الطبقات ذات الهندسة
export function toGeoJSON(data) {
  const features = [];
  for (const key of ENTITY_KEYS) {
    if (!ENTITIES[key].geometry) continue;
    for (const row of data[key] || []) {
      const { geometry, ...props } = row;
      features.push({ type: 'Feature', properties: { layer: key, ...props }, geometry });
    }
  }
  return { type: 'FeatureCollection', features };
}

const csvCell = (v) => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

// CSV بترميز UTF-8 مع BOM ليفتح العربي سليمًا في Excel
export function toCSV(entityKey, rows) {
  const def = ENTITIES[entityKey];
  const cols = [{ key: 'id', label: 'المعرّف' }, ...def.fields.map((f) => ({ key: f.key, label: f.label }))];
  const lines = [cols.map((c) => csvCell(c.label)).join(',')];
  for (const r of rows) lines.push(cols.map((c) => csvCell(r[c.key])).join(','));
  return '﻿' + lines.join('\r\n');
}

// بحث نصي عبر كل الكيانات
export function searchAll(data, query, limit = 12) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const out = [];
  for (const key of ENTITY_KEYS) {
    for (const row of data[key] || []) {
      const hay = [row.name, row.contractor].filter(Boolean).join(' ').toLowerCase();
      if (hay.includes(q)) out.push({ entity: key, row });
      if (out.length >= limit) return out;
    }
  }
  return out;
}

// ---- استيراد GeoJSON إلى صفوف كيان معيّن ----
const NAME_KEYS = ['name', 'Name', 'NAME', 'الاسم', 'اسم', 'name_ar', 'NAME_AR'];
const PALETTE = ['#176950', '#2b6cb0', '#b7791f', '#9b2c2c', '#6b46c1', '#0f766e', '#c05621', '#4a5568'];

export function featuresToRows(entityKey, geojson, { zones = [], newId = () => 'i' + Math.random().toString(36).slice(2, 10), startIndex = 0 } = {}) {
  const def = ENTITIES[entityKey];
  const feats = !geojson ? [] : geojson.type === 'FeatureCollection' ? geojson.features || [] : geojson.type === 'Feature' ? [geojson] : geojson.type && geojson.coordinates ? [{ type: 'Feature', properties: {}, geometry: geojson }] : [];
  const rows = [];
  let skipped = 0;
  for (const f of feats) {
    const g = f?.geometry;
    if (!def.geometry || !g || !def.geometry.includes(g.type)) { skipped++; continue; }
    const props = f.properties || {};
    const row = { id: newId(), geometry: g };
    for (const field of def.fields) {
      if (props[field.key] !== undefined && props[field.key] !== null && field.type !== 'ref') row[field.key] = props[field.key];
    }
    if (!row.name) row.name = String(NAME_KEYS.map((k) => props[k]).find((v) => v) ?? `${def.singular} ${startIndex + rows.length + 1}`);
    for (const field of def.fields) {
      if (row[field.key] !== undefined) continue;
      if (field.type === 'color') row[field.key] = PALETTE[(startIndex + rows.length) % PALETTE.length];
      else if (field.type === 'select') row[field.key] = field.options[0].value;
      else if (field.type === 'ref' && field.ref === 'zones' && zones.length) {
        const c = centroid(g);
        row[field.key] = (c && zones.find((z) => pointInPolygon(c, z.geometry))?.id) || '';
      }
    }
    rows.push(row);
  }
  return { rows, skipped };
}
