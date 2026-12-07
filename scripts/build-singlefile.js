'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const OUT_FILE = path.join(DIST_DIR, 'escalas-ems-2027-offline.html');

function buildSingleFile(targetPath) {
  const outFile = targetPath ? path.resolve(targetPath) : OUT_FILE;
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
  const scheduleJs = fs.readFileSync(path.join(ROOT, 'schedule.js'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  const iconSvg = fs.readFileSync(path.join(ROOT, 'icon.svg'), 'utf8');

  const iconDataUri = 'data:image/svg+xml;base64,' + Buffer.from(iconSvg, 'utf8').toString('base64');

  let bundled = html
    .replace('<link rel="icon" type="image/svg+xml" href="icon.svg">', `<link rel="icon" type="image/svg+xml" href="${iconDataUri}">`)
    .replace('<link rel="apple-touch-icon" href="icon-192.png">', '')
    .replace('<link rel="manifest" href="manifest.json">', '')
    .replace('<link rel="stylesheet" href="styles.css">', `<style>\n${css}\n</style>`)
    .replace('<script defer src="schedule.js"></script>', '')
    .replace(
      '<script defer src="app.js"></script>',
      `<script>\nwindow.addEventListener('DOMContentLoaded', function () {\n${scheduleJs}\n${appJs}\n});\n</script>`
    );

  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, bundled, 'utf8');
  return outFile;
}

if (require.main === module) {
  const out = buildSingleFile();
  console.log('Built offline single-file bundle:', out);
}

module.exports = { buildSingleFile, OUT_FILE };
