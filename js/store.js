// طبقة البيانات: محوّلان بنفس الواجهة
//  - local: تخزين في المتصفح (الوضع التجريبي، بدون إعداد)
//  - supabase: قاعدة بيانات دائمة عبر REST (بدون مكتبات خارجية)
// كل صف يُحفظ كـ { id, data(jsonb) } فإضافة حقول جديدة لا تحتاج تعديل الجداول.
import { CONFIG } from './config.js';
import { ENTITIES, ENTITY_KEYS, EXTRA_TABLES } from './schema.js';
import { buildSeed, SEED_SHIFTS, SEED_OVERTIME, realHoods, SEED_HOODS_VERSION, neZone, SEED_NE_ZONE_VERSION, neStations, SEED_NE_STATIONS_VERSION } from './seed.js';

const NE_DEMO_HOODS_FIX = '2026-12-07-ne-demo-hoods';
const SHIFT_8H_FIX = '2026-12-07-8h';
export const newId =() => globalThis.crypto?.randomUUID?.() ?? 'id' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

const emptyData = () => Object.fromEntries(ENTITY_KEYS.map((k) => [k, []]));

// ---------- المحوّل المحلي ----------
export function createLocalAdapter(storage = globalThis.localStorage) {
  const key = (e) => 'nc:' + e;
  const read = (e) => {
    try { return JSON.parse(storage.getItem(key(e)) || 'null'); } catch { return null; }
  };
  const write = (e, rows) => storage.setItem(key(e), JSON.stringify(rows));
  const ensure = () => {
    if (!storage.getItem('nc:seeded')) {
      const seed = buildSeed();
      for (const k of ENTITY_KEYS) write(k, seed[k]);
      storage.setItem('nc:seeded', '1');
      storage.setItem('nc:hoods', SEED_HOODS_VERSION);
      storage.setItem('nc:nezone', SEED_NE_ZONE_VERSION);
      storage.setItem('nc:nestations', SEED_NE_STATIONS_VERSION);
    }
    // متصفح زُرع قبل إضافة الأحياء الرسمية: تُضاف مرة واحدة فقط (لا يُمسّ أي سجل آخر، ولا تعود إن حذفها المدير)
    if (storage.getItem('nc:hoods') !== SEED_HOODS_VERSION) {
      const rows = read('neighborhoods') || [];
      const have = new Set(rows.map((r) => r.id));
      write('neighborhoods', [...rows, ...realHoods().filter((h) => !have.has(h.id))]);
      storage.setItem('nc:hoods', SEED_HOODS_VERSION);
    }
    // تصحيح حدود «شمالي شرقي» إلى الحدود الأصلية من الخريطة المرجعية مرة واحدة (لا يُمسّ أي نطاق أو سجل آخر)
    if (storage.getItem('nc:nezone') !== SEED_NE_ZONE_VERSION) {
      const rows = read('zones') || [];
      write('zones', rows.map((z) => (z.id === 'z2' ? { ...z, ...neZone() } : z)));
      storage.setItem('nc:nezone', SEED_NE_ZONE_VERSION);
    }
    // محطات «شمالي شرقي»: المحطات التوضيحية القديمة كانت خارج الحد الأصلي، فتُستبدل مرة واحدة بمحطات داخله (لا يُمسّ غيرها)
    if (storage.getItem('nc:nestations') !== SEED_NE_STATIONS_VERSION) {
      const rows = read('stations') || [];
      const have = new Set(rows.map((r) => r.id));
      write('stations', [...rows.filter((s) => !(s.zone_id === 'z2' && /^s\d+$/.test(s.id))), ...neStations().filter((s) => !have.has(s.id))]);
      storage.setItem('nc:nestations', SEED_NE_STATIONS_VERSION);
    }
    // الأحياء التوضيحية القديمة داخل «شمالي شرقي» (الزاهر، الرصيفة، الشوقية، العتيبية) ليست من النطاق: تُحذف مرة واحدة
    if (storage.getItem('nc:nedemohoods') !== NE_DEMO_HOODS_FIX) {
      const rows = read('neighborhoods') || [];
      write('neighborhoods', rows.filter((n) => !(n.zone_id === 'z2' && /^n\d+$/.test(n.id))));
      storage.setItem('nc:nedemohoods', NE_DEMO_HOODS_FIX);
    }
  };
  // جدول الشفتات مستقل: يُزرع مرة واحدة فقط (لا يُعاد بعد أن يحذف المدير شفتات)، ولا يمسّه «تحميل بيانات تجريبية»
  const ensureShifts = () => {
    if (storage.getItem('nc:shifts-seeded')) return;
    if (read('shifts') === null) write('shifts', SEED_SHIFTS.map((s) => ({ ...s })));
    storage.setItem('nc:shifts-seeded', '1');
  };
  const ensureOvertime = () => {
    if (storage.getItem('nc:overtime-seeded')) return;
    if (read('overtime') === null) write('overtime', SEED_OVERTIME.map((s) => ({ ...s })));
    storage.setItem('nc:overtime-seeded', '1');
  };
  // كل شفت 8 ساعات (مرة واحدة): الشفتات الأصلية تأخذ أوقاتها الجديدة المتصلة (5ص–1م، 1م–9م، 9م–5ص)، وأي شفت آخر تُضبط نهايته على بدايته + 8 ساعات
  const ensureEightHours = (entity, seed) => {
    const flag = `nc:${entity}-8h`;
    if (storage.getItem(flag) === SHIFT_8H_FIX) return;
    const rows = read(entity);
    if (rows) {
      const bySeed = Object.fromEntries(seed.map((s) => [s.id, s]));
      const plus8 = (t) => { const [h, m] = t.split(':').map(Number); const v = (h * 60 + m + 480) % 1440; return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`; };
      write(entity, rows.map((r) => (bySeed[r.id] ? { ...r, start: bySeed[r.id].start, end: bySeed[r.id].end } : /^\d\d:\d\d$/.test(r.start || '') ? { ...r, end: plus8(r.start) } : r)));
    }
    storage.setItem(flag, SHIFT_8H_FIX);
  };
  const prep = (entity) => {
    ensure();
    if (entity === 'shifts') { ensureShifts(); ensureEightHours('shifts', SEED_SHIFTS); }
    if (entity === 'overtime') { ensureOvertime(); ensureEightHours('overtime', SEED_OVERTIME); }
  };
  return {
    mode: 'local',
    async list(entity) { prep(entity); return read(entity) || []; },
    async upsert(entity, row) {
      prep(entity);
      const rows = read(entity) || [];
      const i = rows.findIndex((r) => r.id === row.id);
      if (i >= 0) rows[i] = row; else rows.push(row);
      write(entity, rows);
      return row;
    },
    async bulkUpsert(entity, newRows) {
      prep(entity);
      const rows = read(entity) || [];
      for (const row of newRows) {
        const i = rows.findIndex((r) => r.id === row.id);
        if (i >= 0) rows[i] = row; else rows.push(row);
      }
      write(entity, rows);
    },
    async remove(entity, id) {
      prep(entity);
      write(entity, (read(entity) || []).filter((r) => r.id !== id));
    },
    async resetToSeed() {
      const seed = buildSeed();
      for (const k of ENTITY_KEYS) write(k, seed[k]);
      storage.setItem('nc:seeded', '1');
      storage.setItem('nc:hoods', SEED_HOODS_VERSION);
      storage.setItem('nc:nezone', SEED_NE_ZONE_VERSION);
      storage.setItem('nc:nestations', SEED_NE_STATIONS_VERSION);
    },
    auth: {
      required: false,
      async session() { return { email: 'الوضع التجريبي (محلي)' }; },
      async signIn() {},
      async signOut() {},
      async isAdmin() { return true; },
    },
  };
}

// ---------- محوّل Supabase ----------
export function createSupabaseAdapter({ url, key, fetchImpl, storage = globalThis.localStorage }) {
  const f = fetchImpl || ((...a) => globalThis.fetch(...a));
  const base = url.replace(/\/+$/, '');
  const SESSION_KEY = 'nc:session';

  const loadSession = () => { try { return JSON.parse(storage.getItem(SESSION_KEY) || 'null'); } catch { return null; } };
  const saveSession = (s) => (s ? storage.setItem(SESSION_KEY, JSON.stringify(s)) : storage.removeItem(SESSION_KEY));

  async function authRequest(grant, body) {
    const res = await f(`${base}/auth/v1/token?grant_type=${grant}`, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error_description || json.msg || 'فشل تسجيل الدخول');
    return {
      access_token: json.access_token,
      refresh_token: json.refresh_token,
      expires_at: Date.now() + (json.expires_in || 3600) * 1000,
      email: json.user?.email || body.email || '',
    };
  }

  async function token() {
    let s = loadSession();
    if (!s) return key;
    if (s.expires_at - Date.now() < 60000) {
      try { s = await authRequest('refresh_token', { refresh_token: s.refresh_token }); saveSession(s); }
      catch { saveSession(null); return key; }
    }
    return s.access_token;
  }

  async function rest(path, { method = 'GET', body, prefer } = {}) {
    const res = await f(`${base}/rest/v1/${path}`, {
      method,
      headers: {
        apikey: key,
        Authorization: 'Bearer ' + (await token()),
        'Content-Type': 'application/json',
        ...(prefer ? { Prefer: prefer } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`خطأ من قاعدة البيانات (${res.status}) ${text}`.trim());
    }
    return method === 'GET' ? res.json() : null;
  }

  const table = (e) => (ENTITIES[e] ? ENTITIES[e].table : EXTRA_TABLES[e]);
  const toDb = (row) => { const { id, ...data } = row; return { id, data, updated_at: new Date().toISOString() }; };

  return {
    mode: 'supabase',
    async list(entity) {
      const rows = await rest(`${table(entity)}?select=id,data&order=updated_at.asc`);
      return rows.map((r) => ({ id: r.id, ...r.data }));
    },
    async upsert(entity, row) {
      await rest(`${table(entity)}?on_conflict=id`, { method: 'POST', body: [toDb(row)], prefer: 'resolution=merge-duplicates,return=minimal' });
      return row;
    },
    async bulkUpsert(entity, rows) {
      for (let i = 0; i < rows.length; i += 200) {
        await rest(`${table(entity)}?on_conflict=id`, { method: 'POST', body: rows.slice(i, i + 200).map(toDb), prefer: 'resolution=merge-duplicates,return=minimal' });
      }
    },
    async remove(entity, id) {
      await rest(`${table(entity)}?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', prefer: 'return=minimal' });
    },
    async resetToSeed() {
      const seed = buildSeed();
      for (const k of ENTITY_KEYS) {
        await rest(`${table(k)}?id=neq.__none__`, { method: 'DELETE', prefer: 'return=minimal' });
        await this.bulkUpsert(k, seed[k]);
      }
    },
    auth: {
      required: true,
      async session() { return loadSession(); },
      async signIn(email, password) { saveSession(await authRequest('password', { email, password })); },
      async signOut() { saveSession(null); },
      async isAdmin() {
        if (!loadSession()) return false;
        try { return (await rest('nc_admins?select=user_id')).length > 0; } catch { return false; }
      },
    },
  };
}

export function createStore(opts = {}) {
  const url = opts.url ?? CONFIG.SUPABASE_URL;
  const key = opts.key ?? CONFIG.SUPABASE_ANON_KEY;
  return url && key ? createSupabaseAdapter({ url, key, fetchImpl: opts.fetchImpl, storage: opts.storage }) : createLocalAdapter(opts.storage);
}

export async function loadAll(adapter) {
  const data = emptyData();
  await Promise.all(ENTITY_KEYS.map(async (k) => { data[k] = await adapter.list(k); }));
  return data;
}
