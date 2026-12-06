// أدوات جغرافية بسيطة (بدون اعتماديات). كل الإحداثيات بصيغة GeoJSON: [خط الطول، دائرة العرض]
const R = 6371008.8; // نصف قطر الأرض بالمتر
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

export function haversine(a, b) {
  const dLat = rad(b[1] - a[1]);
  const dLng = rad(b[0] - a[0]);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function lineLengthM(coords) {
  let total = 0;
  for (let i = 1; i < coords.length; i++) total += haversine(coords[i - 1], coords[i]);
  return total;
}

export function geometryLengthM(geom) {
  if (!geom) return 0;
  if (geom.type === 'LineString') return lineLengthM(geom.coordinates);
  if (geom.type === 'MultiLineString') return geom.coordinates.reduce((s, l) => s + lineLengthM(l), 0);
  return 0;
}

// نقطة على بعد مسافة (متر) واتجاه (درجات من الشمال باتجاه عقارب الساعة)
export function destination(center, bearingDeg, distM) {
  const lat1 = rad(center[1]);
  const lng1 = rad(center[0]);
  const brg = rad(bearingDeg);
  const d = distM / R;
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(brg));
  const lng2 = lng1 + Math.atan2(Math.sin(brg) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
  return [round6(deg(lng2)), round6(deg(lat2))];
}

const round6 = (n) => Math.round(n * 1e6) / 1e6;

export function circlePolygon(center, radiusM, steps = 32) {
  const ring = [];
  for (let i = 0; i < steps; i++) ring.push(destination(center, (360 / steps) * i, radiusM));
  ring.push(ring[0]);
  return { type: 'Polygon', coordinates: [ring] };
}

// قطاع حلقي بين نصفي قطرين وزاويتين
export function sectorPolygon(center, rInner, rOuter, a0, a1, steps = 12) {
  const outer = [];
  const inner = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    outer.push(destination(center, a, rOuter));
    inner.push(destination(center, a, rInner));
  }
  const ring = [...outer, ...inner.reverse()];
  ring.push(ring[0]);
  return { type: 'Polygon', coordinates: [ring] };
}

export function ringLine(center, radiusM, steps = 96) {
  const coords = [];
  for (let i = 0; i < steps; i++) coords.push(destination(center, (360 / steps) * i, radiusM));
  coords.push(coords[0]);
  return { type: 'LineString', coordinates: coords };
}

function pointInRing(pt, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const crosses = yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

function pointInPolyCoords(pt, rings) {
  if (!rings.length || !pointInRing(pt, rings[0])) return false;
  for (let i = 1; i < rings.length; i++) if (pointInRing(pt, rings[i])) return false; // ثقب
  return true;
}

export function pointInPolygon(pt, geom) {
  if (!geom) return false;
  if (geom.type === 'Polygon') return pointInPolyCoords(pt, geom.coordinates);
  if (geom.type === 'MultiPolygon') return geom.coordinates.some((p) => pointInPolyCoords(pt, p));
  return false;
}

function ringCentroid(ring) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    a += f;
    cx += (ring[j][0] + ring[i][0]) * f;
    cy += (ring[j][1] + ring[i][1]) * f;
  }
  if (Math.abs(a) < 1e-12) {
    const n = ring.length;
    return [ring.reduce((s, p) => s + p[0], 0) / n, ring.reduce((s, p) => s + p[1], 0) / n];
  }
  return [cx / (3 * a), cy / (3 * a)];
}

// مركز تقريبي لأي هندسة (للتسميات والتنقل)
export function centroid(geom) {
  if (!geom) return null;
  switch (geom.type) {
    case 'Point': return geom.coordinates;
    case 'LineString': return geom.coordinates[Math.floor(geom.coordinates.length / 2)];
    case 'MultiLineString': return centroid({ type: 'LineString', coordinates: geom.coordinates[0] });
    case 'Polygon': return ringCentroid(geom.coordinates[0]);
    case 'MultiPolygon': return ringCentroid(geom.coordinates[0][0]);
    default: return null;
  }
}

function eachCoord(geom, fn) {
  if (!geom) return;
  const walk = (c) => (typeof c[0] === 'number' ? fn(c) : c.forEach(walk));
  walk(geom.coordinates);
}

// [غرب، جنوب، شرق، شمال]
export function bbox(geoms) {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const g of geoms) eachCoord(g, ([x, y]) => { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); });
  return Number.isFinite(w) ? [w, s, e, n] : null;
}

// ---- قصّ الخطوط بمضلع (قص هندسي فعلي، وليس إخفاءً بصريًا) ----
// كل قطعة من الخط تُقسم عند نقاط تقاطعها مع كل حواف المضلع (الخارجية والثقوب)،
// ثم تُبقى الأجزاء التي يقع منتصفها داخل المضلع. الرؤوس الأصلية تبقى كما هي، وتُضاف فقط نقاط القطع على الحد.
function segmentHits(a, b, c, d) {
  const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1];
  const den = rx * sy - ry * sx;
  if (den === 0) return null; // متوازيان
  const qx = c[0] - a[0], qy = c[1] - a[1];
  const t = (qx * sy - qy * sx) / den;
  const u = (qx * ry - qy * rx) / den;
  return t > 0 && t < 1 && u >= 0 && u <= 1 ? t : null;
}

const polygonRings = (g) => (g.type === 'Polygon' ? g.coordinates : g.type === 'MultiPolygon' ? g.coordinates.flat() : []);

// يعيد LineString أو MultiLineString للأجزاء الواقعة داخل المضلع، أو null إن لم يبقَ شيء
export function clipLineToPolygon(line, polygon) {
  if (!line || !polygon) return null;
  const lines = line.type === 'LineString' ? [line.coordinates] : line.type === 'MultiLineString' ? line.coordinates : null;
  const rings = polygonRings(polygon);
  if (!lines || !rings.length) return null;
  const pb = bbox([polygon]);
  const edges = [];
  for (const r of rings) for (let i = 1; i < r.length; i++) edges.push([r[i - 1], r[i]]);
  const out = [];
  for (const coords of lines) {
    const lb = bbox([{ type: 'LineString', coordinates: coords }]);
    if (!lb || lb[0] > pb[2] || lb[2] < pb[0] || lb[1] > pb[3] || lb[3] < pb[1]) continue; // خارج تمامًا
    let cur = null;
    const close = () => { if (cur && cur.length > 1) out.push(cur); cur = null; };
    for (let i = 1; i < coords.length; i++) {
      const a = coords[i - 1], b = coords[i];
      const ts = [0, 1];
      for (const [c, d] of edges) { const t = segmentHits(a, b, c, d); if (t !== null) ts.push(t); }
      ts.sort((x, y) => x - y);
      const at = (t) => (t === 0 ? a : t === 1 ? b : [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      for (let k = 1; k < ts.length; k++) {
        const t0 = ts[k - 1], t1 = ts[k];
        if (t1 - t0 < 1e-12) continue;
        if (pointInPolygon(at((t0 + t1) / 2), polygon)) {
          const p0 = at(t0), p1 = at(t1);
          const last = cur?.[cur.length - 1];
          if (last && last[0] === p0[0] && last[1] === p0[1]) cur.push(p1);
          else { close(); cur = [p0, p1]; }
        } else close();
      }
    }
    close();
  }
  if (!out.length) return null;
  return out.length === 1 ? { type: 'LineString', coordinates: out[0] } : { type: 'MultiLineString', coordinates: out };
}

const GEOM_TYPES = ['Point', 'MultiPoint', 'LineString', 'MultiLineString', 'Polygon', 'MultiPolygon'];

// تحقق بسيط من هندسة GeoJSON. يعيد نصًا بالخطأ أو null إن كانت سليمة
export function validateGeometry(geom, expected) {
  if (!geom || typeof geom !== 'object') return 'الهندسة مفقودة';
  if (!GEOM_TYPES.includes(geom.type)) return 'نوع الهندسة غير مدعوم: ' + geom.type;
  if (expected && !expected.includes(geom.type)) return 'المتوقع ' + expected.join(' أو ') + ' وليس ' + geom.type;
  let bad = false;
  eachCoord(geom, ([x, y]) => { if (!(Math.abs(x) <= 180 && Math.abs(y) <= 90)) bad = true; });
  if (bad) return 'إحداثيات خارج النطاق (الترتيب الصحيح: خط الطول ثم دائرة العرض)';
  if (!Array.isArray(geom.coordinates) || geom.coordinates.length === 0) return 'الإحداثيات فارغة';
  return null;
}
