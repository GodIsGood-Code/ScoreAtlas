// The page scrubber along the bottom (pager.js) in the real browser with the Warm-ups sample (4 pages, with sheet
// music): a faint line at rest; touching opens it and shows the page under the finger (picture, number, bars) without
// moving; dragging and letting go goes there; a first tap only opens it, a tap once open goes; Home/End; hidden while
// locked and zoomed; taps on it never turn the page.
//   NODE_PATH="$(npm root -g)" node tests/pager.cjs [--shots]   (screenshots in tests/output/pager/)
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const SHOTS = process.argv.includes('--shots');
const OUT = path.join(__dirname, 'output/pager');

(async () => {
  const server = await serve(ROOT);
  const results = [];
  const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
  if (SHOTS) fs.mkdirSync(OUT, { recursive: true });
  const errors = [];
  for (const scheme of ['light', 'dark']) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-pager-'));
    const ctx = await chromium.launchPersistentContext(dir, { viewport: { width: 1032, height: 1376 }, colorScheme: scheme, deviceScaleFactor: SHOTS ? 2 : 1 });
    await ctx.addInitScript(() => { try { localStorage.setItem('pt-test-sample', '1'); } catch {} });
    const page = ctx.pages()[0] || (await ctx.newPage());
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('http://localhost:8765/');
    await page.waitForFunction(() => /Sheet music: 64 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 60000 });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    const pageNow = () => page.evaluate(() => window.pageTurner.page);
    const track = async () => page.evaluate(() => { const r = document.querySelector('.pager-track').getBoundingClientRect(); return { x: r.left, y: r.top + r.height / 2, w: r.width }; });
    const pager = page.locator('#pager');
    check(`${scheme}: shown under the music`, await pager.isVisible());
    const dots = () => page.evaluate(() => [...document.querySelectorAll('.pager-dots i')].map((i) => i.className));
    let d = await dots();
    check(`${scheme}: one dot for each page, the first one showing`, d.length === 4 && d[0] === 'on' && d.slice(1).every((c) => c === ''), JSON.stringify(d));
    if (SHOTS) await page.screenshot({ path: path.join(OUT, `${scheme}-rest.png`) });
    if (SHOTS) await page.screenshot({ path: path.join(OUT, `${scheme}-rest-bottom.png`), clip: { x: 0, y: 1376 - 260, width: 1032, height: 260 } });

    // touch and hold at three quarters: the card shows page 4, nothing moves yet
    let t = await track();
    await page.mouse.move(t.x + t.w * 0.8, t.y);
    await page.mouse.down();
    await page.waitForTimeout(400);
    const peek = await page.evaluate(() => ({ open: document.querySelector('#pager').dataset.open, title: document.querySelector('.peek-title').textContent, text: document.querySelector('.peek-text').textContent, pic: !!document.querySelector('.peek-pic canvas') }));
    check(`${scheme}: touching opens it and shows the page under the finger`, peek.open === 'true' && peek.title === 'Page 4 of 4' && peek.pic && /^Bars \d+–\d+$/.test(peek.text), JSON.stringify(peek));
    check(`${scheme}: nothing moves while touching`, (await pageNow()) === 1);
    // drag to the second quarter and let go: page 2
    t = await track();
    await page.mouse.move(t.x + t.w * 0.6, t.y, { steps: 4 });
    await page.mouse.move(t.x + t.w * 0.35, t.y, { steps: 6 });
    await page.waitForTimeout(300);
    if (SHOTS) await page.screenshot({ path: path.join(OUT, `${scheme}-drag.png`), clip: { x: 0, y: 1376 - 420, width: 1032, height: 420 } });
    check(`${scheme}: the card follows the finger`, (await page.textContent('.peek-title')) === 'Page 2 of 4');
    await page.mouse.up();
    await page.waitForTimeout(500);
    check(`${scheme}: letting go goes there`, (await pageNow()) === 2, `page ${await pageNow()}`);
    check(`${scheme}: the page number says so`, /^2 \/ 4/.test(await page.textContent('#pageNum')));
    // it closes by itself
    await page.waitForTimeout(2200);
    check(`${scheme}: closes again`, (await page.evaluate(() => document.querySelector('#pager').dataset.open)) !== 'true');
    // a first tap only opens it (a stray touch at the bottom of the page never jumps) and doesn't turn the page
    t = await track();
    await page.mouse.click(t.x + t.w * 0.9, t.y);
    await page.waitForTimeout(300);
    check(`${scheme}: a first tap only opens it`, (await pageNow()) === 2 && (await page.evaluate(() => document.querySelector('#pager').dataset.open)) === 'true');
    t = await track();
    await page.mouse.click(t.x + t.w * 0.9, t.y);
    await page.waitForTimeout(400);
    check(`${scheme}: a tap once it's open goes there`, (await pageNow()) === 4, `page ${await pageNow()}`);
    const fill = await page.evaluate(() => getComputedStyle(document.querySelector('#pager')).getPropertyValue('--a').trim());
    check(`${scheme}: the brass mark sits on the last page`, fill === '0.7500', fill);
    // keys: Home and End when it has the focus
    await pager.focus();
    await page.keyboard.press('Home');
    await page.waitForTimeout(300);
    check(`${scheme}: Home goes to page 1`, (await pageNow()) === 1);
    check(`${scheme}: it is a slider with the page`, (await page.getAttribute('#pager', 'aria-valuetext')) === 'Page 1 of 4');
    // a bookmark on page 3: its dot gets a ring; on the page showing, a light dot inside the capsule
    page.once('dialog', (dl) => dl.accept('Coda'));
    await page.click('#nextBtn');
    await page.click('#nextBtn');
    await page.waitForTimeout(300);
    await page.click('#pageNum');
    await page.click('#addBookmark');
    await page.waitForTimeout(300);
    await page.keyboard.press('Escape');
    d = await dots();
    check(`${scheme}: a bookmarked page's dot is marked`, d[2] === 'bm on' && d.filter((c) => c.includes('bm')).length === 1, JSON.stringify(d));
    await page.click('#prevBtn');
    await page.waitForTimeout(300);
    d = await dots();
    check(`${scheme}: ... and stays marked on another page`, d[2] === 'bm' && d[1] === 'on', JSON.stringify(d));
    if (SHOTS) await page.screenshot({ path: path.join(OUT, `${scheme}-dots-bottom.png`), clip: { x: 0, y: 1376 - 120, width: 1032, height: 120 } });
    t = await track();
    await page.mouse.move(t.x + t.w * 0.6, t.y);
    await page.mouse.down();
    await page.waitForTimeout(400);
    if (SHOTS) await page.screenshot({ path: path.join(OUT, `${scheme}-dots-open.png`), clip: { x: 0, y: 1376 - 420, width: 1032, height: 420 } });
    await page.mouse.move(t.x + t.w * 0.1, t.y, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    check(`${scheme}: back to page 1`, (await pageNow()) === 1);
    await page.waitForTimeout(2000);
    // locked: hidden
    await page.evaluate(() => { document.querySelector('#viewBtn').click(); });
    await page.click('#lockBtn');
    await page.waitForTimeout(300);
    check(`${scheme}: hidden while locked`, !(await pager.isVisible()));
    // unlock by holding
    const u = await page.locator('#unlockBtn').boundingBox();
    await page.mouse.move(u.x + u.width / 2, u.y + u.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(1400);
    await page.mouse.up();
    await page.waitForTimeout(300);
    check(`${scheme}: back after unlocking`, await pager.isVisible());
    // zoomed in: hidden
    await page.evaluate(() => { document.querySelector('#stand').dispatchEvent(new WheelEvent('wheel', { ctrlKey: true, deltaY: -200, clientX: 500, clientY: 600, bubbles: true, cancelable: true })); });
    await page.waitForTimeout(300);
    check(`${scheme}: hidden while zoomed in`, !(await pager.isVisible()));
    await page.click('#zoomReset');
    await page.waitForTimeout(300);
    check(`${scheme}: back at the whole page`, await pager.isVisible());
    await ctx.close();
  }
  check('no page errors', errors.length === 0, errors.join(' | '));
  server.close();
  console.log(results.join('\n'));
  process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
})();
