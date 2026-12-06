// تعريف الكيانات والحقول. الواجهة العامة ولوحة الإدارة تقرآن من هنا،
// فإضافة حقل أو نوع جديد = تعديل هذا الملف فقط (لا حاجة لتغيير قاعدة البيانات لأن البيانات تُحفظ كـ JSON).

export const STATUS = {
  active: { label: 'ساري', color: '#176950' },
  pending: { label: 'قيد الترسية', color: '#b7791f' },
  expired: { label: 'منتهي', color: '#9b2c2c' },
};

export const STATION_STATUS = {
  active: { label: 'تعمل', color: '#176950' },
  maintenance: { label: 'صيانة', color: '#b7791f' },
  stopped: { label: 'متوقفة', color: '#9b2c2c' },
};

// أنواع المحطات: غيّر الأيقونة هنا بأي اسم من js/icons.js
export const STATION_TYPES = {
  transfer: { label: 'محطة ترحيل', icon: 'truck', color: '#176950' },
  depot: { label: 'مستودع ومعدات', icon: 'warehouse', color: '#2b6cb0' },
  bus: { label: 'محطة نقل عمال', icon: 'bus', color: '#b7791f' },};

export const ROAD_TYPES = {
  ring: { label: 'طريق دائري', color: '#c05621', width: 4 },
  express: { label: 'طريق سريع', color: '#9b2c2c', width: 4 },
  main: { label: 'طريق رئيسي', color: '#6b7280', width: 3 },};

const opts = (map) => Object.entries(map).map(([value, v]) => ({ value, label: v.label }));

// أنواع الحقول: text | textarea | number | date | color | select | ref
export const ENTITIES = {
  zones: {
    table: 'nc_zones',
    label: 'النطاقات',
    singular: 'نطاق',
    icon: 'layers',
    geometry: ['Polygon', 'MultiPolygon'],
    fields: [
      { key: 'name', label: 'اسم النطاق', type: 'text', required: true },
      { key: 'color', label: 'اللون على الخريطة', type: 'color', required: true },
      { key: 'description', label: 'وصف', type: 'textarea' },
    ],
  },
  contracts: {
    table: 'nc_contracts',
    label: 'العقود',
    singular: 'عقد',
    icon: 'file-text',
    geometry: null,
    fields: [
      { key: 'name', label: 'اسم العقد', type: 'text', required: true },
      { key: 'zone_id', label: 'النطاق', type: 'ref', ref: 'zones', required: true },
      { key: 'contractor', label: 'المقاول', type: 'text' },
      { key: 'status', label: 'الحالة', type: 'select', options: opts(STATUS), required: true },
      { key: 'start_date', label: 'بداية العقد', type: 'date' },
      { key: 'end_date', label: 'نهاية العقد', type: 'date' },
      { key: 'workers', label: 'عدد العمال', type: 'number' },
      { key: 'vehicles', label: 'عدد الآليات', type: 'number' },
      { key: 'notes', label: 'ملاحظات', type: 'textarea' },
    ],
  },
  neighborhoods: {
    table: 'nc_neighborhoods',
    label: 'الأحياء',
    singular: 'حي',
    icon: 'building',
    geometry: ['Polygon', 'MultiPolygon'],
    fields: [
      { key: 'name', label: 'اسم الحي', type: 'text', required: true },
      { key: 'zone_id', label: 'النطاق', type: 'ref', ref: 'zones', required: true },
      { key: 'notes', label: 'ملاحظات', type: 'textarea' },
    ],
  },
  roads: {
    table: 'nc_roads',
    label: 'الطرق',
    singular: 'طريق',
    icon: 'route',
    geometry: ['LineString', 'MultiLineString'],
    fields: [
      { key: 'name', label: 'اسم الطريق', type: 'text', required: true },
      { key: 'type', label: 'النوع', type: 'select', options: opts(ROAD_TYPES), required: true },
      { key: 'notes', label: 'ملاحظات', type: 'textarea' },
    ],
  },
  stations: {
    table: 'nc_stations',
    label: 'المحطات',
    singular: 'محطة',
    icon: 'truck',
    geometry: ['Point'],
    fields: [
      { key: 'name', label: 'اسم المحطة', type: 'text', required: true },
      { key: 'type', label: 'النوع', type: 'select', options: opts(STATION_TYPES), required: true },
      { key: 'zone_id', label: 'النطاق', type: 'ref', ref: 'zones' },
      { key: 'status', label: 'الحالة', type: 'select', options: opts(STATION_STATUS), required: true },
      { key: 'notes', label: 'ملاحظات', type: 'textarea' },
    ],
  },
};

export const ENTITY_KEYS = Object.keys(ENTITIES);

// جداول مستقلة لا تظهر في تبويبات الإدارة والتصدير والبحث (تُدار من واجهتها الخاصة)
export const EXTRA_TABLES = { shifts: 'nc_shifts', overtime: 'nc_overtime' };
