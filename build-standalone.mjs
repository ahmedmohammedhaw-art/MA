// يجمع الموقع كله (الخريطة + لوحة الإدارة) في ملف HTML واحد يعمل بالنقر المزدوج بدون خادم.
// التشغيل: node build-standalone.mjs  ← الناتج: dist/nitaqat.html
// الخريطة تفتح من الملف نفسه، ولوحة الإدارة على الرابط نفسه مع #admin
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('.', import.meta.url));
const rd = (p) => readFile(join(root, p), 'utf8');

function toModule(name, src, { entry = false } = {}) {
  const exports = [];
  src = src.replace(/^import\s*\{([^}]*)\}\s*from\s*'\.\/(\w+)\.js';?[ \t]*$/gm, (m, names, mod) => `const {${names.trim()}} = __m.${mod};`);
  src = src.replace(/^export\s+(async\s+function|function|const|let|class)\s+([\w$]+)/gm, (m, kind, id) => { exports.push(id); return `${kind} ${id}`; });
  if (/^\s*(import|export)\s/m.test(src)) throw new Error('صيغة import/export غير مدعومة في ' + name);
  return entry
    ? `__entries.${name} = () => {\n${src}\n};`
    : `__m.${name} = (() => {\n${src}\nreturn { ${exports.join(', ')} };\n})();`;
}

const order = ['geo', 'schema', 'realhoods', 'nezone', 'roadsne', 'truckroutes', 'seed', 'config', 'analysis', 'icons', 'mapart', 'store', 'ui', 'shifts', 'assets', 'nestats', 'shiftspanel', 'panels', 'view3d', 'sheet', 'fullscreen'];
const mods = [];
for (const n of order) mods.push(toModule(n, await rd(`js/${n}.js`)));
mods.push(toModule('app', await rd('js/app.js'), { entry: true }));
mods.push(toModule('admin', await rd('js/admin.js'), { entry: true }));

const bodyOf = (html) => html.slice(html.indexOf('<body>') + 6, html.indexOf('<div id="modal-root">')).trim();
const styleOf = (html) => [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
const indexHtml = await rd('index.html');
const adminHtml = await rd('admin.html');
const mapBody = bodyOf(indexHtml).replace('href="admin.html"', 'href="#admin"');
const adminBody = bodyOf(adminHtml).replace('href="index.html"', 'href="#"');
const favicon = 'data:image/svg+xml;base64,' + Buffer.from(await rd('favicon.svg')).toString('base64');

const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#6f52a3">
<title>نطاقات النظافة | مكة المكرمة</title>
<link rel="icon" href="${favicon}">
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/maplibre-gl@5.15.0/dist/maplibre-gl.css">
<style>
${await rd('css/tokens.css')}
${await rd('css/app.css')}
${styleOf(indexHtml)}
${styleOf(adminHtml)}
</style>
</head>
<body>
<div id="view-map">
${mapBody}
</div>
<div id="view-admin">
${adminBody}
</div>
<div id="modal-root"></div>
<script src="https://cdn.jsdelivr.net/npm/maplibre-gl@5.15.0/dist/maplibre-gl.js"></script>
<script>
(function () {
  var isAdmin = location.hash === '#admin';
  document.getElementById(isAdmin ? 'view-map' : 'view-admin').remove();
  window.addEventListener('hashchange', function () { location.reload(); });
  var __m = {}, __entries = {};
${mods.join('\n')}
  __entries[isAdmin ? 'admin' : 'app']();
})();
</script>
</body>
</html>
`;
await mkdir(join(root, 'dist'), { recursive: true });
await writeFile(join(root, 'dist/nitaqat.html'), html);
console.log('dist/nitaqat.html', Math.round(html.length / 1024) + ' KB');
