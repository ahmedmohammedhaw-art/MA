// فحص الواجهة في متصفح Chrome بلا واجهة، بمكتبة خرائط وهمية (لا يحتاج إنترنت).
// التشغيل: npm run test:ui   (يلزم Chrome أو Chromium؛ حدّد المسار عبر CHROME=... إن لزم)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { spawnSync, execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const chrome = process.env.CHROME || ['google-chrome', 'chromium', 'chromium-browser'].find((c) => spawnSync('which', [c]).status === 0);
if (!chrome) { console.error('لم أجد Chrome. حدّد المسار عبر CHROME=/path/to/chrome'); process.exit(2); }

// يولّد صفحات الاختبار من الصفحات الحقيقية (بدون الاعتماد على CDN الخريطة)
const pages = {
  '/__t/map.html': async () => (await readFile(join(root, 'index.html'), 'utf8'))
    .replace(/<link rel="stylesheet" href="https:\/\/(?:unpkg|cdn\.jsdelivr)[^>]*maplibre[^>]*>/, '')
    .replace(/<script src="https:\/\/(?:unpkg|cdn\.jsdelivr)[^>]*maplibre[^>]*><\/script>/, '<script src="/tests/fixtures/fake-maplibre.js"></script>')
    .replace('<head>', '<head><base href="/">')
    .replace('</body>', '<script src="/tests/fixtures/drive.js"></script></body>'),
  '/__t/admin.html': async () => (await readFile(join(root, 'admin.html'), 'utf8'))
    .replace('<head>', '<head><base href="/">')
    .replace('</body>', '<script src="/tests/fixtures/drive-admin.js"></script></body>'),
};

const server = http.createServer(async (req, res) => {
  try {
    const p = new URL(req.url, 'http://x').pathname;
    if (pages[p]) { const html = await pages[p](); res.writeHead(200, { 'Content-Type': types['.html'] }); return res.end(html); }
    const file = normalize(join(root, p));
    if (!file.startsWith(root)) throw new Error('x');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'text/plain' });
    res.end(body);
  } catch (e) { if (!res.headersSent) res.writeHead(404); res.end(); if (process.env.DEBUG) console.error(e); }
});
await new Promise((r) => server.listen(0, r));
const port = server.address().port;

let failed = 0;
for (const page of Object.keys(pages)) {
  let stdout = '';
  try { ({ stdout } = await run(chrome, ['--headless=new', '--no-sandbox', '--disable-gpu', '--virtual-time-budget=9000', '--dump-dom', `http://localhost:${port}${page}`], { timeout: 90000, maxBuffer: 50e6 })); } catch (e) { stdout = e.stdout || ''; }
  const m = /<pre id="report">([\s\S]*?)<\/pre>/.exec(stdout);
  const text = m ? m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&') : 'لا يوجد تقرير (فشل تشغيل الصفحة)';
  const bad = /FAIL|ERRORS: .+/.test(text) || !m;
  if (bad) failed++;
  console.log(`\n== ${page} ${bad ? '✗' : '✓'} ==\n${text}`);
}
server.close();
process.exit(failed ? 1 : 0);
