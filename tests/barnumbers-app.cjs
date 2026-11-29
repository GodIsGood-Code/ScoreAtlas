// The bar numbers printed on the pianist's pages, read in the browser (the app cuts out the corners where lines of
// music start; a local copy of the reading server reads the digits with Tesseract, which must be installed).
//   NODE_PATH="$(npm root -g)" node tests/barnumbers-app.cjs
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const results = [];
const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);

(async () => {
  const server = await serve(ROOT);
  const reader = spawn(process.execPath, [path.join(ROOT, 'server/reader.mjs')], {
    env: { ...process.env, PORT: '8795', DATA: fs.mkdtempSync(path.join(os.tmpdir(), 'reader-')), TRUST_PROXY: '0' }, stdio: 'ignore',
  });
  await new Promise((r) => setTimeout(r, 800));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 820, height: 1180 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('pt-reader-url', 'http://localhost:8795'));
  await page.goto('http://localhost:8765/');
  await page.waitForTimeout(1200);
  await page.setInputFiles('#fileInput', [path.join(ROOT, 'samples/warm-ups.pdf')]);
  await page.waitForFunction(() => /\/ 4/.test(document.querySelector('#pageNum').value), null, { timeout: 30000 });
  const t0 = Date.now();
  const r = await page.evaluate(() => window.pageTurner.barNumbers());
  // the sample numbers each exercise from 1 again (one per page): bars are counted from the start of the piece
  check('the first bar of each page, from the numbers printed on it', JSON.stringify(r.pageStarts) === JSON.stringify({ 1: 1, 2: 17, 3: 33, 4: 49 }), `${JSON.stringify(r.pageStarts)} in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  check('every line of music was found', r.systems.length === 15, `${r.systems.length} lines`);
  const again = await page.evaluate(async () => { const t = performance.now(); await window.pageTurner.barNumbers(); return performance.now() - t; });
  check('kept for next time', again < 300, `${again.toFixed(0)} ms`);
  // Sheet music options: Read them from my pages
  await page.setInputFiles('#fileInput', [path.join(ROOT, 'samples/warm-ups.musicxml')]);
  await page.waitForFunction(() => /Sheet music: \d+ measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 60000 });
  if (await page.isHidden('#card')) await page.click('#helpBtn');
  await page.click('#scoreOpts summary');
  await page.click('#barsReadBtn');
  const filled = await page.waitForFunction(() => document.querySelector('#barsInput').value.length > 0, null, { timeout: 30000 }).then(() => true, () => false);
  check('Sheet music options: Read them from my pages fills in the bar numbers', filled && (await page.inputValue('#barsInput')) === '17, 33, 49', await page.inputValue('#barsInput'));
  check('no page errors', errors.length === 0, errors.join('; '));
  await browser.close();
  reader.kill();
  server.close();
  console.log(results.join('\n'));
  process.exit(results.some((x) => x.startsWith('FAIL')) ? 1 : 0);
})();
