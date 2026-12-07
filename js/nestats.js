// أرقام «النطاق الثاني (شمالي شرقي)» المحسوبة من البيانات نفسها (بلا أرقام ثابتة):
// حاويات كل حي، أطوال الطرق داخل كل حي وداخل النطاق حسب النوع، والطرق المسمّاة.
import { clipLineToPolygon, bbox, geometryLengthM, pointInPolygon } from './geo.js';
import { NE_ROADS_SOURCE } from './roadsne.js';
import { BINS, BIN_SIZES } from './assets.js';

export const ROAD_KINDS = [
  { key: 'main', label: 'الطرق الرئيسية', color: '#f2c14e', icon: 'highway' },
  { key: 'secondary', label: 'الطرق الفرعية', color: '#8fd8c6', icon: 'road' },
  { key: 'unknown', label: 'طرق أخرى', color: '#a8b9b4', icon: 'road-other' },
];
const kindOf = (f) => (['main', 'secondary'].includes(f.properties.road_type) ? f.properties.road_type : 'unknown');
const usable = (f) => f.properties.road_type !== 'pedestrian'; // ممرات المشاة محذوفة من الموقع

// مساحة مضلع على الكرة (كم²)
export function areaKm2(geom) {
  if (!geom) return 0;
  const R = 6378137, rad = Math.PI / 180;
  const ringArea = (ring) => {
    let s = 0;
    for (let i = 0; i < ring.length - 1; i++) {
      const [x1, y1] = ring[i], [x2, y2] = ring[i + 1];
      s += (x2 - x1) * rad * (2 + Math.sin(y1 * rad) + Math.sin(y2 * rad));
    }
    return Math.abs((s * R * R) / 2);
  };
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.type === 'MultiPolygon' ? geom.coordinates : [];
  let m2 = 0;
  for (const p of polys) p.forEach((ring, i) => { m2 += i === 0 ? ringArea(ring) : -ringArea(ring); });
  return m2 / 1e6;
}

// الحاويات داخل الحي (نفس الحاويات على الخريطة)
export function hoodContainers(hood) {
  const list = hood?.geometry ? BINS.filter((b) => pointInPolygon(b.coordinates, hood.geometry)) : [];
  const bySize = Object.fromEntries(BIN_SIZES.map((s) => [s.key, list.filter((b) => b.size === s.key).length]));
  return { count: list.length, bySize, yards: list.reduce((a, b) => a + b.yards, 0) };
}

// أطوال الطرق الأصلية داخل الحي (قصّ هندسي بحدوده) — مخزّنة لكل حي
const hoodRoadCache = new Map();
export function hoodRoads(hood) {
  if (!hood?.geometry) return { km: 0, byKind: { main: 0, secondary: 0, unknown: 0 }, names: 0 };
  const key = hood.id + ':' + JSON.stringify(bbox([hood.geometry]));
  if (hoodRoadCache.has(key)) return hoodRoadCache.get(key);
  const hb = bbox([hood.geometry]);
  const byKind = { main: 0, secondary: 0, unknown: 0 };
  const names = new Set();
  for (const f of NE_ROADS_SOURCE.features) {
    if (!usable(f)) continue;
    const fb = bbox([f.geometry]);
    if (fb[0] > hb[2] || fb[2] < hb[0] || fb[1] > hb[3] || fb[3] < hb[1]) continue;
    const g = clipLineToPolygon(f.geometry, hood.geometry);
    if (!g) continue;
    byKind[kindOf(f)] += geometryLengthM(g) / 1000;
    if (f.properties.name) names.add(f.properties.name);
  }
  const res = { km: byKind.main + byKind.secondary + byKind.unknown, byKind, names: names.size };
  hoodRoadCache.set(key, res);
  return res;
}

// أطوال الطرق داخل النطاق حسب النوع (من الطرق المقصوصة بحد النطاق)
export function zoneRoadKm(fc) {
  const byKind = { main: 0, secondary: 0, unknown: 0 };
  for (const f of fc?.features || []) if (usable(f)) byKind[kindOf(f)] += geometryLengthM(f.geometry) / 1000;
  return { km: byKind.main + byKind.secondary + byKind.unknown, byKind };
}

// الطرق المسمّاة داخل النطاق: كل اسم مع هندسته (MultiLineString) وطوله ونوعه
let namedCache = { fc: null, list: [] };
export function namedRoads(fc) {
  if (namedCache.fc === fc) return namedCache.list;
  const by = new Map();
  for (const f of fc?.features || []) {
    const name = f.properties?.name;
    if (!name || !usable(f)) continue;
    if (!by.has(name)) by.set(name, { name, kind: kindOf(f), m: 0, lines: [], municipality: f.properties.municipality || '' });
    const r = by.get(name);
    r.m += geometryLengthM(f.geometry);
    if (kindOf(f) === 'main') r.kind = 'main';
    else if (kindOf(f) === 'secondary' && r.kind !== 'main') r.kind = 'secondary';
    r.lines.push(...(f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates));
  }
  const list = [...by.values()].map((r, i) => ({ id: 'nr' + i, name: r.name, kind: r.kind, km: r.m / 1000, municipality: r.municipality, geometry: { type: 'MultiLineString', coordinates: r.lines } })).sort((a, b) => b.km - a.km);
  namedCache = { fc, list };
  return list;
}
