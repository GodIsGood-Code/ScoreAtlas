// Learn from my playing (1.1, engine/hindsight.js) in the real browser, with the Warm-ups sample and its recording
// through the fake microphone: a session followed and stopped is looked back on and takes are kept; after a reload the
// piece says what was learned and Follow listens with the takes (pages still turn on time); Forget what it learned
// clears them; with the setting off nothing is learned.
//   NODE_PATH="$(npm root -g)" node tests/learn-takes.cjs   (needs tests/output/scores/warmups_play.wav)
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const WAV = path.join(__dirname, 'output/scores/warmups_play.wav');
const TRUTH = JSON.parse(fs.readFileSync(path.join(__dirname, 'output/scores/warmups_play.json'), 'utf8')); // pageStarts

async function open(dir, learnOff) {
  const ctx = await chromium.launchPersistentContext(dir, {
    viewport: { width: 1032, height: 1376 },
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${WAV}%noloop`],
  });
  await ctx.addInitScript((off) => {
    try {
      localStorage.setItem('pt-test-sample', '1');
      if (off) { const s = JSON.parse(localStorage.getItem('pt-settings') || '{}'); s.learn = false; localStorage.setItem('pt-settings', JSON.stringify(s)); }
    } catch {}
  }, !!learnOff);
  const page = ctx.pages()[0] || (await ctx.newPage());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:8765/');
  await page.waitForFunction(() => /Sheet music: 64 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 60000 });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  return { ctx, page, errors };
}
// follow the recording up to `until` seconds of audio, then stop
async function session(page, until) {
  await page.click('#followBtn');
  await page.waitForFunction(() => window.pageTurner.mode === 'follow');
  const opinions = await page.evaluate(() => window.pageTurner.opinions);
  await page.waitForFunction((t) => window.pageTurner.audioTime > t, until, { timeout: 200000 });
  const turns = await page.evaluate(() => window.pageTurner.turns.map((t) => ({ ...t })));
  await page.click('#followBtn');
  await page.waitForFunction(() => window.pageTurner.mode === 'idle');
  return { opinions, turns };
}

(async () => {
  const server = await serve(ROOT);
  const results = [];
  const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-learn-'));
  const page2 = TRUTH.pageStarts[1];
  let errors = [];

  // 1. a session, then the look back
  let a = await open(dir);
  const first = await session(a.page, 150);
  check('the first session follows without takes', first.opinions === 0, `${first.opinions}`);
  const t0 = Date.now();
  await a.page.waitForFunction(() => !window.pageTurner.takes.learning && window.pageTurner.takes.takes > 0, null, { timeout: 240000 }).catch(() => {});
  const learned = await a.page.evaluate(() => window.pageTurner.takes);
  check('takes kept after the session', learned.takes > 0 && learned.seconds > 30, `${learned.takes} takes, ${learned.seconds.toFixed(0)} s, ${((Date.now() - t0) / 1000).toFixed(1)} s after Stop`);
  errors.push(...a.errors);
  await a.ctx.close();

  // 2. reopened: the piece says so, and Follow listens with them
  a = await open(dir);
  const info = await a.page.$eval('#lessonInfo', (e) => e.textContent);
  check('the Piece panel says what was learned', /Learned from your playing: \d+:\d\d of it, in \d+ bars/.test(info), info.slice(info.indexOf('Learned')));
  const second = await session(a.page, page2 + 3);
  const turn = second.turns.find((t) => t.page === 2);
  check('Follow listens with the takes', second.opinions > 0, `${second.opinions} coarse positions`);
  check('with the takes, page 2 still comes a little before its first bar', turn && turn.time < page2 && turn.time > page2 - 3, turn ? `${(turn.time - page2).toFixed(2)} s` : 'no turn');
  check('no stray page changes', second.turns.filter((t) => t.page !== 2).length === 0, JSON.stringify(second.turns));

  // 3. forget
  await a.page.click('#helpBtn').catch(() => {});
  await a.page.waitForTimeout(500);
  await a.page.waitForSelector('#forgetLearnedBtn:not([hidden])', { timeout: 5000 }).catch(() => {});
  const shown = await a.page.$eval('#forgetLearnedBtn', (b) => !b.hidden);
  if (shown) await a.page.click('#forgetLearnedBtn');
  await a.page.waitForTimeout(500);
  const after = await a.page.evaluate(() => window.pageTurner.takes);
  const info2 = await a.page.$eval('#lessonInfo', (e) => e.textContent);
  check('Forget what it learned clears the takes', shown && after.takes === 0 && !/Learned from your playing/.test(info2), `button ${shown}, ${after.takes} takes`);
  errors.push(...a.errors);
  await a.ctx.close();

  // 4. with the setting off, nothing is learned
  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-learn-off-'));
  a = await open(dir2, true);
  await session(a.page, 60);
  await a.page.waitForTimeout(3000);
  const off = await a.page.evaluate(() => window.pageTurner.takes);
  check('with Learn from my playing off, nothing is learned', off.takes === 0 && !off.learning, JSON.stringify(off));
  errors.push(...a.errors);
  await a.ctx.close();

  check('no page errors', !errors.length, errors.join(' | '));
  console.log(results.join('\n'));
  server.close();
  process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
})();
