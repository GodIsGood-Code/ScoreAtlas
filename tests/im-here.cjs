// "I'm here" (press and hold a bar while following), picking up where you left off, the Learn from my playing setting
// and the note listening speed test, in a real browser with the Warm-ups sample and its recording.
//   NODE_PATH="$(npm root -g)" node tests/im-here.cjs   (needs tests/output/scores/warmups_play.wav)
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const { serve } = require('./serve.cjs');
const ROOT = path.resolve(__dirname, '..');
const WAV = path.join(__dirname, 'output/scores/warmups_play.wav');

(async () => {
  const server = await serve(ROOT);
  const results = [];
  const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-here-'));
  const launch = () => chromium.launchPersistentContext(dir, {
    viewport: { width: 1032, height: 1376 },
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${WAV}%noloop`],
  });
  let ctx = await launch();
  await ctx.addInitScript(() => { try { localStorage.setItem('pt-test-sample', '1'); } catch {} });
  let page = ctx.pages()[0] || (await ctx.newPage());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:8765/');
  await page.waitForFunction(() => /Sheet music: 64 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 60000 });
  await page.keyboard.press('Escape');
  await page.evaluate(() => document.querySelector('#openSettings').click());
  await page.waitForTimeout(200);
  check('Learn from my playing is on by default', await page.$eval('#setLearn', (x) => x.checked));
  await page.keyboard.press('Escape');
  await page.click('#followBtn');
  await page.waitForFunction(() => window.pageTurner.mode === 'follow');
  await page.waitForFunction(() => window.pageTurner.audioTime > 7 && window.pageTurner.followBar !== null, null, { timeout: 60000 });
  const before = await page.evaluate(() => window.pageTurner.followBar);
  // hold bar 13 (index 12, on page 1) for 0.7 s
  const boxes = await page.evaluate(() => window.pageTurner.layoutOnPage());
  const unit = await page.$eval('#sheet .page canvas', (c) => { const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  const b = boxes[12];
  const pageBefore = await page.evaluate(() => window.pageTurner.page);
  await page.mouse.move(unit.x + unit.w * (b.x0 + b.x1) / 2, unit.y + unit.h * (b.y0 + b.y1) / 2);
  await page.mouse.down();
  await page.waitForTimeout(700);
  const during = await page.evaluate(() => window.pageTurner.followBar);
  await page.mouse.up();
  await page.waitForTimeout(150);
  check('holding a bar while following goes there at once', during === 12, `follower at bar index ${before} before, ${during} while held`);
  check('... and the hold doesn\'t turn the page', (await page.evaluate(() => window.pageTurner.page)) === pageBefore);
  // stop: the place is kept, and after a reload it's still there
  await page.waitForTimeout(1500);
  const at = await page.evaluate(() => window.pageTurner.followBar);
  await page.click('#followBtn');
  await page.waitForFunction(() => window.pageTurner.mode === 'idle');
  const kept = await page.evaluate(() => window.pageTurner.lastPlace);
  // (the recording was really at bar 3 or so: after the hold the music brought following back there, as it should)
  check('stopping keeps where following was', kept && kept.page === 1 && Math.abs(kept.played - at) <= 1, JSON.stringify(kept) + ` (bar index ${at})`);
  await ctx.close();
  ctx = await launch();
  page = ctx.pages()[0] || (await ctx.newPage());
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:8765/');
  await page.waitForFunction(() => /Sheet music: 64 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 60000 });
  const again = await page.evaluate(() => window.pageTurner.lastPlace);
  check('... and remembers it after a reload', again && kept && again.played === kept.played, JSON.stringify(again));
  // the speed test in Help
  await page.keyboard.press('Escape');
  await page.evaluate(() => { document.querySelector('#helpPanel').hidden = false; document.querySelector('#micCheck').open = true; });
  await page.click('#noteSpeedBtn');
  await page.waitForFunction(() => /real time|couldn't run/.test(document.querySelector('#noteSpeedText').textContent), null, { timeout: 240000 });
  const speed = await page.$eval('#noteSpeedText', (x) => x.textContent);
  check('the note listening speed test gives a number', /\d+(\.\d)?× real time/.test(speed), speed);
  check('no page errors', !errors.length, errors.join(' | '));
  await ctx.close();
  server.close();
  console.log(results.join('\n'));
  process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
})();
