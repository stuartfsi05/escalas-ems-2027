const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildSingleFile, OUT_FILE } = require('../scripts/build-singlefile.js');

const ROOT = path.resolve(__dirname, '..');

test('PWA manifest, service worker, and PNG icons are valid', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  assert.equal(manifest.lang, 'pt-BR');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3);

  const icon192 = fs.readFileSync(path.join(ROOT, 'icon-192.png'));
  const icon512 = fs.readFileSync(path.join(ROOT, 'icon-512.png'));

  // PNG magic header + IHDR width/height bytes (big-endian at offset 16 and 20)
  assert.equal(icon192.subarray(0, 4).toString('hex'), '89504e47');
  assert.equal(icon192.readUInt32BE(16), 192);
  assert.equal(icon192.readUInt32BE(20), 192);

  assert.equal(icon512.subarray(0, 4).toString('hex'), '89504e47');
  assert.equal(icon512.readUInt32BE(16), 512);
  assert.equal(icon512.readUInt32BE(20), 512);

  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.ok(sw.includes('ems-escalas-v1'));
  assert.ok(sw.includes('caches.open'));
});

test('index.html contains 3-way filter, year selector, apple-touch-icon, and accessible dialogs', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes('rel="apple-touch-icon" href="icon-192.png"'));
  assert.ok(html.includes('id="filterMineBtn"'));
  assert.ok(html.includes('id="filterCompareBtn"'));
  assert.ok(html.includes('id="filterAllBtn"'));
  assert.ok(html.includes('id="yearSelect"'));
  assert.ok(html.includes('role="dialog" aria-modal="true"'));
});

test('Single-file offline build produces self-contained HTML without external asset links', () => {
  const builtPath = buildSingleFile();
  assert.equal(builtPath, OUT_FILE);
  assert.ok(fs.existsSync(builtPath));

  const content = fs.readFileSync(builtPath, 'utf8');
  assert.ok(content.includes('<style>'));
  assert.ok(content.includes('EMSSchedule'));
  assert.ok(content.includes('data:image/svg+xml;base64,'));
  assert.ok(!content.includes('href="styles.css"'));
  assert.ok(!content.includes('src="schedule.js"'));
  assert.ok(!content.includes('src="app.js"'));
  assert.ok(!content.includes('href="manifest.json"'));
});
