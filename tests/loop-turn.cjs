// Looping a passage that ends at the bottom of a page: the page must not turn at the loop's end (the pianist goes back
// to the loop's start), but if they do play on past the loop, it turns once they're heard on the next page (0.6.0.2).
// The Warm-ups sample's recording plays straight through, so with bars 15-16 (the end of page 1) looped:
// without a loop page 2 comes about 1.3 s before its first bar; with the loop it must wait until page 2 is heard.
//   NODE_PATH="$(npm root -g)" node tests/loop-turn.cjs   (needs tests/output/scores/warmups_play.wav)
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const WAV = path.join(__dirname, 'output/scores/warmups_play.wav');
const TRUTH = JSON.parse(fs.readFileSync(path.join(__dirname, 'output/scores/warmups_play.json'), 'utf8')); // pageStarts

async function run(withLoop) {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'pt-loop-')), {
    viewport: { width: 1032, height: 1376 },
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${WAV}%noloop`],
  });
  await ctx.addInitScript(() => { try { localStorage.setItem('pt-test-sample', '1'); } catch {} });
  const page = ctx.pages()[0] || (await ctx.newPage());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:8765/');
  await page.waitForFunction(() => /Sheet music: 64 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 60000 });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  let loop = null;
  if (withLoop) {
    // Practice → Loop, then tap the first and last bar (the last two bars on page 1)
    const boxes = await page.evaluate(() => window.pageTurner.layoutOnPage());
    const unit = await page.$eval('#sheet .page canvas', (c) => { const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    const at = (b) => [unit.x + unit.w * (b.x0 + b.x1) / 2, unit.y + unit.h * (b.y0 + b.y1) / 2];
    await page.click('#practiceBtn');
    await page.click('#loopBtn');
    await page.mouse.click(...at(boxes[boxes.length - 2]));
    await page.waitForTimeout(200);
    await page.mouse.click(...at(boxes[boxes.length - 1]));
    await page.waitForTimeout(300);
    loop = await page.evaluate(() => window.pageTurner.loop);
  }
  await page.click('#followBtn');
  await page.waitForFunction(() => window.pageTurner.mode === 'follow');
  await page.waitForFunction(() => window.pageTurner.audioTime > 46, null, { timeout: 90000 });
  const turns = await page.evaluate(() => window.pageTurner.turns.filter((t) => t.page === 2));
  await ctx.close();
  return { loop, turn: turns.length ? turns[0].time : null, errors };
}

(async () => {
  const server = await serve(ROOT);
  const results = [];
  const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
  const page2 = TRUTH.pageStarts[1]; // when page 2's first bar is played
  const plain = await run(false);
  check('without a loop, page 2 comes a little before its first bar', plain.turn !== null && plain.turn < page2 && plain.turn > page2 - 3, `${plain.turn && (plain.turn - page2).toFixed(2)} s`);
  const looped = await run(true);
  check('the loop is the last two bars of page 1', looped.loop && looped.loop.to - looped.loop.from === 1 && looped.loop.to === 15, JSON.stringify(looped.loop));
  check('looping them, the page does not turn at the loop\'s end', looped.turn === null || looped.turn > page2, `${looped.turn && (looped.turn - page2).toFixed(2)} s`);
  check('playing on past the loop, it turns once page 2 is heard', looped.turn !== null && looped.turn < page2 + 4, `${looped.turn && (looped.turn - page2).toFixed(2)} s after page 2 began`);
  check('no page errors', !plain.errors.length && !looped.errors.length, [...plain.errors, ...looped.errors].join(' | '));
  console.log(results.join('\n'));
  server.close();
  process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
})();
