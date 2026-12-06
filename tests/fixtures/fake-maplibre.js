// مكتبة خرائط وهمية لاختبار منطق app.js بدون شبكة
window.__log = [];
const log = (...a) => window.__log.push(a.join(' '));
class FakeEl { constructor(){ this.e = document.createElement('div'); } }
window.maplibregl = {
  Map: class {
    constructor(o){ window.__map = this; this.h = {}; this.sources = {}; this.z = o.zoom; setTimeout(() => this.h.load && this.h.load(), 20); log('Map'); }
    on(ev, cb){ this.h[ev] = cb; }
    addControl(){} addSource(id){ this.sources[id] = { data: null, setData: (d) => { this.sources[id].data = d; if (id !== 'trucks') log('setData', id, d.features.length); } }; }
    getSource(id){ return this.sources[id]; }
    addLayer(l, before){ (this.layers ||= {})[l.id] = l; log('layer', l.id); if (l.type === 'fill-extrusion' || l.type === 'hillshade') log('layer3d', l.id, l.type, before || ''); }
    getLayer(id){ return this.layers?.[id]; }
    setTerrain(t){ this.terrain = t; log('terrain', t ? t.source + ' ' + t.exaggeration : 'off'); }
    setSky(s){ this.sky = s; }
    getPitch(){ return this.pitch || 0; } getBearing(){ return this.bearing || 0; }
    setPitch(p){ this.pitch = p; this.h.pitch?.(); } setBearing(b){ this.bearing = b; this.h.rotate?.(); }
    easeTo(o){ if ('pitch' in o) this.pitch = o.pitch; if ('bearing' in o) this.bearing = o.bearing; if ('zoom' in o) this.z = o.zoom; log('easeTo', JSON.stringify({ pitch: o.pitch, bearing: o.bearing })); this.h.pitch?.(); }
    setMaxPitch(p){ this.maxPitch = p; }
    getCanvasContainer(){ return document.body; }
    setLayoutProperty(id, p, v){ log('vis', id, v); }
    addImage(id, img){ log('image', id, img.width + 'x' + img.height); } setFilter(id, f){ log('filter', id, JSON.stringify(f)); }
    getCanvas(){ return { style: {} }; }
    getZoom(){ return this.z; }
    flyTo(o){ log('flyTo', JSON.stringify(o.center)); } fitBounds(b){ log('fitBounds', JSON.stringify(b)); }
  },
  Marker: class { constructor(o){ this.el = o.element; } setLngLat(p){ this.el.__p = p; return this; } addTo(){ document.body.appendChild(this.el); return this; } remove(){ this.el.remove(); } getElement(){ return this.el; } },
  NavigationControl: class {},
};
