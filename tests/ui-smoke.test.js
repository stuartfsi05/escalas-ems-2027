const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildSingleFile } = require('../scripts/build-singlefile.js');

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
  assert.ok(sw.includes('ems-escalas-v5'));
  assert.ok(sw.includes('SKIP_WAITING'));
  assert.ok(sw.includes('caches.open'));
});

test('index.html contains 3-way filter, multi-year selector, toast region, update banner, and accessible dialogs', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes('rel="apple-touch-icon" href="icon-192.png"'));
  assert.ok(html.includes('id="filterMineBtn"'));
  assert.ok(html.includes('id="filterCompareBtn"'));
  assert.ok(html.includes('id="filterAllBtn"'));
  assert.ok(html.includes('id="yearSelect"'));
  assert.ok(html.includes('value="2024"'));
  assert.ok(html.includes('value="2035"'));
  assert.ok(html.includes('id="toastRegion"'));
  assert.ok(html.includes('id="pwaUpdateBanner"'));
  assert.ok(html.includes('role="dialog" aria-modal="true"'));
});

test('Single-file offline build produces self-contained HTML in temp path without mutating dist', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ems-build-test-'));
  const tmpOut = path.join(tmpDir, 'offline-test.html');

  try {
    const builtPath = buildSingleFile(tmpOut);
    assert.equal(builtPath, tmpOut);
    assert.ok(fs.existsSync(builtPath));

    const content = fs.readFileSync(builtPath, 'utf8');
    assert.ok(content.includes('<style>'));
    assert.ok(content.includes('EMSSchedule'));
    assert.ok(content.includes('EMSApp'));
    assert.ok(content.includes('data:image/svg+xml;base64,'));
    assert.ok(!content.includes('href="styles.css"'));
    assert.ok(!content.includes('src="schedule.js"'));
    assert.ok(!content.includes('src="app.js"'));
    assert.ok(!content.includes('href="manifest.json"'));
    assert.ok(content.includes('#92e6f7'));
    assert.ok(content.includes('#92E6F7'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('styles.css and icon.svg enforce accessibility, print color fidelity, and the 4 custom scale colors', () => {
  const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8').toLowerCase();
  const svg = fs.readFileSync(path.join(ROOT, 'icon.svg'), 'utf8');
  const legacyColors = ['#ea580c', '#059669', '#2563eb', '#7c3aed'];

  for (const hex of ['#92e6f7', '#2dc3fa', '#d4aafa', '#f09294']) {
    assert.ok(css.includes(hex), `styles.css missing ${hex}`);
    assert.ok(svg.includes(hex.toUpperCase()), `icon.svg missing ${hex.toUpperCase()}`);
  }

  for (const oldHex of legacyColors) {
    assert.ok(!css.includes(oldHex), `styles.css still contains legacy color ${oldHex}`);
    assert.ok(!svg.toLowerCase().includes(oldHex), `icon.svg still contains legacy color ${oldHex}`);
  }

  assert.ok(css.includes(':focus-visible'));
  assert.ok(css.includes('prefers-reduced-motion: reduce'));
  assert.ok(css.includes('print-color-adjust: exact'));

  for (const [scale, varName] of [['a', '--scale-a'], ['b', '--scale-b'], ['c', '--scale-c'], ['d', '--scale-d']]) {
    const blockRegex = new RegExp(`html\\[data-my-scale="${scale}"\\]\\s*\\{[^}]*--my-accent:\\s*var\\(${varName}\\)`);
    assert.ok(blockRegex.test(css), `styles.css must switch --my-accent to var(${varName}) for scale ${scale.toUpperCase()}`);
  }

  assert.ok(css.includes('.year-grid.is-compact'));
  assert.ok(css.includes('repeat(3, minmax(0, 1fr))'));
  assert.ok(css.includes('repeat(4, minmax(0, 1fr))'));
  assert.ok(css.includes('.year-scale-btn'));
  assert.ok(css.includes('.mini-day.is-mini-dimmed'));
});
