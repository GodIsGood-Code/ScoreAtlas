// Bars the reader made too long are fitted to the meter (1.2.1), for new sheet music and for sheet music added before.
//   NODE_PATH="$(npm root -g)" node tests/meters.cjs        (about 30 seconds)
// Opens tests/fixtures/aba_dc.pdf with its Audiveris reading changed so bar 3 lasts too long (its durations 1.5 times
// as long, as when a triplet mark is missed): the app follows it as 4. Then the piece is made to look as if added before 1.2.1 (no fitted mark):
// opening it again makes the sheet music again.
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const ORIGIN = 'http://localhost:8765';

(async () => {
  const { unzipSync, strFromU8 } = await import(path.join(ROOT, 'vendor/fflate/fflate.js'));
  const { readScore } = await import(path.join(ROOT, 'engine/score.js'));
  const z = unzipSync(new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures/aba_dc.mxl'))));
  const name = Object.keys(z).find((n) => n.endsWith('.xml') && !n.startsWith('META'));
  // bar 3 of every part: each duration 1.5 times as long
  let n = 0;
  const xml = strFromU8(z[name]).replace(/<measure\b[^>]*>[\s\S]*?<\/measure>/g, (m) => (++n % 16 === 3 ? m.replace(/<duration>(\d+)<\/duration>/g, (_, d) => `<duration>${Math.round(d * 1.5)}</duration>`) : m));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-meters-'));
  const file = path.join(dir, 'aba_dc.musicxml');
  fs.writeFileSync(file, xml);
  const raw = readScore(xml).measures.map((m) => m.quarters);

  const server = await serve(ROOT);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-meters-p-'));
  const ctx = await chromium.launchPersistentContext(profile, { viewport: { width: 820, height: 1180 } });
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.abort());
  await ctx.route('https://fonts.gstatic.com/**', (r) => r.abort());
  const page = ctx.pages()[0] || (await ctx.newPage());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const results = [];
  const check = (what, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${what}${extra ? '  (' + extra + ')' : ''}`);

  await page.goto(`${ORIGIN}/`);
  await page.waitForFunction(() => document.querySelector('#pageNum').value === '1 / 4');
  await page.setInputFiles('#fileInput', path.join(__dirname, 'fixtures/aba_dc.pdf'));
  await page.waitForFunction(() => document.querySelector('#pageNum').value === '1 / 2', null, { timeout: 10000 });
  await page.setInputFiles('#scoreInput', file);
  await page.waitForFunction(() => /Sheet music: 16 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 30000 }).catch(() => {});
  const a = await page.evaluate(() => window.pageTurner.meters);
  check('the reading has bar 3 too long', raw[2] > 5 && raw[2] < 10 && raw[1] === 4, raw.slice(0, 5).join(', '));
  check('the app follows it as 4', a && a.fitted && a.quarters[2] === 4 && a.quarters.every((q) => q === 4 || q < 4), a && a.quarters.slice(0, 5).join(', '));

  // as if added before 1.2.1: the section without its fitted mark
  const key = await page.evaluate(() => window.pageTurner.key);
  await page.evaluate((k) => new Promise((resolve, reject) => {
    const req = indexedDB.open('page-turner', 1);
    req.onsuccess = () => {
      const tx = req.result.transaction('lessons', 'readwrite'), st = tx.objectStore('lessons');
      const get = st.get(k);
      get.onsuccess = () => { const l = get.result; for (const s of l.sections) if (s.fromScore) delete s.meters; st.put(l, k); };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    };
  }), key);
  await page.reload();
  await page.waitForFunction(() => window.pageTurner.meters && window.pageTurner.meters.fitted, null, { timeout: 30000 }).catch(() => {});
  const b = await page.evaluate(() => window.pageTurner.meters);
  check('sheet music added before is made again with the bars fitted', b && b.fitted && b.taughtAt !== a.taughtAt && b.quarters[2] === 4, b && `${b.fitted}, made ${b.taughtAt !== a.taughtAt ? 'again' : 'not again'}`);
  // opening it again changes nothing more
  await page.reload();
  await page.waitForFunction(() => window.pageTurner.meters, null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  const c = await page.evaluate(() => window.pageTurner.meters);
  check('... and only once', c && c.taughtAt === b.taughtAt);
  check('no page errors', errors.length === 0, errors.join(' | '));

  await ctx.close();
  server.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(results.join('\n'));
  process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
})();
